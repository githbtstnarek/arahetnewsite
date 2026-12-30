---
version: alpha
name: Arahet
description: Тёплый «кофейный» минимализм для B2B-кофейной компании из Еревана. Фото кофе и машин, эспрессо-тёмные полосы, один оранжевый акцент для действий.
colors:
  primary: "#C2410C"
  primary-hover: "#9A3412"
  ink: "#26221F"
  muted: "#665E57"
  line: "#E7E0D8"
  paper: "#FFFFFF"
  surface: "#FFFFFF"
  soft: "#F7F5F2"
  espresso: "#1B120D"
  on-espresso: "#D6C8BC"
  crema: "#FF9A5C"
  badge: "#FF6A1F"
  success: "#1D6B36"
  dark-bg: "#16100C"
  dark-ink: "#F3ECE6"
  dark-muted: "#B9AA9E"
  dark-line: "#33261E"
typography:
  display:
    fontFamily: Sofia Sans Extra Condensed
    fontSize: 68px
    fontWeight: 700
    lineHeight: 1.02
    letterSpacing: "-0.02em"
  h2:
    fontFamily: Sofia Sans Extra Condensed
    fontSize: 36px
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.02em"
  h3:
    fontFamily: Sofia Sans Extra Condensed
    fontSize: 22px
    fontWeight: 600
    lineHeight: 1.08
    letterSpacing: "-0.02em"
  body:
    fontFamily: Onest
    fontSize: 17px
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "-0.006em"
  body-sm:
    fontFamily: Onest
    fontSize: 15px
    fontWeight: 400
    lineHeight: 1.5
  eyebrow:
    fontFamily: Onest
    fontSize: 14px
    fontWeight: 600
    lineHeight: 1.5
  nav:
    fontFamily: Onest
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.4
  button:
    fontFamily: Onest
    fontSize: 15px
    fontWeight: 600
    lineHeight: 1
  badge:
    fontFamily: Onest
    fontSize: 12px
    fontWeight: 800
    lineHeight: 1.5
    letterSpacing: "0.06em"
rounded:
  sm: 10px
  md: 18px
  lg: 20px
  pill: 999px
spacing:
  xs: 8px
  sm: 12px
  md: 24px
  lg: 64px
  xl: 96px
  container: 1240px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    typography: "{typography.button}"
    rounded: "{rounded.pill}"
    height: 42px
    padding: 0 18px
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
    textColor: "{colors.surface}"
  button-primary-large:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    rounded: "{rounded.pill}"
    height: 54px
    padding: 0 28px
  button-outline-on-dark:
    backgroundColor: "{colors.espresso}"
    textColor: "{colors.surface}"
    rounded: "{rounded.pill}"
    height: 44px
    padding: 0 22px
  text-link:
    textColor: "{colors.primary}"
    typography: "{typography.body-sm}"
  card:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: 24px
  photo-tile:
    backgroundColor: "{colors.espresso}"
    textColor: "{colors.surface}"
    rounded: "{rounded.md}"
  band-soft:
    backgroundColor: "{colors.soft}"
    textColor: "{colors.ink}"
    padding: 64px 0
  band-dark:
    backgroundColor: "{colors.espresso}"
    textColor: "{colors.on-espresso}"
    padding: 96px 0
  eyebrow-on-dark:
    backgroundColor: "{colors.espresso}"
    textColor: "{colors.crema}"
    typography: "{typography.eyebrow}"
  badge-new:
    backgroundColor: "{colors.badge}"
    textColor: "{colors.ink}"
    typography: "{typography.badge}"
    rounded: "{rounded.pill}"
  body-text:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.muted}"
    typography: "{typography.body}"
  header:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.nav}"
    height: 77px
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: 44px
  status-ok:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.success}"
  page-dark:
    backgroundColor: "{colors.dark-bg}"
    textColor: "{colors.dark-ink}"
  page-dark-muted:
    backgroundColor: "{colors.dark-bg}"
    textColor: "{colors.dark-muted}"
  divider:
    backgroundColor: "{colors.line}"
    textColor: "{colors.ink}"
  divider-dark:
    backgroundColor: "{colors.dark-line}"
    textColor: "{colors.dark-ink}"
---

## Overview

Arahet продаёт кофе, кофемашины, вендинг и сервис бизнесу в Армении с 2003 года. Сайт работает как витрина с ценами и ведёт к трём действиям: заявка, визит в шоурум, звонок или мессенджер. Онлайн-покупки и корзины нет.

Стиль: светлые страницы, крупные фотографии кофе и машин, тёмные «эспрессо» полосы для CoffeeTech, сервиса и шоурума. Один оранжевый цвет отвечает за все действия. Текст простой: сайт должен понять человек, который ничего не знает о кофе.

Это описание уже работающего сайта (утверждён 15.12.2026). Новые блоки и правки делаются в этой системе. Расположение блоков и кнопок не меняется.

## Colors

- **Primary (#C2410C):** все главные кнопки («Получить предложение», «Решения для бизнеса»), текстовые ссылки со стрелкой, активные состояния. Больше нигде.
- **Ink (#26221F) и Muted (#665E57):** заголовки и основной текст. Серый текст абзацев на белом проходит WCAG AA.
- **Paper (#FFFFFF), Soft (#F7F5F2), Surface (#FFFFFF):** фоны страниц, светлых полос и карточек.
- **Espresso (#1B120D):** тёмные полосы, блок шоурума, подвал, полоса меню сверху.
- **Crema (#FF9A5C):** только надзаголовки на тёмном фоне. На светлом фоне не использовать, контраст слабый.
- **Badge (#FF6A1F):** метка «Новинка».
- **Тёмная тема:** фон #16100C, текст #F3ECE6, вторичный #B9AA9E, линии #33261E. Кнопки #C2410C, ссылки и иконки #FF9A5C.

## Typography

Два шрифта с 2026-12-24 на всём сайте, как в «Подписке»: заголовки Sofia Sans Extra Condensed 800, текст Onest, армянский Noto Sans Armenian. Файлы лежат в fonts/. Заголовки, меню и кнопки набраны в верхнем регистре, длинные тексты и характеристики обычным.

- **Sofia Sans Extra Condensed 800, верхний регистр:** заголовки. H1 68px на компьютере, внутренние страницы H1 56px, H2 36px, H3 22px; на телефоне H1 34px (главная 40px), H2 28px, H3 20px, межбуквенный −0.005em. Заголовки разделов заканчиваются точкой («Кофе для любого бизнеса.»).
- **Onest:** основной текст 17px, мелкий текст 15px, меню 13.5px/700 от 1440px, уже — 12.5px (пункт «Подписка» 900 на светло-оранжевой плашке), кнопки 15px/600.
- Мельче 11px текст не ставить (подписи нижнего меню 12px, на экранах уже 375px 11px, уже 340px 10.5px).
- Армянский текст длиннее: меню на армянском идёт 13px с меньшими отступами, это заложено в CSS.

## Layout

- Контейнер 1240px, поля по бокам от 16px до 56px (`clamp(16px, 4vw, 56px)`).
- Отступы полос: 64px для светлых, 96px для тёмных.
- Сетка карточек решений: 3 колонки на компьютере, 1 на телефоне.
- Меню целиком видно от 1100–1280px (зависит от языка), ниже появляется бургер и полноэкранное меню.
- Первый экран (30.12.2026, по макету): текст слева на эспрессо, фото чашки справа занимает 72% ширины, знак Arahet в углу фото; на телефоне фото сверху, текст и обе кнопки снизу в одну строку.
- На экранах до 820px кнопка связи стоит в шапке слева от языка, на компьютере парит в правом нижнем углу.
- Карточка товара на телефоне: фото слева, справа название, цена и характеристики, кнопки внизу на всю ширину. Одинаково в каталоге, на страницах брендов и решений.
- Сравнение на телефоне: подпись параметра над значениями; от трёх моделей столбцы по 150px листаются вбок. Названия моделей закрепляются при прокрутке, если модели помещаются по ширине.
- Отступ от шапки до «хлебных крошек»: 28px на компьютере, 16px на телефоне, на всех внутренних страницах.
- На телефоне снизу панель из пяти вкладок: Главная, Каталог, Подбор, Сравнение, О нас.

## Elevation & Depth

Тени почти не используются. Карточки отделяются тонкой линией #E7E0D8 и фоном Paper. Выпадающее меню в шапке даёт одну мягкую тень вниз. Цветных свечений не добавлять.

## Shapes

- Кнопки и поля ввода: пилюля (999px).
- Карточки: 20px. Фото-плитки: 18px. Поля в CRM и админке: 10px.
- Иконки линейные, 1.5–2px.

## Components

- **Главная кнопка:** заливка Primary, белый текст, высота 42px (54px в первом экране). Одна главная кнопка на экран.
- **Вторая кнопка:** тонкая обводка без заливки. На тёмном фоне обводка белая.
- **Текстовая ссылка:** Primary, со стрелкой «→».
- **Карточка:** фон Paper, линия 1px, радиус 20px, отступ 24px.
- **Фото-плитка:** фото на всю плитку, затемнение снизу, белая подпись.
- **Форма:** поля-пилюли, подпись под ошибкой у своего поля, сообщение «Заявка отправлена» только после ответа сервера.
- **CRM и админка:** тот же цвет акцента и шрифт, бежевый фон, вкладки-пилюли с обводкой у активной.

## Motion

- Первый экран: фото плавно садится за 1.8 с, строки поднимаются на 22px одна за другой. Один раз за загрузку страницы.
- Карточки и плитки поднимаются на 26px при прокрутке (CSS view-timeline, без JS). Прозрачность не меняется.
- Нажатие кнопки: scale(.98). При prefers-reduced-motion движения нет.

## Do's and Don'ts

- Делать: объяснять простыми словами, что это и зачем (например, «Накипь — налёт от жёсткой воды»).
- Делать: показывать цену как «от … ֏», а там, где цены нет, кнопку «Запросить цену».
- Делать: проверять каждую правку на русском, армянском и английском и на телефоне 390px.
- Не делать: двигать кнопки и блоки, менять макет.
- Не делать: добавлять второй цвет акцента, градиенты, свечения, фиолетовый.
- Не делать: корзину и онлайн-оплату (продажа через шоурум).
- Не делать: подписи «демо» на публичных страницах без договорённости.
