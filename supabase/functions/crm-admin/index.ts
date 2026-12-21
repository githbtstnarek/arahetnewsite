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
// Без входа:
//   tg          — от бота ai-analyst (token = ai_private.cron_token): "/login" → одноразовый код, "/start bind_<код>" → привязка
//   tg_verify   — {code} из бота → сессия (access/refresh token) для панели
import postgres from "npm:postgres@3.4.5";

const SB = Deno.env.get("SUPABASE_URL")!;
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const DBURL = Deno.env.get("SUPABASE_DB_URL") || "";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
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

async function botMsg(b: any) {
  const tok = await pget("cron_token");
  if (!tok || b.token !== tok) return json({ error: "Нет доступа" }, 401);
  const from = b.from || {}, text = String(b.text || "").trim(), tgid = String(from.id || "");
  if (!tgid) return json({ reply: "Не удалось определить ваш Telegram." });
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
    return json({ reply: `Готово: Telegram привязан к панели (${d.email || "ваш логин"}). Теперь для входа отправьте мне /login, и я пришлю код.` });
  }
  if (/^\/login(@\w+)?$/i.test(text)) {
    const uid = await pget("tgid:" + tgid);
    if (!uid || !(await isAdmin(uid))) return json({ reply: "Этот Telegram не привязан к панели. Войдите по паролю, откройте «Команда» и нажмите «Привязать Telegram»." });
    const code = rnd(6, "0123456789");
    await pset("tgotp:" + code, JSON.stringify({ uid, exp: Date.now() + 5 * 60e3 }));
    return json({ reply: `Код для входа в панель: ${code}\nДействует 5 минут. Никому его не пересылайте: с ним можно войти в панель.` });
  }
  return json({ reply: "Команды: /login — код для входа в панель." });
}

async function verifyCode(b: any) {
  const code = String(b.code || "").replace(/\D/g, "");
  // Защита от перебора: не больше 20 неверных попыток за 10 минут на всех.
  const fr = await pget("tgotp_fail"); const f = fr ? JSON.parse(fr) : { n: 0, t: Date.now() };
  if (Date.now() - f.t > 600e3) { f.n = 0; f.t = Date.now(); }
  if (f.n >= 20) return json({ error: "Слишком много попыток. Подождите 10 минут." }, 429);
  const raw = code.length === 6 ? await pget("tgotp:" + code) : null; const d = raw ? JSON.parse(raw) : null;
  if (!d || d.exp < Date.now()) { f.n++; await pset("tgotp_fail", JSON.stringify(f)); return json({ error: d ? "Код устарел, попросите у бота новый: /login" : "Неверный код" }, 400); }
  await pset("tgotp:" + code, null);
  if (!(await isAdmin(d.uid))) return json({ error: "Нет доступа к панели" }, 403);
  const u = await rest(`/auth/v1/admin/users/${d.uid}`);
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
