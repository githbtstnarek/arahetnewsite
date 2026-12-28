// Prerender: writes a static HTML page per route and language (<lang>/<path>/index.html) with the page content,
// title, description, canonical, hreflang, Open Graph and JSON-LD, plus sitemap.xml. The app then takes over in the browser.
// Run from the repo root: python3 -m http.server 8765 & node tools/prerender.js   (needs playwright)
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
const SITE='https://githbtstnarek.github.io/arahetnewsite/';const BASE=new URL(SITE).pathname;const LANGS=['ru','hy','en'];
const LOC={ru:'ru_RU',hy:'hy_AM',en:'en_US'};const HOME={ru:'Главная',hy:'Գլխավոր',en:'Home'};
const esc=s=>String(s||'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
(async()=>{const tpl=fs.readFileSync('index.html','utf8');const b=await chromium.launch();
const open=async()=>{const ctx=await b.newContext({viewport:{width:1366,height:900}});await ctx.route(/supabase\.co|clarity|yandex|googletag|facebook|sentry|coffee-map|coffeetech\.js/,r=>r.abort());return ctx.newPage()};
const pg=await open();await pg.goto('http://localhost:8765/index.html#home',{waitUntil:'networkidle'});await pg.waitForFunction(()=>window.__URL);
const routes=await pg.evaluate(()=>{const r=['home','catalog','equipment','solutions','sub','install','service','smart','pick','contacts','brands','privacy','journal','faq','about','coffeesub','coffeetest','shop','seg-office','seg-cafe','seg-hotel','seg-vend','seg-fuel','seg-inst','seg-retail'];
 document.querySelectorAll('#nav a[href^="#c-"], .ft a[href^="#c-"]').forEach(a=>r.push(a.getAttribute('href').slice(1)));
 return r});
const extra=await pg.evaluate(()=>{const out=[];location.hash='#brands';return out});
await pg.waitForTimeout(300);const brands=await pg.evaluate(()=>[...document.querySelectorAll('#app a[href^="#brand-"]')].map(a=>a.getAttribute('href').slice(1)));
const prods=await pg.evaluate(()=>{location.hash='#catalog';return 1});await pg.waitForTimeout(200);
// products: collect ids from all category pages
let pids=new Set();for(const r of ['catalog',...routes.filter(x=>x.startsWith('c-'))]){await pg.evaluate(h=>{location.hash='#'+h},r);await pg.waitForTimeout(250);(await pg.evaluate(()=>[...document.querySelectorAll('#app a[href^="#p-"]')].map(a=>a.getAttribute('href').slice(1)))).forEach(x=>pids.add(x))}
await pg.evaluate(()=>{location.hash='#journal'});await pg.waitForTimeout(300);const arts=await pg.evaluate(()=>[...document.querySelectorAll('#app a[href^="#j-"]')].map(a=>a.getAttribute('href').slice(1)));
const enc=['enc','enc-slovar',...JSON.parse(fs.readFileSync('content/encyclopedia/ru.json','utf8')).a.map(a=>'e-'+a.g)];
const all=[...new Set([...routes,...brands,...arts,...enc,...pids])];console.log('routes',all.length);
const pages={};const TPL={ru:tpl};
// header, footer and other static chrome translated for hy/en (the RU original goes to data-ru so the in-page switch back to Russian still works)
await Promise.all(['hy','en'].map(async L=>{const pg=await open();await pg.goto('http://localhost:8765/index.html',{waitUntil:'domcontentloaded'});await pg.evaluate(l=>{localStorage.setItem('arahet-lang',l)},L);await pg.goto('http://localhost:8765/index.html?l='+L+'#home',{waitUntil:'networkidle'});await pg.waitForFunction(()=>window.__URL&&window.__tr);
 TPL[L]=await pg.evaluate(src=>{const doc=new DOMParser().parseFromString(src,'text/html');const CY=/[А-Яа-яЁё]/;
  const w=doc.createTreeWalker(doc.body,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.parentElement.closest('script,style,svg,main,.serp,pre,code,[data-notr]')?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});const list=[];let n;while(n=w.nextNode())list.push(n);
  for(const t of list){const o=t.nodeValue;if(!CY.test(o))continue;const v=window.__tr(o);if(v===o)continue;const p=t.parentElement;const texts=[...p.childNodes].filter(c=>c.nodeType===3&&c.nodeValue.trim());if(texts.length!==1)continue;p.setAttribute('data-ru',o.trim());t.nodeValue=o.replace(o.trim(),v.trim())}
  doc.body.querySelectorAll('[placeholder],[aria-label],[title],[alt]').forEach(e=>{if(e.closest('main,script'))return;for(const a of ['placeholder','aria-label','title','alt']){if(!e.hasAttribute(a))continue;const o=e.getAttribute(a);if(!CY.test(o))continue;e.setAttribute('data-ru-'+a,o);e.setAttribute(a,window.__tr(o))}});
  doc.body.querySelectorAll('[data-tl]').forEach(e=>{e.textContent=e.dataset.tl.split('|')[{ru:0,hy:1,en:2}[document.documentElement.lang]]||e.textContent});
  return '<!DOCTYPE html>\n'+doc.documentElement.outerHTML+'\n'},tpl);await pg.context().close()}));// route -> {lang:{path,title,desc,html,ld}}
// each language in its own browser context (own localStorage), all three at once
await Promise.all(LANGS.map(async L=>{const pg=await open();await pg.goto('http://localhost:8765/index.html',{waitUntil:'domcontentloaded'});await pg.evaluate(l=>{localStorage.setItem('arahet-lang',l)},L);await pg.goto('http://localhost:8765/index.html?l='+L+'#home',{waitUntil:'networkidle'});await pg.waitForFunction(()=>window.__URL);
 for(const r of all){await pg.evaluate(h=>{location.hash='#'+h},r);await pg.waitForFunction(h=>window.__URL&&document.querySelector('#app').innerHTML.length>50&&!document.querySelector('#app [data-wait]')&&(location.hash==='#'+h),r);await pg.waitForTimeout(60);
  const d=await pg.evaluate(()=>{const it=null;return {dt:(document.querySelector('#app .jart')||{dataset:{}}).dataset.dt||'',url:window.__URL,title:document.title,desc:(document.querySelector('meta[name=description]')||{}).content||'',html:document.querySelector('#app').innerHTML.replace(/<p class="cme">.*?<\/p>/,''),h1:(document.querySelector('#app h1')||{}).textContent||'',crumbs:[...document.querySelectorAll('#app .crumb a')].map(a=>[a.textContent.trim(),a.getAttribute('href')]),img:(document.querySelector('#app .pp img, #app .gal img, #app .jhero')||{}).src||'',faq:[...document.querySelectorAll('#app .faqp details')].map(x=>[x.querySelector('summary').textContent.trim(),x.querySelector('p').textContent.trim()])}});
  const p=d.url.replace(/^arahet\.com\/ru\/?/,'').replace(/ .*/,'');(pages[r]=pages[r]||{})[L]={...d,path:p}}}));
await b.close();
// clean old output
for(const L of LANGS)fs.rmSync(L,{recursive:true,force:true});
const prodData=JSON.parse(fs.readFileSync('content/catalog.json','utf8')).products;const byId=Object.fromEntries(prodData.map(p=>[p.id,p]));
let sm=['<?xml version="1.0" encoding="UTF-8"?>','<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">'];
const alt=r=>LANGS.map(l=>`<link rel="alternate" hreflang="${l}" href="${SITE}${l}/${pages[r][l].path}">`).join('')+`<link rel="alternate" hreflang="x-default" href="${SITE}hy/${pages[r].hy.path}">`;
let n=0;for(const r of all)for(const L of LANGS){const d=pages[r][L];const url=SITE+L+'/'+d.path;
 const ld=[];if(r!=='home'){const items=[{n:HOME[L],u:SITE+L+'/'}];d.crumbs.slice(1).forEach(([t,h])=>{const rr=h.slice(1);if(pages[rr])items.push({n:t,u:SITE+L+'/'+pages[rr][L].path})});items.push({n:d.h1.trim(),u:url});
  ld.push({'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:items.map((x,i)=>({'@type':'ListItem',position:i+1,name:x.n,item:x.u}))})}
 if(r.startsWith('p-')){const p=byId[r.slice(2)];const o={'@context':'https://schema.org','@type':'Product',name:d.h1.trim(),description:d.desc,url};if(p){if(p.brand&&p.brand!=='Под модель')o.brand={'@type':'Brand',name:p.brand};if(p.img)o.image=SITE+p.img;o.sku=p.id;if(p.price)o.offers={'@type':'Offer',price:p.price,priceCurrency:'AMD',url,seller:{'@id':SITE+'#org'}}}ld.push(o)}
 if(r==='faq'&&d.faq.length)ld.push({'@context':'https://schema.org','@type':'FAQPage',mainEntity:d.faq.map(([q,a])=>({'@type':'Question',name:q,acceptedAnswer:{'@type':'Answer',text:a}}))});
 if(r.startsWith('j-')||r.startsWith('e-'))ld.push({'@context':'https://schema.org','@type':'Article',headline:d.h1.trim(),description:d.desc,inLanguage:L,url,image:d.img?SITE+d.img.replace(/^https?:\/\/[^/]+\//,''):undefined,datePublished:d.dt||(r.startsWith('e-')?'2026-12-22':'2026-12-15'),author:{'@id':SITE+'#org'},publisher:{'@id':SITE+'#org'}});
 let h=TPL[L].replace('<html lang="ru">',`<html lang="${L}">`).replace('<head>',`<head>\n<base href="${BASE}">\n<script>window.__ROUTE=${JSON.stringify(r)};window.__LANG0=${JSON.stringify(L)}</script>`);
 h=h.replace(/<title>[^<]*<\/title>/,`<title>${esc(d.title)}</title>`).replace(/<meta name="description" content="[^"]*">/,`<meta name="description" content="${esc(d.desc)}">`).replace(/<meta name="claude:search"[^>]*>\n?/,'');
 h=h.replace(/<link rel="canonical"[^>]*>/,`<link rel="canonical" href="${url}">`).replace(/(<link rel="alternate" hreflang="[^"]+" href="[^"]*">)+/,alt(r));
 h=h.replace(/<meta property="og:locale" content="[^"]*">/,`<meta property="og:locale" content="${LOC[L]}"><meta property="og:url" content="${url}">`).replace(/<meta property="og:title" content="[^"]*">/,`<meta property="og:title" content="${esc(d.title)}">`).replace(/<meta property="og:description" content="[^"]*">/,`<meta property="og:description" content="${esc(d.desc)}">`);
 if(r.startsWith('p-')&&fs.existsSync('img/og/'+r.slice(2)+'.jpg'))h=h.replace(/<meta property="og:image" content="[^"]*">/,`<meta property="og:image" content="${SITE}img/og/${r.slice(2)}.jpg">`);
 else if(d.img&&(r.startsWith('p-')||r.startsWith('j-')))h=h.replace(/<meta property="og:image" content="[^"]*">/,`<meta property="og:image" content="${SITE}${d.img.replace(/^https?:\/\/[^/]+\//,'').replace(/^index\.html/,'')}">`);
 if(ld.length)h=h.replace('</head>',ld.map(x=>`<script type="application/ld+json">${JSON.stringify(x)}</script>`).join('')+'\n</head>');
 h=h.replace(/<main id="app" tabindex="-1">[\s\S]*?<\/main>/,()=>`<main id="app" tabindex="-1">${d.html}</main>`);
 const f=path.join(L,d.path,'index.html');fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,h);n++;
 if(r==='home'&&L==='ru'){const root=fs.readFileSync('index.html','utf8').replace(/<main id="app" tabindex="-1">[\s\S]*?<\/main>/,()=>`<main id="app" tabindex="-1">${d.html}</main>`);fs.writeFileSync('index.html',root)}
 if(L==='ru'||true){sm.push(`<url><loc>${url}</loc>${LANGS.map(l=>`<xhtml:link rel="alternate" hreflang="${l}" href="${SITE}${l}/${pages[r][l].path}"/>`).join('')}</url>`)}}
// old addresses: the coffee blog became the journal (2026-12-23)
for(const L of LANGS)for(const [o,w] of [['kofe/blog/','journal']]){const u=SITE+L+'/'+pages[w][L].path,f=path.join(L,o,'index.html');fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,`<!DOCTYPE html><html lang="${L}"><head><meta charset="utf-8"><title>${esc(pages[w][L].title)}</title><link rel="canonical" href="${u}"><meta http-equiv="refresh" content="0;url=${u}"></head><body><a href="${u}">${esc(pages[w][L].h1)}</a></body></html>\n`)}
sm.push(`<url><loc>${SITE}</loc></url>`,'</urlset>');fs.writeFileSync('sitemap.xml',sm.join('\n')+'\n');console.log('pages',n);})();
