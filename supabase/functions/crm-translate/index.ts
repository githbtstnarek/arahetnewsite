// crm-translate: варианты перевода текста сайта для редактора CRM (RU / HY / EN).
// Вход: POST {text, from:"ru"|"hy"|"en", to:["hy","en"]} с токеном администратора CRM.
// Сначала Google Cloud Translation (ключ GOOGLE_SA_JSON из «Подключений»), если он недоступен —
// бесплатный MyMemory. Ничего не сохраняет: человек сам решает, брать ли вариант.
const SB = Deno.env.get("SUPABASE_URL")!;
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-ai-token", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const H = { apikey: SRK, Authorization: "Bearer " + SRK };
const LANGS = ["ru", "hy", "en"];

async function rest(path: string) { const r = await fetch(SB + path, { headers: H }); return r.ok ? r.json() : null; }
async function pget(k: string) { const r = await rest(`/rest/v1/ai_private?select=v&k=eq.${encodeURIComponent(k)}`); return r && r[0] ? r[0].v : null; }

async function allowed(req: Request) {
  const t = req.headers.get("x-ai-token");
  if (t) return t === await pget("cron_token");
  const tok = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!tok) return false;
  const r = await fetch(SB + "/auth/v1/user", { headers: { apikey: SRK, Authorization: "Bearer " + tok } });
  if (!r.ok) return false;
  const u = await r.json();
  const a = await rest(`/rest/v1/crm_admins?select=user_id&user_id=eq.${u.id}`);
  return !!(a && a.length);
}

let GTOK: { t: string; exp: number } | null = null;
async function googleToken() {
  if (GTOK && GTOK.exp > Date.now()) return GTOK.t;
  const raw = Deno.env.get("GOOGLE_SA_JSON") || await pget("secret:GOOGLE_SA_JSON");
  const sa = JSON.parse(raw || "{}"); if (!sa.private_key) throw new Error("нет GOOGLE_SA_JSON");
  const b64 = (x: string | Uint8Array) => btoa(typeof x === "string" ? unescape(encodeURIComponent(x)) : String.fromCharCode(...x)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  const now = Math.floor(Date.now() / 1000);
  const msg = b64(JSON.stringify({ alg: "RS256", typ: "JWT" })) + "." + b64(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/cloud-translation", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----|\s/g, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(msg)));
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: msg + "." + b64(sig) }) });
  const j = await r.json(); if (!j.access_token) throw new Error("google auth: " + (j.error_description || j.error));
  GTOK = { t: j.access_token, exp: Date.now() + 50 * 60e3 }; return GTOK.t;
}

async function google(text: string, from: string, to: string) {
  const r = await fetch("https://translation.googleapis.com/language/translate/v2", { method: "POST", headers: { Authorization: "Bearer " + await googleToken(), "Content-Type": "application/json" }, body: JSON.stringify({ q: text, source: from, target: to, format: "text" }) });
  const j = await r.json(); if (!r.ok) throw new Error("google: " + (j.error?.message || r.status));
  return j.data.translations[0].translatedText as string;
}
async function mymemory(text: string, from: string, to: string) {
  const r = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${from}|${to}`);
  const j = await r.json(); if (!r.ok || j.responseStatus != 200) throw new Error("mymemory: " + (j.responseDetails || r.status));
  return String(j.responseData.translatedText || "");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!(await allowed(req))) return json({ error: "Нужен вход в CRM" }, 401);
  const b = await req.json().catch(() => ({}));
  const text = String(b.text || "").trim(), from = LANGS.includes(b.from) ? b.from : "ru";
  const to = (Array.isArray(b.to) ? b.to : LANGS).filter((l: string) => LANGS.includes(l) && l !== from);
  if (!text) return json({ error: "Пустой текст" }, 400);
  if (text.length > 3000) return json({ error: "Слишком длинный текст" }, 400);
  const tr: Record<string, string> = {}, src: Record<string, string> = {}, err: string[] = [];
  for (const l of to) {
    try { tr[l] = await google(text, from, l); src[l] = "google"; continue; } catch (e) { err.push(String((e as Error).message)); }
    try { tr[l] = await mymemory(text, from, l); src[l] = "mymemory"; } catch (e) { err.push(String((e as Error).message)); }
  }
  return json({ tr, src, err: err.length ? err.slice(0, 3) : undefined });
});
