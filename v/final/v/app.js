/* Arahet — общий движок шести версий сайта. Версия задаёт window.V (оформление первого экрана и эффект фото). */
(function(){
const V=window.V||{id:'1',hero:'center',story:'swap'};
const D=window.AR_DATA, HD=new Set(window.AR_HD||[]);
const TEL='+374 94 26 41 65', TELH='tel:+37494264165', MAIL='sales@arahet.com', WA='37494264165';
const VERS=[['Текущий','../index.html'],['1 · Белая витрина','v1.html'],['3 · Эспрессо','v3.html'],['4 · Сетка','v4.html'],['11 · Монохром','v11.html'],['12 · Чёрная витрина','v12.html'],['20 · Ночной офис','v20.html'],['New Concept (EN)','concept.html'],['New Build (EN)','newbuild.html']];
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const img=p=>{if(!p)return '';const n=p.replace(/^img\//,'').replace(/\.webp$/,'');return HD.has(n)?'../img/hd/'+n+'.webp':'../'+p};
const IMG=n=>img('img/'+n+'.webp');
const $=s=>document.querySelector(s);

/* направления */
const DIRS=[
 {k:'subscription',t:'Кофе по подписке',d:'Кофемашина, установка и сервис за одну оплату в месяц, кофе по графику. Ничего покупать не нужно.',go:'Рассчитать подписку',ph:IMG('ban-b1')},
 {k:'coffee',t:'Кофе',d:'Собственный кофе Arahet, итальянские Pellini, Kimbo, Caffè Milano и ливанский Najjar. Доставка по Еревану на следующий рабочий день.',go:'Выбрать кофе',ph:IMG('ban-b0')},
 {k:'machines',t:'Кофемашины',d:'Saeco, Gaggia, WMF, Rhea, Necta и другие. Подберём под число людей, привезём, настроим и обучим сотрудников.',go:'Подобрать кофемашину',ph:IMG('pur-office')},
 {k:'vending',t:'Вендинг',d:'Кофейные и снековые автоматы. Можем поставить свой автомат у вас: установим, наполним и будем обслуживать.',go:'Узнать про вендинг',ph:IMG('ban-b2')},
 {k:'service',t:'Сервис',d:'Чистка, профилактика и ремонт кофемашин и автоматов, которые поставили мы. Мастер приезжает к вам.',go:'Вызвать мастера',ph:IMG('pur-cafe')}];
const PLANS=[{l:'до 20 человек',n:'Старт',p:25000,m:'m-royal',mt:'Компактный суперавтомат',md:'Эспрессо и капучино одной кнопкой, мало места, простой уход.'},
 {l:'20–50 человек',n:'Бизнес',p:45000,m:'m-magic',mt:'Офисный суперавтомат',md:'Сам мелет зёрна и готовит молочные напитки. Хватает на этаж.'},
 {l:'50+ человек',n:'Корпоратив',p:80000,m:'w-1300s',mt:'Профессиональная машина',md:'Для большого потока людей: быстрая, с сенсорным меню напитков.'}];
const FAQ=[['Сколько стоит кофемашина для офиса?','Её можно купить или взять по подписке: машина и сервис за одну ежемесячную оплату. Кофе заказывается отдельно. Точную цену менеджер рассчитает под число сотрудников.'],
 ['Можно поставить кофемашину или автомат у нас?','Да. Оставьте заявку: мы бесплатно осмотрим место и предложим формат и условия.'],
 ['Нужно ли разбираться в кофе и технике?','Нет. Скажите, сколько у вас людей и где будет кофе, — машину и кофе подберём мы, а персоналу покажем, как пользоваться.'],
 ['Вы ремонтируете машины других брендов?','Нет. Мы обслуживаем только машины, которые поставили сами: так мы отвечаем за результат.'],
 ['Доставляете кофе по Армении?','По Еревану доставляем на следующий рабочий день, в регионы — по договорённости.']];
const CLIENTS=['VMware','Yandex','P&G','Bana','Shell','Freedom24','VOLO'];
const CATN={machines:'Кофемашины',super:'Суперавтоматы',coffee:'Кофе',vending:'Вендинг'};
const st={plan:1,tab:'all'};

/* общие блоки */
const vbar=()=>`<div class="vbar"><div class="w"><span>Версии сайта:</span><a href="../../../variants/" style="border-color:#F59A4E;color:#F59A4E">← Голосование</a>${VERS.map(([t,u])=>`<a href="${u}" class="${u==='v'+V.id+'.html'?'on':''}">${t}</a>`).join('')}</div></div>`;
const header=()=>`<header class="hd"><div class="w"><a class="logo" href="#/">ARAHET</a>
 <nav class="nav" id="nav" aria-label="Разделы">${[['subscription','Кофе по подписке'],['machines','Кофемашины'],['vending','Вендинг'],['coffee','Кофе'],['service','Сервис'],['about','О нас']].map(([k,t])=>`<a href="#/${k}" data-k="${k}">${t}</a>`).join('')}</nav>
 <a class="tel" href="${TELH}">${TEL}</a><a class="btn bp" href="#/contact">Связаться</a>
 <button class="burger" id="burger" aria-label="Меню" aria-expanded="false"><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button></div></header>`;
const footer=()=>`<footer class="ft"><div class="w"><div class="cols">
 <div><b>ARAHET</b><p class="mu">Кофе, кофемашины, вендинг и сервис для бизнеса в Армении с 2003 года. Официальный партнёр Evoca Group.</p></div>
 <div><b>Разделы</b><a href="#/subscription">Кофе по подписке</a><a href="#/machines">Кофемашины</a><a href="#/vending">Вендинг</a><a href="#/coffee">Кофе</a><a href="#/service">Сервис</a></div>
 <div><b>Компания</b><a href="#/about">О нас</a><a href="#/contact">Контакты</a><a href="../index.html">Текущий сайт</a></div>
 <div><b>Контакты</b><a href="${TELH}">${TEL}</a><a href="mailto:${MAIL}">${MAIL}</a><a href="#/contact">Ереван, ул. Грачья Кочара, 13</a><a href="https://www.instagram.com/arahetbusinesscoffeesolutions/">Instagram</a><a href="https://www.facebook.com/Arahetcoffeesolutions/">Facebook</a><a href="https://www.linkedin.com/company/officecoffee-solutions/">LinkedIn</a></div>
 </div><div class="bot"><span>© 2026 Arahet · Business Coffee Solutions</span><span>Пн–Пт 09:00–18:00</span></div></div></footer>
 <a class="wa" href="https://wa.me/${WA}" aria-label="Написать в WhatsApp"><svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.2 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.4.6-.4.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.4 2.4 1.5.3.1.5.1.6-.1l.9-1c.2-.3.4-.2.6-.1l1.9.9c.3.1.5.2.5.3.1.2.1.7-.1 1.2z"/></svg></a>`;
const fmt=n=>n.toLocaleString('ru-RU').replace(/,/g,' ')+' ֏';

function hero(){const H=V.copy||{};const h1=H.h1||'Кофе в офисе.<br>Без забот.';const lead=H.lead||'Привезём кофемашину, настроим и будем обслуживать сами. Вам остаётся нажать одну кнопку.';
 const badge=`<span class="badge">${H.badge||'Предложение месяца · кофемашина по подписке'}</span>`;
 const btns=`<div class="row"><a class="btn bp" href="#/subscription">Рассчитать подписку</a><a class="btn bo" href="#/machines">Подобрать кофемашину</a></div>`;
 const P=IMG(V.heroImg||'m-aulika');
 if(V.hero==='center')return `<section class="hero h-center"><div class="w">${badge}<h1>${h1}</h1><p class="lead">${lead}</p>${btns}<div class="stage"><img src="${P}" alt="Кофемашина для офиса" fetchpriority="high"></div></div></section>`;
 if(V.hero==='split')return `<section class="hero h-split"><div class="w"><div class="txt">${badge}<h1>${h1}</h1><p class="lead">${lead}</p>${btns}</div><div class="stage"><img src="${P}" alt="Кофемашина" data-par=".06" fetchpriority="high"></div></div></section>`;
 if(V.hero==='grid')return `<section class="hero h-grid"><div class="w"><h1>${h1}</h1><div class="sub"><p class="lead">${lead}</p>${btns}</div><div class="pics"><div><img src="${IMG('pur-cafe')}" alt="Кофе в кафе" data-par=".08"></div><div><img src="${IMG('pur-hotel')}" alt="Кофемашина в отеле" data-par=".14"></div></div></div></section>`;
 if(V.hero==='mono')return `<section class="hero h-mono"><div class="w"><div class="top"><h1>${h1}</h1><p class="lead">${lead}</p></div><div class="stage"><img src="${P}" alt="Кофемашина для офиса" data-par=".05" fetchpriority="high"><a class="btn bd" href="#/subscription">Рассчитать подписку</a><small>Капучино одной кнопкой</small></div></div></section>`;
 return `<section class="hero h-photo"><div class="bg" data-par=".25" style="background-image:url(${IMG(V.heroImg||'pur-office')})"></div><div class="w"><div class="txt"><span class="kick">С 2003 года · Ереван</span><h1>${h1}</h1><p class="lead">${lead}</p>${btns}</div></div></section>`}

const facts=()=>`<div class="w"><div class="facts"><div><b>2003</b><span>работаем с этого года</span></div><div><b>Evoca</b><span>официальный партнёр Saeco, Gaggia, Necta</span></div><div><b>1 день</b><span>доставка кофе по Еревану</span></div><div><b>0 забот</b><span>чистка и ремонт на нас</span></div></div></div>`;

function story(){
 if(V.story==='bands')return `<section class="sec" style="padding-bottom:0"><div class="w st"><h2>Пять направлений</h2><p>Выберите, что вам нужно, — остальное сделаем мы.</p></div></section><div class="bands">${DIRS.map((d,i)=>`<a class="band" href="#/${d.k}" style="text-decoration:none"><div class="bg" data-par=".22" style="background-image:url(${d.ph})"></div><div class="w"><span class="num">0${i+1}</span><div><h2>${d.t}</h2><p>${d.d}</p></div><span class="btn bp">${d.go}</span></div></a>`).join('')}</div>`;
 return `<section class="sec"><div class="w"><div class="st rule"><h2>Пять направлений</h2><p>Листайте — на каждом шаге своё фото. Выберите, что нужно, остальное сделаем мы.</p></div>
 <div class="story"><div class="steps">${DIRS.map((d,i)=>`<div class="step${i?'':' on'}" data-i="${i}"><img src="${d.ph}" alt="${esc(d.t)}" loading="lazy"><span class="num">0${i+1}</span><h3 style="font-size:clamp(28px,3.2vw,42px)">${d.t}</h3><p>${d.d}</p><div><a class="btn bp" href="#/${d.k}">${d.go}</a></div></div>`).join('')}</div>
 <div class="pin" aria-hidden="true">${DIRS.map((d,i)=>`<img src="${d.ph}" alt="" class="${i?'':'on'}" loading="${i?'lazy':'eager'}">`).join('')}</div></div></div></section>`}

function calc(){const P=PLANS[st.plan];return `<div class="calc" id="calc"><div><span class="kick">Калькулятор</span><h2 style="margin-top:12px">Сколько стоит кофемашина по подписке?</h2><p class="mu" style="margin-top:16px;font-size:17px">Выберите, сколько людей в офисе. Машина, установка и сервис — в одной цене. Кофе заказываете отдельно, когда нужно.</p>
 <label>Сколько людей будет пить кофе</label><div class="chips">${PLANS.map((p,i)=>`<button data-plan="${i}" class="${i===st.plan?'on':''}">${p.l}</button>`).join('')}</div></div>
 <div class="res"><span class="kick">Вам подойдёт · тариф «${P.n}»</span><div class="img"><img src="${IMG(P.m)}" alt="${P.mt}"></div><b style="font-size:24px">${P.mt}</b><span class="mu">${P.md}</span>
 <ul><li>Установка и обучение сотрудников</li><li>Чистка и профилактика</li><li>Ремонт, на время ремонта — замена машины</li></ul>
 <div class="sum"><span class="mu">В месяц, ориентировочно</span><b>${fmt(P.p)}</b></div><a class="btn bp" href="#/contact?t=${encodeURIComponent('Подписка «'+P.n+'»')}">Оформить подписку</a><small class="mu">Точную цену подтвердит менеджер после короткого звонка.</small></div></div>`}

const steps=()=>`<div class="steps3"><div><b>1. Расскажите о себе</b><span class="mu">Сколько у вас людей и где будет кофе. Разбираться в технике не нужно.</span></div><div><b>2. Мы привезём и установим</b><span class="mu">Подключим машину, настроим и покажем сотрудникам, как пользоваться.</span></div><div><b>3. Дальше — наша забота</b><span class="mu">Кофе по графику, чистка и ремонт. Вы о машине не думаете.</span></div></div>`;
const trust=()=>`<div class="st"><h2>Нам доверяют</h2><p>Официальный партнёр Evoca Group: Saeco, Gaggia, Necta. Работаем с 2003 года.</p></div><div class="cli">${CLIENTS.map(c=>`<span>${esc(c)}</span>`).join('')}</div>`;
const faq=n=>FAQ.slice(0,n||9).map(([q,a])=>`<details><summary>${q}</summary><p>${a}</p></details>`).join('');
function form(title,topic){return `<div class="cta" id="lead"><div><span class="kick" style="color:inherit;opacity:.7">Заявка</span><h2 style="margin-top:12px">${title||'Не знаете, что выбрать? Подскажем.'}</h2><p class="mu" style="margin-top:14px;font-size:17px">Оставьте телефон — перезвоним в рабочее время. Или напишите в WhatsApp: ${TEL}.</p></div>
 <form class="form" id="lf"><div class="two"><label>Имя или компания<input name="n" autocomplete="organization" required></label><label>Телефон<input name="p" type="tel" autocomplete="tel" required></label></div>
 <label>Что нужно<select name="t">${['Кофе по подписке','Кофемашина в офис','Кофе с доставкой','Вендинговый автомат','Ремонт и сервис','Не знаю, посоветуйте'].map(x=>`<option${x===topic?' selected':''}>${x}</option>`).join('')}${topic&&!['Кофе по подписке','Кофемашина в офис','Кофе с доставкой','Вендинговый автомат','Ремонт и сервис'].includes(topic)?`<option selected>${esc(topic)}</option>`:''}</select></label>
 <label>Комментарий<textarea name="m" placeholder="Например: офис на 30 человек, 3-й этаж"></textarea></label>
 <button class="btn bp" type="submit">Отправить в WhatsApp</button><small class="mu">Откроется WhatsApp с готовым сообщением — останется нажать «Отправить».</small></form></div>`}

/* страницы */
function home(){return hero()+(V.facts?facts():'')+story()+`<section class="sec" id="sub"><div class="w">${calc()}</div></section>
 <section class="sec" style="padding-top:0"><div class="w"><div class="st rule"><h2>Как это работает</h2><p>Три шага от звонка до первой чашки.</p></div>${steps()}</div></section>
 <section class="sec" style="padding-top:0"><div class="w">${trust()}</div></section>
 <section class="sec" style="padding-top:0"><div class="w"><div class="st rule"><h2>Частые вопросы</h2></div>${faq(4)}</div></section>
 <section class="sec" style="padding-top:0"><div class="w">${form()}</div></section>`}

const pageHead=(k,t,d)=>`<section class="sec" style="padding-bottom:clamp(28px,4vw,48px)"><div class="w"><div class="crumb"><a href="#/">Главная</a> / ${t}</div><span class="kick">${k}</span><h1 style="margin-top:14px;font-size:clamp(40px,6vw,76px);max-width:16em">${t}</h1>${d?`<p class="lead mu" style="margin-top:18px;font-size:clamp(17px,1.6vw,21px);max-width:38em">${d}</p>`:''}</div></section>`;
function band(ph){return `<div class="w"><div style="border-radius:var(--rc,28px);overflow:hidden;aspect-ratio:21/8"><img src="${ph}" alt="" data-par=".1" style="width:100%;height:125%;object-fit:cover"></div></div>`}

function list(cats,tabs){const items=D.P.filter(p=>cats.includes(p.c));const T=tabs||[];const cur=T.find(t=>t[0]===st.tab)?st.tab:'all';
 const f=cur==='all'?items:items.filter(T.find(t=>t[0]===cur)[2]);
 return `${T.length?`<div class="tabs" role="tablist"><button data-tab="all" class="${cur==='all'?'on':''}">Все · ${items.length}</button>${T.map(t=>`<button data-tab="${t[0]}" class="${cur===t[0]?'on':''}">${t[1]} · ${items.filter(t[2]).length}</button>`).join('')}</div>`:''}
 <div class="pgrid">${f.map(p=>`<a class="pc" href="#/p/${p.id}"><div class="ph">${p.img?`<img src="${img(p.img)}" alt="${esc(p.n)}" loading="lazy">`:`<span class="ni">${esc(p.b.slice(0,1))}</span>`}</div><div class="bd"><small>${esc(p.b)}${p.t?' · '+esc(p.t):''}</small><b>${esc(p.n)}</b><em>Узнать цену →</em></div></a>`).join('')}</div>`}

function machines(){return pageHead('Кофемашины','Кофемашины для офиса, кафе и отелей','Купить или взять по подписке. Подберём машину под число людей — разбираться в моделях не нужно.')+`<section style="padding-bottom:clamp(48px,7vw,96px)"><div class="w">${list(['machines','super'],[['office','Для офиса',p=>p.pu.includes('office')],['cafe','Для кафе',p=>p.pu.includes('cafe')],['caps','Капсульные',p=>/Капсульн/.test(p.t)],['super','С сенсорным экраном',p=>p.c==='super']])}</div></section><section class="sec" style="padding-top:0"><div class="w">${calc()}</div></section><section class="sec" style="padding-top:0"><div class="w">${form('Не знаете, какая машина нужна? Подберём за 5 минут','Кофемашина в офис')}</div></section>`}
function coffee(){return pageHead('Кофе','Кофе в зёрнах и капсулах с доставкой','Собственный кофе Arahet, итальянские Pellini, Kimbo, Caffè Milano, Italcaffè и ливанский Najjar. По Еревану — на следующий рабочий день.')+band(IMG('ban-b0'))+`<section class="sec"><div class="w">${list(['coffee'],[['beans','Зерно',p=>/Зерно/i.test(p.t)],['caps','Капсулы',p=>/капсул/i.test(p.t+p.n)],['arahet','Arahet',p=>p.b==='Arahet']])}</div></section><section class="sec" style="padding-top:0"><div class="w">${form('Кофе по подписке: привозим по графику','Кофе по подписке')}</div></section>`}
function vending(){return pageHead('Вендинг','Вендинговые автоматы: купить или поставить у вас','Кофейные и снековые автоматы для бизнес-центров, АЗС, клиник и заводов. Можем поставить свой автомат на вашей точке: установим, наполним и будем обслуживать. Условия — после осмотра места.')+band(IMG('ban-b2'))+`<section class="sec"><div class="w"><div class="grid g3" style="margin-bottom:clamp(40px,6vw,72px)"><div class="card"><h3>Осмотр места — бесплатно</h3><p>Приедем, оценим поток людей, воду и электричество.</p></div><div class="card"><h3>Установка и наполнение</h3><p>Привозим, подключаем, настраиваем оплату картой и QR.</p></div><div class="card"><h3>Обслуживание</h3><p>Пополняем продукты, чистим и ремонтируем сами.</p></div></div>${list(['vending'])}</div></section><section class="sec" style="padding-top:0"><div class="w">${form('Поставить автомат у вас','Вендинговый автомат')}</div></section>`}
function service(){return pageHead('Сервис','Ремонт и обслуживание кофемашин и автоматов','Профилактика, очистка от накипи и ремонт машин, которые поставили мы. Мастер приезжает к вам по Еревану.')+band(IMG('pur-cafe'))+`<section class="sec"><div class="w"><div class="grid g4">${[['Плановое обслуживание','Ежемесячная профилактика по фиксированной цене.'],['Очистка от накипи','Удаление накипи и проверка давления — машина варит вкуснее и служит дольше.'],['Ремонт с выездом','Диагностика и ремонт у вас в офисе.'],['Ремонт вендинга','Купюроприёмники, моторы, охлаждение.']].map(([t,d])=>`<div class="card"><h3>${t}</h3><p>${d}</p></div>`).join('')}</div></div></section><section class="sec" style="padding-top:0"><div class="w">${form('Вызвать мастера','Ремонт и сервис')}</div></section>`}
function subscription(){return pageHead('Кофе по подписке','Кофемашина и кофе по подписке','Машина, установка и сервис за одну оплату в месяц. Кофе привозим по графику. Покупать оборудование не нужно, тариф можно сменить в любой месяц.')+`<section style="padding-bottom:clamp(48px,7vw,96px)"><div class="w">${calc()}</div></section>${story()}<section class="sec" style="padding-top:0"><div class="w"><div class="st rule"><h2>Как это работает</h2></div>${steps()}</div></section><section class="sec" style="padding-top:0"><div class="w"><div class="st rule"><h2>Частые вопросы</h2></div>${faq()}</div></section><section class="sec" style="padding-top:0"><div class="w">${form('Оформить подписку','Кофе по подписке')}</div></section>`}
function about(){return pageHead('О нас','Arahet — кофе для бизнеса в Ереване с 2003 года','Поставляем кофе, кофемашины и вендинговые автоматы для офисов, кафе, отелей и АЗС. Сами устанавливаем, обучаем персонал и обслуживаем.')+band(IMG('pur-hotel'))+`<section class="sec">${facts()}</section><section class="sec" style="padding-top:0"><div class="w">${trust()}</div></section><section class="sec" style="padding-top:0"><div class="w">${form('Приходите в шоурум или напишите нам')}</div></section>`}
function contact(t){return pageHead('Контакты','Свяжитесь с нами',`Ереван, ул. Грачья Кочара, 13 · <a href="${TELH}">${TEL}</a> · <a href="mailto:${MAIL}">${MAIL}</a> · Пн–Пт 09:00–18:00`)+`<section style="padding-bottom:clamp(48px,7vw,96px)"><div class="w">${form('Оставьте заявку',t)}</div></section>`}
function product(id){const p=D.P.find(x=>x.id===id);if(!p)return home();const sp=p.s.map(x=>x.split(': ')).filter(x=>x.length>1);
 const extra=[];if(p.cmax)extra.push(['Чашек в день',p.cmin?p.cmin+'–'+p.cmax:'до '+p.cmax]);if(p.pu&&p.pu.length)extra.push(['Подходит для',p.pu.map(x=>D.PUR[x]).filter(Boolean).join(', ')]);
 const sec={coffee:'coffee',machines:'machines',super:'machines',vending:'vending'}[p.c];
 return `<section class="sec"><div class="w"><div class="crumb"><a href="#/">Главная</a> / <a href="#/${sec}">${CATN[p.c]}</a> / ${esc(p.n)}</div><div class="pp"><div class="ph">${p.img?`<img src="${img(p.img)}" alt="${esc(p.n)}">`:''}</div>
 <div style="display:flex;flex-direction:column;gap:16px"><span class="kick">${esc(p.b)}</span><h1 style="font-size:clamp(34px,4.4vw,56px)">${esc(p.n)}</h1>${p.t?`<p class="mu" style="font-size:18px">${esc(p.t)}</p>`:''}
 <div class="specs">${[...sp,...extra].map(([a,b])=>`<div><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join('')}</div>
 <div class="row" style="margin-top:8px"><a class="btn bp" href="#/contact?t=${encodeURIComponent(p.n)}">Узнать цену</a>${p.c!=='coffee'?`<a class="btn bo" href="#/subscription">Взять по подписке</a>`:`<a class="btn bo" href="#/subscription">Кофе по подписке</a>`}</div>
 <p class="mu" style="font-size:14px">Цену и сроки менеджер подтвердит после короткого звонка.</p></div></div></div></section>`}

const R={'':home,subscription,machines,coffee,vending,service,about,contact};
function route(){const h=location.hash.replace(/^#\/?/,'');const [path,q]=h.split('?');const parts=path.split('/');const t=new URLSearchParams(q||'').get('t')||'';
 let html;if(parts[0]==='p')html=product(parts[1]);else html=(R[parts[0]]||home)(t);
 $('#app').innerHTML=html;document.querySelectorAll('.nav a').forEach(a=>a.classList.toggle('on',a.dataset.k===parts[0]));
 $('#nav').classList.remove('open');const b=$('#burger');b&&b.setAttribute('aria-expanded','false');
 if(!location.hash.includes('#lead'))window.scrollTo({top:0,behavior:'instant'});
 document.title=(parts[0]?($('h1')?.textContent+' · '):'')+'Arahet — кофе для бизнеса · версия '+V.id;
 wire();}

/* поведение */
let io,par=[];const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
function wire(){
 io&&io.disconnect();
 const pins=document.querySelectorAll('.story .pin img'),stepsEl=document.querySelectorAll('.story .step');
 if(stepsEl.length){io=new IntersectionObserver(es=>{es.forEach(e=>{if(e.isIntersecting){const i=+e.target.dataset.i;stepsEl.forEach(s=>s.classList.toggle('on',s===e.target));pins.forEach((p,j)=>p.classList.toggle('on',j===i))}})},{rootMargin:'-45% 0px -45% 0px'});stepsEl.forEach(s=>io.observe(s))}
 const rv=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');rv.unobserve(e.target)}}),{rootMargin:'0px 0px -8% 0px'});
 document.querySelectorAll('#app section .st, #app .card, #app .calc, #app .steps3, #app .cta, #app .pc').forEach(el=>{el.classList.add('rv');rv.observe(el)});
 par=RM?[]:[...document.querySelectorAll('[data-par]')];tick();}
function tick(){const vh=innerHeight;for(const el of par){const r=el.parentElement.getBoundingClientRect();if(r.bottom<-100||r.top>vh+100)continue;const k=+el.dataset.par;el.style.transform=`translate3d(0,${((r.top+r.height/2)-vh/2)*-k}px,0)`}}
let raf=0;addEventListener('scroll',()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;tick()})},{passive:true});addEventListener('resize',tick);

document.addEventListener('click',e=>{
 const b=e.target.closest('[data-plan]');if(b){st.plan=+b.dataset.plan;const c=$('#calc');c.outerHTML=calc();return}
 const t=e.target.closest('[data-tab]');if(t){st.tab=t.dataset.tab;const y=scrollY;route();scrollTo(0,y);return}
 if(e.target.closest('#burger')){const n=$('#nav');n.classList.toggle('open');$('#burger').setAttribute('aria-expanded',n.classList.contains('open'))}});
document.addEventListener('submit',e=>{if(e.target.id!=='lf')return;e.preventDefault();const f=new FormData(e.target);
 const msg=`Здравствуйте! Заявка с сайта Arahet.\nИмя/компания: ${f.get('n')}\nТелефон: ${f.get('p')}\nНужно: ${f.get('t')}\n${f.get('m')?'Комментарий: '+f.get('m'):''}`;
 window.open('https://wa.me/'+WA+'?text='+encodeURIComponent(msg),'_blank','noopener')});

document.body.insertAdjacentHTML('afterbegin',vbar()+header()+'<main id="app"></main>'+footer());
addEventListener('hashchange',()=>{st.tab='all';route()});route();
})();
