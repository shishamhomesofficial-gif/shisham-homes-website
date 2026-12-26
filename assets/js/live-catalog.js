(function () {
"use strict";
const cfg=window.SHISHAM_SUPABASE_CONFIG||{};
if(!cfg.url||!cfg.anonKey||!window.supabase||window.SHISHAM_LIVE_CATALOG_DISABLED)return;
const client=window.supabase.createClient(cfg.url,cfg.anonKey,{auth:{persistSession:false,autoRefreshToken:false}});
const money=n=>"Rs. "+Number(n||0).toLocaleString("en-IN");
const esc=v=>String(v==null?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const amount=p=>Number(p.sale_price_npr||p.price_npr||0);
const href=p=>p.source_path?(location.pathname.indexOf("/products/")>=0?"./"+p.source_path.split("/").pop():"./"+p.source_path.replace(/^\.\//,"")):"./product-view.html?slug="+encodeURIComponent(p.slug);

function renderHome(products){
 const grid=document.querySelector(".product-main .product-grid")||document.querySelector("#product-catalog .product-grid");if(!grid)return;
 const category=document.querySelector("[data-filter-category]"),sort=document.querySelector("[data-filter-sort]"),range=document.querySelector("[data-filter-max-price]"),rangeLabel=document.querySelector("[data-filter-max-price-value]"),search=document.querySelector("[data-filter-search],#product-search,.product-filter-search");
 const categories=[...new Set(products.map(p=>p.category).filter(Boolean))].sort();
 if(category){const prior=category.value;category.innerHTML='<option value="">All categories</option>'+categories.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join("");category.value=categories.includes(prior)?prior:"";}
 if(range){range.min="0";range.max=String(Math.max(0,...products.map(amount)));if(!range.value||Number(range.value)===0)range.value=range.max;}
 function render(){
  const q=(search?.value||"").toLowerCase().trim();let list=products.filter(p=>(!category?.value||p.category===category.value)&&(!q||[p.name,p.brand,p.model,p.sku].join(" ").toLowerCase().includes(q))&&(!range||amount(p)<=Number(range.value)));
  if(sort?.value==="price-low-high"||sort?.value==="price_low_high")list.sort((a,b)=>amount(a)-amount(b));
  if(sort?.value==="price-high-low"||sort?.value==="price_high_low")list.sort((a,b)=>amount(b)-amount(a));
  grid.innerHTML=list.map(p=>'<article class="showcase live-product-card"><div class="showcase-banner"><a href="'+esc(href(p))+'" class="showcase-img-box"><img loading="lazy" class="product-img default" src="'+esc(p.image_url||"")+'" alt="'+esc(p.image_alt||p.name)+'" width="300"></a></div><div class="showcase-content"><p class="showcase-category">'+esc(p.category||"Appliances")+'</p><h3><a class="showcase-title" href="'+esc(href(p))+'">'+esc(p.name)+'</a></h3><div class="price-box"><p class="price">'+esc(money(amount(p)))+'</p>'+(p.compare_at_price_npr?'<del>'+esc(money(p.compare_at_price_npr))+'</del>':"")+'</div></div></article>').join("");
  const status=document.querySelector("[data-filter-results-status]");if(status)status.textContent=list.length+" products shown";if(rangeLabel&&range)rangeLabel.textContent=money(range.value);
 }
 if(!grid.dataset.liveBound){[category,sort,range,search].filter(Boolean).forEach(el=>{el.addEventListener("input",render);el.addEventListener("change",render);});document.querySelector("[data-filter-clear]")?.addEventListener("click",()=>{if(category)category.value="";if(sort)sort.value="relevance";if(range)range.value=range.max;if(search)search.value="";render();});grid.dataset.liveBound="1";}
 render();
}
function renderCategory(products){
 const page=document.querySelector("[data-category-page]"),grid=document.querySelector("[data-category-grid]");if(!page||!grid)return;
 const aliases={"water-purifiers-dispensers":"water-purifiers-and-dispensers"},key=aliases[page.dataset.categoryKey||""]||page.dataset.categoryKey||"",name=page.dataset.categoryName||"Category";
 const rows=products.filter(p=>(p.tags||[]).includes(key)),count=document.querySelector("#productCountDisplay"),sort=document.querySelector("#sortSelect"),range=document.querySelector("#priceRange"),label=document.querySelector("#priceMaxLabel"),max=Math.max(0,...rows.map(amount));
 if(range){range.min="0";range.max=String(max);if(!range.value||Number(range.value)===0)range.value=range.max;}
 function render(){const cap=range?Number(range.value):Infinity;let list=rows.filter(p=>amount(p)<=cap);if(sort?.value==="price_low_high")list.sort((a,b)=>amount(a)-amount(b));if(sort?.value==="price_high_low")list.sort((a,b)=>amount(b)-amount(a));
 grid.innerHTML=list.map(p=>'<article class="showcase"><div class="showcase-banner"><a href="'+esc(href(p))+'" class="showcase-img-box"><img loading="lazy" class="product-img default" width="300" src="'+esc(p.image_url||"")+'" alt="'+esc(p.image_alt||p.name)+'"></a></div><div class="showcase-content"><p class="showcase-category">'+esc(name)+'</p><h3><a class="showcase-title" href="'+esc(href(p))+'">'+esc(p.name)+'</a></h3><div class="price-box"><p class="price">'+esc(money(amount(p)))+'</p></div></div></article>').join("");
 if(count)count.textContent=list.length+" "+name.toLowerCase()+" item"+(list.length===1?"":"s")+" available";const empty=document.querySelector("[data-empty-state]");if(empty)empty.hidden=list.length>0;if(label&&range)label.textContent="Up to "+money(range.value);}
 if(!grid.dataset.liveBound){sort?.addEventListener("change",render);range?.addEventListener("input",render);grid.dataset.liveBound="1";}render();
}
function refreshCards(products){
 const map=new Map(products.filter(p=>p.source_path).map(p=>[p.source_path.split("/").pop(),p]));
 document.querySelectorAll(".showcase").forEach(card=>{const link=card.querySelector(".showcase-img-box[href],.showcase-title[href],.showcase-content a[href]");if(!link)return;const file=(link.getAttribute("href")||"").split("?")[0].split("/").pop(),p=map.get(file);if(!p)return;
 const title=card.querySelector(".showcase-title");if(title)title.textContent=p.name;const img=card.querySelector("img");if(img){img.src=p.image_url||img.src;img.alt=p.image_alt||p.name;}const price=card.querySelector(".price");if(price)price.textContent=money(amount(p));card.querySelectorAll(".showcase-img-box,.showcase-title").forEach(a=>{if(a.tagName==="A")a.href=href(p);});});
}
function refreshProduct(products){
 const main=document.querySelector("main[data-product-slug]");if(!main)return;const file=(main.dataset.productSlug||location.pathname.split("/").pop()).split("/").pop(),p=products.find(x=>x.source_path&&x.source_path.split("/").pop()===file);if(!p)return;
 const name=main.querySelector(".detail-info h1"),price=main.querySelector(".detail-price"),short=main.querySelector(".product-page-description"),image=main.querySelector(".detail-images img");
 if(name)name.textContent=p.name;if(price)price.textContent=money(amount(p));if(short&&p.short_description)short.textContent=p.short_description;if(image){image.src=p.image_url||image.src;image.alt=p.image_alt||p.name;}
 const desc=main.querySelector(".product-page-description-block p");if(desc&&p.description)desc.textContent=p.description;
 const specs=main.querySelector(".product-page-specs-grid");if(specs&&p.specifications?.length)specs.innerHTML=p.specifications.map(x=>'<div class="product-spec-item"><span class="product-spec-label">'+esc(x.label)+'</span><span class="product-spec-value">'+esc(x.value)+'</span></div>').join("");
 const buy=main.querySelector("[data-product-page-checkout]");if(buy){Object.assign(buy.dataset,{productId:p.slug,productName:p.name,productPrice:money(amount(p)),productCategory:p.category,productSku:p.sku||"",productDescription:p.short_description||p.description||"",productImage:p.image_url||"",productWarranty:p.warranty||"",productDelivery:p.delivery||""});}
 const structured=[...document.querySelectorAll('script[type="application/ld+json"]')].find(s=>{try{return JSON.parse(s.textContent)["@type"]==="Product";}catch(e){return false;}});if(structured){try{const data=JSON.parse(structured.textContent);data.name=p.name;data.description=p.description||p.short_description||data.description;data.image=[p.image_url].filter(Boolean);data.sku=p.sku||p.slug;if(data.offers){data.offers.price=amount(p);data.offers.priceCurrency="NPR";}structured.textContent=JSON.stringify(data);}catch(e){}}
 document.title=p.seo_title||p.name+" | Shisham Homes Kathmandu";const meta=document.querySelector('meta[name="description"]');if(meta&&p.seo_description)meta.content=p.seo_description;
}
async function init(){try{const result=await client.from("products").select("*").eq("status","published").eq("visibility","public").is("archived_at",null).order("is_featured",{ascending:false}).order("name");if(result.error)throw result.error;const products=result.data||[];if(!products.length)return;
 window.SHISHAM_LIVE_PRODUCTS=products;window.categoryCatalog=products.map(p=>Object.assign({},p,{name:p.name,price:money(amount(p)),image:p.image_url||"",link:href(p),tags:p.tags||[]}));window.productCatalog=window.categoryCatalog;
 renderHome(products);renderCategory(products);refreshCards(products);refreshProduct(products);window.dispatchEvent(new CustomEvent("shisham:catalog-updated",{detail:{products:products}}));
 }catch(error){console.warn("[Shisham catalogue] Live data unavailable; using static website content.",error);}}
 if(document.readyState==="complete")window.setTimeout(init,0);else window.addEventListener("load",init,{once:true});
})();