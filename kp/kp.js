/* Arahet — презентация для скачивания (PDF) по странице сайта.
   Открывается с сайта: kp/?s=<раздел>&lang=ru|hy|en&th=light|espresso|green&co=<компания>
   s: catalog (весь кофе, cf=Зерно|Молотый|Капсулы), equipment (всё оборудование),
      c-<категория> (один раздел), brand-<бренд>, p-<id> (один товар), seg-<решение>, shop (всё).
   ids=<id,id> и ft=<фильтр|фильтр>: только товары, оставшиеся после фильтров. dl=1: сразу скачать PDF.
   Данные: ../content/catalog.json (тот же файл, что у сайта) + переводы D и кофемолки EQ0 из ../js/app.js. */
(()=>{
const Q=new URLSearchParams(location.search);const B=window.KP_BASE||'../';
let LANG=['ru','hy','en'].includes(Q.get('lang'))?Q.get('lang'):(()=>{try{return localStorage.getItem('arahet-lang')||'ru'}catch(e){return 'ru'}})();
if(!['ru','hy','en'].includes(LANG))LANG='ru';
let TH=['light','espresso','green'].includes(Q.get('th'))?Q.get('th'):'light';
let CO=(Q.get('co')||'').slice(0,60);
let IDS=(Q.get('ids')||'').split(',').filter(Boolean),FT=(Q.get('ft')||'').slice(0,120).split('|').filter(Boolean);
let SCOPE=(Q.get('s')||'shop').replace(/^#/,'');let CF=Q.get('cf')||'';
const LI=()=>LANG==='hy'?0:1;
let D={};
const T={
 'На сайт':['Կայք','To website'],'Светлый':['Բաց','Light'],'Эспрессо':['Էսպրեսո','Espresso'],'Классика':['Դասական','Classic'],
 'Для компании':['Ընկերության համար','For company'],'Скачать PDF':['Ներբեռնել PDF','Download PDF'],
 'Файл сохранён. Если загрузка не началась, нажмите:':['Ֆայլը պահպանված է։ Եթե ներբեռնումը չսկսվեց, սեղմեք՝','The file is saved. If the download did not start, press:'],
 'Открыть PDF':['Բացել PDF-ը','Open PDF'],'Собираем PDF: страница':['Հավաքում ենք PDF-ը. էջ','Building the PDF: page'],'из':['/','of'],
 'Не удалось собрать PDF. Попробуйте ещё раз.':['Չհաջողվեց հավաքել PDF-ը։ Փորձեք նորից։','Could not build the PDF. Please try again.'],
 'В этой презентации только то, что было на странице сайта.':['Այս ներկայացման մեջ միայն այն է, ինչ կար կայքի էջում։','This presentation contains only what was on the website page.'],
 'Бренды':['Բրենդներ','Brands'],'Кофе и оборудование':['Սուրճ և սարքավորումներ','Coffee and equipment'],'Выбрано':['Ընտրված է','Selected'],
 'Презентация':['Ներկայացում','Presentation'],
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
 'Цены в драмах на дату презентации. Где цены нет, назовём её по запросу.':['Գները դրամով են՝ ներկայացման ամսաթվով։ Որտեղ գին չկա, կասենք հարցումով։','Prices in AMD as of the presentation date. Where no price is shown, we quote on request.'],
 'Кофе':['Սուրճ','Coffee'],'Оборудование':['Սարքավորումներ','Equipment'],
 'Остальное':['Այլ','Other'],'стр.':['էջ','p.'],
 'Подходит для':['Հարմար է','Suits'],'Характеристики':['Բնութագրեր','Specifications'],
 'Чашек в день':['Բաժակ օրական','Cups per day'],'до':['մինչև','up to'],
 'Под ваш бизнес':['Ձեր բիզնեսի համար','For your business'],
 'В превью печать отключена. На сайте эта кнопка сохраняет PDF.':['Նախադիտման մեջ տպումն անջատված է։ Կայքում այս կոճակը պահպանում է PDF։','Printing is off in this preview. On the website this button saves a PDF.'],'Раздел':['Բաժին','Section'],'Весь кофе':['Ամբողջ սուրճը','All coffee'],'Всё оборудование':['Բոլոր սարքավորումները','All equipment'],'Весь каталог':['Ամբողջ կատալոգը','Whole catalogue'],'Для бизнеса':['Բիզնեսի համար','For business'],'Товар':['Ապրանք','Product'],
 'Готовим презентацию…':['Պատրաստում ենք ներկայացումը…','Preparing the presentation…'],
 'Не удалось загрузить каталог. Обновите страницу.':['Չհաջողվեց բեռնել կատալոգը։ Թարմացրեք էջը։','Could not load the catalogue. Please reload the page.']
};
const t=s=>LANG==='ru'?s:(T[s]?T[s][LI()]:tr(s));
function tr(s){if(!s||LANG==='ru')return s;const k=String(s).replace(/\u00a0/g,' ').trim();const m=k.match(/^(до|от) (.+֏)$/);if(m)return LI()?(m[1]==='до'?'up to ':'from ')+m[2]:m[1]==='до'?'մինչև '+m[2]:m[2]+'-ից';if(T[k])return T[k][LI()];const v=D[k];return v&&v[LI()]?v[LI()]:s}
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fmt=n=>{const s=Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g,LANG==='en'?',':'\u00a0');return s};

const CATN={coffee:'Кофе',machines:'Автоматические кофемашины',caps:'Капсульные кофемашины',super:'Суперавтоматы',pro:'Рожковые профессиональные кофемашины',vending:'Кофейные автоматы',snack:'Снековые автоматы',grinders:'Кофемолки',acc:'Аксессуары',chem:'Химия для кофемашин'};
const CATN2={machines:['Ավտոմատ սրճեքենաներ','Automatic coffee machines'],caps:['Պատիճային սրճեքենաներ','Capsule coffee machines'],super:['Սուպերավտոմատներ','Super-automatic machines'],pro:['Մասնագիտական եղջյուրավոր սրճեքենաներ','Professional espresso machines'],vending:['Սուրճի ավտոմատներ','Coffee vending machines'],snack:['Սնեքի ավտոմատներ','Snack vending machines'],grinders:['Սրճաղացներ','Coffee grinders'],acc:['Աքսեսուարներ','Accessories'],chem:['Սրճեքենաների խնամքի միջոցներ','Cleaning products'],coffee:['Սուրճ','Coffee']};
const catName=k=>LANG==='ru'?CATN[k]:(CATN2[k]?CATN2[k][LI()]:tr(CATN[k]));
const EQORD=['machines','caps','super','pro','vending','snack','grinders','acc','chem'];
const CIMG={coffee:B+'img/nb/sec-cafes.webp',equipment:B+'img/nb/hero.webp',machines:B+'img/m-royal.webp',caps:B+'img/m-smarty.webp',super:B+'img/w-1500sp.webp',pro:B+'img/lsm-2020.webp',vending:B+'img/v-concerto.webp',snack:B+'img/v-g8.webp',grinders:B+'img/lsm-sm97a.webp',acc:B+'img/sc-brita.webp',chem:B+'img/sc-tabs.webp',office:B+'img/nb/sec-offices.webp',cafe:B+'img/nb/sec-cafes.webp',hotel:B+'img/nb/sec-hotels.webp',inst:B+'img/nb/sec-institutions.webp',fuel:B+'img/nb/sec-fuel.webp',vend:B+'img/nb/sec-vending.webp',retail:B+'img/nb/sec-retail.webp'};
const PUN={office:['Офис','Գրասենյակ','Office'],cafe:['Кафе или ресторан','Սրճարան կամ ռեստորան','Café or restaurant'],hotel:['Отель','Հյուրանոց','Hotel'],hospital:['Больница','Հիվանդանոց','Hospital'],gas:['АЗС','Լցակայան','Petrol station']};
/* same ids, purposes and categories as SEGS in js/app.js: [names, purpose, categories] */
const SEG={office:[['Офисы и бизнес-центры','Գրասենյակներ և բիզնես կենտրոններ','Offices and business centres'],'office',['machines','super']],cafe:[['Кафе, рестораны и бары','Սրճարաններ, ռեստորաններ և բարեր','Cafés, restaurants and bars'],'cafe',['pro','grinders','machines']],hotel:[['Отели','Հյուրանոցներ','Hotels'],'hotel',['machines','super','pro']],vend:[['Вендинг и самообслуживание','Վենդինգ և ինքնասպասարկում','Vending and self-service'],'',['vending','snack']],fuel:[['АЗС и магазины у дома','Լցակայաններ և խանութներ','Petrol stations and convenience stores'],'gas',['vending','super']],inst:[['Медицина, образование и производство','Բժշկություն, կրթություն և արտադրություն','Healthcare, education and industry'],'hospital',['vending','snack','super']],retail:[['Розница и дистрибуция','Մանրածախ և դիստրիբուցիա','Retail and distribution'],'',['coffee']]};
const L3=()=>LANG==='ru'?0:LANG==='hy'?1:2;
const bslug=n=>n.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const segN=k=>PUN[k]?PUN[k][L3()]:k;

let ALL=[];
function norm(SRC,EQ0,EQIMG){
 const CM={coffee:'coffee',auto:'machines',machines:'machines',super:'super',vending:'vending',acc:'acc'};
 const it=SRC.products.map(p=>{const cat=p.type==='Профессиональная рожковая'?'pro':CM[p.cat],acc=cat==='acc',k=p.type==='Уточнить'?'Ливанский кофе':p.type;
  const o={id:p.id,cat,b:acc&&!p.fb?'Arahet':p.brand,n:p.name,k,ft:(p.specs||[]).filter(x=>!/: Уточнить$/.test(x)&&!/^Цена за/.test(x)),p:p.price||0,w:p.unit,img:p.img||'',pu:p.pu||[],cmin:p.cupsMin||0,cmax:p.cupsMax||0,milk:p.milk||'',milkNote:p.milkNote||''};
  o.t=acc?'ac':/Капсульн/.test(k)?'cp':/рожков/.test(k)?'pf':/Снеков/.test(k)?'sn':cat==='vending'?'vd':'sa';
  if(o.t==='sn')o.cat='snack';if(o.t==='cp'&&o.cat==='machines')o.cat='caps';if(o.cat==='acc'&&/Средство для ухода/.test(k))o.cat='chem';
  if(o.b==='Gaggia Milano')o.b='Gaggia';return o});
 const gr=(EQ0||[]).filter(r=>r[1]==='grinders').map(r=>({id:r[0],cat:'grinders',b:r[2]==='Gaggia Milano'?'Gaggia':r[2],n:(r[3].startsWith(r[2])?'':r[2]+' ')+r[3],k:r[4],ft:[r[7]].concat((r[8]||[]).map(x=>x[0]+': '+x[1])),p:r[9]||0,w:'',img:EQIMG&&EQIMG[r[0]]||'',pu:['cafe','hotel']}));
 ALL=it.concat(gr);
}
const SUBC='Итальянский и собственный кофе Arahet с доставкой по Еревану. Подберём сорт под ваших гостей и вашу машину.',SUBE='Кофемашины, суперавтоматы и вендинг. Поставим, настроим, обучим и будем обслуживать.';
const pick=()=>{
 const s=SCOPE,only=IDS.length?new Set(IDS):0;let title,sub,img,groups=[],kind;
 const by=c=>ALL.filter(x=>(x.cat===c||(c==='vending'&&s==='c-vending'&&x.cat==='super'))&&(!only||only.has(x.id)));
 if(s==='catalog'||s==='coffee'||s==='c-coffee'){kind='coffee';title='Кофе для вашего бизнеса';sub='Итальянский и собственный кофе Arahet с доставкой по Еревану. Подберём сорт под ваших гостей и вашу машину.';img=CIMG.coffee;
  const cf=by('coffee').filter(x=>!CF||x.k===CF);const fm=[['Зерно','Кофе в зёрнах'],['Молотый','Молотый кофе'],['Капсулы','Кофе в капсулах']];
  fm.forEach(([k,n])=>{const a=cf.filter(x=>x.k===k);if(a.length)groups.push([n,a])});const rest=cf.filter(x=>!fm.some(f=>f[0]===x.k));if(rest.length)groups.push([[...new Set(rest.map(x=>x.k))].join(' · '),rest]);
 }else if(s==='equipment'){kind='eq';title='Кофемашины и оборудование для бизнеса';sub='Кофемашины, суперавтоматы и вендинг. Поставим, настроим, обучим и будем обслуживать.';img=CIMG.equipment;
  EQORD.forEach(c=>{const a=by(c);if(a.length)groups.push([c,a])});
 }else if(/^c-/.test(s)&&CATN[s.slice(2)]){const c=s.slice(2);kind=c;title=CATN[c];sub='Кофемашины, суперавтоматы и вендинг. Поставим, настроим, обучим и будем обслуживать.';img=CIMG[c];groups.push([c,by(c)]);
 }else if(/^p-/.test(s)&&ALL.find(x=>x.id===s.slice(2))){const p=ALL.find(x=>x.id===s.slice(2));kind='one';title=tr(p.n);sub=p.cat==='coffee'?'Итальянский и собственный кофе Arahet с доставкой по Еревану. Подберём сорт под ваших гостей и вашу машину.':'Кофемашины, суперавтоматы и вендинг. Поставим, настроим, обучим и будем обслуживать.';img=p.img?B+p.img:CIMG[p.cat];groups.push(['one',[p]]);
 }else if(/^seg-/.test(s)&&SEG[s.slice(4)]){const g=s.slice(4),[,pu,cats]=SEG[g];kind='seg';title=SEG[g][0][L3()];sub=cats[0]==='coffee'?SUBC:'Всё для хорошего кофе в офисе, кафе и отеле: кофе, машины, сервис.';img=CIMG[g];
  cats.forEach(c=>{const a=by(c).filter(x=>!pu||!x.pu.length||x.pu.includes(pu));if(a.length)groups.push([c,a])});
 }else if(/^brand-/.test(s)&&ALL.some(x=>bslug(x.b)===s.slice(6))){const a=ALL.filter(x=>bslug(x.b)===s.slice(6));kind='brand';title=a[0].b;const cof=a.every(x=>x.cat==='coffee'),eq=a.every(x=>x.cat!=='coffee');sub=cof?SUBC:eq?SUBE:'Всё для хорошего кофе в офисе, кафе и отеле: кофе, машины, сервис.';const im=!cof&&a.find(x=>x.img&&!['acc','chem'].includes(x.cat))||a.find(x=>x.img);img=im?B+im.img:CIMG.equipment;
  ['coffee',...EQORD].forEach(c=>{const l=a.filter(x=>x.cat===c);if(l.length)groups.push([c,l])});
 }else{kind='all';title='Кофе и оборудование для бизнеса';sub='Всё для хорошего кофе в офисе, кафе и отеле: кофе, машины, сервис.';img=CIMG.equipment;
  ['coffee',...EQORD].forEach(c=>{const a=by(c);if(a.length)groups.push([c,a])});}
 return {kind,title,sub,img,groups};
};

/* ---------- slide parts ---------- */
let PN=0,TOTAL=0;
const foot=()=>`<div class="ft"><span><b>ARAHET</b> · ${esc(t('Презентация'))}${CO?' · '+esc(CO):''}</span><span>+374 94 26 41 65 · sales@arahet.com</span><span>${esc(t('стр.'))} ${++PN}</span></div>`;
const mark=()=>`<img class="mk" src="${B}img/kp-logo.webp" alt="">`;
const slide=(cls,inner,noFoot)=>`<div class="sw"><section class="sl ${cls}">${inner}${noFoot?(PN++,''):foot()}</section></div>`;
const head=(eb,h,lead)=>`<div class="eb">${esc(eb)}</div><h2>${h}</h2>${lead?`<p class="lead">${lead}</p>`:''}`;
const HYM=['հունվարի','փետրվարի','մարտի','ապրիլի','մայիսի','հունիսի','հուլիսի','օգոստոսի','սեպտեմբերի','հոկտեմբերի','նոյեմբերի','դեկտեմբերի'];
const today=()=>{if(LANG==='hy'){const d=new Date();return `${d.getDate()} ${HYM[d.getMonth()]}, ${d.getFullYear()} թ.`}const d=new Date();return d.toLocaleDateString(LANG==='hy'?'hy-AM':LANG==='en'?'en-GB':'ru-RU',{day:'numeric',month:'long',year:'numeric'})};
function price(p){
 if(!p.p)return `<div class="pr q">${esc(t('Цена по запросу'))}</div>`;
 if(p.cat==='coffee'){const u=p.w==='кг'?t('за кг'):p.w==='упаковка'?t('за упаковку'):'';return `<div class="pr">${fmt(p.p)} ֏ <small>${esc(u)}</small></div>`}
 return `<div class="pr"><small>${esc(t('от'))}</small> ${fmt(p.p)} ֏</div>`;
}
const imgOf=p=>p.img?`<img src="${B}${esc(p.img)}" alt="" loading="eager">`:`<span class="ini">${esc((p.b||'A')[0])}</span>`;
function feats(p,n){let f=p.ft.slice();if(p.cmax&&!f.some(x=>/чаш/i.test(x)))f.push(t('Чашек в день')+': '+(p.cmin?p.cmin+'–'+p.cmax:t('до')+' '+p.cmax));return f.slice(0,n).map(tr)}
const card=(p,n)=>(n=(p.cat==='acc'||p.cat==='chem'||p.n.length>26)&&n<4?2:n,`<article class="pc"><div class="im">${imgOf(p)}</div><div class="tx"><div class="br">${esc(p.b)}</div><h3>${esc(tr(p.n))}</h3><div class="k">${esc(tr(p.k))}</div><ul>${feats(p,n).map(x=>`<li>${esc(x)}</li>`).join('')}</ul>${price(p)}</div></article>`);

function cover(o){
 const segline=FT.length&&IDS.length?`<div class="kpl" style="color:var(--mu)">${esc(t('Выбрано'))}: ${FT.map(x=>esc(tr(x))).join(' · ')}</div>`:'';
 return slide('cov'+(o.kind==='one'||o.kind==='brand'||(CATN[o.kind]&&o.kind!=='coffee')?' prod':''),`<div class="l"><div class="logo"><img src="${B}img/kp-logo.webp" alt="Arahet"><span>ARAHET<small>Business Coffee Solutions</small></span></div>
 <div class="kpl" style="margin-top:auto">${esc(t('Презентация'))}</div>${segline}<h1 style="margin-top:0">${esc(o.kind==='one'||o.kind==='brand'||o.kind==='seg'?o.title:o.kind==='coffee'||o.kind==='eq'||o.kind==='all'?t(o.title):catName(o.kind))}</h1><p class="sub">${esc(t(o.sub))}</p>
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
/* small neighbouring groups share a slide (up to 6 cards), so a brand with one grinder does not get an almost empty page */
const pack=gs=>gs.reduce((r,[g,a])=>{const l=r[r.length-1];if(l&&CATN[g]&&g!=='coffee'&&!l[0].startsWith('coffee')&&l[1].length+a.length<=6)r[r.length-1]=[l[0]+'+'+g,l[1].concat(a)];else r.push([g,a]);return r},[]);
function grids(o){
 let h='';
 pack(o.groups).forEach(([g,a])=>{
  if(g==='one'){const p=a[0];
   h+=slide('',mark()+`<div class="one"><div class="im">${p.img?`<img src="${B}${esc(p.img)}" alt="">`:`<span class="ini" style="font-size:80px">${esc((p.b||'A')[0])}</span>`}</div><div><div class="eb">${esc(p.b)} · ${esc(catName(p.cat))}</div><h2>${esc(tr(p.n))}</h2><p class="lead">${esc(tr(p.k))}</p><ul>${feats(p,8).map(x=>`<li>${esc(x)}</li>`).join('')}</ul>${p.pu.length?`<p class="note">${esc(t('Подходит для'))}: ${p.pu.map(segN).map(esc).join(', ')}</p>`:''}${price(p).replace('class="pr','class="pr')}</div></div>`);
   return}
  const per=6;const pages=Math.ceil(a.length/per);
  for(let i=0;i<pages;i++){const part=a.slice(i*per,i*per+per);const n=part.length;const cls=a.length<=3?' n'+n:'';
   const name=g.split('+').every(x=>CATN[x])?g.split('+').map(catName).join(' · '):g.split(' · ').map(t).join(' · ');
   h+=slide('',mark()+head(o.kind==='coffee'?t('Кофе'):CATN[g.split('+')[0]]&&g!=='coffee'?t('Оборудование'):t('Каталог'),(name.length>44?`<span style="font-size:30px">${esc(name)}</span>`:esc(name))+(pages>1?` <span style="color:var(--mu);font-weight:600;font-size:24px">${i+1}/${pages}</span>`:''),'')+`<div class="pg${cls}">${part.map(p=>card(p,a.length<=3?5:3)).join('')}</div>`);
  }
 });
 return h;
}
const MOQ=[['Saeco Lirika',3,'m-lirika'],['Saeco Royal',5,'m-royal'],['Saeco Aurora · WMF 950 S · WMF Elevation 10',6,'m-aurora w-950s w-elev10'],['Saeco Magic M2+',8,'m-magic'],['Gaggia G 50 · WMF 1100 S · WMF Peak 50',10,'g-g50 w-1100s w-peak50'],['Saeco Phedra',12,'m-phedra'],['Gaggia G 100',13,'g-g100'],['Gaggia G 300',15,'g-g300'],['WMF 1300 S',19,'w-1300s']];
function subs(o){
 const hl=o.kind==='one'||o.kind==='brand'?new Set(o.groups.flatMap(g=>g[1].map(x=>x.id))):new Set();
 return slide('',mark()+head(t('Подписка на кофе'),esc(t('Кофемашина у вас — вы платите только за кофе')),'')+`<div class="sub2"><div class="hero"><div class="big">3–20 <small>${esc(t('кг кофе в месяц'))}</small></div><p>${esc(t('Заказываете кофе от 3 кг в месяц — мы ставим кофемашину уровня Saeco Lirika, привозим кофе и обслуживаем машину.'))}</p>
 <p style="margin-top:18px;font-size:15px;color:var(--bdi)">${esc(t('Цена кофе по подписке'))}</p><div class="big" style="font-size:44px">14${LANG==='en'?',':'\u00a0'}000 ֏ <small>/ ${esc(t('кг'))}</small></div>
 <div class="calc">${t('Пример: 3 кг × 14 000 ֏ = <b>42 000 ֏ в месяц</b>. Это около 420 чашек эспрессо (7 г на чашку), то есть примерно 20 чашек в рабочий день.')}</div></div>
 <div class="moq"><h3>${esc(t('Чем больше машина, тем больше минимальный заказ'))}</h3><table>${MOQ.map(r=>`<tr${r[2].split(' ').some(x=>hl.has(x))?' style="color:var(--ac)"':''}><td>${esc(r[0])}</td><td>${r[1]} ${esc(t('кг'))}</td></tr>`).join('')}</table><p class="note">${esc(t('Ориентир. Точный объём, модель и график доставки менеджер фиксирует в договоре.'))}</p></div></div>`);
}
function how(){
 const s=(n,h,p)=>`<div class="st"><b>0${n}</b><h3>${esc(t(h))}</h3><p>${esc(t(p))}</p></div>`;
 const v=(h,p)=>`<div class="exc"><h3 style="margin-top:0">${esc(t(h))}</h3><p>${esc(t(p))}</p></div>`;
 return slide('',mark()+head(t('Как мы работаем'),esc(t('От первой чашки на дегустации до регулярной доставки')),'')+`<div class="steps">${s(1,'Дегустация','Приходите в шоурум: попробуйте кофе и посмотрите машины вживую.')}${s(2,'Подбор','Считаем, сколько чашек в день вам нужно, и подбираем машину и кофе.')}${s(3,'Установка','Привозим, подключаем, настраиваем вкус и обучаем сотрудников.')}${s(4,'Сервис','Привозим кофе по графику, чистим и ремонтируем машины.')}</div>
 <div class="svc">${v('Доставка по Еревану','Привозим кофе и расходники по графику, без отдельных заявок.')}${v('Официальный сервис','Мы официальный представитель Gaggia, WMF, Saeco и Necta и ремонтируем машины этих брендов.')}${v('Шоурум','ул. Грачья Кочара 13, Пн–Пт 09:00–18:00. Покупка кофе и оборудования — в шоуруме.')}</div><div class="gal"><div><img src="${B}img/showroom/sr2.webp" alt=""></div><div><img src="${B}img/showroom/sr3.webp" alt=""></div><div><img src="${B}img/showroom/sr4.webp" alt=""></div></div>`);
}
function bye(){
 return slide('',`<div style="display:flex;gap:40px;align-items:center;margin:auto 0"><img src="${B}img/kp-logo.webp" alt="" style="width:170px;height:170px;filter:var(--lg)"><div><h2 style="font-size:64px">${esc(t('Спасибо!'))}</h2><p class="lead">${esc(t('Ответим на вопросы и подготовим точный расчёт под ваш объём.'))}</p></div></div>
 <div class="ct"><div><h4>${esc(t('Телефон'))}</h4><p><a href="tel:+37494264165">+374 94 26 41 65</a><br><a href="tel:+37410264165">+374 10 26 41 65</a><br><span>WhatsApp: +374 94 26 41 65</span></p></div><div><h4>${esc(t('Почта и сайт'))}</h4><p><a href="mailto:sales@arahet.com">sales@arahet.com</a><br><a href="https://arahet.com">arahet.com</a><br><span>Instagram · Facebook · LinkedIn</span></p></div><div><h4>${esc(t('Адрес'))}</h4><p>${esc(t('Ереван, ул. Грачья Кочара 13'))}<br><span>${esc(t('Пн–Пт 09:00–18:00'))}</span></p></div></div>
 <p class="note" style="margin-top:-8px">${esc(t('Цены в драмах на дату презентации. Где цены нет, назовём её по запросу.'))}</p>`);
}
const SUBCATS=['coffee','machines','caps','super'];
/* contacts edited in the site editor (settings.json / Supabase) replace the defaults, as on the site */
let CT={};const sw=h=>{[['+374 94 26 41 65',CT.phone],['sales@arahet.com',CT.email]].forEach(([a,b])=>{if(b&&b!==a)h=h.split(a).join(esc(b))});return h};
function build(){
 PN=0;const o=pick();
 const k=o.kind;const one=k==='one'?o.groups[0][1][0]:null;
 let h=cover(o);
 if(k!=='one')h+=about();
 const cs=new Set(o.groups.flatMap(g=>g[1].map(x=>x.cat))),mach=['machines','caps','super','pro','vending'].filter(c=>cs.has(c));
 if(cs.has('coffee'))h+=coffeeHow();
 if(!one&&mach.length>1)h+=eqHow();
 h+=grids(o);
 if(SUBCATS.some(c=>cs.has(c)))h+=subs(o);
 h+=how();h+=bye();
 document.getElementById('deck').innerHTML=sw(h);
 document.documentElement.lang=LANG;
 document.title='Arahet — '+(FNAME=fname(o));note('');
 fit();
}
/* Latin file name: safe in every browser, mail and messenger */
const FN={coffee:'Coffee',machines:'Automatic-coffee-machines',caps:'Capsule-machines',super:'Super-automatic-machines',pro:'Espresso-machines',vending:'Coffee-vending',snack:'Snack-vending',grinders:'Grinders',acc:'Accessories',chem:'Cleaning-products',catalog:'Coffee',equipment:'Equipment',shop:'Full-catalogue'};
function pdfName(){const s=SCOPE,i=s.indexOf('-'),r=s.slice(i+1),p=s.startsWith('p-')&&ALL.find(x=>x.id===r),b=s.startsWith('brand-')&&ALL.find(x=>bslug(x.b)===r);let n=FN[s]||(s.startsWith('c-')&&FN[r])||(p&&(LANG==='en'?tr(p.n):p.n))||(b&&b.b)||(s.startsWith('seg-')&&SEG[r]&&SEG[r][0][2])||FN.shop;
 if(FT.length&&IDS.length)n+=' '+FT.map(x=>/[^\x00-\x7f]/.test(x)&&D[x]?D[x][1]:x).join(' ');n=n.normalize('NFD').replace(/[^A-Za-z0-9]+/g,'-').replace(/^-|-$/g,'');return (/^Arahet/.test(n)?'':'Arahet-')+n+'-'+LANG+'.pdf'}
let FNAME='';
const fname=o=>o.kind==='one'||o.kind==='brand'||o.kind==='seg'?o.title:o.kind==='coffee'||CATN[o.kind]?catName(o.kind)+(FT.length&&IDS.length?' '+FT.map(tr).join(' '):CF?' '+tr(CF):''):o.kind==='eq'?t('Оборудование'):t('Кофе и оборудование');
function fit(){const w=Math.min(document.documentElement.clientWidth-24,1280);document.documentElement.style.setProperty('--s',(w/1280).toFixed(4))}
function ui(){
 document.body.className='th-'+TH;
 document.querySelectorAll('#lng button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.l===LANG));
 document.querySelectorAll('[data-t]').forEach(e=>e.textContent=t(e.dataset.t));
 const u=new URL(location.href);u.searchParams.set('lang',LANG);u.searchParams.delete('dl');CO?u.searchParams.set('co',CO):u.searchParams.delete('co');try{history.replaceState(null,'',u)}catch(e){}
 const back=document.getElementById('back');const r=SCOPE==='shop'?'':'#'+SCOPE;back.href=B+r;
}
document.getElementById('lng').addEventListener('click',e=>{const b=e.target.closest('[data-l]');if(b){LANG=b.dataset.l;ui();build();scopes()}});
const ci=document.getElementById('co');ci.value=CO;let ct;ci.addEventListener('input',()=>{clearTimeout(ct);ct=setTimeout(()=>{CO=ci.value.trim().slice(0,60);ui();build()},250)});
const hint=document.getElementById('hint'),pdfb=document.getElementById('pdf');
function note(x,url,name){hint.textContent=x||t('В этой презентации только то, что было на странице сайта.');if(url){const a=document.createElement('a');a.href=url;a.target='_blank';a.textContent=t('Открыть PDF');hint.append(' ',a)}}
pdfb.addEventListener('click',()=>makePdf());
/* PDF: every slide is drawn to a 1920x1080 JPEG (html2canvas-pro) and put on its own 16:9 page; links stay clickable */
const lib=()=>window.html2canvas?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement('script');s.src=(window.KP_VENDOR||'vendor/')+'html2canvas-pro.min.js';s.onload=ok;s.onerror=no;document.head.appendChild(s)});
async function makePdf(){if(pdfb.disabled)return;pdfb.disabled=true;hint.classList.add('on');
 try{note(t('Готовим презентацию…'));await lib();await document.fonts.ready;const ims=[...document.querySelectorAll('#deck img')];await Promise.all(ims.map(i=>i.decode().catch(()=>{})));jpegify();await Promise.all(ims.map(i=>i.decode().catch(()=>{})));
  const sl=[...document.querySelectorAll('#deck .sl')],pages=[];
  for(let i=0;i<sl.length;i++){note(`${t('Собираем PDF: страница')} ${i+1} ${t('из')} ${sl.length}`);const el=sl[i],box=el.parentElement,r0=el.getBoundingClientRect(),k=960/r0.width;
   const links=[...el.querySelectorAll('a[href]')].map(a=>{const r=a.getBoundingClientRect();return [a.href,(r.left-r0.left)*k,540-(r.bottom-r0.top)*k,(r.right-r0.left)*k,540-(r.top-r0.top)*k]});
   const c=await html2canvas(el,{scale:1.5,width:1280,height:720,windowWidth:1366,windowHeight:900,backgroundColor:'#ffffff',logging:false,ignoreElements:x=>x.id==='bar'||x.id==='hint'||(x.classList.contains('sw')&&x!==box),onclone:d=>{d.documentElement.style.setProperty('--s','1');d.body.classList.add('cap-pdf')}});
   const b=await new Promise(ok=>c.toBlob(ok,'image/jpeg',.88));pages.push({jpg:new Uint8Array(await b.arrayBuffer()),w:c.width,h:c.height,links});c.width=c.height=0}
  const url=URL.createObjectURL(pdfFile(pages,'Arahet — '+FNAME)),name=pdfName();
  const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();note(t('Файл сохранён. Если загрузка не началась, нажмите:'),url);
  try{(window.dataLayer=window.dataLayer||[]).push({event:'presentation_pdf',scope:SCOPE})}catch(e){}
 }catch(e){console.error(e);note(t('Не удалось собрать PDF. Попробуйте ещё раз.'))}
 pdfb.disabled=false}
function pdfFile(pages,title){const enc=new TextEncoder(),out=[],off=[];let len=0,n=0;const put=x=>{const b=typeof x==='string'?enc.encode(x):x;out.push(b);len+=b.length};
 const obj=(id,head,bin)=>{off[id]=len;put(id+' 0 obj\n'+head);if(bin){put('\nstream\n');put(bin);put('\nendstream')}put('\nendobj\n');n=Math.max(n,id)};
 const hex='FEFF'+[...Array(title.length).keys()].map(i=>title.charCodeAt(i).toString(16).padStart(4,'0')).join('').toUpperCase();
 put('%PDF-1.4\n');put(new Uint8Array([37,226,227,207,211,10]));let id=4;const kids=[];
 pages.forEach(p=>{const pg=id++,im=id++,ct=id++,an=p.links.map(l=>{const i=id++;obj(i,`<</Type/Annot/Subtype/Link/Border[0 0 0]/Rect[${l.slice(1).map(v=>v.toFixed(1)).join(' ')}]/A<</S/URI/URI(${l[0].replace(/[\\()]/g,'\\$&')})>>>>`);return i});kids.push(pg);const c=enc.encode('q 960 0 0 540 0 0 cm /I Do Q');
  obj(pg,`<</Type/Page/Parent 2 0 R/MediaBox[0 0 960 540]/Resources<</XObject<</I ${im} 0 R>>>>/Contents ${ct} 0 R/Annots[${an.map(i=>i+' 0 R').join(' ')}]>>`);
  obj(im,`<</Type/XObject/Subtype/Image/Width ${p.w}/Height ${p.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${p.jpg.length}>>`,p.jpg);obj(ct,`<</Length ${c.length}>>`,c)});
 obj(1,'<</Type/Catalog/Pages 2 0 R/ViewerPreferences<</DisplayDocTitle true>>>>');obj(2,`<</Type/Pages/Count ${kids.length}/Kids[${kids.map(k=>k+' 0 R').join(' ')}]>>`);obj(3,`<</Title<${hex}>/Author(Arahet)>>`);
 const x=len;put(`xref\n0 ${n+1}\n0000000000 65535 f \n`);for(let i=1;i<=n;i++)put(String(off[i]).padStart(10,'0')+' 00000 n \n');put(`trailer\n<</Size ${n+1}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${x}\n%%EOF`);
 return new Blob(out,{type:'application/pdf'})}
addEventListener('resize',fit);
/* Перед печатью: фото в JPEG нужного размера, чтобы PDF весил в разы меньше */
function rasterLogos(){document.querySelectorAll('#deck .logos img').forEach(im=>{if(im.dataset.j||!im.naturalWidth)return;const W=336,H=104,k=Math.min(W/im.naturalWidth,H/im.naturalHeight),w=im.naturalWidth*k,h=im.naturalHeight*k;try{const c=document.createElement('canvas');c.width=W;c.height=H;c.getContext('2d').drawImage(im,(W-w)/2,(H-h)/2,w,h);im.src=c.toDataURL('image/png');im.dataset.j=1}catch(e){}})}
function jpegify(){rasterLogos();document.querySelectorAll('#deck img').forEach(im=>{if(im.dataset.j||!im.complete||!im.naturalWidth||/kp-logo|\.svg/.test(im.src))return;
 const r=im.getBoundingClientRect(),sc=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--s'))||1;
 const w=Math.min(im.naturalWidth,Math.ceil(r.width/sc*2)),h=Math.round(w*im.naturalHeight/im.naturalWidth);if(w<8)return;
 try{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');const mu=getComputedStyle(im).mixBlendMode==='multiply';x.fillStyle=mu?getComputedStyle(im.parentElement).backgroundColor:'#fff';x.fillRect(0,0,w,h);if(mu)x.globalCompositeOperation='multiply';x.drawImage(im,0,0,w,h);im.src=c.toDataURL('image/jpeg',.9);im.dataset.j=1;im.style.mixBlendMode='normal'}catch(e){}})}
window.KP_JPEG=jpegify;addEventListener('beforeprint',jpegify);
const SC=document.getElementById('sc');
function scopes(){if(!SC)return;const o=(v,l)=>`<option value="${esc(v)}"${(v===SCOPE+(CF?'|'+CF:''))?' selected':''}>${esc(l)}</option>`;
 let h=o('catalog',t('Весь кофе'))+[['Зерно','Кофе в зёрнах'],['Молотый','Молотый кофе'],['Капсулы','Кофе в капсулах']].map(([k,n])=>o('catalog|'+k,'— '+t(n))).join('');
 h+=o('equipment',t('Всё оборудование'))+EQORD.filter(c=>ALL.some(x=>x.cat===c)).map(c=>o('c-'+c,'— '+catName(c))).join('');
 h+=`<optgroup label="${esc(t('Для бизнеса'))}">`+Object.keys(SEG).map(k=>o('seg-'+k,SEG[k][0][L3()])).join('')+'</optgroup>';
 {const bs=[...new Set(ALL.map(x=>x.b))].filter(b=>b&&b!=='Под модель'&&b!=='Cho').sort();h+=`<optgroup label="${esc(t('Бренды'))}">`+bs.map(b=>o('brand-'+bslug(b),b)).join('')+'</optgroup>'}
 h=o('shop',t('Весь каталог'))+h;
 if(/^p-/.test(SCOPE)){const p=ALL.find(x=>x.id===SCOPE.slice(2));if(p)h=o(SCOPE,t('Товар')+': '+p.n)+h}
 SC.innerHTML=h}
if(SC)SC.addEventListener('change',()=>{const [a,b]=SC.value.split('|');SCOPE=a;CF=b||'';IDS=[];FT=[];const u=new URL(location.href);u.searchParams.set('s',SCOPE);u.searchParams.delete('ids');u.searchParams.delete('ft');CF?u.searchParams.set('cf',CF):u.searchParams.delete('cf');try{history.replaceState(null,'',u)}catch(e){}ui();build();scrollTo(0,0)});
ui();
document.getElementById('deck').innerHTML=`<p class="load">${esc(t('Готовим презентацию…'))}</p>`;
const gj=(u,ms)=>{const ac=new AbortController(),tm=ms&&setTimeout(()=>ac.abort(),ms);return fetch(u,{cache:'no-cache',signal:ac.signal}).then(r=>r.ok?r.json():null).catch(()=>null).finally(()=>clearTimeout(tm))};
const SB='https://gjpzofjgrmqxtsppjdpo.supabase.co/rest/v1/site_content?select=key,data&apikey=sb_publishable_-eJR4l9VLD8qhDlb5PpOUA_tUVCrPh0';
Promise.all([gj(B+'content/catalog.json'),fetch(B+'js/app.js').then(r=>r.text()).catch(()=>''),window.KP_PREVIEW?null:gj(SB,1500),gj(B+'content/settings.json')]).then(([cat,js,pubs,set])=>{
 const pub={};if(Array.isArray(pubs))pubs.forEach(x=>{pub[x.key]=x.data});if(pub.catalog&&pub.catalog.products)cat=pub.catalog;CT=Object.assign({},set&&set.contacts,pub.settings&&pub.settings.contacts);
 try{const m=js.match(/^const D=(\{.*?\});\s*$/m);if(m)D=JSON.parse(m[1])}catch(e){}
 try{(js.match(/^Object\.assign\(D,\{.*\}\);?\s*$/mg)||[]).forEach(l=>{try{Object.assign(D,JSON.parse(l.slice(16,l.lastIndexOf(')'))))}catch(e){}})}catch(e){}
 D['Горячий шоколад']=D['Горячий шоколад']||['Տաք շոկոլադ','Hot chocolate'];
 let EQ0=[],EQIMG={};
 try{const a=js.indexOf('const EQ0=['),b=js.indexOf('].map(r=>({id:r[0]',a);if(a>=0&&b>a)EQ0=JSON.parse(js.slice(a+10,b+1).replace(/'/g,'"'))}catch(e){EQ0=[]}
 try{const m=js.match(/const EQIMG=(\{[^}]*\})/);if(m)EQIMG=JSON.parse(m[1].replace(/'/g,'"'))}catch(e){}
 norm(cat,EQ0,EQIMG);build();scopes();if(Q.get('dl')&&!window.KP_PREVIEW)makePdf();
}).catch(()=>{document.getElementById('deck').innerHTML=`<p class="load">${esc(t('Не удалось загрузить каталог. Обновите страницу.'))}</p>`});
})();
