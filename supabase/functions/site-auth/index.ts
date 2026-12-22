// site-auth: вход клиентов на сайт через Telegram. К CRM доступа не даёт.
// Деплой: verify_jwt=false (проверки здесь). Переменные: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
//
// Как работает: браузер придумывает секрет v (32 байта) и открывает t.me/<бот>?start=reg_<язык>_<sha256(v)>.
// Клиент жмёт «Старт» → ai-analyst пересылает сообщение сюда (action "tg") → создаются клиент и сессия с этим хешем.
// Браузер спрашивает action "me" со своим v и узнаёт, что вход выполнен. В ссылке секрета нет, только хеш.
//
// С сайта:  POST {action:"me"|"news"|"logout", v, on?};  GET ?qr=<хеш>&l=<язык> — QR-код той же ссылки (SVG)
// От бота:  POST {action:"tg", token: ai_private.cron_token, text, contact, chat_type, from} → {reply, markup}
import qrcode from "../ai-analyst/qr.ts";

const SB = Deno.env.get("SUPABASE_URL")!, SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });

async function db(path: string, method = "GET", body?: unknown, prefer = "return=representation") {
  const r = await fetch(SB + "/rest/v1/" + path, { method, headers: { apikey: SRK, Authorization: "Bearer " + SRK, "Content-Type": "application/json", Prefer: prefer }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); if (!r.ok) throw new Error("db " + r.status + " " + t.slice(0, 200));
  return t ? JSON.parse(t) : null;
}
async function priv(k: string): Promise<string> { const r = await db("ai_private?select=v&k=eq." + encodeURIComponent(k)); return r?.[0]?.v || ""; }
async function hash(v: string) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v)));
  return btoa(String.fromCharCode(...d)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const eq = (a: string, b: string) => { if (!a || !b || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

type L = "ru" | "hy" | "en";
const lng = (x: unknown): L => (["ru", "hy", "en"].includes(String(x)) ? String(x) : "ru") as L;
const T: Record<string, Record<L, string>> = {
  hi: { ru: "Готово, {n}! Вы вошли на сайт Arahet. Вернитесь в браузер: страница уже открыта.\n\nЕсли на сайт входили не вы, отправьте /logout.", hy: "Պատրաստ է, {n}։ Դուք մուտք գործեցիք Arahet-ի կայք։ Վերադարձեք դիտարկիչ. էջն արդեն բաց է։\n\nԵթե կայք մուտք գործողը դուք չէիք, ուղարկեք /logout։", en: "Done, {n}! You are signed in to the Arahet website. Go back to your browser, the page is already open.\n\nIf it wasn't you who signed in, send /logout." },
  more: { ru: "\n\nПо желанию: кнопки ниже позволяют оставить номер, чтобы менеджер мог позвонить, и получать новости и акции.", hy: "\n\nՑանկության դեպքում ստորև գտնվող կոճակներով կարող եք թողնել ձեր համարը, որ մենեջերը զանգահարի, և ստանալ նորություններ ու ակցիաներ։", en: "\n\nOptional: use the buttons below to leave your number so a manager can call you, and to get news and offers." },
  bPhone: { ru: "📱 Отправить мой номер", hy: "📱 Ուղարկել իմ համարը", en: "📱 Share my number" },
  bNews: { ru: "🔔 Получать новости и акции", hy: "🔔 Ստանալ նորություններ և ակցիաներ", en: "🔔 Get news and offers" },
  phone: { ru: "Спасибо, номер сохранён.", hy: "Շնորհակալություն, համարը պահպանված է։", en: "Thank you, your number is saved." },
  notyours: { ru: "Это чужой номер. Нажмите кнопку «Отправить мой номер».", hy: "Սա ձեր համարը չէ։ Սեղմեք «Ուղարկել իմ համարը» կոճակը։", en: "That is someone else's number. Please use the “Share my number” button." },
  newsOn: { ru: "Подписали вас на новости и акции Arahet. Отписаться: /stop", hy: "Դուք բաժանորդագրվեցիք Arahet-ի նորություններին և ակցիաներին։ Չեղարկել՝ /stop", en: "You are subscribed to Arahet news and offers. To unsubscribe: /stop" },
  newsOff: { ru: "Вы отписались. Новостей больше не будет.", hy: "Բաժանորդագրությունը չեղարկված է։ Նորություններ այլևս չեք ստանա։", en: "You are unsubscribed. No more news from us." },
  out: { ru: "Вы вышли из аккаунта Arahet на всех устройствах.", hy: "Դուք դուրս եկաք Arahet-ի հաշվից բոլոր սարքերում։", en: "You are signed out of Arahet on all devices." },
  del: { ru: "Ваш аккаунт и данные из Telegram удалены.", hy: "Ձեր հաշիվը և Telegram-ից ստացված տվյալները ջնջված են։", en: "Your account and Telegram data have been deleted." },
  old: { ru: "Эта ссылка уже использована. Нажмите «Войти» на сайте ещё раз.", hy: "Այս հղումն արդեն օգտագործված է։ Կայքում նորից սեղմեք «Մուտք»։", en: "This link has already been used. Press “Sign in” on the website again." },
  help: { ru: "Я помогаю войти на сайт Arahet: нажмите «Войти» на сайте, а затем «Старт» здесь.\n\nВопросы о кофе и кофемашинах: +374 94 26 41 65, sales@arahet.com\n\n/stop: отписаться от новостей\n/logout: выйти на всех устройствах\n/delete: удалить мои данные", hy: "Ես օգնում եմ մուտք գործել Arahet-ի կայք. կայքում սեղմեք «Մուտք», ապա այստեղ՝ «Start»։\n\nՍուրճի և սրճեփ մեքենաների հարցերով՝ +374 94 26 41 65, sales@arahet.com\n\n/stop՝ չեղարկել նորությունները\n/logout՝ դուրս գալ բոլոր սարքերում\n/delete՝ ջնջել իմ տվյալները", en: "I help you sign in to the Arahet website: press “Sign in” on the site, then “Start” here.\n\nQuestions about coffee and machines: +374 94 26 41 65, sales@arahet.com\n\n/stop: unsubscribe from news\n/logout: sign out everywhere\n/delete: delete my data" },
};
const isBtn = (k: string, text: string) => Object.values(T[k]).includes(text);

function keyboard(c: any, l: L) {
  const rows: any[] = [];
  if (!c.phone) rows.push([{ text: T.bPhone[l], request_contact: true }]);
  if (!c.news) rows.push([{ text: T.bNews[l] }]);
  return rows.length ? { keyboard: rows, resize_keyboard: true, one_time_keyboard: true } : { remove_keyboard: true };
}

async function fromBot(b: any) {
  if (!eq(String(b.token || ""), await priv("cron_token"))) return json({ error: "denied" }, 401);
  const f = b.from || {}, id = Number(f.id), text = String(b.text || "").trim();
  if (!Number.isSafeInteger(id) || id <= 0 || b.chat_type !== "private") return json({});
  const by = "crm_clients?tg_id=eq." + id;
  const m = text.match(/^\/start\s+reg_(ru|hy|en)_([\w-]{43})$/);
  if (m) {
    const l = lng(m[1]);
    const row = { tg_id: id, username: f.username || null, name: [f.first_name, f.last_name].filter(Boolean).join(" ").slice(0, 120) || null, lang: l, last_login_at: new Date().toISOString() };
    const c = (await db("crm_clients?on_conflict=tg_id", "POST", row, "resolution=merge-duplicates,return=representation"))[0];
    const s = await db("crm_client_sessions?select=client_id&h=eq." + m[2]);
    if (s.length && s[0].client_id !== c.id) return json({ reply: T.old[l] });
    if (!s.length) await db("crm_client_sessions", "POST", { h: m[2], client_id: c.id }, "return=minimal");
    await db("crm_client_sessions?expires_at=lt." + new Date().toISOString(), "DELETE", undefined, "return=minimal").catch(() => {});
    const k = keyboard(c, l);
    return json({ reply: T.hi[l].replace("{n}", () => f.first_name || "") + ("keyboard" in k ? T.more[l] : ""), markup: k });
  }
  const c = (await db(by + "&select=*"))[0], l = lng(c?.lang || String(f.language_code || "").slice(0, 2));
  if (!c) return json({ reply: T.help[l] });
  if (b.contact) {
    if (Number(b.contact.user_id) !== id) return json({ reply: T.notyours[l], markup: keyboard(c, l) });
    const phone = "+" + String(b.contact.phone_number || "").replace(/\D/g, "").slice(0, 20);
    await db(by, "PATCH", { phone }, "return=minimal");
    return json({ reply: T.phone[l], markup: keyboard({ ...c, phone }, l) });
  }
  if (isBtn("bNews", text)) { await db(by, "PATCH", { news: true }, "return=minimal"); return json({ reply: T.newsOn[l], markup: keyboard({ ...c, news: true }, l) }); }
  const cmd = text.toLowerCase().split(/[\s@]/)[0];
  if (cmd === "/stop") { await db(by, "PATCH", { news: false }, "return=minimal"); return json({ reply: T.newsOff[l] }); }
  if (cmd === "/logout") { await db("crm_client_sessions?client_id=eq." + c.id, "DELETE", undefined, "return=minimal"); return json({ reply: T.out[l] }); }
  if (cmd === "/delete") { await db(by, "DELETE", undefined, "return=minimal"); return json({ reply: T.del[l], markup: { remove_keyboard: true } }); }
  return json({ reply: T.help[l], markup: keyboard(c, l) });
}

async function fromSite(b: any) {
  const v = String(b.v || ""); if (!/^[\w-]{43}$/.test(v)) return json({ ok: false });
  const h = await hash(v);
  if (b.action === "logout") { await db("crm_client_sessions?h=eq." + h, "DELETE", undefined, "return=minimal"); return json({ ok: true }); }
  const s = await db(`crm_client_sessions?select=client_id,crm_clients(name,phone,news)&h=eq.${h}&expires_at=gt.${new Date().toISOString()}`);
  if (!s.length) return json({ ok: false });
  const c = s[0].crm_clients;
  if (b.action === "news") { c.news = b.on === true; await db("crm_clients?id=eq." + s[0].client_id, "PATCH", { news: c.news }, "return=minimal"); }
  // Телефон целиком в браузер не отдаём: только последние цифры.
  return json({ ok: true, name: c.name || "", phone: c.phone ? "··· " + c.phone.slice(-3) : null, news: c.news });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    if (req.method === "GET") {
      const q = new URL(req.url).searchParams, h = q.get("qr") || "";
      if (!/^[\w-]{43}$/.test(h)) return json({ error: "not found" }, 404);
      const c = qrcode(0, "M"); c.addData(`https://t.me/${await priv("tg_bot_username")}?start=reg_${lng(q.get("l"))}_${h}`); c.make();
      const n = c.getModuleCount(); let p = ""; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (c.isDark(y, x)) p += `M${x + 2} ${y + 2}h1v1h-1z`;
      return json({ svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 4} ${n + 4}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n + 4}v${n + 4}H0z"/><path d="${p}"/></svg>` });
    }
    const b = await req.json().catch(() => ({}));
    if (b.action === "tg") return await fromBot(b);
    if (["me", "news", "logout"].includes(b.action)) return await fromSite(b);
    return json({ error: "unknown action" }, 400);
  } catch (e) { console.error(e); return json({ error: "Сервис временно недоступен" }, 500); }
});
