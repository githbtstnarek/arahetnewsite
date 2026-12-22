// crm-admin: служебные действия единой панели /crm/ (только для админов CRM).
// Деплой: verify_jwt=false (токен проверяется здесь). Нужны стандартные переменные
// SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_DB_URL.
// Действия (POST JSON {action,...}, заголовок Authorization: Bearer <токен входа CRM>):
//   status      — автозадачи (pg_cron), какие ключи подключений заданы
//   set_key     — {name,value} сохранить ключ подключения (ai_private, k = 'secret:'+name); value пустой = удалить
//   team        — список людей с доступом
//   team_add    — {email,password,name} создать логин и дать доступ
//   team_pass   — {user_id,password} сменить пароль
//   team_remove — {user_id} забрать доступ (себя удалить нельзя)
//   tg_bind     — ссылка t.me/<бот>?start=bind_<код>, чтобы привязать свой Telegram
//   tg_unbind   — {user_id} отвязать Telegram
//   invite      — {renew?} общая ссылка-приглашение и список заявок на доступ
//   token       — одноразовый токен: открывает доступ одному человеку сразу, без заявки
//   req_ok/req_no — {id} одобрить или отклонить заявку
// Без входа:
//   tg          — от бота ai-analyst (token = ai_private.cron_token): личные сообщения и нажатия кнопок
//   tg_app      — {init} панель открыта внутри Telegram: вход по подписи Telegram
//   tg_verify   — {code} код или одноразовый ключ ссылки из бота → сессия (access/refresh token) для панели
import postgres from "npm:postgres@3.4.5";

const SB = Deno.env.get("SUPABASE_URL")!;
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const DBURL = Deno.env.get("SUPABASE_DB_URL") || "";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const PANEL = ((Deno.env.get("SITE_URL") || "").trim() || "https://githbtstnarek.github.io/arahetnewsite/") + "crm/";
const H = { apikey: SRK, Authorization: "Bearer " + SRK, "Content-Type": "application/json" };

// Ключи, которые можно задать из панели (имена совпадают с секретами ai-analyst).
const KEYS = ["TG_TOKEN", "TG_CHANNEL", "GOOGLE_SA_JSON", "GA4_PROPERTY", "GSC_SITE", "CLARITY_TOKEN", "META_TOKEN", "IG_ID", "FB_PAGE_ID", "FB_PAGE_TOKEN", "LI_TOKEN", "LI_ORG", "TT_CLIENT_KEY", "TT_CLIENT_SECRET", "TT_REFRESH_TOKEN", "GTM_IDS", "LOCAL_AI"];

async function rest(path: string, init: RequestInit = {}) {
  const r = await fetch(SB + path, { ...init, headers: { ...H, ...(init.headers || {}) } });
  const t = await r.text();
  let j: any = null; try { j = t ? JSON.parse(t) : null; } catch { j = t; }
  if (!r.ok) throw new Error((j && (j.msg || j.message || j.error_description || j.error)) || "HTTP " + r.status);
  return j;
}

async function caller(req: Request) {
  const tok = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!tok) return null;
  const r = await fetch(SB + "/auth/v1/user", { headers: { apikey: SRK, Authorization: "Bearer " + tok } });
  if (!r.ok) return null;
  const u = await r.json();
  const a = await rest(`/rest/v1/crm_admins?select=user_id&user_id=eq.${u.id}`);
  return a && a.length ? u : null;
}

async function cron() {
  if (!DBURL) return null;
  const sql = postgres(DBURL, { prepare: false, max: 1 });
  try {
    return await sql`select j.jobname, j.schedule, j.active,
      (select max(d.start_time) from cron.job_run_details d where d.jobid=j.jobid) as last_run,
      (select d.status from cron.job_run_details d where d.jobid=j.jobid order by d.start_time desc limit 1) as last_status,
      (select left(d.return_message,200) from cron.job_run_details d where d.jobid=j.jobid and d.status<>'succeeded' order by d.start_time desc limit 1) as last_error,
      (select count(*)::int from cron.job_run_details d where d.jobid=j.jobid and d.status<>'succeeded' and d.start_time>now()-interval '24 hours') as fails_24h
      from cron.job j order by j.jobname`;
  } finally { await sql.end({ timeout: 2 }); }
}


// --- Вход через Telegram: всё хранится в ai_private (доступ только у сервера) ---
async function pget(k: string) { const r = await rest(`/rest/v1/ai_private?select=v&k=eq.${encodeURIComponent(k)}`); return r && r[0] ? r[0].v : null; }
async function pset(k: string, v: string | null) {
  if (v === null) { await rest(`/rest/v1/ai_private?k=eq.${encodeURIComponent(k)}`, { method: "DELETE" }); return; }
  await rest(`/rest/v1/ai_private?on_conflict=k`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ k, v, updated_at: new Date().toISOString() }) });
}
const rnd = (n: number, abc = "abcdefghijkmnpqrstuvwxyz23456789") => { const a = crypto.getRandomValues(new Uint32Array(n)); return [...a].map((x) => abc[x % abc.length]).join(""); };
async function cleanup() { await rest(`/rest/v1/ai_private?or=(k.like.tgotp:*,k.like.tgbind:*)&updated_at=lt.${new Date(Date.now() - 3600e3).toISOString()}`, { method: "DELETE" }).catch(() => {}); }
async function isAdmin(uid: string) { const a = await rest(`/rest/v1/crm_admins?select=user_id&user_id=eq.${encodeURIComponent(uid)}`); return !!(a && a.length); }

async function botToken() { return (Deno.env.get("TG_TOKEN") || "").trim() || (await pget("secret:TG_TOKEN")) || ""; }
async function tg(method: string, body: unknown) {
  const r = await fetch(`https://api.telegram.org/bot${await botToken()}/${method}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({})); if (!j.ok) throw new Error("telegram: " + (j.description || r.status)); return j.result;
}
const eq = (a: string, b: string) => { if (!a || !b || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const who = (r: any) => (r.name || "Без имени") + (r.username ? " (@" + r.username + ")" : "");

// Кнопки входа: первая открывает панель прямо в Telegram (вход по подписи Telegram), вторая в браузере (одноразовая ссылка).
// Ссылку получает только владелец Telegram, поэтому чужой человек не может войти «через» сотрудника.
async function loginMarkup(uid: string) {
  const t = rnd(40); await pset("tgotp:" + t, JSON.stringify({ uid, exp: Date.now() + 5 * 60e3 }));
  return { inline_keyboard: [[{ text: "Открыть CRM", web_app: { url: PANEL } }], [{ text: "Открыть в браузере", url: PANEL + "#tg=" + t }]] };
}
async function loginCode(uid: string) { const code = rnd(6, "0123456789"); await pset("tgotp:" + code, JSON.stringify({ uid, exp: Date.now() + 5 * 60e3 })); return code; }

// Люди с доступом, у которых привязан Telegram.
async function boundAdmins(): Promise<string[]> {
  const rows = await rest(`/rest/v1/ai_private?select=k,v&k=like.tgid:*`); const out: string[] = [];
  for (const r of rows || []) if (await isAdmin(r.v)) out.push(r.k.slice(5));
  return out;
}
async function askAdmins(r: any) {
  const text = `${who(r)} просит доступ к CRM.\nС доступом человек увидит заявки и телефоны клиентов и сможет менять сайт.`;
  let sent = 0;
  for (const id of await boundAdmins()) try { await tg("sendMessage", { chat_id: id, text, reply_markup: { inline_keyboard: [[{ text: "Дать доступ", callback_data: "crm_ok:" + r.id }, { text: "Отклонить", callback_data: "crm_no:" + r.id }]] } }); sent++; } catch (e) { console.error(e); }
  if (sent) return;
  const team = await pget("tg_owner_chat"); // ни у кого ещё не привязан Telegram: напоминаем в рабочем чате, решение только в панели
  if (team) await tg("sendMessage", { chat_id: team, text: `${who(r)} просит доступ к CRM. Решение: панель → «Команда».`, reply_markup: { inline_keyboard: [[{ text: "Открыть «Команду»", url: PANEL + "#team" }]] } }).catch((e) => console.error(e));
}
async function approve(id: string) {
  const raw = await pget("tgreq:" + id); if (!raw) return null; const r = JSON.parse(raw);
  const have = await pget("tgid:" + id);
  if (!have || !(await isAdmin(have))) {
    const email = `tg${id}@telegram.arahet`; let uid = "";
    try { uid = (await rest(`/auth/v1/admin/users`, { method: "POST", body: JSON.stringify({ email, password: rnd(40), email_confirm: true }) })).id; }
    catch (e) { const l = await rest(`/auth/v1/admin/users?per_page=1000`); const f = (l.users || []).find((u: any) => u.email === email); if (!f) throw e; uid = f.id; }
    await rest(`/rest/v1/crm_admins?on_conflict=user_id`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ user_id: uid, name: r.name }) });
    await pset("tgid:" + id, uid); await pset("tguser:" + uid, JSON.stringify({ id, username: r.username, name: r.name }));
  }
  await pset("tgreq:" + id, null);
  await tg("sendMessage", { chat_id: id, text: "Доступ открыт. Нажмите кнопку, чтобы войти. В следующий раз нажмите «CRM» внизу этого чата.", reply_markup: { inline_keyboard: [[{ text: "Открыть CRM", web_app: { url: PANEL } }]] } }).catch((e) => console.error(e));
  await tg("setChatMenuButton", { chat_id: Number(id), menu_button: { type: "web_app", text: "CRM", web_app: { url: PANEL } } }).catch((e) => console.error(e));
  return r;
}
async function decline(id: string) {
  const raw = await pget("tgreq:" + id); if (!raw) return null; await pset("tgreq:" + id, null);
  await tg("sendMessage", { chat_id: id, text: "В доступе к CRM отказано. Если это ошибка, напишите руководителю." }).catch((e) => console.error(e));
  return JSON.parse(raw);
}

// Нажатие «Дать доступ» / «Отклонить» в боте.
async function botCallback(c: any) {
  const m = String(c.data || "").match(/^crm_(ok|no):(\d{1,16})$/), from = String(c.from?.id || "");
  const uid = m && from ? await pget("tgid:" + from) : null;
  if (!m || !uid || !(await isAdmin(uid))) { await tg("answerCallbackQuery", { callback_query_id: c.id, text: "Нет доступа" }); return json({}); }
  const r = m[1] === "ok" ? await approve(m[2]) : await decline(m[2]);
  const res = !r ? "Заявка уже обработана." : m[1] === "ok" ? `${who(r)}: доступ открыт.` : `${who(r)}: отказано.`;
  await tg("answerCallbackQuery", { callback_query_id: c.id, text: res.slice(0, 190) }).catch(() => {});
  if (c.message) await tg("editMessageText", { chat_id: c.message.chat.id, message_id: c.message.message_id, text: res }).catch(() => {});
  return json({});
}

async function botMsg(b: any) {
  const tok = await pget("cron_token");
  if (!tok || !eq(String(b.token || ""), tok)) return json({ error: "Нет доступа" }, 401);
  if (b.callback) return await botCallback(b.callback);
  const from = b.from || {}, text = String(b.text || "").trim(), tgid = String(from.id || "");
  if (!/^\d{1,16}$/.test(tgid)) return json({ reply: "Не удалось определить ваш Telegram." });
  if (b.chat_type && b.chat_type !== "private") return json({ reply: "Напишите мне это в личные сообщения." });
  await cleanup();
  const m = text.match(/^\/start\s+bind_([a-z0-9]{10,40})$/i);
  if (m) {
    const raw = await pget("tgbind:" + m[1]); const d = raw ? JSON.parse(raw) : null;
    if (!d || d.exp < Date.now()) return json({ reply: "Ссылка устарела. Откройте панель → «Команда» → «Привязать Telegram» ещё раз." });
    await pset("tgbind:" + m[1], null);
    if (!(await isAdmin(d.uid))) return json({ reply: "У этой учётной записи больше нет доступа к панели." });
    const old = await pget("tguser:" + d.uid); if (old) { try { await pset("tgid:" + JSON.parse(old).id, null); } catch { /* */ } }
    await pset("tgid:" + tgid, d.uid);
    await pset("tguser:" + d.uid, JSON.stringify({ id: tgid, username: from.username || null, name: from.first_name || null }));
    await tg("setChatMenuButton", { chat_id: Number(tgid), menu_button: { type: "web_app", text: "CRM", web_app: { url: PANEL } } }).catch((e) => console.error(e));
    return json({ reply: "Готово: Telegram привязан. Теперь для входа нажмите «CRM» внизу этого чата, пароль не нужен. Сюда же придут заявки коллег на доступ.", markup: await loginMarkup(d.uid) });
  }
  const uid = await pget("tgid:" + tgid);
  if (uid && (await isAdmin(uid))) {
    if (/^\/(login|start)\b/i.test(text)) return json({ reply: `Вход в CRM Arahet. Кнопка «Открыть в браузере» и код ${await loginCode(uid)} действуют 5 минут, никому их не пересылайте.`, markup: await loginMarkup(uid) });
    return json({ reply: "Чтобы войти в CRM, нажмите «CRM» внизу этого чата или отправьте /login." });
  }
  const me = { id: tgid, username: from.username || null, name: [from.first_name, from.last_name].filter(Boolean).join(" ").slice(0, 80) || null, at: new Date().toISOString() };
  // Одноразовый токен из «Команды»: выдан админом, поэтому открывает доступ сразу.
  const t = text.match(/^\/start\s+join_([a-z0-9]{10})$/i);
  if (t) {
    const used = await rest(`/rest/v1/ai_private?k=eq.${encodeURIComponent("crm_tok:" + t[1].toLowerCase())}`, { method: "DELETE", headers: { Prefer: "return=representation" } }); // удаление = использование, второй раз не сработает
    if (!used?.length || JSON.parse(used[0].v).exp < Date.now()) return json({ reply: "Токен неверный, уже использован или устарел. Попросите новый или отправьте заявку без токена: /register" });
    await pset("tgreq:" + tgid, JSON.stringify(me)); await approve(tgid);
    for (const id of await boundAdmins()) if (id !== tgid) await tg("sendMessage", { chat_id: id, text: `${who(me)} теперь имеет доступ к CRM (по токену).` }).catch((e) => console.error(e));
    return json({});
  }
  // Заявка: кнопка «Зарегистрироваться» на странице входа, ссылка-приглашение или команда. Доступ только после одобрения.
  const j = text.match(/^\/start\s+join(?:_([a-z0-9]{24}))?$/i);
  if (j || /^\/register\b/i.test(text)) {
    if (j?.[1]) { const inv = await pget("crm_invite"); const d = inv ? JSON.parse(inv) : null; if (!d || !eq(j[1], d.code) || d.exp < Date.now()) return json({ reply: "Эта ссылка больше не действует. Отправить заявку без неё: /register" }); }
    const all = await rest(`/rest/v1/ai_private?select=k&k=like.tgreq:*`), dup = all.some((x: any) => x.k === "tgreq:" + tgid);
    if (!dup && all.length >= 30) return json({ reply: "Сейчас слишком много заявок. Попробуйте позже или попросите у руководителя токен." });
    await pset("tgreq:" + tgid, JSON.stringify(me));
    if (!dup) await askAdmins(me);
    return json({ reply: "Заявка на доступ к CRM Arahet отправлена. Когда её одобрят, я пришлю сюда кнопку входа." });
  }
  if (await pget("tgreq:" + tgid)) return json({ reply: "Ваша заявка ещё ждёт решения. Когда её одобрят, я пришлю кнопку входа." });
  return json({ reply: "Это бот для сотрудников Arahet. У вас пока нет доступа к CRM. Отправить заявку: /register" });
}

// Вход из панели, открытой внутри Telegram: проверяем подпись данных, которые передал Telegram.
async function appLogin(b: any) {
  const q = new URLSearchParams(String(b.init || "").slice(0, 8000)), hash = q.get("hash") || ""; q.delete("hash");
  const enc = new TextEncoder(), tok = await botToken(); if (!tok) return json({ error: "Бот не подключён" }, 503);
  const mac = async (key: BufferSource, d: string) => new Uint8Array(await crypto.subtle.sign("HMAC", await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]), enc.encode(d)));
  const sig = await mac(await mac(enc.encode("WebAppData"), tok), [...q.entries()].map(([k, v]) => k + "=" + v).sort().join("\n"));
  if (!eq([...sig].map((x) => x.toString(16).padStart(2, "0")).join(""), hash)) return json({ error: "Не удалось проверить вход. Закройте окно и откройте CRM из бота ещё раз." }, 403);
  if (!(Number(q.get("auth_date")) * 1000 > Date.now() - 3600e3)) return json({ error: "Вход устарел. Закройте окно и откройте CRM из бота ещё раз." }, 403);
  let id = ""; try { id = String(JSON.parse(q.get("user") || "{}").id || ""); } catch { /* */ }
  const uid = id ? await pget("tgid:" + id) : null;
  if (!uid || !(await isAdmin(uid))) return json({ error: id && (await pget("tgreq:" + id)) ? "Ваша заявка ещё ждёт решения." : "У этого Telegram пока нет доступа к CRM. Отправьте боту /register." }, 403);
  return await session(uid);
}

async function verifyCode(b: any) {
  const one = String(b.code || "").trim(), code = /^[a-z0-9]{40}$/.test(one) ? one : one.replace(/\D/g, "");
  // Защита от перебора: не больше 20 неверных попыток за 10 минут на всех.
  const fr = await pget("tgotp_fail"); const f = fr ? JSON.parse(fr) : { n: 0, t: Date.now() };
  if (Date.now() - f.t > 600e3) { f.n = 0; f.t = Date.now(); }
  if (f.n >= 20) return json({ error: "Слишком много попыток. Подождите 10 минут." }, 429);
  const raw = code.length === 6 || code.length === 40 ? await pget("tgotp:" + code) : null; const d = raw ? JSON.parse(raw) : null;
  if (!d || d.exp < Date.now()) { f.n++; await pset("tgotp_fail", JSON.stringify(f)); return json({ error: d ? "Код устарел, попросите у бота новый: /login" : "Неверный код" }, 400); }
  await pset("tgotp:" + code, null);
  if (!(await isAdmin(d.uid))) return json({ error: "Нет доступа к панели" }, 403);
  return await session(d.uid);
}
async function session(uid: string) {
  const u = await rest(`/auth/v1/admin/users/${uid}`);
  const g = await rest(`/auth/v1/admin/generate_link`, { method: "POST", body: JSON.stringify({ type: "magiclink", email: u.email }) });
  const th = g.hashed_token || (g.properties && g.properties.hashed_token);
  let ses: any = null, err = "";
  for (const type of ["magiclink", "email"]) {
    const r = await fetch(SB + "/auth/v1/verify", { method: "POST", headers: H, body: JSON.stringify({ type, token_hash: th }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.access_token) { ses = j; break; } err = j.msg || j.error_description || j.error || ("HTTP " + r.status);
  }
  if (!ses) throw new Error("Не удалось создать вход: " + err);
  return json({ access_token: ses.access_token, refresh_token: ses.refresh_token, expires_in: ses.expires_in, email: u.email });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const b = await req.json().catch(() => ({}));
    const a = b.action;
    if (a === "tg") return await botMsg(b);
    if (a === "tg_verify") return await verifyCode(b);
    if (a === "tg_app") return await appLogin(b);
    const me = await caller(req);
    if (!me) return json({ error: "Нет доступа" }, 401);

    if (a === "tg_bind") {
      await cleanup();
      const bot = await pget("tg_bot_username"); if (!bot) return json({ error: "Сначала подключите Telegram-бота" }, 400);
      const code = rnd(24);
      await pset("tgbind:" + code, JSON.stringify({ uid: me.id, email: me.email, exp: Date.now() + 15 * 60e3 }));
      return json({ link: `https://t.me/${bot}?start=bind_${code}`, bot });
    }
    if (a === "tg_unbind") {
      const uid = String(b.user_id || me.id), old = await pget("tguser:" + uid);
      if (old) { try { await pset("tgid:" + JSON.parse(old).id, null); } catch { /* */ } }
      await pset("tguser:" + uid, null);
      return json({ ok: true });
    }

    // Одна ссылка-приглашение для коллег (30 дней). Доступ открывается только после одобрения заявки.
    if (a === "invite") {
      const bot = await pget("tg_bot_username"); if (!bot) return json({ error: "Сначала подключите Telegram-бота" }, 400);
      const raw = await pget("crm_invite"); let d = raw ? JSON.parse(raw) : null;
      if (!d || b.renew === true || d.exp < Date.now()) { d = { code: rnd(24), exp: Date.now() + 30 * 864e5 }; await pset("crm_invite", JSON.stringify(d)); }
      const reqs = await rest(`/rest/v1/ai_private?select=v&k=like.tgreq:*&order=updated_at`);
      return json({ link: `https://t.me/${bot}?start=join_${d.code}`, until: new Date(d.exp).toISOString(), requests: (reqs || []).map((x: any) => JSON.parse(x.v)) });
    }
    if (a === "token") { // одноразовый токен на одного человека, 7 дней
      const t = rnd(10), exp = Date.now() + 7 * 864e5; await pset("crm_tok:" + t, JSON.stringify({ by: me.id, exp }));
      return json({ token: t, link: `https://t.me/${await pget("tg_bot_username")}?start=join_${t}`, until: new Date(exp).toISOString() });
    }
    if (a === "req_ok" || a === "req_no") {
      const id = String(b.id || ""); if (!/^\d{1,16}$/.test(id)) return json({ error: "Неверная заявка" }, 400);
      const r = a === "req_ok" ? await approve(id) : await decline(id);
      return r ? json({ ok: true }) : json({ error: "Заявка уже обработана" }, 409);
    }

    if (a === "status") {
      const rows = await rest(`/rest/v1/ai_private?select=k,updated_at&k=like.secret:*`);
      const keys: Record<string, string> = {};
      (rows || []).forEach((r: any) => { keys[r.k.slice(7)] = r.updated_at; });
      let jobs = null, cron_error = null;
      try { jobs = await cron(); } catch (e) { cron_error = String((e as Error).message || e).slice(0, 200); }
      const env: Record<string, boolean> = {};
      KEYS.forEach((k) => { env[k] = !!(Deno.env.get(k) || "").trim(); });
      return json({ keys, env, jobs, cron_error, allowed: KEYS });
    }

    if (a === "set_key") {
      const name = String(b.name || "");
      if (!KEYS.includes(name)) return json({ error: "Неизвестный ключ" }, 400);
      const value = String(b.value ?? "").trim();
      if (!value) { await rest(`/rest/v1/ai_private?k=eq.${encodeURIComponent("secret:" + name)}`, { method: "DELETE" }); return json({ ok: true, removed: true }); }
      if (value.length > 20000) return json({ error: "Слишком длинное значение" }, 400);
      await rest(`/rest/v1/ai_private?on_conflict=k`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ k: "secret:" + name, v: value, updated_at: new Date().toISOString() }) });
      return json({ ok: true });
    }

    if (a === "team") {
      const adm = await rest(`/rest/v1/crm_admins?select=user_id,name,created_at&order=created_at`);
      const out = [];
      for (const x of adm || []) {
        let u: any = {}; try { u = await rest(`/auth/v1/admin/users/${x.user_id}`); } catch { /* удалён */ }
        const tu = await pget("tguser:" + x.user_id).catch(() => null);
        out.push({ user_id: x.user_id, name: x.name, tg: tu ? JSON.parse(tu) : null, email: u.email || null, last_sign_in_at: u.last_sign_in_at || null, created_at: x.created_at, me: x.user_id === me.id });
      }
      return json({ team: out });
    }

    if (a === "team_add") {
      const email = String(b.email || "").trim().toLowerCase(), password = String(b.password || ""), name = String(b.name || "").trim() || null;
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "Проверьте почту" }, 400);
      if (password.length < 8) return json({ error: "Пароль: минимум 8 символов" }, 400);
      let uid: string;
      try { const u = await rest(`/auth/v1/admin/users`, { method: "POST", body: JSON.stringify({ email, password, email_confirm: true }) }); uid = u.id; }
      catch (e) {
        // Логин уже есть — найдём его и просто дадим доступ.
        const l = await rest(`/auth/v1/admin/users?per_page=1000`);
        const f = (l.users || []).find((u: any) => (u.email || "").toLowerCase() === email);
        if (!f) throw e; uid = f.id;
      }
      await rest(`/rest/v1/crm_admins?on_conflict=user_id`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ user_id: uid, name }) });
      return json({ ok: true, user_id: uid });
    }

    if (a === "team_pass") {
      const uid = String(b.user_id || ""), password = String(b.password || "");
      if (password.length < 8) return json({ error: "Пароль: минимум 8 символов" }, 400);
      const ok = await rest(`/rest/v1/crm_admins?select=user_id&user_id=eq.${encodeURIComponent(uid)}`);
      if (!ok.length) return json({ error: "Этого человека нет в команде" }, 400);
      await rest(`/auth/v1/admin/users/${uid}`, { method: "PUT", body: JSON.stringify({ password }) });
      return json({ ok: true });
    }

    if (a === "team_remove") {
      const uid = String(b.user_id || "");
      if (uid === me.id) return json({ error: "Себя удалить нельзя" }, 400);
      await rest(`/rest/v1/crm_admins?user_id=eq.${encodeURIComponent(uid)}`, { method: "DELETE" });
      return json({ ok: true });
    }

    return json({ error: "Неизвестное действие" }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message || e).slice(0, 300) }, 500);
  }
});
