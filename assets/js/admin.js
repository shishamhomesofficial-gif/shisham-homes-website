(function () {
  "use strict";
  const $ = function (selector, root) { return (root || document).querySelector(selector); };
  const $$ = function (selector, root) { return Array.from((root || document).querySelectorAll(selector)); };
  const config = window.SHISHAM_SUPABASE_CONFIG || {};
  const state = { client: null, user: null, role: null, products: [], selected: new Set(), editing: null, view: "overview", preview: [] };
  const money = function (value) { return "Rs. " + Number(value || 0).toLocaleString("en-IN"); };
  const escapeHtml = function (value) { return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); };
  const slugify = function (value) { return String(value || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""); };
  const effectivePrice = function (p) { return Number(p.sale_price_npr || p.price_npr || 0); };
  const imageUrl = function (p) { return p.image_url || ""; };

  function toast(message, isError) {
    const node = document.createElement("div");
    node.className = "toast" + (isError ? " error" : "");
    node.textContent = message;
    $("#toast-region").appendChild(node);
    window.setTimeout(function () { node.remove(); }, 4200);
  }
  function setLoginError(message) { $("#login-error").textContent = message || ""; }
  function showLogin() { $("#login-screen").hidden = false; $("#app-shell").hidden = true; }
  function showApp() { $("#login-screen").hidden = true; $("#app-shell").hidden = false; }
  function configured() { return Boolean(config.url && config.anonKey && /^https:\/\/.+/.test(config.url) && !/YOUR_|YOUR-/.test(config.anonKey)); }

  async function init() {
    if (!configured()) {
      $("#config-warning").hidden = false;
      $("#login-submit").disabled = true;
      $("#login-submit").textContent = "Complete Supabase setup first";
      showLogin();
      return;
    }
    if (!window.supabase || !window.supabase.createClient) {
      setLoginError("The authentication library could not be loaded. Check your connection and refresh.");
      showLogin();
      return;
    }
    state.client = window.supabase.createClient(config.url, config.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    $("#settings-project").textContent = new URL(config.url).host;
    try {
      const response = await state.client.auth.getSession();
      if (response.error) throw response.error;
      if (response.data.session) await handleSession(response.data.session);
      else showLogin();
    } catch (error) {
      setLoginError(error.message || "Could not check your session.");
      showLogin();
    }
    state.client.auth.onAuthStateChange(function (event, session) {
      if (event === "SIGNED_OUT" || !session) { state.user = null; showLogin(); }
      else if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") { handleSession(session).catch(function () { showLogin(); }); }
    });
  }

  async function handleSession(session) {
    state.user = session.user;
    const profileResponse = await state.client.from("admin_profiles").select("role,is_active").eq("user_id", session.user.id).single();
    const profile = profileResponse.data;
    if (profileResponse.error || !profile || !profile.is_active || ["admin", "seller"].indexOf(profile.role) === -1) {
      await state.client.auth.signOut();
      setLoginError("This account is not authorised for Seller Manager. Ask an administrator to grant access.");
      return;
    }
    state.role = profile.role;
    $("#user-email").textContent = session.user.email || "Seller";
    $("#user-avatar").textContent = (session.user.email || "SH").slice(0, 2).toUpperCase();
    $("#user-role").textContent = profile.role;
    $("#settings-account").textContent = session.user.email || "—";
    $("#settings-role").textContent = profile.role;
    $("#connection-badge").textContent = "Connected";
    $("#connection-badge").className = "status-pill status-published";
    showApp();
    await loadProducts();
  }

  async function loadProducts() {
    const response = await state.client.from("products").select("*").order("updated_at", { ascending: false });
    if (response.error) {
      toast("Could not load products: " + response.error.message, true);
      return;
    }
    state.products = response.data || [];
    renderAll();
  }

  function renderAll() {
    $("#nav-product-count").textContent = String(state.products.length);
    $("#stat-total").textContent = String(state.products.length);
    $("#stat-published").textContent = String(state.products.filter(function (p) { return p.status === "published" && !p.archived_at; }).length);
    $("#stat-drafts").textContent = String(state.products.filter(function (p) { return p.status === "draft"; }).length);
    $("#stat-archived").textContent = String(state.products.filter(function (p) { return p.status === "archived" || p.archived_at; }).length);
    renderCategoryOptions();
    renderProducts();
    renderRecent();
    renderCategories();
    renderPricingProducts();
  }

  function renderCategoryOptions() {
    const current = $("#category-filter").value;
    const names = Array.from(new Set(state.products.map(function (p) { return p.category; }).filter(Boolean))).sort();
    $("#category-filter").innerHTML = '<option value="">All categories</option>' + names.map(function (name) { return '<option value="' + escapeHtml(name) + '">' + escapeHtml(name) + '</option>'; }).join("");
    $("#category-filter").value = names.indexOf(current) >= 0 ? current : "";
    $("#category-options").innerHTML = names.map(function (name) { return '<option value="' + escapeHtml(name) + '"></option>'; }).join("");
  }

  function filteredProducts() {
    const query = ($("#product-search").value || "").trim().toLowerCase();
    const category = $("#category-filter").value;
    const status = $("#status-filter").value;
    return state.products.filter(function (p) {
      const searchText = [p.name, p.brand, p.model, p.sku, p.slug].join(" ").toLowerCase();
      return (!query || searchText.indexOf(query) >= 0) && (!category || p.category === category) && (!status || p.status === status);
    });
  }

  function renderProducts() {
    const rows = filteredProducts();
    const body = $("#products-table-body");
    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="7" class="empty-state">No products match these filters.</td></tr>';
    } else {
      body.innerHTML = rows.map(function (p) {
        const checked = state.selected.has(p.id) ? " checked" : "";
        const status = p.status || "draft";
        return '<tr><td><input type="checkbox" data-select-product="' + escapeHtml(p.id) + '"' + checked + ' aria-label="Select ' + escapeHtml(p.name) + '"></td><td><div class="product-cell"><img class="table-image" src="' + escapeHtml(imageUrl(p)) + '" alt="" onerror="this.style.visibility=\'hidden\'"><div><strong>' + escapeHtml(p.name) + '</strong><small>' + escapeHtml(p.brand || "Brand not set") + (p.sku ? " · SKU " + escapeHtml(p.sku) : "") + '</small></div></div></td><td>' + escapeHtml(p.category || "Uncategorised") + '</td><td class="price-cell">' + money(effectivePrice(p)) + '</td><td><span class="status-pill status-' + escapeHtml(status) + '">' + escapeHtml(status) + '</span></td><td>' + new Date(p.updated_at).toLocaleDateString() + '</td><td><div class="row-actions"><button class="mini-action" data-edit-product="' + escapeHtml(p.id) + '">Edit</button><button class="mini-action" data-duplicate-product="' + escapeHtml(p.id) + '" title="Duplicate">Copy</button>' + (p.status === "archived" ? "" : '<button class="mini-action" data-archive-product="' + escapeHtml(p.id) + '">Archive</button>') + '</div></td></tr>';
      }).join("");
    }
    $("#table-summary").textContent = rows.length + " of " + state.products.length + " products";
    $("#selected-count").textContent = String(state.selected.size);
    $("#select-all").checked = rows.length > 0 && rows.every(function (p) { return state.selected.has(p.id); });
  }

  function renderRecent() {
    const recent = state.products.slice(0, 6);
    $("#recent-products").innerHTML = recent.length ? recent.map(function (p) {
      return '<div class="recent-item"><img class="recent-image" src="' + escapeHtml(imageUrl(p)) + '" alt="" onerror="this.style.visibility=\'hidden\'"><div class="recent-info"><strong>' + escapeHtml(p.name) + '</strong><small>' + escapeHtml(p.category || "Uncategorised") + ' · ' + new Date(p.updated_at).toLocaleDateString() + '</small></div><span class="recent-price">' + money(effectivePrice(p)) + '</span></div>';
    }).join("") : '<div class="empty-state">No products yet. Add your first product to get started.</div>';
  }

  function renderCategories() {
    const groups = {};
    state.products.forEach(function (p) { const key = p.category || "Uncategorised"; groups[key] = (groups[key] || 0) + 1; });
    const entries = Object.keys(groups).sort();
    $("#category-grid").innerHTML = entries.length ? entries.map(function (name) {
      return '<article class="category-card"><strong>' + escapeHtml(name) + '</strong><small>Catalogue category</small><div class="category-total">' + groups[name] + '</div><small>products</small></article>';
    }).join("") : '<div class="panel-card empty-state">Categories appear when you add products.</div>';
  }

  function renderPricingProducts() {
    const query = ($("#pricing-search").value || "").trim().toLowerCase();
    const rows = state.products.filter(function (p) { return p.status !== "archived" && [p.name, p.category, p.brand].join(" ").toLowerCase().indexOf(query) >= 0; });
    $("#pricing-product-list").innerHTML = rows.map(function (p) {
      return '<label class="pricing-product-item"><input type="checkbox" data-pricing-id="' + escapeHtml(p.id) + '"' + (state.selected.has(p.id) ? " checked" : "") + '><span>' + escapeHtml(p.name) + '</span><small>' + money(effectivePrice(p)) + '</small></label>';
    }).join("");
  }

  function setView(view) {
    state.view = view;
    $$(".view-panel").forEach(function (panel) { panel.classList.toggle("active", panel.dataset.panel === view); });
    $$(".nav-link").forEach(function (link) { link.classList.toggle("active", link.dataset.view === view); });
    $("#topbar-section").textContent = ({ overview: "Overview", products: "Products", pricing: "Price manager", categories: "Categories", settings: "Settings" })[view] || "Overview";
    $("#sidebar").classList.remove("open");
    if (view === "pricing") renderPricingProducts();
  }

  function openModal(product) {
    state.editing = product || null;
    $("#product-form").reset();
    $("#editor-title").textContent = product ? "Edit product" : "Add product";
    $("#delete-product-button").hidden = !(product && product.id && state.role === "admin");
    const set = function (id, value) { const el = $(id); if (el) el.value = value == null ? "" : value; };
    set("#p-name", product && product.name);
    set("#p-brand", product && product.brand);
    set("#p-model", product && product.model);
    set("#p-sku", product && product.sku);
    set("#p-slug", product && product.slug);
    set("#p-category", product && product.category);
    set("#p-tags", product && (product.tags || []).join(", "));
    set("#p-availability", product && product.availability || "unknown");
    set("#p-stock", product && product.stock_quantity);
    set("#p-warranty", product && product.warranty);
    set("#p-delivery", product && product.delivery);
    set("#p-visibility", product && product.visibility || "public");
    set("#p-price", product && product.price_npr);
    set("#p-compare", product && product.compare_at_price_npr);
    set("#p-sale", product && product.sale_price_npr);
    set("#p-image", product && product.image_url);
    set("#p-gallery", product && (product.gallery || []).join("\n"));
    set("#p-alt", product && product.image_alt);
    set("#p-short", product && product.short_description);
    set("#p-description", product && product.description);
    set("#p-features", product && (product.features || []).join("\n"));
    set("#p-specs", JSON.stringify(product && product.specifications || [], null, 2));
    set("#p-seo-title", product && product.seo_title);
    set("#p-seo-description", product && product.seo_description);
    $("#p-featured").checked = Boolean(product && product.is_featured);
    $("#image-preview").innerHTML = product && product.image_url ? '<img src="' + escapeHtml(product.image_url) + '" alt="Product image preview">' : "<span>Image preview</span>";
    $$(".editor-tab").forEach(function (tab) { tab.classList.toggle("active", tab.dataset.editorTab === "general"); });
    $$(".editor-section").forEach(function (section) { section.classList.toggle("active", section.dataset.editorPanel === "general"); });
    $("#product-modal").hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeModal() {
    $("#product-modal").hidden = true;
    document.body.style.overflow = "";
    state.editing = null;
  }

  function getFormPayload(mode) {
    const form = $("#product-form");
    const fd = new FormData(form);
    const name = String(fd.get("name") || "").trim();
    const slug = slugify(fd.get("slug") || name);
    const price = Number(fd.get("price_npr"));
    const compare = fd.get("compare_at_price_npr") === "" ? null : Number(fd.get("compare_at_price_npr"));
    const sale = fd.get("sale_price_npr") === "" ? null : Number(fd.get("sale_price_npr"));
    if (!name || !slug || !Number.isFinite(price) || price < 0) throw new Error("Enter a product name, valid URL slug and non-negative price.");
    if (compare !== null && (!Number.isFinite(compare) || compare < 0)) throw new Error("Enter a valid original price.");
    if (sale !== null && (!Number.isFinite(sale) || sale < 0 || sale > price)) throw new Error("Sale price must be between zero and the regular price.");
    let specifications = [];
    try { specifications = JSON.parse(fd.get("specifications") || "[]"); } catch (error) { throw new Error("Specifications must be valid JSON."); }
    if (!Array.isArray(specifications)) throw new Error("Specifications must be a JSON array.");
    return {
      name: name, slug: slug, brand: String(fd.get("brand") || "").trim() || null,
      model: String(fd.get("model") || "").trim() || null, sku: String(fd.get("sku") || "").trim() || null,
      category: String(fd.get("category") || "").trim(), tags: String(fd.get("tags") || "").split(",").map(function (x) { return x.trim(); }).filter(Boolean),
      price_npr: Math.round(price), compare_at_price_npr: compare === null ? null : Math.round(compare), sale_price_npr: sale === null ? null : Math.round(sale),
      image_url: String(fd.get("image_url") || "").trim() || null, gallery: String(fd.get("gallery") || "").split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean),
      image_alt: String(fd.get("image_alt") || "").trim() || name, short_description: String(fd.get("short_description") || "").trim() || null,
      description: String(fd.get("description") || "").trim() || null, features: String(fd.get("features") || "").split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean),
      specifications: specifications, warranty: String(fd.get("warranty") || "").trim() || null, delivery: String(fd.get("delivery") || "").trim() || null,
      availability: String(fd.get("availability") || "unknown"), stock_quantity: fd.get("stock_quantity") === "" ? null : Number(fd.get("stock_quantity")),
      visibility: String(fd.get("visibility") || "public"), is_featured: $("#p-featured").checked, status: mode,
      seo_title: String(fd.get("seo_title") || "").trim() || null, seo_description: String(fd.get("seo_description") || "").trim() || null,
      archived_at: null, updated_by: state.user.id
    };
  }

  async function uploadSelectedImage(slug) {
    const file = $("#p-image-file").files[0];
    if (!file) return $("#p-image").value.trim() || null;
    if (file.size > 5 * 1024 * 1024) throw new Error("Image must be 5 MB or smaller.");
    if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type)) throw new Error("Choose a JPG, PNG, WebP or AVIF image.");
    const safeName = file.name.toLowerCase().replace(/[^a-z0-9.-]+/g, "-");
    const path = "products/" + slug + "/" + Date.now() + "-" + safeName;
    const upload = await state.client.storage.from("product-images").upload(path, file, { cacheControl: "3600", upsert: false, contentType: file.type });
    if (upload.error) throw upload.error;
    const url = state.client.storage.from("product-images").getPublicUrl(path).data.publicUrl;
    $("#p-image").value = url;
    return url;
  }

  async function saveProduct(mode) {
    const publishButton = $("#publish-button");
    const draftButton = $("#save-draft-button");
    publishButton.disabled = true; draftButton.disabled = true;
    try {
      const payload = getFormPayload(mode);
      payload.image_url = await uploadSelectedImage(payload.slug);
      if (!payload.category) throw new Error("Choose a product category.");
      const existing = state.products.find(function (p) { return p.slug === payload.slug && (!state.editing || p.id !== state.editing.id); });
      if (existing) throw new Error("That URL slug is already used by another product.");
      if (state.editing && state.editing.id) {
        const result = await state.client.from("products").update(payload).eq("id", state.editing.id);
        if (result.error) throw result.error;
      } else {
        const result = await state.client.from("products").insert(payload);
        if (result.error) throw result.error;
      }
      toast(mode === "published" ? "Product published." : "Draft saved.");
      closeModal();
      await loadProducts();
    } catch (error) {
      toast(error.message || "Could not save this product.", true);
    } finally {
      publishButton.disabled = false; draftButton.disabled = false;
    }
  }

  async function archiveProduct(id) {
    const product = state.products.find(function (p) { return p.id === id; });
    if (!product || !window.confirm("Archive “" + product.name + "”? It will be hidden from customers but can be restored later.")) return;
    const result = await state.client.from("products").update({ status: "archived", archived_at: new Date().toISOString(), updated_by: state.user.id }).eq("id", id);
    if (result.error) { toast(result.error.message, true); return; }
    state.selected.delete(id);
    toast("Product archived.");
    await loadProducts();
  }

  async function permanentlyDeleteProduct() {
    if (!state.editing || state.role !== "admin") return;
    const product = state.editing;
    const confirmation = window.prompt('Permanently delete "' + product.name + '"? Type DELETE to confirm.');
    if (confirmation !== "DELETE") return;
    const result = await state.client.from("products").delete().eq("id", product.id);
    if (result.error) { toast(result.error.message, true); return; }
    closeModal(); toast("Product permanently deleted."); await loadProducts();
  }

  function duplicateProduct(id) {
    const original = state.products.find(function (p) { return p.id === id; });
    if (!original) return;
    const copy = Object.assign({}, original, { id: null, name: original.name + " (Copy)", slug: original.slug + "-copy", sku: null, source_path: null, status: "draft", archived_at: null });
    openModal(copy);
  }

  function previewPrices() {
    const ids = Array.from(state.selected);
    const amount = Number($("#bulk-amount").value);
    if (!ids.length) { toast("Select at least one product.", true); return; }
    if (!Number.isFinite(amount) || amount <= 0) { toast("Enter an adjustment greater than zero.", true); return; }
    const method = $("#bulk-method").value;
    const direction = $("#bulk-direction").value;
    state.preview = ids.map(function (id) {
      const product = state.products.find(function (p) { return p.id === id; });
      const base = Number(product.price_npr || 0);
      const delta = method === "percent" ? base * amount / 100 : amount;
      const next = Math.max(0, Math.round(base + (direction === "increase" ? delta : -delta)));
      return { id: id, name: product.name, before: base, after: next };
    });
    $("#pricing-preview-note").textContent = state.preview.length + " selected products · Regular prices only";
    $("#pricing-preview").innerHTML = state.preview.map(function (p) {
      return '<div class="pricing-preview-row"><span>' + escapeHtml(p.name) + '</span><strong>' + money(p.before) + '</strong><strong class="new-price">' + money(p.after) + '</strong></div>';
    }).join("");
    $("#apply-prices").disabled = false;
  }

  async function applyPrices() {
    if (!state.preview.length) return;
    if (!window.confirm("Apply these price changes to " + state.preview.length + " products?")) return;
    $("#apply-prices").disabled = true;
    try {
      const results = await Promise.all(state.preview.map(function (p) {
        return state.client.from("products").update({ price_npr: p.after, sale_price_npr: null, updated_by: state.user.id }).eq("id", p.id);
      }));
      const failure = results.find(function (r) { return r.error; });
      if (failure) throw failure.error;
      state.preview = [];
      $("#pricing-preview").innerHTML = '<div class="empty-state">Price changes saved.</div>';
      toast("Bulk prices updated.");
      await loadProducts();
    } catch (error) { toast(error.message || "Bulk price update failed.", true); }
    finally { $("#apply-prices").disabled = false; }
  }

  function bindEvents() {
    $("#login-form").addEventListener("submit", async function (event) {
      event.preventDefault(); setLoginError("");
      const email = $("#login-email").value.trim(); const password = $("#login-password").value;
      const button = $("#login-submit"); button.disabled = true; button.textContent = "Signing in…";
      const result = await state.client.auth.signInWithPassword({ email: email, password: password });
      button.disabled = false; button.textContent = "Sign in →";
      if (result.error) setLoginError(result.error.message);
      else await handleSession(result.data.session);
    });
    $("#logout-button").addEventListener("click", async function () { await state.client.auth.signOut(); });
    $$(".nav-link").forEach(function (button) { button.addEventListener("click", function () { setView(button.dataset.view); }); });
    $$("[data-view-link]").forEach(function (button) { button.addEventListener("click", function () { setView(button.dataset.viewLink); }); });
    $$("[data-action='add-product']").forEach(function (button) { button.addEventListener("click", function () { openModal(null); }); });
    $("#product-search").addEventListener("input", renderProducts);
    $("#category-filter").addEventListener("change", renderProducts);
    $("#status-filter").addEventListener("change", renderProducts);
    $("#select-all").addEventListener("change", function (event) {
      filteredProducts().forEach(function (p) { if (event.target.checked) state.selected.add(p.id); else state.selected.delete(p.id); });
      renderProducts(); renderPricingProducts();
    });
    $("#products-table-body").addEventListener("change", function (event) {
      const id = event.target.dataset.selectProduct;
      if (!id) return;
      if (event.target.checked) state.selected.add(id); else state.selected.delete(id);
      renderProducts(); renderPricingProducts();
    });
    $("#products-table-body").addEventListener("click", function (event) {
      const edit = event.target.closest("[data-edit-product]");
      const duplicate = event.target.closest("[data-duplicate-product]");
      const archive = event.target.closest("[data-archive-product]");
      if (edit) openModal(state.products.find(function (p) { return p.id === edit.dataset.editProduct; }));
      if (duplicate) duplicateProduct(duplicate.dataset.duplicateProduct);
      if (archive) archiveProduct(archive.dataset.archiveProduct);
    });
    $$("[data-close-modal]").forEach(function (button) { button.addEventListener("click", closeModal); });
    $("#product-modal").addEventListener("click", function (event) { if (event.target === $("#product-modal")) closeModal(); });
    $$(".editor-tab").forEach(function (tab) { tab.addEventListener("click", function () {
      $$(".editor-tab").forEach(function (item) { item.classList.toggle("active", item === tab); });
      $$(".editor-section").forEach(function (item) { item.classList.toggle("active", item.dataset.editorPanel === tab.dataset.editorTab); });
    }); });
    $("#p-name").addEventListener("input", function () { if (!state.editing) $("#p-slug").value = slugify(this.value); });
    $("#p-slug").addEventListener("input", function () { this.value = slugify(this.value); });
    $("#p-image").addEventListener("input", function () { $("#image-preview").innerHTML = this.value ? '<img src="' + escapeHtml(this.value) + '" alt="Product image preview">' : "<span>Image preview</span>"; });
    $("#p-image-file").addEventListener("change", function () {
      const file = this.files[0]; if (!file) return;
      const url = URL.createObjectURL(file); $("#image-preview").innerHTML = '<img src="' + url + '" alt="Selected product image preview">';
    });
    $("#product-form").addEventListener("submit", function (event) { event.preventDefault(); saveProduct("published"); });
    $("#save-draft-button").addEventListener("click", function () { saveProduct("draft"); });
    $("#delete-product-button").addEventListener("click", permanentlyDeleteProduct);
    $("#bulk-price-button").addEventListener("click", function () { setView("pricing"); });
    $("#pricing-search").addEventListener("input", renderPricingProducts);
    $("#pricing-product-list").addEventListener("change", function (event) {
      const id = event.target.dataset.pricingId; if (!id) return;
      if (event.target.checked) state.selected.add(id); else state.selected.delete(id);
      renderProducts(); $("#selected-count").textContent = String(state.selected.size);
    });
    $("#preview-prices").addEventListener("click", previewPrices);
    $("#apply-prices").addEventListener("click", applyPrices);
    $("#mobile-menu-button").addEventListener("click", function () { $("#sidebar").classList.toggle("open"); });
  }

  document.addEventListener("DOMContentLoaded", function () { bindEvents(); init(); });
})();