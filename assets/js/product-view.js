(function(){
"use strict";
const $=id=>document.getElementById(id),esc=v=>String(v==null?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])),
money=n=>"Rs. "+Number(n||0).toLocaleString("en-IN"),cfg=window.SHISHAM_SUPABASE_CONFIG||{};
function fail(message){$("dynamic-error").hidden=false;$("dynamic-error").textContent=message;$("dynamic-name").textContent="Product unavailable";}
async function init(){
 const slug=new URLSearchParams(location.search).get("slug");if(!slug)return fail("No product was specified.");
 if(!cfg.url||!cfg.anonKey||!window.supabase)return fail("The live product catalogue is not configured yet.");
 const client=window.supabase.createClient(cfg.url,cfg.anonKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const res=await client.from("products").select("*").eq("slug",slug).eq("status","published").eq("visibility","public").is("archived_at",null).single();
 if(res.error||!res.data)return fail("This product is not available. Please return to the catalogue or contact Shisham Homes.");
 const p=res.data,displayPrice=p.sale_price_npr||p.price_npr,description=p.seo_description||p.short_description||p.description||"";
 document.title=p.seo_title||p.name+" | Shisham Homes Kathmandu";const meta=document.querySelector('meta[name="description"]');if(meta)meta.content=description;
 $("dynamic-name").textContent=p.name;$("dynamic-category").textContent=p.category||"";$("dynamic-price").textContent=money(displayPrice);$("dynamic-short").textContent=p.short_description||"";
 $("dynamic-image").src=p.image_url||"";$("dynamic-image").alt=p.image_alt||p.name;$("dynamic-description").textContent=p.description||p.short_description||"";
 $("dynamic-features").innerHTML=(p.features||[]).map(x=>"<li>"+esc(x)+"</li>").join("");
 (Array.isArray(p.specifications)?p.specifications:[]).forEach(x=>$("dynamic-specs").insertAdjacentHTML("beforeend",'<div class="product-spec-item"><span class="product-spec-label">'+esc(x.label)+'</span><span class="product-spec-value">'+esc(x.value)+'</span></div>'));
 [["SKU",p.sku],["Warranty",p.warranty],["Delivery",p.delivery],["Availability",p.availability==="in_stock"?"In stock":p.availability==="out_of_stock"?"Out of stock":p.availability]].filter(x=>x[1]).forEach(x=>$("dynamic-specs").insertAdjacentHTML("beforeend",'<div class="product-spec-item"><span class="product-spec-label">'+esc(x[0])+'</span><span class="product-spec-value">'+esc(x[1])+'</span></div>'));
 $("dynamic-checkout").addEventListener("click",()=>{const item={id:p.slug,name:p.name,price:money(displayPrice),category:p.category||"Home Appliance",description:p.short_description||p.description||"",sku:p.sku||"N/A",warranty:p.warranty||"1 year",delivery:p.delivery||"2-4 business days",images:[p.image_url].filter(Boolean)};localStorage.setItem("shishamHomesDirectCheckoutItem",JSON.stringify(item));location.href="./checkout.html";});
 const related=await client.from("products").select("id,name,slug,category,price_npr,sale_price_npr,image_url").eq("status","published").eq("visibility","public").is("archived_at",null).eq("category",p.category).neq("id",p.id).limit(4);
 if(related.data)$("dynamic-related").innerHTML=related.data.map(x=>'<article class="showcase"><div class="showcase-banner"><a href="./product-view.html?slug='+encodeURIComponent(x.slug)+'"><img class="product-img default" src="'+esc(x.image_url||"")+'" alt="'+esc(x.name)+'" width="300" loading="lazy"></a></div><div class="showcase-content"><p class="showcase-category">'+esc(x.category)+'</p><h3><a class="showcase-title" href="./product-view.html?slug='+encodeURIComponent(x.slug)+'">'+esc(x.name)+'</a></h3><p class="price">'+money(x.sale_price_npr||x.price_npr)+'</p></div></article>').join("");
 const ld={"@context":"https://schema.org","@type":"Product","name":p.name,"image":[p.image_url].filter(Boolean),"description":description,"sku":p.sku||p.slug,"offers":{"@type":"Offer","priceCurrency":"NPR","price":displayPrice,"availability":p.availability==="out_of_stock"?"https://schema.org/OutOfStock":"https://schema.org/InStock","url":location.href}};
 const script=document.createElement("script");script.type="application/ld+json";script.textContent=JSON.stringify(ld);document.head.appendChild(script);
}
document.addEventListener("DOMContentLoaded",()=>init().catch(e=>fail(e.message)));
})();