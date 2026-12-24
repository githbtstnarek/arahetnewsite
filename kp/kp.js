/* Arahet — генератор коммерческого предложения (КП).
   Открывается с сайта: kp/?s=<раздел>&lang=ru|hy|en&th=light|espresso|green&co=<компания>
   s: catalog (весь кофе, cf=Зерно|Молотый|Капсулы), equipment (всё оборудование),
      c-<категория> (один раздел), p-<id> (один товар), seg-<office|cafe|hotel|hospital|gas>, shop (всё).
   Данные: ../content/catalog.json (тот же файл, что у сайта) + переводы D и кофемолки EQ0 из ../js/app.js. */
(()=>{
const Q=new URLSearchParams(location.search);const B=window.KP_BASE||'../';
let LANG=['ru','hy','en'].includes(Q.get('lang'))?Q.get('lang'):(()=>{try{return localStorage.getItem('arahet-lang')||'ru'}catch(e){return 'ru'}})();
if(!['ru','hy','en'].includes(LANG))LANG='ru';
let TH=['light','espresso','green'].includes(Q.get('th'))?Q.get('th'):'light';
let CO=(Q.get('co')||'').slice(0,60);
let SCOPE=(Q.get('s')||'shop').replace(/^#/,'');let CF=Q.get('cf')||'';
const LI=()=>LANG==='hy'?0:1;
let D={};
const T={
 'На сайт':['Կայք','To website'],'Светлый':['Բաց','Light'],'Эспрессо':['Էսպրեսո','Espresso'],'Классика':['Դասական','Classic'],
 'Для компании':['Ընկերության համար','For company'],'Скачать PDF':['Ներբեռնել PDF','Download PDF'],
 'В окне печати выберите «Сохранить как PDF».':['Տպման պատուհանում ընտրեք «Պահպանել որպես PDF»։','In the print window choose “Save as PDF”.'],
 'Коммерческое предложение':['Առևտրային առաջարկ','Commercial proposal'],
 'Кофе для вашего бизнеса':['Սուրճ ձեր բիզնեսի համար','Coffee for your business'],
 'Кофемашины и оборудование для бизнеса':['Սրճեքենաներ և սարքավորումներ բիզնեսի համար','Coffee machines and equipment for business'],
 'Кофе и оборудование для бизнеса':['Սուրճ և սարքավորումներ բիզնեսի համար','Coffee and equipment for business'],
 'Итальянский и собственный кофе Arahet с доставкой по Еревану. Подберём сорт под ваших гостей и вашу машину.':['Իտալական և Arahet-ի սեփական սուրճ՝ առաքմամբ Երևանում։ Կընտրենք տեսակը ձեր հյուրերի և ձեր մեքենայի համար։','Italian coffee and Arahet’s own blends, delivered across Yerevan. We match the blend to your guests and your machine.'],
 'Кофемашины, суперавтоматы и вендинг. Поставим, настроим, обучим и будем обслуживать.':['Սրճեքենաներ, սուպերավտոմատներ և վենդինգ։ Կտեղադրենք, կկարգավորենք, կուսուցանենք և կսպասարկենք։','Coffee machines, super-automatics and vending. We install, set up, train your staff and service the machines.'],
 'Всё для хорошего кофе в офисе, кафе и отеле: кофе, машины, сервис.':['Ամեն ինչ լավ սուրճի համար գրասենյակում, սրճարանում և հյուրանոցում՝ սուրճ, մեքենաներ, սպասարկում։','Everything for good coffee in offices, cafés and hotels: coffee, machines, service.'],
 'Для':['Ում համար','For'],'Дата':['Ամսաթիվ','Date'],'Контакт':['Կապ','Contact'],
 'О компании':['Ընկերության մասին','About us'],
 'Arahet — кофе и кофемашины для бизнеса с 2003 года':['Arahet — սուրճ և սրճեքենաներ բիզնեսի համար 2003 թվականից','Arahet: coffee and coffee machines for business since 2003'],
 'Мы привозим кофе и оборудование из Италии и Европы, ставим машины в офисах, кафе, отелях и на АЗС и сами их обслуживаем.':['Մենք ներմուծում ենք սուրճ և սարքավորումներ Իտալիայից և Եվրոպայից, տեղադրում ենք մեքենաներ գրասենյակներում, սրճարաններում, հյուրանոցներում և լցակայաններում և ինքներս ենք դրանք սպասարկում։','We import coffee and equipment from Italy and Europe, install machines in offices, cafés, hotels and petrol stations, and service them ourselves.'],
 'года на рынке Армении':['տարի Հայաստանի շուկայում','years in Armenia'],
 'официальных бренда: Gaggia, WMF, Saeco, Necta':['պաշտոնական բրենդ՝ Gaggia, WMF, Saeco, Necta','official brands: Gaggia, WMF, Saeco, Necta'],
 'товаров в каталоге: кофе, машины, аксессуары':['ապրանք կատալոգում՝ սուրճ, մեքենաներ, աքսեսուարներ','products in the catalogue: coffee, machines, accessories'],
 'шоурум в Ереване: приходите на дегустацию':['ցուցասրահ Երևանում՝ եկեք համտեսի','showroom in Yerevan: come for a tasting'],
 'Бренды, которые мы привозим':['Բրենդներ, որոնք մենք ներմուծում ենք','Brands we import'],
 'Нам доверяют':['Մեզ վստահում են','Trusted by'],
 'Как выбрать кофе':['Ինչպես ընտրել սուրճը','How to choose coffee'],
 'Простыми словами: что подходит именно вам':['Պարզ բառերով՝ ինչն է հարմար հենց ձեզ','In plain words: what suits you'],
 'Кофе в зёрнах':['Սուրճ հատիկով','Coffee beans'],'Молотый кофе':['Աղացած սուրճ','Ground coffee'],'Кофе в капсулах':['Սուրճ պատիճներով','Coffee capsules'],
 'Машина сама мелет зёрна перед каждой чашкой. Самый свежий вкус и самая низкая цена за чашку.':['Մեքենան ինքն է աղում հատիկները յուրաքանչյուր բաժակից առաջ։ Ամենաթարմ համը և բաժակի ամենացածր գինը։','The machine grinds the beans right before each cup. The freshest taste and the lowest price per cup.'],
 'Уже смолот. Для рожковой машины, турки или гейзерной кофеварки.':['Արդեն աղացած է։ Եղջյուրավոր մեքենայի, ջեզվեի կամ մոկա սրճեփի համար։','Already ground. For espresso machines with a portafilter, a cezve or a moka pot.'],
 'Порция кофе в капсуле: вставили, нажали кнопку. Ничего не нужно настраивать и чистить.':['Սուրճի չափաբաժինը պատիճում է՝ տեղադրեցիք, սեղմեցիք կոճակը։ Ոչինչ կարգավորել կամ մաքրել պետք չէ։','A portion of coffee in a capsule: insert it and press the button. Nothing to adjust or clean.'],
 'Для автоматической кофемашины':['Ավտոմատ սրճեքենայի համար','For an automatic machine'],'Для рожковой машины и турки':['Եղջյուրավոր մեքենայի և ջեզվեի համար','For espresso machines and cezve'],'Для капсульной машины':['Պատիճային մեքենայի համար','For a capsule machine'],
 'Арабика':['Արաբիկա','Arabica'],'Робуста':['Ռոբուստա','Robusta'],
 '<b>Арабика</b> — мягкий, ароматный вкус с лёгкой кислинкой. <b>Робуста</b> — крепче, горчит сильнее, даёт густую пенку. Купаж смешивает их: так получают и аромат, и крепость.':['<b>Արաբիկա</b>՝ մեղմ, բուրավետ համ թեթև թթվությամբ։ <b>Ռոբուստա</b>՝ ավելի թունդ, ավելի դառը, տալիս է խիտ փրփուր։ Կուպաժը խառնում է դրանք՝ ստանալով և՛ բույր, և՛ թնդություն։','<b>Arabica</b> tastes soft and aromatic with a light acidity. <b>Robusta</b> is stronger and more bitter and gives a thick crema. A blend mixes both for aroma and strength.'],
 'Какое оборудование бывает':['Ինչ սարքավորումներ կան','Types of equipment'],
 'Простыми словами: чем отличаются машины':['Պարզ բառերով՝ ինչով են տարբերվում մեքենաները','In plain words: how the machines differ'],
 'Автоматическая кофемашина':['Ավտոմատ սրճեքենա','Automatic coffee machine'],
 'Мелет зёрна и готовит кофе одной кнопкой. Подходит для офиса.':['Աղում է հատիկները և պատրաստում սուրճը մեկ կոճակով։ Հարմար է գրասենյակի համար։','Grinds beans and makes coffee at one touch. Good for offices.'],
 'Суперавтомат и вендинг':['Սուպերավտոմատ և վենդինգ','Super-automatic and vending'],
 'Большой экран, много напитков, свежее молоко. Гость платит картой у аппарата.':['Մեծ էկրան, շատ ըմպելիքներ, թարմ կաթ։ Հյուրը վճարում է քարտով սարքի մոտ։','Big touch screen, many drinks, fresh milk. Guests pay by card at the machine.'],
 'Рожковая машина':['Եղջյուրավոր մեքենա','Espresso machine'],
 'Классическая машина для кафе. За ней работает бариста.':['Դասական մեքենա սրճարանի համար։ Դրա հետ աշխատում է բարիստան։','The classic café machine. A barista operates it.'],
 'Капсульная машина':['Պատիճային մեքենա','Capsule machine'],
 'Маленькая и простая: капсула, кнопка, чашка.':['Փոքր և պարզ՝ պատիճ, կոճակ, բաժակ։','Small and simple: capsule, button, cup.'],
 'Офис до 60 человек':['Գրասենյակ մինչև 60 հոգի','Office up to 60 people'],'Холл, АЗС, больница, офис':['Սրահ, լցակայան, հիվանդանոց, գրասենյակ','Lobby, petrol station, hospital, office'],'Кафе, ресторан, отель':['Սրճարան, ռեստորան, հյուրանոց','Café, restaurant, hotel'],'Кабинет, переговорная':['Աշխատասենյակ, բանակցությունների սենյակ','Private office, meeting room'],
 'Не знаете, что выбрать? Скажите, сколько людей пьют кофе в день, и мы подберём машину и кофе под этот объём.':['Չգիտե՞ք ինչ ընտրել։ Ասեք, թե օրական քանի մարդ է սուրճ խմում, և մենք կընտրենք մեքենան ու սուրճը այդ ծավալի համար։','Not sure what to choose? Tell us how many people drink coffee per day and we will match the machine and coffee to that volume.'],
 'Каталог':['Կատալոգ','Catalogue'],
 'Цена по запросу':['Գինը՝ հարցումով','Price on request'],'от':['սկսած','from'],'за кг':['1 կգ','per kg'],'за упаковку':['տուփը','per pack'],
 'Кофемашина у вас — вы платите только за кофе':['Սրճեքենան ձեզ մոտ է՝ վճարում եք միայն սուրճի համար','The machine stays with you, you pay only for coffee'],
 'Подписка на кофе':['Սուրճի բաժանորդագրություն','Coffee subscription'],
 'кг кофе в месяц':['կգ սուրճ ամսական','kg of coffee per month'],
 'Заказываете кофе от 3 кг в месяц — мы ставим кофемашину уровня Saeco Lirika, привозим кофе и обслуживаем машину.':['Պատվիրում եք ամսական 3 կգ-ից սուրճ՝ մենք տեղադրում ենք Saeco Lirika մակարդակի սրճեքենա, բերում ենք սուրճը և սպասարկում մեքենան։','Order from 3 kg of coffee a month and we install a Saeco Lirika-class machine, deliver the coffee and service the machine.'],
 'Цена кофе по подписке':['Սուրճի գինը բաժանորդագրությամբ','Coffee price on subscription'],
 'Пример: 3 кг × 14 000 ֏ = <b>42 000 ֏ в месяц</b>. Это около 420 чашек эспрессо (7 г на чашку), то есть примерно 20 чашек в рабочий день.':['Օրինակ՝ 3 կգ × 14 000 ֏ = <b>42 000 ֏ ամսական</b>։ Դա մոտ 420 բաժակ էսպրեսո է (7 գ մեկ բաժակին), այսինքն՝ մոտ 20 բաժակ աշխատանքային օրում։','Example: 3 kg × 14,000 ֏ = <b>42,000 ֏ a month</b>. That is about 420 espressos (7 g per cup), roughly 20 cups per working day.'],
 'Чем больше машина, тем больше минимальный заказ':['Որքան մեծ է մեքենան, այնքան մեծ է նվազագույն պատվերը','The bigger the machine, the higher the minimum order'],
 'Минимум кофе в месяц':['Նվազագույն սուրճ ամսական','Minimum coffee per month'],
 'Ориентир. Точный объём, модель и график доставки менеджер фиксирует в договоре.':['Ուղենիշ է։ Ճշգրիտ ծավալը, մոդելը և առաքման գրաֆիկը մենեջերը ամրագրում է պայմանագրում։','Guide only. The manager fixes the exact volume, model and delivery schedule in the contract.'],
 'кг':['կգ','kg'],
 'Как мы работаем':['Ինչպես ենք աշխատում','How we work'],
 'От первой чашки на дегустации до регулярной доставки':['Համտեսի առաջին բաժակից մինչև կանոնավոր առաքում','From the first tasting cup to regular delivery'],
 'Дегустация':['Համտես','Tasting'],'Подбор':['Ընտրություն','Selection'],'Установка':['Տեղադրում','Installation'],'Сервис':['Սպասարկում','Service'],
 'Приходите в шоурум: попробуйте кофе и посмотрите машины вживую.':['Եկեք ցուցասրահ՝ փորձեք սուրճը և տեսեք մեքենաները կենդանի։','Visit the showroom: taste the coffee and see the machines in person.'],
 'Считаем, сколько чашек в день вам нужно, и подбираем машину и кофе.':['Հաշվում ենք, թե օրական քանի բաժակ է ձեզ պետք, և ընտրում մեքենան ու սուրճը։','We count how many cups a day you need and match the machine and coffee.'],
 'Привозим, подключаем, настраиваем вкус и обучаем сотрудников.':['Բերում ենք, միացնում, կարգավորում համը և ուսուցանում աշխատակիցներին։','We deliver, connect, tune the taste and train your staff.'],
 'Привозим кофе по графику, чистим и ремонтируем машины.':['Բերում ենք սուրճը գրաֆիկով, մաքրում և վերանորոգում մեքենաները։','We deliver coffee on schedule, clean and repair the machines.'],
 'Доставка по Еревану':['Առաքում Երևանում','Delivery in Yerevan'],'Официальный сервис':['Պաշտոնական սպասարկում','Official service'],'Шоурум':['Ցուցասրահ','Showroom'],
 'Привозим кофе и расходники по графику, без отдельных заявок.':['Բերում ենք սուրճն ու ծախսանյութերը գրաֆիկով՝ առանց առանձին հայտերի։','We bring coffee and supplies on a schedule, without separate orders.'],
 'Мы официальный представитель Gaggia, WMF, Saeco и Necta и ремонтируем машины этих брендов.':['Մենք Gaggia, WMF, Saeco և Necta բրենդների պաշտոնական ներկայացուցիչն ենք և վերանորոգում ենք այդ բրենդների մեքենաները։','We are the official representative of Gaggia, WMF, Saeco and Necta and repair machines of these brands.'],
 'ул. Грачья Кочара 13, Пн–Пт 09:00–18:00. Покупка кофе и оборудования — в шоуруме.':['Հր. Քոչարի 13, Երկ–Ուրբ 09:00–18:00։ Սուրճի և սարքավորումների գնումը՝ ցուցասրահում։','13 H. Kochar St, Mon–Fri 09:00–18:00. Coffee and equipment are sold in the showroom.'],
 'Спасибо!':['Շնորհակալություն','Thank you!'],
 'Ответим на вопросы и подготовим точный расчёт под ваш объём.':['Կպատասխանենք հարցերին և կպատրաստենք ճշգրիտ հաշվարկ ձեր ծավալի համար։','We will answer your questions and prepare an exact quote for your volume.'],
 'Телефон':['Հեռախոս','Phone'],'Почта и сайт':['Էլ. փոստ և կայք','Email and website'],'Адрес':['Հասցե','Address'],
 'Ереван, ул. Грачья Кочара 13':['Երևան, Հր. Քոչարի 13','13 H. Kochar St, Yerevan'],'Пн–Пт 09:00–18:00':['Երկ–Ուրբ 09:00–18:00','Mon–Fri 09:00–18:00'],
 'Цены в драмах на дату предложения. Где цены нет, назовём её по запросу.':['Գները դրամով են՝ առաջարկի ամսաթվով։ Որտեղ գին չկա, կասենք հարցումով։','Prices in AMD as of the proposal date. Where no price is shown, we quote on request.'],
 'Кофе':['Սուրճ','Coffee'],'Оборудование':['Սարքավորումներ','Equipment'],
 'Остальное':['Այլ','Other'],'стр.':['էջ','p.'],
 'Подходит для':['Հարմար է','Suits'],'Характеристики':['Բնութագրեր','Specifications'],
 'Чашек в день':['Բաժակ օրական','Cups per day'],'до':['մինչև','up to'],
 'Под ваш бизнес':['Ձեր բիզնեսի համար','For your business'],
 'В превью печать отключена. На сайте эта кнопка сохраняет PDF.':['Նախադիտման մեջ տպումն անջատված է։ Կայքում այս կոճակը պահպանում է PDF։','Printing is off in this preview. On the website this button saves a PDF.'],'Раздел':['Բաժին','Section'],'Весь кофе':['Ամբողջ սուրճը','All coffee'],'Всё оборудование':['Բոլոր սարքավորումները','All equipment'],'Весь каталог':['Ամբողջ կատալոգը','Whole catalogue'],'Для бизнеса':['Բիզնեսի համար','For business'],'Товар':['Ապրանք','Product'],
 'Готовим предложение…':['Պատրաստում ենք առաջարկը…','Preparing the proposal…'],
 'Не удалось загрузить каталог. Обновите страницу.':['Չհաջողվեց բեռնել կատալոգը։ Թարմացրեք էջը։','Could not load the catalogue. Please reload the page.']
};
const t=s=>LANG==='ru'?s:(T[s]?T[s][LI()]:tr(s));
function tr(s){if(!s||LANG==='ru')return s;const k=String(s).replace(/\u00a0/g,' ').trim();if(T[k])return T[k][LI()];const v=D[k];return v&&v[LI()]?v[LI()]:s}
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fmt=n=>{const s=Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g,LANG==='en'?',':'\u00a0');return s};

const CATN={coffee:'Кофе',machines:'Автоматические кофемашины',caps:'Капсульные кофемашины',super:'Суперавтоматы',pro:'Рожковые профессиональные кофемашины',vending:'Кофейные автоматы',snack:'Снековые автоматы',grinders:'Кофемолки',acc:'Аксессуары',chem:'Химия для кофемашин'};
const CATN2={machines:['Ավտոմատ սրճեքենաներ','Automatic coffee machines'],caps:['Պատիճային սրճեքենաներ','Capsule coffee machines'],super:['Սուպերավտոմատներ','Super-automatic machines'],pro:['Մասնագիտական եղջյուրավոր սրճեքենաներ','Professional espresso machines'],vending:['Սուրճի ավտոմատներ','Coffee vending machines'],snack:['Սնեքի ավտոմատներ','Snack vending machines'],grinders:['Սրճաղացներ','Coffee grinders'],acc:['Աքսեսուարներ','Accessories'],chem:['Սրճեքենաների խնամքի միջոցներ','Cleaning products'],coffee:['Սուրճ','Coffee']};
const catName=k=>LANG==='ru'?CATN[k]:(CATN2[k]?CATN2[k][LI()]:tr(CATN[k]));
const EQORD=['machines','caps','super','pro','vending','snack','grinders','acc','chem'];
const CIMG={coffee:B+'img/nb/sec-cafes.webp',equipment:B+'img/nb/hero.webp',machines:B+'img/m-royal.webp',caps:B+'img/m-smarty.webp',super:B+'img/w-1500sp.webp',pro:B+'img/lsm-2020.webp',vending:B+'img/v-concerto.webp',snack:B+'img/v-g8.webp',grinders:B+'img/lsm-sm97a.webp',acc:B+'img/sc-brita.webp',chem:B+'img/sc-tabs.webp',office:B+'img/nb/sec-offices.webp',cafe:B+'img/nb/sec-cafes.webp',hotel:B+'img/nb/sec-hotels.webp',hospital:B+'img/nb/sec-institutions.webp',gas:B+'img/nb/sec-fuel.webp'};
const SEGN={office:['Офис','Գրասենյակ','Office'],cafe:['Кафе или ресторан','Սրճարան կամ ռեստորան','Café or restaurant'],hotel:['Отель','Հյուրանոց','Hotel'],hospital:['Больница','Հիվանդանոց','Hospital'],gas:['АЗС','Լցակայան','Petrol station']};
const segN=k=>SEGN[k]?SEGN[k][LANG==='ru'?0:LANG==='hy'?1:2]:k;

let ALL=[];
function norm(SRC,EQ0,EQIMG){
 const CM={coffee:'coffee',auto:'machines',machines:'machines',super:'super',vending:'vending',acc:'acc'};
 const it=SRC.products.map(p=>{const cat=p.type==='Профессиональная рожковая'?'pro':CM[p.cat],acc=cat==='acc',k=p.type==='Уточнить'?'Ливанский кофе':p.type;
  const o={id:p.id,cat,b:acc&&!p.fb?'Arahet':p.brand,n:p.name,k,ft:(p.specs||[]).filter(x=>!/: Уточнить$/.test(x)&&!/^Цена за/.test(x)),p:p.price||0,w:p.unit,img:p.img||'',pu:p.pu||[],cmin:p.cupsMin||0,cmax:p.cupsMax||0,milk:p.milk||'',milkNote:p.milkNote||''};
  o.t=acc?'ac':/Капсульн/.test(k)?'cp':/рожков/.test(k)?'pf':/Снеков/.test(k)?'sn':cat==='vending'?'vd':'sa';
  if(o.t==='sn')o.cat='snack';if(o.t==='cp'&&o.cat==='machines')o.cat='caps';if(o.cat==='acc'&&/Средство для ухода/.test(k))o.cat='chem';
  if(o.b==='Gaggia Milano')o.b='Gaggia';return o});
 const gr=(EQ0||[]).filter(r=>r[1]==='grinders').map(r=>({id:r[0],cat:'grinders',b:r[2]==='Gaggia Milano'?'Gaggia':r[2],n:(r[3].startsWith(r[2])?'':r[2]+' ')+r[3],k:r[4],ft:[r[7]].concat((r[8]||[]).map(x=>x[0]+': '+x[1])),p:0,w:'',img:EQIMG&&EQIMG[r[0]]||'',pu:['cafe','hotel']}));
 ALL=it.concat(gr);
}
const pick=()=>{
 const s=SCOPE;let title,sub,img,groups=[],kind;
 const by=c=>ALL.filter(x=>x.cat===c);
 if(s==='catalog'||s==='coffee'||s==='c-coffee'){kind='coffee';title='Кофе для вашего бизнеса';sub='Итальянский и собственный кофе Arahet с доставкой по Еревану. Подберём сорт под ваших гостей и вашу машину.';img=CIMG.coffee;
  const cf=by('coffee').filter(x=>!CF||x.k===CF);const fm=[['Зерно','Кофе в зёрнах'],['Молотый','Молотый кофе'],['Капсулы','Кофе в капсулах']];
  fm.forEach(([k,n])=>{const a=cf.filter(x=>x.k===k);if(a.length)groups.push([n,a])});const rest=cf.filter(x=>!fm.some(f=>f[0]===x.k));if(rest.length)groups.push([[...new Set(rest.map(x=>x.k))].join(' · '),rest]);
 }else if(s==='equipment'){kind='eq';title='Кофемашины и оборудование для бизнеса';sub='Кофемашины, суперавтоматы и вендинг. Поставим, настроим, обучим и будем обслуживать.';img=CIMG.equipment;
  EQORD.forEach(c=>{const a=by(c);if(a.length)groups.push([c,a])});
 }else if(/^c-/.test(s)&&CATN[s.slice(2)]){const c=s.slice(2);kind=c;title=CATN[c];sub='Кофемашины, суперавтоматы и вендинг. Поставим, настроим, обучим и будем обслуживать.';img=CIMG[c];groups.push([c,by(c)]);
 }else if(/^p-/.test(s)&&ALL.find(x=>x.id===s.slice(2))){const p=ALL.find(x=>x.id===s.slice(2));kind='one';title=p.n;sub=p.cat==='coffee'?'Итальянский и собственный кофе Arahet с доставкой по Еревану. Подберём сорт под ваших гостей и вашу машину.':'Кофемашины, суперавтоматы и вендинг. Поставим, настроим, обучим и будем обслуживать.';img=p.img?B+p.img:CIMG[p.cat];groups.push(['one',[p]]);
 }else if(/^seg-/.test(s)&&SEGN[s.slice(4)]){const g=s.slice(4);kind='seg';title='Под ваш бизнес';sub='Всё для хорошего кофе в офисе, кафе и отеле: кофе, машины, сервис.';img=CIMG[g];
  ['coffee',...EQORD.filter(c=>!['acc','chem'].includes(c))].forEach(c=>{const a=by(c).filter(x=>x.pu.includes(g));if(a.length)groups.push([c,a])});
  return {kind,title,sub,img,groups,seg:g};
 }else{kind='all';title='Кофе и оборудование для бизнеса';sub='Всё для хорошего кофе в офисе, кафе и отеле: кофе, машины, сервис.';img=CIMG.equipment;
  ['coffee',...EQORD].forEach(c=>{const a=by(c);if(a.length)groups.push([c,a])});}
 return {kind,title,sub,img,groups};
};

/* ---------- slide parts ---------- */
let PN=0,TOTAL=0;
const foot=()=>`<div class="ft"><span><b>ARAHET</b> · ${esc(t('Коммерческое предложение'))}${CO?' · '+esc(CO):''}</span><span>+374 94 26 41 65 · sales@arahet.com</span><span>${esc(t('стр.'))} ${++PN}</span></div>`;
const mark=()=>`<img class="mk" src="${B}img/kp-logo.webp" alt="">`;
const slide=(cls,inner,noFoot)=>`<div class="sw"><section class="sl ${cls}">${inner}${noFoot?(PN++,''):foot()}</section></div>`;
const head=(eb,h,lead)=>`<div class="eb">${esc(eb)}</div><h2>${h}</h2>${lead?`<p class="lead">${lead}</p>`:''}`;
const today=()=>{const d=new Date();return d.toLocaleDateString(LANG==='hy'?'hy-AM':LANG==='en'?'en-GB':'ru-RU',{day:'numeric',month:'long',year:'numeric'})};
function price(p){
 if(!p.p)return `<div class="pr q">${esc(t('Цена по запросу'))}</div>`;
 if(p.cat==='coffee'){const u=p.w==='кг'?t('за кг'):p.w==='упаковка'?t('за упаковку'):'';return `<div class="pr">${fmt(p.p)} ֏ <small>${esc(u)}</small></div>`}
 return `<div class="pr"><small>${esc(t('от'))}</small> ${fmt(p.p)} ֏</div>`;
}
const imgOf=p=>p.img?`<img src="${B}${esc(p.img)}" alt="" loading="eager">`:`<span class="ini">${esc((p.b||'A')[0])}</span>`;
function feats(p,n){let f=p.ft.slice();if(p.cmax&&!f.some(x=>/чаш/i.test(x)))f.push(t('Чашек в день')+': '+(p.cmin?p.cmin+'–'+p.cmax:t('до')+' '+p.cmax));return f.slice(0,n).map(tr)}
const card=(p,n)=>(n=(p.cat==='acc'||p.cat==='chem'||p.n.length>26)&&n<4?2:n,`<article class="pc"><div class="im">${imgOf(p)}</div><div class="tx"><div class="br">${esc(p.b)}</div><h3>${esc(p.n.startsWith(p.b)||!p.b?p.n:p.n)}</h3><div class="k">${esc(tr(p.k))}</div><ul>${feats(p,n).map(x=>`<li>${esc(x)}</li>`).join('')}</ul>${price(p)}</div></article>`);

function cover(o){
 const segline=o.seg?`<div class="kpl" style="color:var(--mu)">${esc(segN(o.seg))}</div>`:'';
 return slide('cov'+(o.kind==='one'?' prod':''),`<div class="l"><div class="logo"><img src="${B}img/kp-logo.webp" alt="Arahet"><span>ARAHET<small>Business Coffee Solutions</small></span></div>
 <div class="kpl" style="margin-top:auto">${esc(t('Коммерческое предложение'))}</div>${segline}<h1 style="margin-top:0">${esc(o.kind==='one'?o.title:o.kind==='coffee'||o.kind==='eq'||o.kind==='all'||o.kind==='seg'?t(o.title):catName(o.kind))}</h1><p class="sub">${esc(t(o.sub))}</p>
 <div class="meta">${CO?`<div>${esc(t('Для'))}<b>${esc(CO)}</b></div>`:''}<div>${esc(t('Дата'))}<b>${esc(today())}</b></div><div>${esc(t('Контакт'))}<b>+374 94 26 41 65</b></div></div></div>
 <div class="r"><img src="${esc(o.img)}" alt=""></div>`,true);
}
function about(){
 const n=ALL.length;const yrs=new Date().getFullYear()-2003;
 const lg=['wmf.svg','saeco.png','gaggia.svg','necta.svg','lasanmarco.png','pellini.svg','kimbo.svg','caffemilano.svg','najjar.png'].map(f=>`<span><img src="${B}img/logos/${f}" alt=""></span>`).join('');
 const cl=['vmware.svg','yandex.svg','pg.webp','shell.svg','freedom24.webp'].map(f=>`<span><img src="${B}img/clients/${f}" alt=""></span>`).join('');
 return slide('',mark()+head(t('О компании'),esc(t('Arahet — кофе и кофемашины для бизнеса с 2003 года')),'')+`<div class="ab"><div><p class="lead">${esc(t('Мы привозим кофе и оборудование из Италии и Европы, ставим машины в офисах, кафе, отелях и на АЗС и сами их обслуживаем.'))}</p>
 <div class="nums"><div class="num"><b>${yrs}+</b><span>${esc(t('года на рынке Армении'))}</span></div><div class="num"><b>4</b><span>${esc(t('официальных бренда: Gaggia, WMF, Saeco, Necta'))}</span></div><div class="num"><b>${n}</b><span>${esc(t('товаров в каталоге: кофе, машины, аксессуары'))}</span></div><div class="num"><b>1</b><span>${esc(t('шоурум в Ереване: приходите на дегустацию'))}</span></div></div>
 <div class="cap">${esc(t('Бренды, которые мы привозим'))}</div><div class="logos">${lg}</div>
 <div class="cap">${esc(t('Нам доверяют'))}</div><div class="logos">${cl}</div></div>
 <div class="ph"><img src="${B}img/showroom/sr1.webp" alt=""></div></div>`);
}
function coffeeHow(){
 const c=(i,h,p,w)=>`<div class="exc"><div class="i">${i}</div><h3>${esc(t(h))}</h3><p>${esc(t(p))}</p><div class="w">${esc(t(w))}</div></div>`;
 return slide('',mark()+head(t('Как выбрать кофе'),esc(t('Простыми словами: что подходит именно вам')),'')+`<div class="ex ex3">${c('1','Кофе в зёрнах','Машина сама мелет зёрна перед каждой чашкой. Самый свежий вкус и самая низкая цена за чашку.','Для автоматической кофемашины')}${c('2','Молотый кофе','Уже смолот. Для рожковой машины, турки или гейзерной кофеварки.','Для рожковой машины и турки')}${c('3','Кофе в капсулах','Порция кофе в капсуле: вставили, нажали кнопку. Ничего не нужно настраивать и чистить.','Для капсульной машины')}</div>
 <div class="tip">${t('<b>Арабика</b> — мягкий, ароматный вкус с лёгкой кислинкой. <b>Робуста</b> — крепче, горчит сильнее, даёт густую пенку. Купаж смешивает их: так получают и аромат, и крепость.')}</div>`);
}
function eqHow(){
 const c=(i,h,p,w)=>`<div class="exc"><div class="i">${i}</div><h3>${esc(t(h))}</h3><p>${esc(t(p))}</p><div class="w">${esc(t(w))}</div></div>`;
 return slide('',mark()+head(t('Какое оборудование бывает'),esc(t('Простыми словами: чем отличаются машины')),'')+`<div class="ex ex4">${c('1','Автоматическая кофемашина','Мелет зёрна и готовит кофе одной кнопкой. Подходит для офиса.','Офис до 60 человек')}${c('2','Суперавтомат и вендинг','Большой экран, много напитков, свежее молоко. Гость платит картой у аппарата.','Холл, АЗС, больница, офис')}${c('3','Рожковая машина','Классическая машина для кафе. За ней работает бариста.','Кафе, ресторан, отель')}${c('4','Капсульная машина','Маленькая и простая: капсула, кнопка, чашка.','Кабинет, переговорная')}</div>
 <div class="tip">${esc(t('Не знаете, что выбрать? Скажите, сколько людей пьют кофе в день, и мы подберём машину и кофе под этот объём.'))}</div>`);
}
function grids(o){
 let h='';
 o.groups.forEach(([g,a])=>{
  if(g==='one'){const p=a[0];
   h+=slide('',mark()+`<div class="one"><div class="im">${p.img?`<img src="${B}${esc(p.img)}" alt="">`:`<span class="ini" style="font-size:80px">${esc((p.b||'A')[0])}</span>`}</div><div><div class="eb">${esc(p.b)} · ${esc(catName(p.cat))}</div><h2>${esc(p.n)}</h2><p class="lead">${esc(tr(p.k))}</p><ul>${feats(p,8).map(x=>`<li>${esc(x)}</li>`).join('')}</ul>${p.pu.length?`<p class="note">${esc(t('Подходит для'))}: ${p.pu.map(segN).map(esc).join(', ')}</p>`:''}${price(p).replace('class="pr','class="pr')}</div></div>`);
   return}
  const per=6;const pages=Math.ceil(a.length/per);
  for(let i=0;i<pages;i++){const part=a.slice(i*per,i*per+per);const n=part.length;const cls=a.length<=3?' n'+n:'';
   const name=CATN[g]?catName(g):g.split(' · ').map(t).join(' · ');
   h+=slide('',mark()+head(o.kind==='coffee'?t('Кофе'):CATN[g]&&g!=='coffee'?t('Оборудование'):t('Каталог'),esc(name)+(pages>1?` <span style="color:var(--mu);font-weight:600;font-size:24px">${i+1}/${pages}</span>`:''),'')+`<div class="pg${cls}">${part.map(p=>card(p,a.length<=3?5:3)).join('')}</div>`);
  }
 });
 return h;
}
const MOQ=[['Saeco Lirika',3,'m-lirika'],['Saeco Royal',5,'m-royal'],['Saeco Aurora · WMF 950 S · WMF Elevation 10',6,'m-aurora w-950s w-elev10'],['Saeco Magic M2+',8,'m-magic'],['Gaggia G 50 · WMF 1100 S · WMF Peak 50',10,'g-g50 w-1100s w-peak50'],['Saeco Phedra',12,'m-phedra'],['Gaggia G 100',13,'g-g100'],['Gaggia G 300',15,'g-g300'],['WMF 1300 S',19,'w-1300s']];
function subs(o){
 const hl=o.kind==='one'?o.groups[0][1][0].id:'';
 return slide('',mark()+head(t('Подписка на кофе'),esc(t('Кофемашина у вас — вы платите только за кофе')),'')+`<div class="sub2"><div class="hero"><div class="big">3–20 <small>${esc(t('кг кофе в месяц'))}</small></div><p>${esc(t('Заказываете кофе от 3 кг в месяц — мы ставим кофемашину уровня Saeco Lirika, привозим кофе и обслуживаем машину.'))}</p>
 <p style="margin-top:18px;font-size:15px;color:var(--bdi)">${esc(t('Цена кофе по подписке'))}</p><div class="big" style="font-size:44px">14${LANG==='en'?',':'\u00a0'}000 ֏ <small>/ ${esc(t('кг'))}</small></div>
 <div class="calc">${t('Пример: 3 кг × 14 000 ֏ = <b>42 000 ֏ в месяц</b>. Это около 420 чашек эспрессо (7 г на чашку), то есть примерно 20 чашек в рабочий день.')}</div></div>
 <div class="moq"><h3>${esc(t('Чем больше машина, тем больше минимальный заказ'))}</h3><table>${MOQ.map(r=>`<tr${hl&&r[2].split(' ').includes(hl)?' style="color:var(--ac)"':''}><td>${esc(r[0])}</td><td>${r[1]} ${esc(t('кг'))}</td></tr>`).join('')}</table><p class="note">${esc(t('Ориентир. Точный объём, модель и график доставки менеджер фиксирует в договоре.'))}</p></div></div>`);
}
function how(){
 const s=(n,h,p)=>`<div class="st"><b>0${n}</b><h3>${esc(t(h))}</h3><p>${esc(t(p))}</p></div>`;
 const v=(h,p)=>`<div class="exc"><h3 style="margin-top:0">${esc(t(h))}</h3><p>${esc(t(p))}</p></div>`;
 return slide('',mark()+head(t('Как мы работаем'),esc(t('От первой чашки на дегустации до регулярной доставки')),'')+`<div class="steps">${s(1,'Дегустация','Приходите в шоурум: попробуйте кофе и посмотрите машины вживую.')}${s(2,'Подбор','Считаем, сколько чашек в день вам нужно, и подбираем машину и кофе.')}${s(3,'Установка','Привозим, подключаем, настраиваем вкус и обучаем сотрудников.')}${s(4,'Сервис','Привозим кофе по графику, чистим и ремонтируем машины.')}</div>
 <div class="svc">${v('Доставка по Еревану','Привозим кофе и расходники по графику, без отдельных заявок.')}${v('Официальный сервис','Мы официальный представитель Gaggia, WMF, Saeco и Necta и ремонтируем машины этих брендов.')}${v('Шоурум','ул. Грачья Кочара 13, Пн–Пт 09:00–18:00. Покупка кофе и оборудования — в шоуруме.')}</div><div class="gal"><div><img src="${B}img/showroom/sr2.webp" alt=""></div><div><img src="${B}img/showroom/sr3.webp" alt=""></div><div><img src="${B}img/showroom/sr4.webp" alt=""></div></div>`);
}
function bye(){
 return slide('',`<div style="display:flex;gap:40px;align-items:center;margin:auto 0"><img src="${B}img/kp-logo.webp" alt="" style="width:170px;height:170px;filter:var(--lg)"><div><h2 style="font-size:64px">${esc(t('Спасибо!'))}</h2><p class="lead">${esc(t('Ответим на вопросы и подготовим точный расчёт под ваш объём.'))}</p></div></div>
 <div class="ct"><div><h4>${esc(t('Телефон'))}</h4><p>+374 94 26 41 65<br>+374 10 26 41 65<br><span>WhatsApp: +374 94 26 41 65</span></p></div><div><h4>${esc(t('Почта и сайт'))}</h4><p>sales@arahet.com<br>arahet.com<br><span>Instagram · Facebook · LinkedIn</span></p></div><div><h4>${esc(t('Адрес'))}</h4><p>${esc(t('Ереван, ул. Грачья Кочара 13'))}<br><span>${esc(t('Пн–Пт 09:00–18:00'))}</span></p></div></div>
 <p class="note" style="margin-top:-8px">${esc(t('Цены в драмах на дату предложения. Где цены нет, назовём её по запросу.'))}</p>`);
}
const SUBCATS=['coffee','machines','caps','super'];
function build(){
 PN=0;const o=pick();
 const k=o.kind;const one=k==='one'?o.groups[0][1][0]:null;
 let h=cover(o);
 if(k!=='one')h+=about();
 if(k==='coffee'||k==='all'||k==='seg'||(one&&one.cat==='coffee'))h+=coffeeHow();
 if(k==='eq'||k==='all'||k==='seg')h+=eqHow();
 h+=grids(o);
 const subOk=k==='coffee'||k==='eq'||k==='all'||k==='seg'||SUBCATS.includes(k)||(one&&(SUBCATS.includes(one.cat)));
 if(subOk)h+=subs(o);
 h+=how();h+=bye();
 document.getElementById('deck').innerHTML=h;
 document.documentElement.lang=LANG;
 document.title=t('Коммерческое предложение')+' — Arahet';
 fit();
}
function fit(){const w=Math.min(window.innerWidth-24,1280);document.documentElement.style.setProperty('--s',(w/1280).toFixed(4))}
function ui(){
 document.body.className='th-'+TH;
 document.querySelectorAll('#thm button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.th===TH));
 document.querySelectorAll('#lng button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.l===LANG));
 document.querySelectorAll('[data-t]').forEach(e=>e.textContent=t(e.dataset.t));
 const u=new URL(location.href);u.searchParams.set('lang',LANG);u.searchParams.set('th',TH);CO?u.searchParams.set('co',CO):u.searchParams.delete('co');try{history.replaceState(null,'',u)}catch(e){}
 const back=document.getElementById('back');const r=SCOPE==='shop'?'':'#'+SCOPE;back.href=B+r;
}
document.getElementById('thm').addEventListener('click',e=>{const b=e.target.closest('[data-th]');if(b){TH=b.dataset.th;ui()}});
document.getElementById('lng').addEventListener('click',e=>{const b=e.target.closest('[data-l]');if(b){LANG=b.dataset.l;ui();build();scopes()}});
const ci=document.getElementById('co');ci.value=CO;let ct;ci.addEventListener('input',()=>{clearTimeout(ct);ct=setTimeout(()=>{CO=ci.value.trim().slice(0,60);ui();build()},250)});
document.getElementById('pdf').addEventListener('click',()=>{if(window.KP_PREVIEW){const h=document.getElementById('hint');h.textContent=t('В превью печать отключена. На сайте эта кнопка сохраняет PDF.');h.style.color='#C2410C';return}try{if(window.gtag)gtag('event','kp_pdf',{scope:SCOPE})}catch(e){}jpegify();window.print()});
addEventListener('resize',fit);
/* Перед печатью: фото в JPEG нужного размера, чтобы PDF весил в разы меньше */
function jpegify(){document.querySelectorAll('#deck img').forEach(im=>{if(im.dataset.j||!im.complete||!im.naturalWidth||/kp-logo|\.svg/.test(im.src))return;
 const r=im.getBoundingClientRect(),sc=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--s'))||1;
 const w=Math.min(im.naturalWidth,Math.ceil(r.width/sc*2)),h=Math.round(w*im.naturalHeight/im.naturalWidth);if(w<8)return;
 try{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,h);x.drawImage(im,0,0,w,h);im.src=c.toDataURL('image/jpeg',.82);im.dataset.j=1}catch(e){}})}
window.KP_JPEG=jpegify;addEventListener('beforeprint',jpegify);
const SC=document.getElementById('sc');
function scopes(){if(!SC)return;const o=(v,l)=>`<option value="${esc(v)}"${(v===SCOPE+(CF?'|'+CF:''))?' selected':''}>${esc(l)}</option>`;
 let h=o('catalog',t('Весь кофе'))+[['Зерно','Кофе в зёрнах'],['Молотый','Молотый кофе'],['Капсулы','Кофе в капсулах']].map(([k,n])=>o('catalog|'+k,'— '+t(n))).join('');
 h+=o('equipment',t('Всё оборудование'))+EQORD.filter(c=>ALL.some(x=>x.cat===c)).map(c=>o('c-'+c,'— '+catName(c))).join('');
 h+=`<optgroup label="${esc(t('Для бизнеса'))}">`+Object.keys(SEGN).map(k=>o('seg-'+k,segN(k))).join('')+'</optgroup>';
 h+=o('shop',t('Весь каталог'));
 if(/^p-/.test(SCOPE)){const p=ALL.find(x=>x.id===SCOPE.slice(2));if(p)h=o(SCOPE,t('Товар')+': '+p.n)+h}
 SC.innerHTML=h}
if(SC)SC.addEventListener('change',()=>{const [a,b]=SC.value.split('|');SCOPE=a;CF=b||'';const u=new URL(location.href);u.searchParams.set('s',SCOPE);CF?u.searchParams.set('cf',CF):u.searchParams.delete('cf');try{history.replaceState(null,'',u)}catch(e){}ui();build();scrollTo(0,0)});
ui();
document.getElementById('deck').innerHTML=`<p class="load">${esc(t('Готовим предложение…'))}</p>`;
Promise.all([fetch(B+'content/catalog.json',{cache:'no-cache'}).then(r=>r.json()),fetch(B+'js/app.js').then(r=>r.text()).catch(()=>'')]).then(([cat,js])=>{
 try{const m=js.match(/^const D=(\{.*?\});\s*$/m);if(m)D=JSON.parse(m[1])}catch(e){}
 try{(js.match(/^Object\.assign\(D,\{.*\}\);?\s*$/mg)||[]).forEach(l=>{try{Object.assign(D,JSON.parse(l.slice(16,l.lastIndexOf(')'))))}catch(e){}})}catch(e){}
 D['Горячий шоколад']=D['Горячий шоколад']||['Տաք շոկոլադ','Hot chocolate'];
 let EQ0=[],EQIMG={};
 try{const a=js.indexOf('const EQ0=['),b=js.indexOf('].map(r=>({id:r[0]',a);if(a>=0&&b>a)EQ0=JSON.parse(js.slice(a+10,b+1).replace(/'/g,'"'))}catch(e){EQ0=[]}
 try{const m=js.match(/const EQIMG=(\{[^}]*\})/);if(m)EQIMG=JSON.parse(m[1].replace(/'/g,'"'))}catch(e){}
 norm(cat,EQ0,EQIMG);build();scopes();
}).catch(()=>{document.getElementById('deck').innerHTML=`<p class="load">${esc(t('Не удалось загрузить каталог. Обновите страницу.'))}</p>`});
})();
