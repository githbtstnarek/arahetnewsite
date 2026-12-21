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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const me = await caller(req);
    if (!me) return json({ error: "Нет доступа" }, 401);
    const b = await req.json().catch(() => ({}));
    const a = b.action;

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
        out.push({ user_id: x.user_id, name: x.name, email: u.email || null, last_sign_in_at: u.last_sign_in_at || null, created_at: x.created_at, me: x.user_id === me.id });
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
