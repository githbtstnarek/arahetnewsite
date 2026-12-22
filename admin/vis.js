'use strict';
/* Визуальный редактор: копия сайта с подписанными блоками.
   Слева — страницы и блоки по порядку, в центре — сайт, справа — правка того, что выбрано.
   Работает поверх редактора /admin/: те же черновик (W), «Опубликовать», загрузка фото. */

const VX_PAGES=[['','Главная'],['#catalog','Кофе'],['#coffeeblog','Блог о кофе'],['#equipment','Оборудование'],['#solutions','Решения для бизнеса'],['#sub','Подписка'],['#install','Установка'],['#service','Сервис'],['#smart','Smart Coffee'],['#pick','Подбор кофемашины'],['#brands','Бренды'],['#contacts','Контакты и шоурум'],['#about','О компании'],['#faq','Вопросы'],['#journal','Журнал']];
const VX_NAMES={dhero:'Первый экран',doffer:'Полоса с предложением',ddark:'Тёмный блок'};
let VX={tags:true,sel:null,blocks:[],route:''};

function vVis(m){
 const isPhone=DEV==='phone';
 m.innerHTML=`<div class="vx">
 <aside class="vxl" aria-label="Страницы и блоки"><div class="vxh">Страница</div><div class="vxpages">${VX_PAGES.map(([h,n])=>`<button class="vxp" data-vp="${h}">${n}</button>`).join('')}</div>
  <div class="vxh" style="margin-top:14px">Блоки на этой странице</div><ol class="vxblocks" id="vxb"><li class="mu sm">Загружаю…</li></ol></aside>
 <div class="vxc"><div class="pvbar"><div class="seg" role="group" aria-label="Режим"><button data-m="1" aria-pressed="${EDIT}">✎ Правка</button><button data-m="0" aria-pressed="${!EDIT}">Просмотр</button></div>
  <div class="seg dev" role="group" aria-label="Экран"><button data-d="desk" aria-pressed="${!isPhone}">Компьютер</button><button data-d="phone" aria-pressed="${isPhone}">Телефон</button></div>
  <label class="vxchk"><input type="checkbox" id="vxt" ${VX.tags?'checked':''}> Подписи блоков</label></div>
  <div class="pvwrap ${isPhone?'phone':''}" id="pvw"><iframe id="pvf" title="Сайт"></iframe><div class="loading" id="pvl">Загружаю сайт…</div></div></div>
 <aside class="vxr" id="vxr" aria-label="Правка"></aside></div>`;
 $$('[data-m]',m).forEach(b=>b.onclick=()=>{EDIT=b.dataset.m==='1';$$('[data-m]',m).forEach(x=>x.setAttribute('aria-pressed',x===b));vxApplyMode();toast(EDIT?'Правка: нажмите на текст, фото или блок':'Просмотр: сайт работает как у посетителя')});
 $$('[data-d]',m).forEach(b=>b.onclick=()=>{DEV=b.dataset.d;$$('[data-d]',m).forEach(x=>x.setAttribute('aria-pressed',x===b));$('#pvw').classList.toggle('phone',DEV==='phone');vxFit()});
 $('#vxt').onchange=e=>{VX.tags=e.target.checked;vxApplyMode()};
 $$('[data-vp]',m).forEach(b=>b.onclick=()=>{VX.sel=null;vxGoto(b.dataset.vp)});
 vxInspector();
 const f=$('#pvf');f.onload=()=>{$('#pvl').hidden=true;hookPreview(f)};window.__ARAHET_DRAFT=draftForPreview();f.src=SITE+'index.html'+(PVHASH||'');
 if(window.ResizeObserver){VX.ro&&VX.ro.disconnect();VX.ro=new ResizeObserver(vxFit);VX.ro.observe($('#pvw'))}vxFit()}
// На «Компьютере» сайт рисуется шириной 1280 px и уменьшается, чтобы было видно как у посетителя.
function vxFit(){if(VIEW!=='vis'){VX.ro&&VX.ro.disconnect();return}const w=$('#pvw'),f=$('#pvf');if(!w||!f)return;const W0=1280,cw=w.clientWidth,ch=w.clientHeight;
 if(DEV==='phone'||cw>=W0||window.matchMedia('(max-width:900px)').matches){f.style.cssText='';vxSetS(1);return}
 const k=cw/W0;vxSetS(Math.min(2,1/k));f.style.cssText=`width:${W0}px;height:${ch/k}px;transform:scale(${k});transform-origin:0 0;position:absolute;left:0;top:0;transition:none`}

function vxDoc(){const f=$('#pvf');try{return f&&f.contentDocument}catch(e){return null}}
function vxGoto(h){const f=$('#pvf');if(!f)return;try{f.contentWindow.location.hash=h||'#home';f.contentWindow.scrollTo(0,0)}catch(e){}setTimeout(vxScan,450)}
function vxApplyMode(){const d=vxDoc();if(!d)return;d.documentElement.classList.toggle('ed-on',EDIT);d.documentElement.classList.toggle('vx-tags',VX.tags&&EDIT);vxPlaceTags()}

// Блоки страницы: шапка, разделы main, подвал.
function vxBlocks(d){const L=[];const hd=d.querySelector('header.hd');if(hd)L.push({el:hd,name:'Шапка и меню'});
 (d.querySelectorAll('main#app > section')||[]).forEach(s=>{if(s.offsetHeight<30)return;const k=Object.keys(VX_NAMES).find(c=>s.classList.contains(c));const h=s.querySelector('h1,h2');L.push({el:s,name:k&&!h?VX_NAMES[k]:((h&&nrm(h.textContent).slice(0,48))||(k?VX_NAMES[k]:'Блок'))})});
 const ft=d.querySelector('footer');if(ft)L.push({el:ft,name:'Подвал'});return L}

function vxScan(){const d=vxDoc();if(!d)return;const w=d.defaultView;
 VX.route=(w.location.hash||'').replace(/^#home$/,'');VX.blocks=vxBlocks(d);
 $$('.vxp').forEach(b=>b.setAttribute('aria-current',b.dataset.vp===VX.route?'page':'false'));
 const known=VX_PAGES.some(p=>p[0]===VX.route);
 $('#vxb').innerHTML=(known?'':`<li class="mu sm" style="list-style:none;margin:0 0 6px -18px">Открыта страница ${esc(VX.route)}</li>`)+VX.blocks.map((b,i)=>`<li><button class="vxbk${VX.sel&&VX.sel.block===i?' on':''}" data-vb="${i}">${esc(b.name)}</button></li>`).join('');
 $$('[data-vb]').forEach(b=>b.onclick=()=>{const i=+b.dataset.vb;VX.blocks[i].el.scrollIntoView({behavior:'smooth',block:'start'});vxSelect({kind:'block',block:i})});
 d.querySelectorAll('.vx-tag').forEach(t=>t.remove());
 VX.blocks.forEach((b,i)=>{const t=d.createElement('div');t.className='vx-tag';t.textContent=(i+1)+' · '+b.name;t.dataset.vxb=i;b.el.classList.add('vx-blk');b.el.appendChild(t)});
 vxSetS(VX.s||1);vxApplyMode();vxMark()}
function vxPlaceTags(){}
function vxSetS(v){VX.s=v;const d=vxDoc();if(d&&d.documentElement)d.documentElement.style.setProperty('--vxs',v)}

// Подсветка выбранного блока и элемента.
function vxMark(){const d=vxDoc();if(!d)return;d.querySelectorAll('.vx-sel,.vx-selb').forEach(e=>e.classList.remove('vx-sel','vx-selb'));
 $$('.vxbk').forEach(b=>b.classList.toggle('on',!!VX.sel&&+b.dataset.vb===VX.sel.block));
 if(!VX.sel)return;const b=VX.blocks[VX.sel.block];if(b)b.el.classList.add('vx-selb');if(VX.sel.el&&VX.sel.el.isConnected)VX.sel.el.classList.add('vx-sel')}

function vxHook(f){const d=f.contentDocument,w=f.contentWindow;if(!d)return;
 const st=d.createElement('style');st.textContent=`
 .vx-blk{position:relative}
 .ed-on .vx-hov{outline:2px dashed #F4A261!important;outline-offset:2px;cursor:pointer!important}
 .vx-tags .vx-blk{box-shadow:inset 0 0 0 1px rgba(244,162,97,.55)}
 .vx-tag{display:none;position:absolute;left:10px;top:10px;z-index:60;background:#26221F;color:#fff;font:600 calc(12px * var(--vxs,1))/1.2 Inter,system-ui,sans-serif;padding:calc(5px * var(--vxs,1)) calc(10px * var(--vxs,1));border-radius:999px;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.2);pointer-events:auto;letter-spacing:0}
 .vx-tags .vx-tag{display:block}
 header.hd .vx-tag{top:auto;bottom:-14px;left:auto;right:10px}
 .vx-selb{box-shadow:inset 0 0 0 3px #F4A261!important}
 .vx-sel{outline:3px solid #F4A261!important;outline-offset:3px;border-radius:4px}
 .ed-on .ckb,.ed-on .fabw{display:none!important}`;d.head.appendChild(st);
 try{w.localStorage.setItem('ck','min')}catch(e){}
 let tix=null,last=null;
 const prodOf=el=>{const c=el.closest('article.pc,.pkc');if(c){const a=c.querySelector('a[href^="#p-"]');if(a)return a.getAttribute('href').slice(3)}const h=w.location.hash||'';return h.startsWith('#p-')&&el.closest('main')&&el.closest('.pimg,.pgal,figure,.pd,.prod')?h.slice(3):null};
 const banOf=el=>{const a=el.closest('a.ofr');if(!a)return null;const h=nrm((a.querySelector('h3')||{}).textContent);const i=W.catalog.banners.findIndex(b=>nrm(b.title)===h||nrm(trAny(b.title))===h);return i>=0?i:null};
 const puOf=el=>{const a=el.closest('a.pu');if(!a)return null;const h=nrm((a.querySelector('h3')||{}).textContent);const i=W.catalog.purposes.findIndex(b=>nrm(b.name)===h||nrm(trAny(b.name))===h);return i>=0?i:null};
 const textOf=(el,x,y)=>{tix=tix||textIndex();let n=null;const r=d.caretRangeFromPoint?d.caretRangeFromPoint(x,y):null;if(r&&r.startContainer.nodeType===3)n=r.startContainer;
  const c=[];if(n)c.push([n.nodeValue,n.parentElement]);for(let e=el,i=0;e&&i<3;e=e.parentElement,i++)c.push([e.textContent,e]);
  for(const [t,e] of c){const k=nrm(t);if(k&&tix.has(k))return {orig:tix.get(k),el:e}}return null};
 const blockOf=el=>VX.blocks.findIndex(b=>b.el===el||b.el.contains(el));
 const target=el=>el.closest('.vx-tag,a.ofr,article.pc,.pkc,a.pu,img')||el;
 w.addEventListener('mouseover',e=>{if(!EDIT)return;const t=target(e.target);if(last&&last!==t)last.classList.remove('vx-hov');if(t&&t!==d.body&&t!==d.documentElement&&!t.classList.contains('vx-tag')){t.classList.add('vx-hov');last=t}},true);
 // На window в фазе перехвата: сайт сам ловит клики по товарам на document и останавливает их.
 w.addEventListener('click',e=>{if(!EDIT)return;const el=e.target;if(!el||!el.closest)return;
  const tg=el.closest('.vx-tag');if(tg){e.preventDefault();e.stopImmediatePropagation();vxSelect({kind:'block',block:+tg.dataset.vxb});return}
  if(el.closest('.lang,[data-lang]'))return;
  e.preventDefault();e.stopImmediatePropagation();const bi=blockOf(el);
  let i=banOf(el);if(i!=null)return vxSelect({kind:'ban',i,block:bi,el:el.closest('a.ofr')});
  i=puOf(el);if(i!=null)return vxSelect({kind:'pu',i,block:bi,el:el.closest('a.pu')});
  const pid=prodOf(el);if(pid&&W.catalog.products.some(p=>p.id===pid))return vxSelect({kind:'prod',id:pid,block:bi,el:el.closest('article.pc,.pkc')||el});
  const t=textOf(el,e.clientX,e.clientY);if(t)return vxSelect({kind:'text',orig:t.orig,block:bi,el:t.el});
  if(el.closest('a[href^="tel:"],a[href^="mailto:"],.ft address,address'))return vxSelect({kind:'con',block:bi,el});
  vxSelect({kind:bi>=0?'block':'none',block:bi,el,miss:true})},true);
 w.addEventListener('hashchange',()=>{VX.sel=null;setTimeout(vxScan,400);vxInspector()});
 setTimeout(()=>{vxScan();if(VX.sel&&VX.sel.block!=null){const b=VX.blocks[VX.sel.block];if(b&&VX.sel.el&&!VX.sel.el.isConnected)VX.sel.el=null;vxMark()}vxInspector()},300)}

function vxSelect(s){VX.sel=s;vxMark();vxInspector();if(window.matchMedia('(max-width:900px)').matches)$('#vxr').classList.add('open')}

// Тексты внутри блока (чтобы показать, что в нём можно поменять).
function vxBlockTexts(b){if(!b)return[];const tix=textIndex(),seen=new Set(),out=[];const d=vxDoc();const tw=d.createTreeWalker(b.el,NodeFilter.SHOW_TEXT);let n;
 while((n=tw.nextNode())){if(n.parentElement.closest('.vx-tag'))continue;const k=nrm(n.nodeValue);let o=k&&tix.get(k);if(!o&&n.parentElement){const k2=nrm(n.parentElement.textContent);o=k2&&tix.get(k2)}if(o&&!seen.has(o)){seen.add(o);out.push(o)}}return out}

function vxCrumb(){const pg=(VX_PAGES.find(p=>p[0]===VX.route)||[0,VX.route||'Страница'])[1];const b=VX.sel&&VX.blocks[VX.sel.block];return `<div class="vxcr">${esc(pg)}${b?' › '+esc((VX.sel.block+1)+'. '+b.name):''}</div>`}

function vxInspector(){const r=$('#vxr');if(!r)return;const s=VX.sel;const close='<button class="btn ic vxx" id="vxx" aria-label="Закрыть">✕</button>';
 if(!s||s.kind==='none'){r.innerHTML=`${close}<h3>Как менять сайт</h3><ol class="vxhow"><li>Выберите страницу слева. Блоки страницы подписаны прямо на сайте: <b>1 · Шапка</b>, <b>2 · Первый экран</b> и так далее.</li><li>Нажмите на текст, фото, баннер или товар. Здесь появятся поля, чтобы его изменить.</li><li>Изменения сразу видны на копии сайта. Когда всё готово, нажмите <b>«Опубликовать»</b> вверху.</li></ol>${s&&s.miss?'<p class="hint">Этот элемент меняется через Claude: напишите в чат, что поменять.</p>':''}`;vxBind(r);return}
 const b=VX.blocks[s.block];
 if(s.kind==='block'){const T=vxBlockTexts(b);const prods=b?[...new Set([...b.el.querySelectorAll('article.pc a[href^="#p-"],.pkc a[href^="#p-"]')].map(a=>a.getAttribute('href').slice(3)))]:[];
  const hasBan=b&&b.el.querySelector('a.ofr'),hasPu=b&&b.el.querySelector('a.pu'),hasCl=b&&/доверяют/i.test(b.name);
  r.innerHTML=`${close}${vxCrumb()}<h3>${esc(b?b.name:'Блок')}</h3><p class="hint">Вот что есть в этом блоке. Нажмите на пункт или прямо на сайт.</p>
  ${hasBan?`<div class="vxsec"><b>Баннеры (${W.catalog.banners.length})</b>${W.catalog.banners.map((x,i)=>`<button class="vxit" data-sb="${i}">${esc(trAny(x.title))}</button>`).join('')}</div>`:''}
  ${hasPu?`<div class="vxsec"><b>Карточки «Где ставим» (${W.catalog.purposes.length})</b>${W.catalog.purposes.map((x,i)=>`<button class="vxit" data-su="${i}">${esc(trAny(x.name))}</button>`).join('')}</div>`:''}
  ${hasCl?`<div class="vxsec"><b>Клиенты</b><button class="vxit" data-scl>Изменить список компаний</button></div>`:''}
  ${prods.length?`<div class="vxsec"><b>Товары (${prods.length})</b>${prods.slice(0,40).map(id=>{const p=W.catalog.products.find(x=>x.id===id);return p?`<button class="vxit" data-sp="${esc(id)}">${esc(p.name)}<span>${esc(fmt(p.price))}</span></button>`:''}).join('')}</div>`:''}
  ${T.length?`<div class="vxsec"><b>Тексты (${T.length})</b>${T.slice(0,60).map(o=>`<button class="vxit" data-st="${esc(o)}">${esc(String(getText(o).ru||o).slice(0,90))}</button>`).join('')}</div>`:''}
  ${(b&&(b.name==='Подвал'||b.name.startsWith('Шапка')||/Контакты/.test(b.name)))?`<div class="vxsec"><b>Контакты</b><button class="vxit" data-scon>Телефон, почта, адрес, соцсети</button></div>`:''}
  ${!T.length&&!prods.length&&!hasBan&&!hasPu?'<p class="hint">Здесь нет полей для правки. Если нужно что-то поменять в этом блоке, напишите в чат Claude.</p>':''}`;vxBind(r);return}
 if(s.kind==='text'){const t=getText(s.orig);const long=String(t.ru||s.orig).length>90;
  r.innerHTML=`${close}${vxCrumb()}<h3>Текст</h3><p class="hint">Если этот текст стоит на сайте в нескольких местах, он поменяется везде.</p>${[['ru','Русский'],['hy','Հայերեն'],['en','English']].map(([l,n])=>`<label class="l"><b>${n}</b></label><textarea class="f" data-l="${l}" rows="${long?5:2}">${esc(t[l]||(l==='ru'?s.orig:''))}</textarea>`).join('')}
  <div class="row" style="margin-top:12px"><button class="btn pri" id="vxok">Применить</button><button class="btn" data-back>К блоку</button></div>`;
  vxBind(r);vxTrBind(r);$('#vxok').onclick=()=>{$$('[data-l]',r).forEach(i=>{if((getText(s.orig)[i.dataset.l]||(i.dataset.l==='ru'?s.orig:''))!==i.value)setText(s.orig,i.dataset.l,i.value)});touch(true);toast('Текст изменён. Нажмите «Опубликовать», когда закончите')};return}
 if(s.kind==='ban'||s.kind==='pu'){const ban=s.kind==='ban',x=ban?W.catalog.banners[s.i]:W.catalog.purposes[s.i];if(!x){VX.sel=null;return vxInspector()}
  r.innerHTML=`${close}${vxCrumb()}<h3>${ban?'Баннер':'Карточка «Где ставим»'} ${s.i+1}</h3>
  <div class="vxph" id="vxph">${x.img?`<img src="${esc(imgUrl(x.img))}" alt="">`:'<span class="mu sm">Нет фото</span>'}<span class="chg">Заменить фото</span></div><input type="file" id="vxpf" accept="image/*" hidden>
  ${ban?`<label class="l"><b>Заголовок</b></label><input class="f" data-k="title" value="${esc(x.title||'')}"><label class="l"><b>Текст</b></label><textarea class="f" data-k="text" rows="3">${esc(x.text||'')}</textarea><label class="l"><b>Надпись на кнопке</b></label><input class="f" data-k="cta" value="${esc(x.cta||'')}"><label class="l"><b>Куда ведёт</b></label><select class="f" data-k="link">${linkOpts(x.link)}</select>`
   :`<label class="l"><b>Название</b></label><input class="f" data-k="name" value="${esc(x.name||'')}"><label class="l"><b>Текст</b></label><textarea class="f" data-k="text" rows="3">${esc(x.text||'')}</textarea>`}
  <p class="hint">Армянский и английский перевод этих надписей меняются во вкладке «Тексты».</p>
  <div class="row" style="margin-top:12px"><button class="btn pri" id="vxok">Применить</button><button class="btn" data-back>К блоку</button>${ban?'<button class="btn" id="vxall">Все баннеры</button>':''}</div>`;
  vxBind(r);$('#vxok').onclick=()=>{$$('[data-k]',r).forEach(i=>{x[i.dataset.k]=i.value.trim()||(i.dataset.k==='link'?undefined:'')});touch(true);toast('Готово. Нажмите «Опубликовать», когда закончите')};
  if($('#vxall'))$('#vxall').onclick=()=>go('ban');
  $('#vxph').onclick=()=>$('#vxpf').click();$('#vxpf').onchange=async e=>{const fl=e.target.files[0];if(!fl)return;toast('Загружаю фото…',6000);try{x.img=await uploadImage(fl,1600);touch(true);vxInspector();toast('Фото заменено')}catch(er){toast('Не удалось загрузить фото: '+er.message,5000)}};return}
 if(s.kind==='prod'){const p=W.catalog.products.find(x=>x.id===s.id);if(!p){VX.sel=null;return vxInspector()}
  r.innerHTML=`${close}${vxCrumb()}<h3>Товар</h3><div class="vxph" id="vxph">${p.img?`<img src="${esc(imgUrl(p.img))}" alt="">`:'<span class="mu sm">Нет фото</span>'}<span class="chg">Заменить фото</span></div><input type="file" id="vxpf" accept="image/*" hidden>
  <label class="l"><b>Название</b></label><input class="f" data-k="name" value="${esc(p.name)}">
  <div class="g2"><div><label class="l"><b>Цена, ֏</b></label><input class="f" data-k="price" inputmode="numeric" placeholder="по запросу" value="${p.price==null?'':esc(p.price)}"></div><div><label class="l"><b>За</b></label><input class="f" data-k="unit" value="${esc(p.unit||'шт')}"></div></div>
  <p class="hint">На сайте цена показывается как «от …». Пустое поле — «Цена по запросу».</p>
  <div class="row" style="margin-top:12px"><button class="btn pri" id="vxok">Применить</button><button class="btn" id="vxfull">Все поля товара</button><button class="btn" data-back>К блоку</button></div>`;
  vxBind(r);$('#vxok').onclick=()=>{$$('[data-k]',r).forEach(i=>{const k=i.dataset.k,v=i.value.trim();if(k==='price'){const n=v.replace(/\D/g,'');p.price=n?Number(n):null}else p[k]=v||(k==='unit'?'шт':p[k])});touch(true);toast('Готово. Нажмите «Опубликовать», когда закончите')};
  $('#vxfull').onclick=()=>openProduct(p.id);
  $('#vxph').onclick=()=>$('#vxpf').click();$('#vxpf').onchange=async e=>{const fl=e.target.files[0];if(!fl)return;toast('Загружаю фото…',6000);try{p.img=await uploadImage(fl,1600);touch(true);vxInspector();toast('Фото заменено')}catch(er){toast('Не удалось загрузить фото: '+er.message,5000)}};return}
 if(s.kind==='con'){const C=W.settings.contacts;const F=[['phone','Телефон'],['email','Почта для клиентов'],['address','Адрес (по-русски)'],['instagram','Instagram — ссылка'],['facebook','Facebook — ссылка']];
  r.innerHTML=`${close}${vxCrumb()}<h3>Контакты</h3><p class="hint">Меняются сразу во всех местах сайта: шапка, подвал, кнопки связи.</p>${F.map(([k,n])=>`<label class="l"><b>${n}</b></label><input class="f" data-k="${k}" value="${esc(C[k]||'')}">`).join('')}
  <div class="row" style="margin-top:12px"><button class="btn pri" id="vxok">Применить</button><button class="btn" data-back>К блоку</button></div>`;
  vxBind(r);$('#vxok').onclick=()=>{$$('[data-k]',r).forEach(i=>{C[i.dataset.k]=i.value.trim()});touch(true);toast('Контакты изменены. Нажмите «Опубликовать», когда закончите')};return}
}
function vxBind(r){const x=$('#vxx',r);if(x)x.onclick=()=>{r.classList.remove('open');VX.sel=null;vxMark();vxInspector()};
 $$('[data-back]',r).forEach(b=>b.onclick=()=>vxSelect({kind:'block',block:VX.sel.block}));
 const blk=()=>VX.sel?VX.sel.block:-1;
 $$('[data-st]',r).forEach(b=>b.onclick=()=>vxSelect({kind:'text',orig:b.dataset.st,block:blk()}));
 $$('[data-sb]',r).forEach(b=>b.onclick=()=>vxSelect({kind:'ban',i:+b.dataset.sb,block:blk()}));
 $$('[data-su]',r).forEach(b=>b.onclick=()=>vxSelect({kind:'pu',i:+b.dataset.su,block:blk()}));
 $$('[data-sp]',r).forEach(b=>b.onclick=()=>vxSelect({kind:'prod',id:b.dataset.sp,block:blk()}));
 $$('[data-scon]',r).forEach(b=>b.onclick=()=>vxSelect({kind:'con',block:blk()}));
 $$('[data-scl]',r).forEach(b=>b.onclick=()=>{go('ban');setTimeout(()=>{const c=$('.clients');if(c)c.scrollIntoView({block:'center'})},80)})}

/* Варианты перевода: поменяли текст на одном языке — сразу предлагаем два других.
   Перевод машинный (функция crm-translate), поэтому только предложение: «Подставить» по кнопке. */
async function vxTranslate(text,from,to){await fresh();const r=await fetch(SB+'/functions/v1/crm-translate',{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+S.t,'Content-Type':'application/json'},body:JSON.stringify({text,from,to})});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||('Ошибка '+r.status));return j.tr||{}}
function vxTrBind(root){const F=[...root.querySelectorAll('textarea[data-l]')];if(F.length<2)return;const orig={};F.forEach(f=>orig[f.dataset.l]=f.value);
 const N={ru:'русского',hy:'армянского',en:'английского'};let tm=null,seq=0,lastL=null;
 const box=f=>{let b=f.nextElementSibling;if(!b||!b.classList.contains('vxsug')){b=document.createElement('div');b.className='vxsug';f.after(b)}return b};
 const clear=()=>F.forEach(f=>{const b=f.nextElementSibling;if(b&&b.classList.contains('vxsug'))b.remove()});
 const run=async L=>{const src=F.find(f=>f.dataset.l===L);const text=src.value.trim();if(!text)return;const others=F.filter(f=>f!==src);const my=++seq;
  others.forEach(f=>{box(f).innerHTML='<span class="mu">Готовлю перевод…</span>'});const sb=src.nextElementSibling;if(sb&&sb.classList.contains('vxsug'))sb.remove();
  try{const tr=await vxTranslate(text,L,others.map(f=>f.dataset.l));if(my!==seq)return;
   others.forEach(f=>{const v=tr[f.dataset.l];const b=box(f);if(!v){b.innerHTML='<span class="mu">Перевод не получился</span>';return}
    if(v.trim()===f.value.trim()){b.innerHTML='<span class="mu">Перевод совпадает с текущим ✓</span>';return}
    b.innerHTML='<div class="vxsv"><small>Вариант перевода с '+N[L]+':</small><p></p></div><button type="button" class="btn">Подставить</button>';b.querySelector('p').textContent=v;
    b.querySelector('button').onclick=()=>{f.value=v;b.innerHTML='<span class="mu">Подставлено. Проверьте и при желании поправьте.</span>'}})}
  catch(e){if(my===seq)others.forEach(f=>{box(f).innerHTML='<span class="mu">Не удалось получить перевод: '+esc(e.message)+'</span>'})}};
 F.forEach(f=>f.addEventListener('input',()=>{lastL=f.dataset.l;clearTimeout(tm);if(f.value.trim()===orig[f.dataset.l].trim()){clear();return}tm=setTimeout(()=>run(f.dataset.l),1200)}));
 const row=root.querySelector('.row');if(row){const b=document.createElement('button');b.type='button';b.className='btn';b.textContent='Предложить перевод';b.title='Перевести с языка, который вы меняли (или с русского) на два других';b.onclick=()=>{clearTimeout(tm);run(lastL||'ru')};row.appendChild(b)}}
// Окно «Изменить текст» (вкладки «Сайт» и «Тексты») тоже получает варианты перевода.
{const _et=editText;editText=function(o){_et(o);const all=document.querySelectorAll('.md .mdb');const m=all[all.length-1];if(m)vxTrBind(m)}}
{const st=document.createElement('style');st.textContent='.vxsug{margin:6px 0 2px;font-size:13px;display:flex;gap:8px;align-items:flex-start;background:var(--fill);border-radius:10px;padding:8px 10px}.vxsug .vxsv{flex:1;min-width:0}.vxsug small{color:var(--mu);display:block}.vxsug p{margin:2px 0 0;white-space:pre-wrap}.vxsug .btn{flex:none;padding:6px 12px;font-size:13px}';document.head.appendChild(st)}
