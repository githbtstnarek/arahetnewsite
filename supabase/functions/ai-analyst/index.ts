// Arahet AI Analyst: Telegram bot, scheduled reports, hot-visitor alerts, platform collectors, admin API.
// Runs as a Supabase Edge Function (free tier). No paid APIs. Secrets come from function secrets
// (Supabase Dashboard → Edge Functions → Secrets) or the service-role-only table ai_private.
// Every number in a report comes from stored data. Lines marked «Предположение» are rule-based guesses.
import qrcode from "./qr.ts";
const SB = Deno.env.get("SUPABASE_URL")!;
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY") || "";
// Function secrets win; otherwise keys saved from the CRM panel (ai_private 'secret:<NAME>', service-role only).
let SEC: Record<string, string> = {}; let SEC_AT = 0;
const env = (k: string) => (Deno.env.get(k) || SEC[k] || "").trim();
async function loadSecrets() {
  if (Date.now() - SEC_AT < 60e3) return;
  try { const r = await fetch(Deno.env.get("SUPABASE_URL") + "/rest/v1/ai_private?select=k,v&k=like.secret:*", { headers: { apikey: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, Authorization: "Bearer " + Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") } });
    if (r.ok) { const m: Record<string, string> = {}; for (const x of await r.json()) m[String(x.k).slice(7)] = x.v; SEC = m; SEC_AT = Date.now(); } } catch { /* keep previous */ }
}
const SITE = (Deno.env.get("SITE_URL") || "").trim() || "https://githbtstnarek.github.io/arahetnewsite/";
const TZ = "Asia/Yerevan";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-ai-token", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });

/* ---------------- database (service role) ---------------- */
async function db(path: string, opt: RequestInit = {}, token = SRK): Promise<any> {
  const r = await fetch(SB + "/rest/v1/" + path, { ...opt, headers: { apikey: SRK, Authorization: "Bearer " + token, "Content-Type": "application/json", Prefer: "return=representation", ...(opt.headers || {}) } });
  const t = await r.text();
  if (!r.ok) throw new Error("db " + r.status + " " + t.slice(0, 300));
  return t ? JSON.parse(t) : null;
}
const rpc = (fn: string, args: Record<string, unknown> = {}, token = SRK) => db("rpc/" + fn, { method: "POST", body: JSON.stringify(args) }, token);
async function priv(k: string): Promise<string | null> { const r = await db("ai_private?select=v&k=eq." + encodeURIComponent(k)); return r?.[0]?.v ?? null; }
async function setPriv(k: string, v: string | null) {
  if (v === null) return db("ai_private?k=eq." + encodeURIComponent(k), { method: "DELETE" });
  return db("ai_private?on_conflict=k", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ k, v, updated_at: new Date().toISOString() }) });
}
const eq = (a: string, b: string) => { if (!a || !b || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const rnd = (n = 16) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, "0")).join("");

/* ---------------- dates (Yerevan, UTC+4, no DST) ---------------- */
const ymd = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: TZ });
const startOf = (s: string) => new Date(s + "T00:00:00+04:00");
const addDays = (s: string, n: number) => ymd(new Date(startOf(s).getTime() + n * 864e5 + 3600e3));
function period(kind: string, today = ymd(new Date())): [string, string] {
  if (kind === "day") return [addDays(today, -1), today];
  if (kind === "today") return [today, addDays(today, 1)];
  if (kind === "week") { const wd = (new Date(today + "T12:00:00Z").getUTCDay() + 6) % 7; const end = addDays(today, -wd); return [addDays(end, -7), end]; }
  if (kind === "7d") return [addDays(today, -7), today];
  if (kind === "30d") return [addDays(today, -30), today];
  const end = today.slice(0, 8) + "01"; const prev = addDays(end, -1).slice(0, 8) + "01"; return [prev, end];
}
const ru = (s: string) => s.split("-").reverse().join(".");
const span = (a: string, b: string) => addDays(a, 1) === b ? ru(a) : ru(a) + "–" + ru(addDays(b, -1));
const n = (v: any) => Number(v || 0).toLocaleString("ru-RU");
const pct = (a: number, b: number) => b ? (a / b * 100).toFixed(1) + "%" : "—";
const delta = (a: number, b: number) => !b ? (a ? "(в прошлом периоде 0)" : "") : `(${a >= b ? "+" : ""}${Math.round((a / b - 1) * 100)}% к прошлому периоду)`;
const EVRU: Record<string, string> = { session_start: "начал визит", page_view_spa: "открыл страницу", page_time: "время на странице", view_item: "открыл товар", price_view: "увидел цену", compare_open: "открыл сравнение", compare_add: "добавил в сравнение", sub_calc: "считал подписку", picker_done: "прошёл подбор", cta_request: "нажал «Заявка/Аренда»", kp_download: "скачал КП", demo_click: "тест-драйв", click_phone: "нажал на телефон", click_whatsapp: "нажал WhatsApp", click_telegram: "нажал Telegram", click_email: "нажал на почту", messenger_menu: "открыл мессенджеры", form_start: "начал форму", form_field: "заполнил поле", form_abandon: "бросил форму", lead_submit: "ОТПРАВИЛ ЗАЯВКУ", scroll_depth: "прокрутил", lang_switch: "сменил язык", js_error: "ошибка JS", exit_popup_show: "попап ухода", filter: "фильтр", search: "поиск", click: "клик", web_vitals: "скорость", explainer_open: "открыл пояснение", newsletter_subscribe: "подписался на рассылку" };

/* ---------------- telegram ---------------- */
async function tg(method: string, body: Record<string, unknown> | FormData) {
  const tok = env("TG_TOKEN"); if (!tok) throw new Error("TG_TOKEN не задан");
  const r = await fetch(`https://api.telegram.org/bot${tok}/${method}`, body instanceof FormData ? { method: "POST", body } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) throw new Error("telegram " + (j.description || r.status));
  return j.result;
}
// Where an answer goes. A string is a plain chat. An object is a question asked in the team group: only the asker may
// see the answer (Telegram ephemeral message; if refused, a private chat; if the bot can't write there, a hint without data).
type Dest = string | { chat: string; user: string; eph?: number; mode?: "dm" | "off" };
async function deliver(to: Dest, method: string, fields: Record<string, unknown>) {
  const send = (extra: Record<string, unknown>) => {
    const all = { ...fields, ...extra };
    if (!Object.values(all).some((v) => v instanceof Blob)) return tg(method, all);
    const f = new FormData();
    for (const [k, v] of Object.entries(all)) { if (v instanceof Blob) f.append(k, v, String(fields.file_name || "file")); else if (k !== "file_name") f.append(k, typeof v === "object" ? JSON.stringify(v) : String(v)); }
    return tg(method, f);
  };
  if (typeof to === "string") return send({ chat_id: to });
  if (to.mode === "off") return;
  if (!to.mode) {
    const only = { chat_id: to.chat, ephemeral_message_parameters: { receiver_user_id: Number(to.user) } };
    for (const extra of to.eph ? [{ ...only, reply_parameters: { ephemeral_message_id: to.eph } }, only] : [only]) {
      try {
        const sent = await send(extra);
        if (sent?.ephemeral_message_id) return;
        if (sent?.message_id) await tg("deleteMessage", { chat_id: to.chat, message_id: sent.message_id }); // became public: take it back
        break;
      } catch (e) { console.warn("ephemeral", String(e)); }
    }
    to.mode = "dm";
  }
  try { await send({ chat_id: to.user }); }
  catch (e) {
    console.warn("dm", String(e)); to.mode = "off"; const bot = await priv("tg_bot_username");
    await tg("sendMessage", { chat_id: to.chat, text: "Отвечаю так, чтобы ответ видел только спросивший. Откройте меня в личных сообщениях, нажмите «Старт» и повторите вопрос. В группе пишите от своего имени, не анонимно.", reply_markup: bot ? { inline_keyboard: [[{ text: "Открыть бота", url: `https://t.me/${bot}?start=login` }]] } : undefined });
  }
}
async function say(chat: Dest, text: string) {
  const parts: string[] = []; let t = text;
  while (t.length > 3900) { const cut = t.lastIndexOf("\n", 3900) > 2000 ? t.lastIndexOf("\n", 3900) : 3900; parts.push(t.slice(0, cut)); t = t.slice(cut); }
  parts.push(t);
  for (const p of parts) await deliver(chat, "sendMessage", { text: p, link_preview_options: { is_disabled: true }, protect_content: true });
}
async function sendFile(chat: Dest, name: string, text: string) {
  await deliver(chat, "sendDocument", { protect_content: true, document: new Blob([text], { type: "text/plain;charset=utf-8" }), file_name: name });
}

/* ---------------- report text ---------------- */
type Stats = Record<string, any>;
const top = (arr: any[], k = "k", v = "n", lim = 5) => (arr || []).slice(0, lim).map((x) => `${x[k]} — ${n(x[v])}`).join("; ") || "нет данных";
const obj = (o: Record<string, number>) => Object.entries(o || {}).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${n(v)}`).join(", ") || "нет данных";

function hypotheses(s: Stats, daily: any[] = []): string[] {
  const h: string[] = []; const ses = s.sessions || 0;
  if (ses < 30) h.push(`Выборка маленькая (визитов: ${ses}): выводы ниже ненадёжны, это ориентиры для проверки.`);
  const ex = (s.exits || [])[0]; if (ex && ses >= 5 && ex.n / ses > 0.3) h.push(`Предположение: на странице «${ex.k}» заканчивается ${pct(ex.n, ses)} визитов без заявки. Проверьте, есть ли там понятный следующий шаг (кнопка, цена, контакт). Смотрите записи Clarity с этой страницы.`);
  for (const f of (s.form_abandon || []).slice(0, 2)) h.push(`Факт: форму «${f.form}» бросали ${f.n} раз на поле «${f.field || "?"}». Предположение: поле мешает. Проверьте, обязательно ли оно.`);
  const lcp = Number(s.vitals?.LCP || 0); if (lcp > 2500) h.push(`Факт: LCP (p75) ${Math.round(lcp)} мс, норма Google до 2500. Рекомендация: облегчить первый экран и картинки.`);
  const cls = Number(s.vitals?.CLS || 0); if (cls > 0.1) h.push(`Факт: CLS (p75) ${cls}, норма до 0.1: блоки «прыгают» при загрузке.`);
  if ((s.errors || []).length) h.push(`Факт: ошибок JavaScript — ${(s.errors as any[]).reduce((a, e) => a + e.n, 0)}. Самая частая: «${s.errors[0].msg}». Это техническая проблема, её нужно исправить.`);
  if (s.uptime?.fail) h.push(`Факт: мониторинг ${s.uptime.fail} раз из ${s.uptime.checks} не смог открыть сайт.`);
  if (s.search_empty) h.push(`Факт: ${s.search_empty} поисков без результатов. Рекомендация: добавить синонимы и популярные запросы в каталог.`);
  const dev = s.devices || {}; const mob = (dev.phone || 0), all = Object.values(dev).reduce((a: number, b: any) => a + b, 0) as number;
  if (all >= 10 && mob / all > 0.6 && (s.contacts || 0) + (s.leads || 0) === 0) h.push(`Предположение: ${pct(mob, all)} визитов с телефона, но контактов и заявок нет. Проверьте мобильную версию: видны ли кнопки звонка и WhatsApp.`);
  const p = s.prev || {}; if ((p.sessions || 0) >= 10 && ses && Math.abs(ses / p.sessions - 1) > 0.4) h.push(`Аномалия (факт): визитов ${ses} против ${p.sessions} в прошлом периоде. Проверьте рекламу, публикации и работу сайта в эти дни.`);
  if (daily.length >= 8) {
    const last = daily[daily.length - 1], prev = daily.slice(-15, -1); const m = prev.reduce((a, d) => a + d.sessions, 0) / prev.length;
    const sd = Math.sqrt(prev.reduce((a, d) => a + (d.sessions - m) ** 2, 0) / prev.length) || 1;
    if (Math.abs(last.sessions - m) / sd > 2.5 && m >= 3) h.push(`Аномалия (факт): ${ru(last.day)} визитов ${last.sessions} при среднем ${m.toFixed(1)} за 2 недели.`);
  }
  const lost = (s.lost || []).filter((x: any) => x.score >= 70);
  if (lost.length) h.push(`Потенциально потерянные (факт: высокий балл, заявки нет): ${lost.length}. Причины ниже — это предположения по последнему визиту.`);
  const it = (s.items || [])[0]; if (it && it.views >= 3) h.push(`Прогноз интереса (предположение по тренду): чаще всего смотрят «${it.k}» (${it.views} просмотров). Стоит проверить наличие и подготовить КП по этой модели.`);
  return h;
}

function siteBlock(s: Stats) {
  const p = s.prev || {};
  return [
    `Сайт: визиты ${n(s.sessions)} ${delta(s.sessions, p.sessions)}, посетители ${n(s.visitors)} (с согласием на историю: ${n(s.visitors_consent)}, вернулись: ${n(s.returning)}).`,
    `Заявки: ${n(s.leads)} с сайта (в CRM за период: ${n(s.leads_crm)}). Начали форму: ${n(s.form_starts)}. Клики по контактам: ${n(s.contacts)} (${obj(s.contacts_by)}).`,
    `Конверсия визит → заявка: ${pct(s.leads, s.sessions)}; визит → контакт: ${pct(s.contacts, s.sessions)}.`,
    `Просмотры товаров: ${n(s.item_views)} ${delta(s.item_views, p.item_views)}. Топ: ${top(s.items, "k", "views", 5)}.`,
    `Источники: ${top(s.sources, "k", "n", 6)}.`,
    (s.campaigns || []).length ? `Кампании/публикации (UTM): ${top(s.campaigns, "k", "n", 5)}.` : "",
    `Устройства: ${obj(s.devices)}. Языки: ${obj(s.langs)}.`,
    (s.tz || []).length ? `География (часовой пояс браузера): ${top(s.tz, "k", "n", 5)}.` : "",
    `Воронка (самый дальний шаг): ${obj(s.funnel)}.`,
    `Lead scoring: профилей ${n(s.scores?.n)}, средний балл ${s.scores?.avg ?? 0}, ≥70: ${n(s.scores?.hot)}.`,
  ].filter(Boolean).join("\n");
}
function platformBlock(rows: any[]) {
  if (!rows?.length) return "Платформы: данных за период нет (не подключены или ещё не собирались).";
  const by: Record<string, any[]> = {}; rows.forEach((r) => (by[r.platform] = by[r.platform] || []).push(r));
  return Object.entries(by).map(([p, rs]) => {
    const ok = rs.filter((r) => r.status === "ok"); if (!ok.length) return `${p}: ошибка — ${rs[rs.length - 1].note || rs[rs.length - 1].status}`;
    const m = ok[ok.length - 1].metrics || {}; const sum: Record<string, number> = {};
    ok.forEach((r) => Object.entries(r.metrics?.totals || {}).forEach(([k, v]) => { if (typeof v === "number") sum[k] = (sum[k] || 0) + v; }));
    const snap = Object.entries(m.snapshot || {}).map(([k, v]) => `${k} ${n(v)}`).join(", ");
    return `${p}: ${Object.entries(sum).map(([k, v]) => `${k} ${n(Math.round(v * 100) / 100)}`).join(", ") || "—"}${snap ? "; на дату: " + snap : ""} (дней с данными: ${ok.length})`;
  }).join("\n");
}
function seoBlock(rows: any[]) {
  const g = rows.filter((r) => r.platform === "Search Console" && r.status === "ok"); if (!g.length) return "";
  const q: Record<string, { c: number; i: number; p: number; cnt: number }> = {};
  g.forEach((r) => (r.metrics?.queries || []).forEach((x: any) => { const o = q[x.k] = q[x.k] || { c: 0, i: 0, p: 0, cnt: 0 }; o.c += x.clicks; o.i += x.impressions; o.p += x.position; o.cnt++; }));
  const list = Object.entries(q).map(([k, v]) => ({ k, ...v, pos: v.p / v.cnt }));
  const lowCtr = list.filter((x) => x.i >= 20 && x.c / x.i < 0.02).sort((a, b) => b.i - a.i).slice(0, 3);
  const near = list.filter((x) => x.pos > 7 && x.pos <= 20 && x.i >= 10).sort((a, b) => b.i - a.i).slice(0, 3);
  const out = ["SEO (Google Search Console):", "Топ запросов по показам: " + (list.sort((a, b) => b.i - a.i).slice(0, 5).map((x) => `«${x.k}» ${x.i} пок., ${x.c} кл., поз. ${x.pos.toFixed(1)}`).join("; ") || "нет")];
  if (lowCtr.length) out.push("Рекомендация: много показов, мало кликов — переписать title/description для: " + lowCtr.map((x) => `«${x.k}»`).join(", "));
  if (near.length) out.push("Рекомендация: близко к топу (позиции 8–20), усилить страницы под: " + near.map((x) => `«${x.k}»`).join(", "));
  return out.join("\n");
}
function visitorLine(p: any) {
  return `• ${p.visitor_id.slice(0, 10)} — ${p.score}/100, ${p.stage}; источник ${p.src_first}${p.campaign ? " / " + p.campaign : ""}; ${p.device || "?"}, ${p.lang || "?"}${p.tz ? ", " + p.tz : ""}; интерес: ${p.interest}${p.segment ? "; сценарий: " + p.segment : ""}${p.exit_hint ? "; предположение о причине ухода: " + p.exit_hint : ""}`;
}
/* ---------------- plain-language report (Narek: «очень много непонятного») ---------------- */
const SRCRU: Record<string, string> = { direct: "напрямую (набрали адрес или из закладок)", google: "из поиска Google", yandex: "из поиска Яндекс", bing: "из поиска Bing", instagram: "из Instagram", facebook: "из Facebook", linkedin: "из LinkedIn", tiktok: "из TikTok", telegram: "из Telegram", whatsapp: "из WhatsApp", referral: "по ссылке с другого сайта", email: "из письма" };
const DEVRU: Record<string, string> = { desktop: "с компьютера", phone: "с телефона", tablet: "с планшета" };
const CONRU: Record<string, string> = { click_phone: "на телефон", click_whatsapp: "на WhatsApp", click_telegram: "на Telegram", click_email: "на почту", messenger_menu: "на кнопку мессенджеров" };
const FLDRU: Record<string, string> = { n: "Имя", p: "Телефон", c: "Компания", a: "Адрес", e: "Почта", i: "Что интересует", t: "Тип", v: "Объём" };
const PAGERU: Record<string, string> = { home: "Главная", shop: "Каталог", sub: "Подписка на кофемашину", coffeesub: "Подписка на кофе", install: "Установка у клиента", contacts: "Контакты", about: "О нас", service: "Сервис", brands: "Бренды", journal: "Журнал", faq: "Вопросы", picker: "Подбор кофемашины" };
const pg = (k: string) => PAGERU[k] || (k?.startsWith("c-") ? "раздел каталога «" + k.slice(2) + "»" : k?.startsWith("p-") ? "карточка товара" : k?.startsWith("seg-") ? "страница решения «" + k.slice(4) + "»" : k || "?");
const src = (k: string) => { const b = String(k || "direct").toLowerCase(); const hit = Object.keys(SRCRU).find((x) => b.includes(x)); return hit ? SRCRU[hit] : b; };
const chg = (a: number, b: number) => !b ? "" : a === b ? " (столько же, как в прошлый раз)" : ` (${a > b ? "больше" : "меньше"}, чем в прошлый раз, на ${Math.abs(Math.round((a / b - 1) * 100))}%)`;
const PERIODRU: Record<string, string> = { day: "за вчера", week: "за прошлую неделю", month: "за прошлый месяц", manual: "" };
function plainHot(p: any, i: number) {
  const segs = (p.segment || "").split(",").map((x: string) => x.trim()).filter(Boolean).slice(0, 2).join(", ");
  return `${i + 1}) Интерес ${p.score} из 100. ${p.stage}. Пришёл ${src(p.src_first)}, ${DEVRU[p.device] || "устройство неизвестно"}.` + (p.interest && p.interest !== "мало данных" ? ` Смотрел: ${p.interest}.` : "") + (segs ? ` Интересовался: ${segs}.` : "") + (p.exit_hint ? ` Почему мог уйти (догадка): ${p.exit_hint.toLowerCase().replace(/поле: (\w+)/, (_: string, f: string) => "поле «" + (FLDRU[f] || f) + "»")}.` : "");
}
function plainTips(s: Stats, daily: any[] = []): string[] {
  const t: string[] = []; const ses = s.sessions || 0;
  const ex = (s.exits || [])[0]; if (ex && ses >= 5 && ex.n / ses > 0.3) t.push(`Многие уходят со страницы «${pg(ex.k)}» (${Math.round(ex.n / ses * 100)}% визитов). Стоит проверить, понятно ли там, что делать дальше: кнопка заявки, цена, телефон.`);
  const fa: Record<string, number> = {}; for (const f of s.form_abandon || []) fa[f.field || "?"] = (fa[f.field || "?"] || 0) + f.n;
  const top1 = Object.entries(fa).sort((a, b) => b[1] - a[1])[0]; if (top1) t.push(`Люди начинают заполнять заявку и бросают на поле «${FLDRU[top1[0]] || top1[0]}» (${top1[1]} раз). Возможно, форму стоит упростить.`);
  const lcp = Number(s.vitals?.LCP || 0), cls = Number(s.vitals?.CLS || 0);
  if (lcp > 2500 || cls > 0.1) t.push("Сайт загружается чуть медленнее нормы" + (cls > 0.1 ? ", и блоки немного «прыгают» при загрузке" : "") + ". Это техническая задача, её можно поручить мне.");
  if ((s.errors || []).length) t.push(`На сайте были технические ошибки (${(s.errors as any[]).reduce((a, e) => a + e.n, 0)} раз). Их нужно исправить, можно поручить мне.`);
  if (s.uptime?.fail) t.push(`Сайт ${s.uptime.fail} раз не открывался при проверке.`);
  if (s.search_empty) t.push(`${s.search_empty} раз поиск по сайту ничего не нашёл: стоит добавить популярные названия.`);
  const dev = s.devices || {}; const mob = dev.phone || 0, all = Object.values(dev).reduce((a: number, b: any) => a + b, 0) as number;
  if (all >= 10 && mob / all > 0.6 && (s.contacts || 0) + (s.leads || 0) === 0) t.push("Большинство заходит с телефона, но никто не звонит и не пишет. Стоит проверить, удобно ли нажать «позвонить» на телефоне.");
  const lost = (s.hot || []).filter((x: any) => !x.lead).length; if (lost) t.push(`Очень заинтересованных, но без заявки: ${lost}. Что их могло остановить, написано выше в разделе 🔥.`);
  const it = (s.items || [])[0]; if (it && it.views >= 3) t.push(`Чаще всего смотрят «${it.k}». Стоит держать её в наличии и иметь готовое предложение.`);
  if (ses < 30) t.push(`Посещений пока мало (${ses}), поэтому эти выводы приблизительные.`);
  return t;
}
function plainSummary(kind: string, a: string, b: string, s: Stats, plat: any[], daily: any[], links: any[] = []) {
  const p = s.prev || {}; const ses = s.sessions || 0, leads = s.leads || 0, hot = (s.hot || []) as any[];
  const head = `📊 Arahet · отчёт ${PERIODRU[kind] || ""} (${span(a, b)})`.replace("  ", " ");
  const short = `Коротко: ${n(s.visitors)} чел. зашли на сайт, заявок ${leads ? n(leads) : "нет"}` + (hot.length ? `, ещё ${hot.length} чел. были близки к заявке.` : ".");
  const devs = Object.entries(s.devices || {}).sort((x: any, y: any) => y[1] - x[1]).map(([k, v]) => `${DEVRU[k] || k} ${n(v)}`).join(", ");
  const srcs = (s.sources || []).slice(0, 4).map((x: any) => `${src(x.k)} — ${n(x.n)}`).join("; ");
  const cons = Object.entries(s.contacts_by || {}).map(([k, v]) => `${CONRU[k] || k} ${n(v)}`).join(", ");
  const items = (s.items || []).slice(0, 5).map((x: any) => `• ${x.k} — ${x.views} раз`).join("\n");
  const L: (string | null)[] = [head, "", short, "",
    "👥 Посетители",
    `• Заходов на сайт: ${n(ses)}${chg(ses, p.sessions)}`,
    `• Разных людей: ${n(s.visitors)}, из них вернулись повторно: ${n(s.returning)}`,
    devs ? `• Заходили ${devs}` : null,
    srcs ? `• Откуда пришли: ${srcs}` : null,
    "", "📩 Заявки и звонки",
    `• Отправили заявку: ${n(leads)}`,
    s.form_starts ? `• Начали заполнять заявку, но не отправили: ${n(Math.max(0, (s.form_starts || 0) - leads))}` : null,
    `• Нажали ${cons ? cons : "на контакты: 0"}`,
    items ? "\n☕ Что смотрели чаще всего\n" + items : null,
    hot.length ? "\n🔥 Были близки к заявке\n" + hot.slice(0, 5).map(plainHot).join("\n") + "\nИмён и телефонов этих людей у нас нет, видим только их действия на сайте." : null,
  ];
  const lb = linksBlock(links); if (lb) L.push("", lb);
  const tips = plainTips(s, daily);
  if (tips.length) L.push("", "💡 Что можно улучшить (наши догадки, не факты)", ...tips.map((x) => "• " + x));
  const pl = (plat || []).filter((r: any) => r.status === "ok"); if (pl.length) L.push("", "📱 Соцсети и Google", platformBlock(plat));
  L.push("", "", `Подробнее: ${SITE}ai/  ·  команды: /day /week /hot`);
  return L.filter((x) => x !== null).join("\n").replace(/\n{3,}/g, "\n\n");
}
/* ---------------- tracking links / QR codes ---------------- */
const LSRC: [RegExp, string, string, string][] = [[/^(insta|инста)/i, "instagram", "social", "Instagram"], [/^(face|фейс|fb)/i, "facebook", "social", "Facebook"], [/^(linked|линк)/i, "linkedin", "social", "LinkedIn"], [/^(tik|тик)/i, "tiktok", "social", "TikTok"], [/^(tele|теле|tg)/i, "telegram", "social", "Telegram"], [/^(whats|ватс|вотс)/i, "whatsapp", "messenger", "WhatsApp"], [/^(email|почт|письм|рассыл)/i, "email", "email", "Письмо"], [/^(листов|флаер|leaf)/i, "leaflet", "qr", "Листовка"], [/^(визит|card)/i, "card", "qr", "Визитка"], [/^(баннер|плакат|banner)/i, "banner", "qr", "Баннер"], [/^(выстав|expo)/i, "expo", "qr", "Выставка"], [/^(машин|кофемаш|автомат|наклей|machine)/i, "machine", "qr", "QR на кофемашине"]];
const LNAME: Record<string, string> = Object.fromEntries(LSRC.map((x) => [x[1], x[3]]));
const TRL: Record<string, string> = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya" };
const slugify = (t: string) => t.toLowerCase().split("").map((c) => TRL[c] ?? c).join("").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
async function makeLink(arg: string) {
  const words = arg.trim().split(/\s+/); const hit = LSRC.find((x) => x[0].test(words[0] || ""));
  const [src, med] = hit ? [hit[1], hit[2]] : ["other", "other"]; const name = (hit ? words.slice(1) : words).join(" ").slice(0, 60);
  if (!name) return null;
  const camp = slugify(name) || "link"; const url = SITE + "?" + new URLSearchParams({ utm_source: src, utm_medium: med, utm_campaign: camp }).toString();
  await db("ai_links?on_conflict=source,campaign", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ source: src, medium: med, campaign: camp, name, page: "", url }) });
  return { src, name, url };
}
function qrGif(url: string) { const q = (qrcode as any)(0, "M"); q.addData(url); q.make(); const b64 = q.createDataURL(10, 40).split(",")[1]; return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); }
async function sendQr(chat: Dest, url: string, caption: string) {
  const file = new Blob([qrGif(url)], { type: "image/gif" }); // sent as a file: a photo would be recompressed
  await deliver(chat, "sendDocument", { caption, document: file, file_name: "qr.gif" });
}
function linksBlock(rows: any[], max = 6) {
  const r = (rows || []).filter((x: any) => x.sessions > 0); if (!r.length) return null;
  const best = r.slice().sort((x: any, y: any) => (y.leads * 10 + y.contacts * 3 + y.sessions) - (x.leads * 10 + x.contacts * 3 + x.sessions))[0];
  return "🔗 Ссылки и QR-коды\n" + r.slice(0, max).map((x: any) => `• ${x.name || x.campaign} (${LNAME[x.source] || x.source}): заходов ${x.sessions}, звонков и сообщений ${x.contacts}, заявок ${x.leads}`).join("\n") + (r.length > 1 ? `\nЛучше всего работает: ${best.name || best.campaign}.` : "");
}
async function buildReport(kind: string, a: string, b: string) {
  const [s, daily, plat, links] = await Promise.all([
    rpc("ai_period_stats", { p_from: startOf(a).toISOString(), p_to: startOf(b).toISOString() }) as Promise<Stats>,
    rpc("ai_daily", { p_days: 30 }),
    db(`ai_platform_daily?select=*&day=gte.${a}&day=lt.${b}&order=day`),
    rpc("ai_links_stats", { p_from: startOf(a).toISOString(), p_to: startOf(b).toISOString() }).catch(() => []),
  ]);
  const title = { day: "Ежедневный отчёт", week: "Недельный отчёт", month: "Месячный отчёт", manual: "Отчёт" }[kind] || "Отчёт";
  const hyp = hypotheses(s, daily);
  const summary = [`ARAHET AI · ${title} · ${span(a, b)}`, "", "ФАКТЫ", siteBlock(s), "", platformBlock(plat), seoBlock(plat) ? "\n" + seoBlock(plat) : "",
    (s.hot || []).length ? `\nГорячие посетители (≥70):\n${(s.hot as any[]).slice(0, 5).map(visitorLine).join("\n")}` : "",
    "", "ВЫВОДЫ И ПРЕДПОЛОЖЕНИЯ (не факты, проверить)", ...(hyp.length ? hyp.map((x) => "– " + x) : ["– Нет заметных отклонений."]),
    "", `Подробно: ${SITE}ai/`].join("\n").replace(/\n{3,}/g, "\n\n");
  const detail = [summary, "", "=== ДЕТАЛИ ===", "Страницы (просмотры / среднее активное время, с):", ...(s.pages || []).map((p: any) => `  ${p.k}: ${p.views} / ${p.sec ?? "—"}`),
    "Страницы выхода без заявки:", ...(s.exits || []).map((p: any) => `  ${p.k}: ${p.n}`),
    "Глубина прокрутки (событий):", "  " + obj(s.scroll), "Браузеры/ОС:", "  " + top(s.browsers, "k", "n", 10),
    "Фильтры каталога:", "  " + top(s.filters, "k", "n", 10), "Клики по кнопкам:", "  " + top(s.clicks, "k", "n", 15),
    "Ошибки JS:", ...(s.errors || []).map((e: any) => `  ${e.n}× ${e.msg} @ ${e.src}`), "Web Vitals p75: " + JSON.stringify(s.vitals || {}),
    "Потенциально потерянные:", ...(s.lost || []).map(visitorLine), "Все горячие:", ...(s.hot || []).map(visitorLine),
    "", "Как читать: «факт» — посчитано по событиям сайта и API платформ. «Предположение» — правило, его надо проверить. Балл интереса — приоритет для менеджера, не вероятность покупки."].join("\n");
  return { summary: plainSummary(kind, a, b, s, plat, daily, links), detail, stats: s };
}

/* ---------------- natural-language questions (rule engine over the same facts) ---------------- */
function parsePeriod(q: string): [string, string, string] {
  const t = ymd(new Date()); const m = q.match(/(\d+)\s*(дн|день|дня|сут)/);
  if (m) return [addDays(t, -Math.min(+m[1], 90)), t, `за ${m[1]} дн.`];
  if (/сегодня/.test(q)) return [t, addDays(t, 1), "сегодня"];
  if (/вчера/.test(q)) return [addDays(t, -1), t, "вчера"];
  if (/прошл\w* недел/.test(q)) { const [a, b] = period("week"); return [a, b, "за прошлую неделю"]; }
  if (/недел/.test(q)) return [addDays(t, -7), addDays(t, 1), "за 7 дней"];
  if (/прошл\w* месяц/.test(q)) { const [a, b] = period("month"); return [a, b, "за прошлый месяц"]; }
  if (/месяц|30/.test(q)) return [addDays(t, -30), addDays(t, 1), "за 30 дней"];
  return [addDays(t, -7), addDays(t, 1), "за 7 дней"];
}
async function answer(question: string): Promise<{ text: string; facts: any; understood: boolean }> {
  const q = question.toLowerCase().replace(/ё/g, "е");
  const vid = question.match(/\b((?:s-)?[A-Za-z0-9]{8,30})\b/);
  if (/визитор|посетител[ья] [a-z0-9]|карточк|\/v /.test(q) && vid) {
    const prof = await rpc("ai_profiles", { p_from: new Date(Date.now() - 90 * 864e5).toISOString(), p_to: new Date().toISOString() });
    const p = (prof as any[]).find((x) => x.visitor_id.startsWith(vid[1]));
    if (!p) return { text: "Посетитель с таким ID не найден за 90 дней.", facts: null, understood: true };
    const evs = await rpc("ai_visitor_events", { p_visitor: p.visitor_id, p_limit: 60 });
    const tl = (evs as any[]).reverse().map((e) => `${new Date(e.created_at).toLocaleString("ru-RU", { timeZone: TZ, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })} ${EVRU[e.event] || e.event} ${e.item_name || e.page || ""}${e.event === "page_time" ? " " + Math.round((e.props?.ms || 0) / 1000) + " с" : ""}`).join("\n");
    return { text: `ФАКТЫ\n${visitorLine(p)}\nВизитов: ${p.sessions}, активное время: ${p.active_s} с, страниц: ${p.pages}, последняя: ${p.last_page}\nПричины балла: ${(p.reasons || []).map((r: any) => r.label + " +" + r.w).join(", ")}\nClarity: фильтр Custom tag arahet_sid = ${(p.sids || []).slice(-1)[0]}\n\nДействия:\n${tl}`, facts: p, understood: true };
  }
  const [a, b, label] = parsePeriod(q);
  const s: Stats = await rpc("ai_period_stats", { p_from: startOf(a).toISOString(), p_to: startOf(b).toISOString() });
  const out: string[] = []; let hit = false;
  const add = (re: RegExp, f: () => string) => { if (re.test(q)) { out.push(f()); hit = true; } };
  add(/сколько|посещ|визит|трафик|посетител|людей|пользовател/, () => `${label[0].toUpperCase() + label.slice(1)}: заходов на сайт ${n(s.sessions)}${chg(s.sessions, s.prev?.sessions)}, разных людей ${n(s.visitors)}, вернулись повторно ${n(s.returning)}.`);
  add(/откуда|источник|канал|реклам|utm|кампан|публикац|instagram|инстаграм|facebook|фейсбук|linkedin|tiktok|тикток|телеграм|telegram/, () => `Откуда пришли ${label}: ${(s.sources || []).slice(0, 8).map((x: any) => `${src(x.k)} — ${n(x.n)}`).join("; ") || "нет данных"}.${(s.campaigns || []).length ? "\nПо публикациям/кампаниям: " + top(s.campaigns, "k", "n", 8) : " Публикаций с UTM-метками не было."}`);
  add(/товар|модел|смотр|оборудован|кофемаш|интерес|популяр|прогноз/, () => `Что смотрели ${label}:\n${(s.items || []).slice(0, 8).map((x: any) => `• ${x.k}: открывали ${x.views} раз` + (x.price ? `, смотрели цену ${x.price}` : "") + (x.cmp ? `, сравнивали ${x.cmp}` : "")).join("\n") || "никто ничего не открывал"}`);
  add(/лид|горяч|балл|скоринг|score|клиент|кто\b/, () => `Были близки к заявке ${label}: ${(s.hot || []).length}.\n${(s.hot || []).slice(0, 8).map(plainHot).join("\n") || "никого"}`);
  add(/ушел|ушли|уход|выход|потер|бросил|отказ/, () => `С каких страниц уходили без заявки ${label}: ${(s.exits || []).slice(0, 6).map((x: any) => `${pg(x.k)} — ${n(x.n)}`).join("; ") || "нет данных"}.\nБрошенные формы: ${(s.form_abandon || []).map((f: any) => `на поле «${FLDRU[f.field] || f.field}» ${f.n} раз`).join("; ") || "нет"}.\nОчень заинтересованные, но без заявки:\n${(s.lost || []).slice(0, 6).map(plainHot).join("\n") || "нет"}`);
  add(/заявк|конверс|продаж|форм|контакт|звон|whatsapp|ватсап/, () => `Заявки ${label}: отправили ${n(s.leads)}, начали заполнять ${n(s.form_starts)}, нажали на контакты ${n(s.contacts)}${Object.keys(s.contacts_by || {}).length ? " (" + Object.entries(s.contacts_by).map(([k, v]) => `${CONRU[k] || k} ${v}`).join(", ") + ")" : ""}.`);
  add(/устройств|телефон|мобил|компьют|браузер|экран|язык|географ|город|стран/, () => `Устройства: ${obj(s.devices)}. Языки: ${obj(s.langs)}. Браузеры: ${top(s.browsers, "k", "n", 5)}. Часовые пояса: ${top(s.tz, "k", "n", 5)}. Город и страну точнее показывают GA4 и Clarity.`);
  add(/страниц|время|долго|прокрут|скролл/, () => `Страницы (просмотры, среднее активное время): ${(s.pages || []).slice(0, 8).map((p: any) => `${p.k} ${p.views} (${p.sec ?? "—"} с)`).join("; ")}. Прокрутка: ${obj(s.scroll)}.`);
  add(/ошибк|техн|скорост|аномал|сломал|не работ|vitals|аптайм|доступн/, () => `Технические ошибки на сайте ${label}: ${(s.errors || []).reduce((a: number, e: any) => a + e.n, 0) || "не было"}.\nСкорость: ${Number(s.vitals?.LCP || 0) > 2500 ? "загружается чуть медленнее нормы" : s.vitals?.LCP ? "в норме" : "нет данных"}.\nДоступность: сайт проверяли ${s.uptime?.checks || 0} раз, не открылся ${s.uptime?.fail || 0} раз.`);
  add(/сегмент|аудитор|офис|отел|кафе|азс|вендинг/, () => `Сценарии, которые выбирали посетители ${label}: ${obj(s.segments)}. Это выбор на сайте, а не данные о компании посетителя.`);
  add(/сравн/, () => `Сравнения ${label}: ${(s.items || []).filter((x: any) => x.cmp).map((x: any) => `${x.k} ${x.cmp}`).join("; ") || "не было"}.`);
  add(/seo|поиск|google|гугл|запрос/, () => "SEO: используйте /seo — данные Search Console приходят с задержкой 2–3 дня.");
  add(/совет|рекоменд|улучш|ux|ui|что делать|что исправ/, () => "Что можно улучшить (наши догадки):\n" + (plainTips(s).map((x) => "– " + x).join("\n") || "– Явных проблем по данным нет."));
  if (!hit) return { text: `Не понял вопрос. Примеры:\n— сколько посетителей вчера?\n— откуда приходят за неделю?\n— какие кофемашины смотрят?\n— кто горячий клиент?\n— где уходят с сайта?\n— есть ошибки?\n— что улучшить?\n— карточка посетителя ab12cd34\nКоманды: /day /week /month /hot /seo /status`, facts: null, understood: false };
  return { text: out.join("\n\n"), facts: s, understood: true };
}

/* ---------------- platform collectors (read-only) ---------------- */
async function googleToken(scope: string) {
  const sa = JSON.parse(env("GOOGLE_SA_JSON") || "{}"); if (!sa.private_key) throw new Error("нет GOOGLE_SA_JSON");
  const b64 = (x: string | Uint8Array) => btoa(typeof x === "string" ? unescape(encodeURIComponent(x)) : String.fromCharCode(...x)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  const now = Math.floor(Date.now() / 1000);
  const msg = b64(JSON.stringify({ alg: "RS256", typ: "JWT" })) + "." + b64(JSON.stringify({ iss: sa.client_email, scope, aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----|\s/g, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(msg)));
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: msg + "." + b64(sig) }) });
  const j = await r.json(); if (!j.access_token) throw new Error("google auth: " + (j.error_description || j.error)); return j.access_token as string;
}
async function getJ(url: string, init: RequestInit = {}) { const r = await fetch(url, init); const t = await r.text(); let j: any; try { j = JSON.parse(t); } catch { j = { raw: t.slice(0, 200) }; } if (!r.ok) throw new Error(`HTTP ${r.status}: ${(j.error?.message || j.message || j.raw || "").toString().slice(0, 200)}`); return j; }

const COLLECT: Record<string, { need: string[]; run: (day: string) => Promise<any> }> = {
  "GA4": { need: ["GOOGLE_SA_JSON", "GA4_PROPERTY"], run: async (day) => {
    const tok = await googleToken("https://www.googleapis.com/auth/analytics.readonly");
    const rep = (dims: string[], mets: string[], limit = 10) => getJ(`https://analyticsdata.googleapis.com/v1beta/properties/${env("GA4_PROPERTY")}:runReport`, { method: "POST", headers: { Authorization: "Bearer " + tok, "Content-Type": "application/json" }, body: JSON.stringify({ dateRanges: [{ startDate: day, endDate: day }], dimensions: dims.map((name) => ({ name })), metrics: mets.map((name) => ({ name })), limit, orderBys: [{ metric: { metricName: mets[0] }, desc: true }] }) });
    const t = await rep([], ["sessions", "totalUsers", "newUsers", "engagedSessions", "screenPageViews", "keyEvents", "averageSessionDuration"]);
    const row = t.rows?.[0]?.metricValues?.map((x: any) => Number(x.value)) || [];
    const names = ["сеансы", "пользователи", "новые", "вовлечённые", "просмотры", "ключевые события", "ср. длительность, с"];
    const totals: Record<string, number> = {}; names.forEach((k, i) => totals[k] = row[i] || 0);
    const rows = async (d: string) => ((await rep([d], ["sessions"])).rows || []).map((r: any) => ({ k: r.dimensionValues[0].value, n: Number(r.metricValues[0].value) }));
    return { totals, cities: await rows("city"), sources: await rows("sessionSourceMedium"), devices: await rows("deviceCategory") };
  } },
  "Search Console": { need: ["GOOGLE_SA_JSON", "GSC_SITE"], run: async (day) => {
    const tok = await googleToken("https://www.googleapis.com/auth/webmasters.readonly");
    const q = (dims: string[], rowLimit = 25) => getJ(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(env("GSC_SITE"))}/searchAnalytics/query`, { method: "POST", headers: { Authorization: "Bearer " + tok, "Content-Type": "application/json" }, body: JSON.stringify({ startDate: day, endDate: day, dimensions: dims, rowLimit, dataState: "all" }) });
    const t = (await q([])).rows?.[0] || {};
    return { totals: { клики: t.clicks || 0, показы: t.impressions || 0 }, snapshot: { "ср. позиция": Math.round((t.position || 0) * 10) / 10 }, queries: ((await q(["query"])).rows || []).map((r: any) => ({ k: r.keys[0], clicks: r.clicks, impressions: r.impressions, position: r.position })), pages: ((await q(["page"], 15)).rows || []).map((r: any) => ({ k: r.keys[0], clicks: r.clicks, impressions: r.impressions })) };
  } },
  "Clarity": { need: ["CLARITY_TOKEN"], run: async () => {
    const m = await getJ("https://www.clarity.ms/export-data/api/v1/project-live-insights?numOfDays=1", { headers: { Authorization: "Bearer " + env("CLARITY_TOKEN") } });
    const pick: Record<string, number> = {};
    for (const x of m || []) { const i = x.information?.[0] || {}; const name = String(x.metricName || ""); for (const k of ["totalSessionCount", "sessionsCount", "subTotal", "averageScrollDepth", "sessionsWithMetricPercentage"]) if (i[k] !== undefined && !isNaN(+i[k])) { pick[name + (k === "sessionsWithMetricPercentage" ? ", %" : "")] = +i[k]; break; } }
    return { totals: {}, snapshot: pick, raw: m, note: "окно последних 24 часов" };
  } },
  "Instagram": { need: ["META_TOKEN", "IG_ID"], run: async (day) => {
    const v = env("META_VERSION") || "v24.0", tok = env("META_TOKEN"), id = env("IG_ID");
    const acc = await getJ(`https://graph.facebook.com/${v}/${id}?fields=followers_count,media_count&access_token=${tok}`);
    const since = Math.floor(startOf(day).getTime() / 1000), until = since + 86400; const totals: Record<string, number> = {};
    try { const ins = await getJ(`https://graph.facebook.com/${v}/${id}/insights?metric=reach,profile_views,accounts_engaged,total_interactions,website_clicks&period=day&metric_type=total_value&since=${since}&until=${until}&access_token=${tok}`);
      for (const x of ins.data || []) totals[{ reach: "охват", profile_views: "просмотры профиля", accounts_engaged: "вовлечённые аккаунты", total_interactions: "взаимодействия", website_clicks: "клики на сайт" }[x.name as string] || x.name] = x.total_value?.value ?? 0; } catch (e) { totals["insights_ошибка"] = 0; }
    const media = await getJ(`https://graph.facebook.com/${v}/${id}/media?fields=id,caption,timestamp,like_count,comments_count,permalink&limit=10&access_token=${tok}`);
    return { totals, snapshot: { подписчики: acc.followers_count, публикаций: acc.media_count }, posts: (media.data || []).map((p: any) => ({ id: p.id, t: p.timestamp, likes: p.like_count, comments: p.comments_count, url: p.permalink, caption: (p.caption || "").slice(0, 80) })) };
  } },
  "Facebook": { need: ["META_TOKEN", "FB_PAGE_ID"], run: async (day) => {
    const v = env("META_VERSION") || "v24.0", id = env("FB_PAGE_ID"); const tok = env("FB_PAGE_TOKEN") || env("META_TOKEN");
    const pg = await getJ(`https://graph.facebook.com/${v}/${id}?fields=followers_count,fan_count&access_token=${tok}`);
    const since = Math.floor(startOf(day).getTime() / 1000), totals: Record<string, number> = {};
    try { const ins = await getJ(`https://graph.facebook.com/${v}/${id}/insights?metric=page_post_engagements,page_impressions_unique,page_views_total&period=day&since=${since}&until=${since + 86400}&access_token=${tok}`);
      for (const x of ins.data || []) totals[{ page_post_engagements: "вовлечённость", page_impressions_unique: "охват", page_views_total: "просмотры страницы" }[x.name as string] || x.name] = x.values?.[0]?.value ?? 0; } catch { /* metric set changes between Graph versions */ }
    return { totals, snapshot: { подписчики: pg.followers_count ?? pg.fan_count } };
  } },
  "LinkedIn": { need: ["LI_TOKEN", "LI_ORG"], run: async (day) => {
    const h = { Authorization: "Bearer " + env("LI_TOKEN"), "LinkedIn-Version": env("LI_VERSION") || "202511", "X-Restli-Protocol-Version": "2.0.0" };
    const org = "urn%3Ali%3Aorganization%3A" + env("LI_ORG"); const s = startOf(day).getTime();
    const st = await getJ(`https://api.linkedin.com/rest/organizationalEntityShareStatistics?q=organizationalEntity&organizationalEntity=${org}&timeIntervals=(timeRange:(start:${s},end:${s + 864e5}),timeGranularityType:DAY)`, { headers: h });
    const t: Record<string, number> = {}; for (const e of st.elements || []) for (const [k, v] of Object.entries(e.totalShareStatistics || {})) t[k] = (t[k] || 0) + (v as number);
    let followers: number | undefined; try { followers = (await getJ(`https://api.linkedin.com/rest/networkSizes/${org}?edgeType=COMPANY_FOLLOWED_BY_MEMBER`, { headers: h })).firstDegreeSize; } catch { /* optional */ }
    return { totals: { показы: t.impressionCount || 0, клики: t.clickCount || 0, реакции: t.likeCount || 0, комментарии: t.commentCount || 0, репосты: t.shareCount || 0 }, snapshot: followers !== undefined ? { подписчики: followers } : {} };
  } },
  "TikTok": { need: ["TT_CLIENT_KEY", "TT_CLIENT_SECRET"], run: async () => {
    const refresh = (await priv("tt_refresh")) || env("TT_REFRESH_TOKEN"); if (!refresh) throw new Error("нет refresh token TikTok");
    const tk = await getJ("https://open.tiktokapis.com/v2/oauth/token/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_key: env("TT_CLIENT_KEY"), client_secret: env("TT_CLIENT_SECRET"), grant_type: "refresh_token", refresh_token: refresh }) });
    if (tk.refresh_token) await setPriv("tt_refresh", tk.refresh_token);
    const H = { Authorization: "Bearer " + tk.access_token, "Content-Type": "application/json" };
    const u = await getJ("https://open.tiktokapis.com/v2/user/info/?fields=follower_count,likes_count,video_count", { headers: H });
    const vl = await getJ("https://open.tiktokapis.com/v2/video/list/?fields=id,create_time,view_count,like_count,comment_count,share_count,share_url", { method: "POST", headers: H, body: JSON.stringify({ max_count: 20 }) });
    const vids = vl.data?.videos || [];
    return { totals: {}, snapshot: { подписчики: u.data?.user?.follower_count, лайки: u.data?.user?.likes_count, видео: u.data?.user?.video_count, "просмотры последних 20": vids.reduce((a: number, x: any) => a + (x.view_count || 0), 0) }, posts: vids.map((x: any) => ({ id: x.id, t: x.create_time, views: x.view_count, likes: x.like_count, comments: x.comment_count, shares: x.share_count, url: x.share_url })) };
  } },
  "Telegram-канал": { need: ["TG_TOKEN", "TG_CHANNEL"], run: async () => ({ totals: {}, snapshot: { подписчики: await tg("getChatMemberCount", { chat_id: env("TG_CHANNEL") }) } }) },
  "Google Tag Manager": { need: [], run: async () => {
    const ids = (env("GTM_IDS") || "GTM-P44LFGMS,GTM-T66LV68K").split(",").map((x) => x.trim()).filter(Boolean); const snap: Record<string, number> = {};
    for (const id of ids) { const r = await fetch("https://www.googletagmanager.com/gtm.js?id=" + id); snap[id + " доступен"] = r.ok ? 1 : 0; await r.body?.cancel(); }
    return { totals: {}, snapshot: snap, note: "контейнер отдаётся браузеру; статистику по тегам смотрите в GA4" };
  } },
};
function connectors() { return Object.entries(COLLECT).map(([k, c]) => ({ platform: k, ready: c.need.every((x) => env(x)), need: c.need.filter((x) => !env(x)) })); }
async function collect(day = addDays(ymd(new Date()), -1)) {
  const out: any[] = [];
  for (const [p, c] of Object.entries(COLLECT)) {
    if (!c.need.every((x) => env(x))) continue;
    const d = p === "Search Console" ? addDays(day, -2) : day; // GSC data lags 2–3 days
    try { const m = await c.run(d); await db("ai_platform_daily?on_conflict=day,platform", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ day: d, platform: p, status: "ok", metrics: m, note: m.note || null, fetched_at: new Date().toISOString() }) }); out.push({ p, ok: true }); }
    catch (e) { await db("ai_platform_daily?on_conflict=day,platform", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ day: d, platform: p, status: "error", note: String((e as Error).message).slice(0, 300), fetched_at: new Date().toISOString() }) }); out.push({ p, ok: false, e: String(e) }); }
  }
  return out;
}

/* ---------------- tasks ---------------- */
async function owner() { return await priv("tg_owner_chat"); }
async function runReports(force?: string) {
  const today = ymd(new Date()); const d = new Date(today + "T12:00:00Z"); const kinds = force ? [force] : ["day"];
  if (!force && d.getUTCDay() === 1) kinds.push("week");
  if (!force && today.endsWith("-01")) kinds.push("month");
  const chat = await owner(); const res: any[] = [];
  for (const k of kinds) {
    const [a, b] = period(k, today);
    const ex = await db(`ai_reports?select=id,sent_at&kind=eq.${k}&p_from=eq.${a}`);
    if (ex?.[0]?.sent_at && !force) { res.push({ k, skip: "already sent" }); continue; }
    const r = await buildReport(k, a, b); let err: string | null = null, sent: string | null = null;
    if (chat && env("TG_TOKEN")) { try { await say(chat, r.summary); await sendFile(chat, `arahet-${k}-${a}.txt`, r.detail); sent = new Date().toISOString(); } catch (e) { err = String(e); } } else err = "Telegram не подключён";
    await db("ai_reports" + (ex?.[0] ? `?id=eq.${ex[0].id}` : ""), { method: ex?.[0] ? "PATCH" : "POST", body: JSON.stringify({ kind: k, p_from: a, p_to: b, summary: r.summary, detail: r.detail, stats: r.stats, sent_at: sent, error: err }) });
    res.push({ k, a, b, sent: !!sent, err });
  }
  return res;
}
async function runAlerts() {
  const chat = await owner(); if (!chat || !env("TG_TOKEN")) return { skip: "no telegram" };
  const list = await rpc("ai_alert_candidates", { p_minutes: 15 }) as any[]; const out: any[] = [];
  for (const p of list) {
    const lead = await db(`crm_leads?select=id,status,created_at&visitor_id=eq.${encodeURIComponent(p.visitor_id)}&order=created_at.desc&limit=1`).catch(() => []);
    const text = `🔥 Сейчас на сайте заинтересованный посетитель (интерес ${p.score} из 100)\n\n${plainHot(p, 0).replace(/^1\) /, "")}\nНа сайте был ${p.sessions} раз(а), смотрел ${p.pages} стр., последняя: «${pg(p.last_page)}».\nЧто он делал: ${(p.reasons || []).map((r: any) => r.label.toLowerCase()).join(", ")}.\n${lead?.[0] ? "Он уже оставил заявку, она в CRM." : "Заявку пока не оставил."}\n\nКто это, мы не знаем: имени и телефона нет.\nПодробнее: ${SITE}ai/#v=${encodeURIComponent(p.visitor_id)}`;
    let ok = true; try { await say(chat, text); } catch { ok = false; }
    await db("ai_alerts?on_conflict=visitor_id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ visitor_id: p.visitor_id, sent_at: new Date().toISOString(), score: p.score, ok }) });
    out.push({ v: p.visitor_id, ok });
  }
  return out;
}

/* ---------------- telegram webhook ---------------- */
const HELP = "Я ИИ-аналитик Arahet. Отчёты: каждый день в 11:00, по понедельникам за неделю, 1-го числа за месяц, и сразу при 70+ баллах интереса.\n\nКоманды:\n/day — вчера\n/today — сегодня\n/week — прошлая неделя\n/month — прошлый месяц\n/hot — горячие посетители за 7 дней\n/seo — Search Console\n/status — что подключено\n/link — создать ссылку и QR-код\n/links — какие ссылки и QR работают лучше\n\nИли спросите обычным языком через /ask: «откуда приходят за неделю?», «какие кофемашины смотрят?», «где уходят?», «что улучшить?»";
const GROUP_NOTE = " Ежедневные отчёты и уведомления видят все участники группы. Вопросы через команды и ответы на них видит только спросивший.";
async function crmAdmin(body: Record<string, unknown>) {
  const r = await fetch(SB + "/functions/v1/crm-admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "tg", token: await priv("cron_token"), ...body }) });
  if (!r.ok) throw new Error("crm-admin " + r.status + " " + (await r.text()).slice(0, 200));
  return await r.json();
}
// tg_owner_chat is the one chat that receives reports and alerts. Other private chats may still ask questions
// if they were paired with a code from the panel (tgstaff:<chat>) or belong to a current CRM admin.
const isGroup = (chat: string | null) => !!chat && chat.startsWith("-");
async function crmPerson(id: string) {
  const uid = id && await priv("tgid:" + id); if (!uid) return false;
  return !!(await db("crm_admins?select=user_id&user_id=eq." + encodeURIComponent(uid)))?.length;
}
async function isStaff(id: string, own: string | null) { return !!id && (id === own || !!(await priv("tgstaff:" + id)) || await crmPerson(id)); }
async function bindChat(chat: string, own: string | null) {
  // Pairing a private chat must not disconnect the team group; moving to a group keeps the private chat working.
  if (!isGroup(chat) && isGroup(own)) { await setPriv("tgstaff:" + chat, "1"); return false; }
  if (own && own !== chat && !isGroup(own)) await setPriv("tgstaff:" + own, "1");
  await setPriv("tg_owner_chat", chat);
  try { await botProfile(); } catch (e) { console.error(e); }
  return true;
}
async function onTelegram(upd: any) {
  // Reports go to ONE team group (the owner adds colleagues to the group in Telegram) or to one private chat.
  const cb = upd.callback_query;
  if (cb) { if (/^crm_/.test(cb.data || "")) await crmAdmin({ callback: { id: cb.id, data: cb.data, from: cb.from, message: cb.message && { chat: { id: cb.message.chat.id }, message_id: cb.message.message_id } } }); return; }
  const m = upd.message || upd.edited_message;
  if (m?.migrate_to_chat_id) { if (String(m.chat.id) === await owner()) await setPriv("tg_owner_chat", String(m.migrate_to_chat_id)); return; } // Telegram gives an upgraded group a new id
  if (!m?.text || !["private", "group", "supergroup"].includes(m.chat?.type)) return;
  const chat = String(m.chat.id); let text = String(m.text).trim().slice(0, 500); const own = await owner(); const priv1 = m.chat.type === "private"; const code1 = /^\/start(?:@\w+)?\s+[a-f0-9]{8,}$/i.test(text);
  if (priv1 && !code1 && (/^\/(login|register)\b/i.test(text) || /^\/start\s+(bind_|join_|login$)/i.test(text) || (chat !== own && (/^\/start\b/i.test(text) || !(await isStaff(chat, own)))))) { // CRM sign-in, access requests and every other private chat: handled by crm-admin, no access to reports here
    try {
      const j = await crmAdmin({ text, chat_type: m.chat.type, from: { id: m.from?.id, username: m.from?.username, first_name: m.from?.first_name, last_name: m.from?.last_name } });
      if (j?.reply) await tg("sendMessage", { chat_id: chat, text: String(j.reply).slice(0, 4000), reply_markup: j.markup, protect_content: true });
    } catch (e) { console.error(e); await tg("sendMessage", { chat_id: chat, text: "Не удалось связаться с панелью. Попробуйте ещё раз через минуту." }); }
    return;
  }
  const mm = text.match(/^\/start(?:@\w+)?\s+([a-f0-9]{8,})$/i);
  if (mm) { // a valid one-time code (re)binds the chat, e.g. moving reports from a private chat to a team group
    const code = await priv("tg_pair_code");
    if (code && eq(mm[1].toLowerCase(), code.split(":")[0]) && Date.now() < +code.split(":")[1]) {
      await setPriv("tg_pair_code", null); const main = await bindChat(chat, own);
      await say(chat, (main ? "✅ Чат привязан. Теперь отчёты будут приходить сюда." : "✅ Готово. Здесь можно задавать вопросы и запрашивать отчёты. Ежедневные отчёты по-прежнему приходят в группу.") + (priv1 ? "" : GROUP_NOTE) + "\n\n" + HELP);
    } else if (priv1) await say(chat, "Ссылка устарела или уже использована. Создайте новую в CRM: «Подключения и ключи» → «Ссылка для группы».");
    return;
  }
  if (!priv1) { // in a group answer only commands or messages that mention/reply to the bot
    const me = (await priv("tg_bot_username")) || (await tg("getMe", {})).username || ""; const at = me ? new RegExp("@" + me + "\\b", "i") : null;
    const toBot = text.startsWith("/") || (at && at.test(text)) || m.reply_to_message?.from?.is_bot;
    if (!toBot) return; if (/^\/\w+@/.test(text) && at && !at.test(text.split(/\s/)[0])) return; // a command for another bot
    if (at) text = text.replace(at, "").trim();
    if (/^\/connect\b/i.test(text)) {
      if (chat === own) return say(chat, "✅ Группа уже подключена. Команды: /help");
      if (!(await isStaff(String(m.from?.id || ""), own))) return say(chat, "Подключить группу может только сотрудник с доступом в CRM. Если доступ есть, пишите от своего имени, а не анонимно от имени группы. Получить доступ: напишите мне в личные сообщения /register");
      await bindChat(chat, own); return say(chat, "✅ Группа подключена. Отчёты теперь приходят сюда." + GROUP_NOTE + "\n\n" + HELP);
    }
    if (chat !== own) return say(chat, "Эта группа не подключена к отчётам, поэтому я здесь не отвечаю на вопросы. Чтобы подключить, сотрудник с доступом в CRM должен написать здесь /connect"); // no data for unknown groups
  }
  const eph = Number(m.ephemeral_message_id) || 0;
  const to: Dest = priv1 ? chat : { chat, user: String(m.from?.id || ""), eph };
  // Hide a question that was typed openly. Works only if the bot may delete messages in the group.
  if (!priv1 && !eph && m.message_id) try { await tg("deleteMessage", { chat_id: chat, message_id: m.message_id }); } catch { /* no such right */ }
  const cmd = text.split(/\s|@/)[0].toLowerCase();
  try {
    if (cmd === "/start" || cmd === "/help") return say(to, HELP);
    if (["/day", "/today", "/week", "/month"].includes(cmd)) { const k = cmd.slice(1); const [a, b] = period(k); const r = await buildReport(k === "today" ? "manual" : k, a, b); await say(to, r.summary); return sendFile(to, `arahet-${k}-${a}.txt`, r.detail); }
    if (cmd === "/status") return say(to, "Подключения:\n" + connectors().map((c) => `${c.ready ? "✅" : "⚪"} ${c.platform}${c.ready ? "" : " — нужно: " + c.need.join(", ")}`).join("\n") + "\n✅ Сайт Arahet — события пишутся в Supabase");
    if (cmd === "/seo") { const [a, b] = period("30d"); const rows = await db(`ai_platform_daily?select=*&day=gte.${a}&day=lt.${b}&platform=eq.Search%20Console`); return say(to, seoBlock(rows) || "Search Console пока не подключён или данных нет."); }
    if (cmd === "/link" || cmd === "/qr") {
      const arg = text.replace(/^\/\w+(@\w+)?/, "").trim();
      const L = arg ? await makeLink(arg) : null;
      if (!L) return say(to, "Как сделать ссылку и QR-код:\n/link где название\n\nПримеры:\n/link машина Офис Ucom 3 этаж\n/link instagram Пост про WMF 950\n/link листовка Выставка HoReCa\n\n«где» — instagram, facebook, linkedin, tiktok, telegram, whatsapp, почта, листовка, визитка, баннер, выставка, машина. В отчётах будет видно, сколько людей пришло по каждой ссылке.");
      await say(to, `Готово: «${L.name}» (${LNAME[L.src] || "другое"}).\nСсылка для публикации:\n${L.url}\n\nQR-код ниже, его можно печатать. Статистика: /links`);
      return sendQr(to, L.url, L.name);
    }
    if (cmd === "/links") { const [a, b] = period("30d"); const rows = await rpc("ai_links_stats", { p_from: startOf(a).toISOString(), p_to: startOf(addDays(b, 1)).toISOString() }); return say(to, (linksBlock(rows, 20) || "За 30 дней по ссылкам и QR никто не приходил.") + "\n\nНовая ссылка: /link где название"); }
    if (cmd === "/hot") { const r = await answer("горячие лиды за 7 дней"); return say(to, r.text); }
    if (cmd === "/ask") { text = text.slice(4).trim(); if (!text) return say(to, "Напишите вопрос после команды, например:\n/ask откуда приходят за неделю?"); }
    const llm = !!env("LOCAL_AI") && priv1 && chat === own; // its late answer goes to the main chat, so never for a question asked in a group
    const r = await answer(cmd === "/v" ? "карточка " + text.slice(3) : text);
    await db("ai_chat", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ channel: "telegram", question: text, answer: r.text, status: r.understood ? "answered" : (llm ? "pending_llm" : "not_understood") }) });
    await say(to, r.text + (!r.understood && llm ? "\n\nВопрос передан локальной нейросети, ответ придёт, когда включён компьютер с Ollama." : ""));
  } catch (e) { await say(to, "Не получилось ответить: " + String((e as Error).message).slice(0, 200)); }
}

/* ---------------- admin API (CRM login) ---------------- */
async function isAdmin(req: Request) {
  const tok = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""); if (!tok) return false;
  const r = await fetch(SB + "/rest/v1/rpc/is_crm_admin", { method: "POST", headers: { apikey: ANON || SRK, Authorization: "Bearer " + tok, "Content-Type": "application/json" }, body: "{}" });
  return r.ok && (await r.json()) === true;
}
// Bot menu and the text people see before pressing Start. Report commands are listed only in the staff chat.
const STAFF_CMD = [["ask", "Задать вопрос"], ["day", "Отчёт за вчера"], ["link", "Создать ссылку и QR-код"], ["links", "Какие ссылки и QR работают"], ["today", "Сегодня"], ["week", "Прошлая неделя"], ["month", "Прошлый месяц"], ["hot", "Горячие посетители"], ["seo", "Поиск Google"], ["status", "Подключения"], ["help", "Помощь"]];
async function botProfile() {
  // is_ephemeral: other group members see neither the command nor the answer.
  const cmds = (l: string[][], hidden = false) => l.map(([command, description]) => hidden ? { command, description, is_ephemeral: true } : { command, description }); const own = await owner();
  if (own) await tg("setMyCommands", { commands: cmds(STAFF_CMD, isGroup(own)), scope: { type: "chat", chat_id: own } });
  await tg("setMyCommands", { commands: cmds([["login", "Войти в CRM"]]) });
  await tg("setMyCommands", { commands: cmds([["connect", "Подключить группу к отчётам"]]), scope: { type: "all_group_chats" } });
  await tg("setMyDescription", { description: "Бот для сотрудников Arahet. Нажмите «Старт», чтобы войти в CRM или запросить доступ." });
  for (const l of ["ru", "hy"]) { await tg("deleteMyCommands", { language_code: l }); await tg("setMyDescription", { description: "", language_code: l }); }
  if (!isGroup(own)) return { ok: true };
  const me = await tg("getMe", {}); const mem = await tg("getChatMember", { chat_id: own, user_id: me.id }).catch(() => null); const list = await tg("getMyCommands", { scope: { type: "chat", chat_id: own } });
  return { ok: true, group: { role: mem?.status || null, can_delete: !!mem?.can_delete_messages, hidden_commands: list.filter((c: any) => c.is_ephemeral).length } };
}
async function onAdmin(body: any) {
  const a = body.action;
  if (a === "status") {
    const own = await owner(); let hook: any = null; if (env("TG_TOKEN")) try { hook = await tg("getWebhookInfo", {}); } catch (e) { hook = { error: String(e) }; }
    let me: any = null; if (env("TG_TOKEN")) try { me = await tg("getMe", {}); } catch { /* */ }
    return { telegram: { token: !!env("TG_TOKEN"), bot: me?.username || null, owner: !!own, group: isGroup(own), webhook: hook?.url ? true : false, hook_error: hook?.last_error_message || hook?.error || null }, connectors: connectors(), local_ai: !!env("LOCAL_AI") };
  }
  if (a === "pair") { if (!env("TG_TOKEN")) throw new Error("Сначала добавьте секрет TG_TOKEN"); const code = rnd(6); await setPriv("tg_pair_code", code + ":" + (Date.now() + 60 * 60e3)); const me = await tg("getMe", {}); await setPriv("tg_bot_username", me.username); return { code, bot: me.username, link: `https://t.me/${me.username}?start=${code}`, group_link: `https://t.me/${me.username}?startgroup=${code}` }; }
  if (a === "unpair") { await setPriv("tg_owner_chat", null); await db("ai_private?k=like.tgstaff:*", { method: "DELETE" }); return { ok: true }; }
  if (a === "webhook") { let sec = await priv("tg_webhook_secret"); if (!sec) { sec = rnd(24); await setPriv("tg_webhook_secret", sec); } await tg("setWebhook", { url: SB + "/functions/v1/ai-analyst/tg", secret_token: sec, allowed_updates: ["message", "callback_query"], drop_pending_updates: true }); return await botProfile(); }
  if (a === "chat") { const q = String(body.q || "").slice(0, 500); const r = await answer(q); await db("ai_chat", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ channel: "admin", question: q, answer: r.text, status: r.understood ? "answered" : "not_understood" }) }); return r; }
  if (a === "preview") { const k = ["day", "week", "month", "today", "7d", "30d"].includes(body.kind) ? body.kind : "day"; const [x, y] = period(k); return buildReport(["day", "week", "month"].includes(k) ? k : "manual", x, y); }
  if (a === "send_now") { return runReports(["day", "week", "month"].includes(body.kind) ? body.kind : "day"); }
  if (a === "test") { const c = await owner(); if (!c) throw new Error("Чат не привязан"); await say(c, "Тест: связь с ИИ-аналитиком Arahet работает ✅"); return { ok: true }; }
  if (a === "collect") return collect(body.day);
  if (a === "local_token") { const t = rnd(24); await setPriv("local_token", t); return { token: t }; }
  throw new Error("unknown action");
}

/* ---------------- local LLM companion (Ollama on the owner's Mac) ---------------- */
async function onLocal(req: Request, body: any) {
  const t = await priv("local_token"); if (!t || !eq(req.headers.get("x-ai-token") || "", t)) return json({ error: "denied" }, 403);
  if (body.action === "pending") { const rows = await db("ai_chat?select=id,question,created_at&status=eq.pending_llm&order=id&limit=5"); const [a, b] = period("30d"); const facts = await rpc("ai_period_stats", { p_from: startOf(a).toISOString(), p_to: startOf(b).toISOString() }); return json({ questions: rows, facts }); }
  if (body.action === "answer") { const id = Number(body.id), text = String(body.text || "").slice(0, 3500); const c = await owner(); if (c && text) await say(c, "🤖 Локальная нейросеть (предположение, проверьте по фактам):\n" + text); await db(`ai_chat?id=eq.${id}`, { method: "PATCH", body: JSON.stringify({ status: "llm_done", answer: text, answered_at: new Date().toISOString() }) }); return json({ ok: true }); }
  return json({ error: "unknown" }, 400);
}

export const _test = { buildReport, answer, hypotheses, period, onTelegram, runAlerts, runReports, parsePeriod };
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  await loadSecrets();
  const path = new URL(req.url).pathname.replace(/^.*\/ai-analyst/, "") || "/";
  try {
    if (path === "/tg" && req.method === "POST") {
      const sec = await priv("tg_webhook_secret"); if (!sec || !eq(req.headers.get("x-telegram-bot-api-secret-token") || "", sec)) return new Response("forbidden", { status: 403 });
      const upd = await req.json().catch(() => null); if (upd) await onTelegram(upd); return new Response("ok");
    }
    if (path === "/cron" && req.method === "POST") {
      const t = await priv("cron_token"); if (!t || !eq(req.headers.get("x-ai-token") || "", t)) return json({ error: "denied" }, 403);
      const task = new URL(req.url).searchParams.get("task");
      if (task === "alerts") return json(await runAlerts());
      if (task === "collect") return json(await collect());
      if (task === "reports") return json(await runReports());
      if (task === "pair") return json({ webhook: await onAdmin({ action: "webhook" }), pair: await onAdmin({ action: "pair" }) });
      if (task === "webhook") return json(await onAdmin({ action: "webhook" }));
      if (task === "test") return json(await onAdmin({ action: "test" }));
      if (task === "gsc_token" || task === "gsc_verify" || task === "gsc_check") { // fallback when GSC "Add user" refuses a new service account: the SA verifies itself as owner (FILE method)
        try {
          const site = env("GSC_SITE"); if (!site) throw new Error("нет GSC_SITE");
          if (task === "gsc_check") { const tok = await googleToken("https://www.googleapis.com/auth/webmasters.readonly"); return json({ sites: await getJ("https://www.googleapis.com/webmasters/v3/sites", { headers: { Authorization: "Bearer " + tok } }) }); }
          const tok = await googleToken("https://www.googleapis.com/auth/siteverification"); const h = { Authorization: "Bearer " + tok, "Content-Type": "application/json" };
          if (task === "gsc_token") return json(await getJ("https://www.googleapis.com/siteVerification/v1/token", { method: "POST", headers: h, body: JSON.stringify({ site: { type: "SITE", identifier: site }, verificationMethod: "FILE" }) }));
          const v = await getJ("https://www.googleapis.com/siteVerification/v1/webResource?verificationMethod=FILE", { method: "POST", headers: h, body: JSON.stringify({ site: { type: "SITE", identifier: site } }) });
          const t2 = await googleToken("https://www.googleapis.com/auth/webmasters"); await fetch("https://www.googleapis.com/webmasters/v3/sites/" + encodeURIComponent(site), { method: "PUT", headers: { Authorization: "Bearer " + t2 } });
          return json({ verified: v });
        } catch (e) { return json({ error: String((e as Error).message || e) }); }
      }
      return json({ error: "unknown task" }, 400);
    }
    if (path === "/local" && req.method === "POST") return onLocal(req, await req.json().catch(() => ({})));
    if (path === "/admin" && req.method === "POST") { if (!(await isAdmin(req))) return json({ error: "Нет доступа" }, 403); return json(await onAdmin(await req.json().catch(() => ({})))); }
    return json({ error: "not found" }, 404);
  } catch (e) { console.error(e); return json({ error: String((e as Error).message || e).slice(0, 300) }, 500); }
});
