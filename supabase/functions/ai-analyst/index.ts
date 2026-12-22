// Arahet AI Analyst: Telegram bot, scheduled reports, hot-visitor alerts, platform collectors, admin API.
// Runs as a Supabase Edge Function (free tier). No paid APIs. Secrets come from function secrets
// (Supabase Dashboard → Edge Functions → Secrets) or the service-role-only table ai_private.
// Every number in a report comes from stored data. Lines marked «Предположение» are rule-based guesses.
import qrcode from "./qr.ts";
import * as P from "./plain.ts";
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
type Dest = string | { chat: string; user: string; eph?: number; lang?: P.Lang; mode?: "dm" | "off" };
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
    P.setLang(to.lang);
    await tg("sendMessage", { chat_id: to.chat, text: P.openMe(), reply_markup: bot ? { inline_keyboard: [[{ text: P.openBot(), url: `https://t.me/${bot}?start=login` }]] } : undefined });
  }
}
async function say(chat: Dest, text: string, markup?: unknown) {
  const parts: string[] = []; let t = text;
  while (t.length > 3900) { const cut = t.lastIndexOf("\n", 3900) > 2000 ? t.lastIndexOf("\n", 3900) : 3900; parts.push(t.slice(0, cut)); t = t.slice(cut); }
  parts.push(t);
  for (const p of parts) await deliver(chat, "sendMessage", { text: p, ...(markup && p === parts[parts.length - 1] ? { reply_markup: markup } : {}), link_preview_options: { is_disabled: true }, protect_content: true });
}
async function sendFile(chat: Dest, name: string, text: string) {
  await deliver(chat, "sendDocument", { protect_content: true, document: new Blob([text], { type: "text/plain;charset=utf-8" }), file_name: name });
}

/* ---------------- report data ---------------- */
type Stats = Record<string, any>;
const iso = (t: number) => new Date(t).toISOString();
// Reads all matching rows page by page (the REST API returns at most 1000 at a time).
async function all(q: string): Promise<any[]> {
  const out: any[] = [];
  for (let off = 0; off < 50000; off += 1000) { const rows = await db(`${q}&limit=1000&offset=${off}`); out.push(...rows); if (rows.length < 1000) break; }
  return out;
}
const TRACKED = Date.parse("2026-12-11T20:00:00Z"); // the site started recording visits
const CLICKS = Date.parse("2026-12-21T10:00:00Z"); // …and button clicks, site search, subscription calculations
const between = (from: number, to: number) => `created_at=gte.${iso(from)}&created_at=lt.${iso(to)}`;
async function activity(from: number, to: number): Promise<P.Act> {
  const [ev, clicks] = await Promise.all([
    all(`crm_events?select=event,visitor_id,props&event=in.(search,form_start,sub_calc,lead_submit)&${between(from, to)}&order=id`),
    all(`crm_events?select=props&event=eq.click&or=(${["instagram", "facebook", "linkedin", "tiktok", "youtube", "ig.me", "m.me", "fb.com"].map((x) => `props->>to.ilike.*${x}*`).join(",")})&${between(from, to)}&order=id`),
  ]);
  const who = (e: string) => new Set(ev.filter((x) => x.event === e).map((x) => x.visitor_id)); const sent = who("lead_submit"), start = who("form_start"), calc = who("sub_calc");
  const qs: Record<string, { q: string; n: number; empty: boolean }> = {}; let searches = 0, empty = 0;
  for (const e of ev) if (e.event === "search") { const none = Number(e.props?.results) === 0; searches++; if (none) empty++; const q = String(e.props?.q || "").trim(); if (q) { const o = qs[q] = qs[q] || { q, n: 0, empty: none }; o.n++; o.empty = none; } }
  const social: Record<string, number> = {}; for (const c of clicks) { const k = P.socialOf(c.props?.to); if (k) social[k] = (social[k] || 0) + 1; }
  return { searches, empty, queries: Object.values(qs).sort((a, b) => b.n - a.n), starters: start.size, lost: [...start].filter((v) => !sent.has(v)).length, calc: calc.size, calcLost: [...calc].filter((v) => !sent.has(v)).length, social };
}
// Counts only: reports go to the whole group, so names and phones of clients never appear in them.
async function leadCounts(from: number, to: number, base: [number, number] | null): Promise<P.Leads> {
  const rows = await all("crm_leads?select=created_at,updated_at,status&status=neq.spam&order=id"); const t = (x: string) => Date.parse(x), inn = (x: string, a: number, b: number) => t(x) >= a && t(x) < b;
  const wait = rows.filter((r) => r.status === "new").sort((a, b) => t(a.created_at) - t(b.created_at)), won = (a: number, b: number) => rows.filter((r) => r.status === "won" && inn(r.updated_at, a, b)).length;
  return { got: rows.filter((r) => inn(r.created_at, from, to)).length, base: base ? rows.filter((r) => inn(r.created_at, ...base)).length : null, waiting: wait.length, oldest: wait[0]?.created_at || null, won: won(from, to), wonBase: base ? won(...base) : null };
}
// Every interested visitor gets a permanent short number («Посетитель №3») instead of the browser code. The key is unique,
// so two runs at the same time cannot give one number to two people.
const NO = (x: number) => "vno:" + String(x).padStart(6, "0");
async function numbers(ids: string[]): Promise<Record<string, number>> {
  const out: Record<string, number> = {}; const want = [...new Set(ids.filter(Boolean))];
  for (let i = 0; i < want.length; i += 60) for (const r of await db(`ai_private?select=k,v&k=like.vno:*&order=k.desc&v=in.(${want.slice(i, i + 60).map((x) => `"${encodeURIComponent(x)}"`).join(",")})`)) out[r.v] = Number(r.k.slice(4));
  const fresh = want.filter((x) => !out[x]); if (!fresh.length) return out;
  let next = Number((await db("ai_private?select=k&k=like.vno:*&order=k.desc&limit=1"))?.[0]?.k.slice(4) || 0) + 1;
  for (const id of fresh) {
    for (let t = 0; t < 20 && !out[id]; t++, next++) try { await db("ai_private", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ k: NO(next), v: id }) }); out[id] = next; } catch (e) { if (!/^Error: db 409/.test(String(e))) throw e; }
  }
  return out;
}
const lands = async (ids: string[]): Promise<Record<string, string>> => ids.length ? Object.fromEntries((await rpc("ai_visitor_country", { p_ids: [...new Set(ids)] }).catch((e) => { console.error("country", String(e)); return []; }) as any[]).map((x) => [x.visitor_id, x.country])) : {};
// Adds the readable number and the country to each visitor.
async function known(l: any[]) { const ids = l.map((p) => String(p.visitor_id || "")).filter(Boolean); const [no, c] = await Promise.all([numbers(ids).catch((e) => { console.error("numbers", String(e)); return {} as Record<string, number>; }), lands(ids)]); for (const p of l) { p.no = no[p.visitor_id]; p.country = c[p.visitor_id]; } return l; }
async function peopleOf(from: number, to: number): Promise<any[]> { return known(await rpc("ai_profiles", { p_from: iso(from), p_to: iso(to) }) as any[]); }
async function named(s: Stats) { await known([...(s.hot || []), ...(s.lost || [])]); return s; }
const stats = (from: number, to: number) => rpc("ai_period_stats", { p_from: iso(from), p_to: iso(to) }) as Promise<Stats>;
const pageRows = (from: number, to: number): Promise<P.PageRow[]> => all(`crm_events?select=page,lang&event=eq.page_view_spa&${between(from, to)}&order=id`);
async function buildReport(kind: string, a: string, b: string, lang: string | null) {
  // Compared with the same days a week earlier (a day or a week), or with the previous period of the same length.
  const from = +startOf(a), to = Math.min(+startOf(b), Date.now()), week = to - from <= 7 * 864e5, shift = week ? 7 * 864e5 : to - from, old: [number, number] = [from - shift, to - shift], has = old[0] >= TRACKED;
  const [ppl, base, plat, links, pages, act, actBase, leads] = await Promise.all([
    peopleOf(from, to), has ? stats(...old) : null, db(`ai_platform_daily?select=*&day=gte.${a}&day=lt.${b}&order=day`),
    rpc("ai_links_stats", { p_from: iso(from), p_to: iso(to) }).catch((e) => { console.warn("links", String(e)); return []; }),
    pageRows(from, to), activity(from, to), old[0] >= CLICKS ? activity(...old) : null, leadCounts(from, to, has ? old : null), P.loadNames(SITE)]);
  const s = await stats(from, to).then(named); // after the list of people: both give out visitor numbers
  P.setLang(lang); // no await between this line and the end of the text
  const r = P.report({ kind, from: ru(a), to: ru(addDays(b, -1)), s, base, week, plat, links, people: ppl, pages, act, actBase, leads });
  return { summary: r.summary, detail: r.detail, file: P.fileName(kind, a), stats: s, lang };
}

/* ---------------- tracking links / QR codes ---------------- */
const LSRC: [RegExp, string, string][] = [[/^(insta|инста|ինստ)/i, "instagram", "social"], [/^(face|фейс|fb|ֆեյս)/i, "facebook", "social"], [/^(linked|линк)/i, "linkedin", "social"], [/^(tik|тик)/i, "tiktok", "social"], [/^(tele|теле|tg|տելե)/i, "telegram", "social"], [/^(whats|ватс|вотс)/i, "whatsapp", "messenger"], [/^(e?mail|почт|письм|рассыл|նամակ)/i, "email", "email"], [/^(листов|флаер|leaf|flyer|թռուց)/i, "leaflet", "qr"], [/^(визит|card|այցեք)/i, "card", "qr"], [/^(баннер|плакат|banner|poster|բաներ)/i, "banner", "qr"], [/^(выстав|expo|ցուցահ)/i, "expo", "qr"], [/^(машин|кофемаш|автомат|наклей|machine|մեքենա)/i, "machine", "qr"]];
const TRL: Record<string, string> = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya" };
Object.assign(TRL, Object.fromEntries("ա a,բ b,գ g,դ d,ե e,զ z,է e,ը y,թ t,ժ zh,ի i,լ l,խ kh,ծ ts,կ k,հ h,ձ dz,ղ gh,ճ ch,մ m,յ y,ն n,շ sh,ո o,չ ch,պ p,ջ j,ռ r,ս s,վ v,տ t,ր r,ց ts,ւ v,փ p,ք k,և ev,օ o,ֆ f".split(",").map((x) => x.split(" "))));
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
/* ---------------- natural-language questions (rule engine over the same facts) ---------------- */
function askedDays(p: { key: string; days?: number }): [string, string] {
  const t = ymd(new Date());
  if (p.key === "today") return [t, addDays(t, 1)]; if (p.key === "yday") return [addDays(t, -1), t];
  if (p.key === "week" || p.key === "month") return period(p.key);
  return [addDays(t, -(p.days || (p.key === "30d" ? 30 : 7))), addDays(t, 1)];
}
async function answer(question: string, lang: string | null): Promise<{ text: string; facts: any; understood: boolean }> {
  await P.loadNames(SITE); const no = P.askedPerson(P.norm(question));
  if (no) {
    const id = await priv(NO(no)); const p = id ? (await rpc("ai_profiles", { p_from: iso(Date.now() - 90 * 864e5), p_to: iso(Date.now()), p_visitor: id }) as any[])[0] : null;
    const evs = p ? await rpc("ai_visitor_events", { p_visitor: id, p_limit: 40 }) as any[] : [];
    if (p) await known([p]);
    P.setLang(lang); return { text: p ? P.personCard(p, evs) : P.noPerson(), facts: null, understood: true };
  }
  const q = P.norm(question), per = P.askedPeriod(q), [a, b] = askedDays(per), from = +startOf(a), to = Math.min(+startOf(b), Date.now());
  const [s, act, leads, pages] = await Promise.all([stats(from, to).then(named), activity(from, to), leadCounts(from, to, null), P.asksPages(q) ? pageRows(from, to) : []]), ppl = P.asksPeople(q) ? await peopleOf(from, to) : [];
  P.setLang(lang); const text = P.reply(question, per, s, act, leads, pages, ppl);
  return text ? { text, facts: s, understood: true } : { text: P.unknown(), facts: null, understood: false };
}
async function hot(lang: string | null) {
  await P.loadNames(SITE); const [a, b] = askedDays({ key: "7d" }); const s = await stats(+startOf(a), Math.min(+startOf(b), Date.now())).then(named); const none = { searches: 0, empty: 0, queries: [], starters: 0, lost: 0, calc: 0, calcLost: 0, social: {} };
  P.setLang(lang); return P.reply("горячие", { key: "7d" }, s, none, { got: 0, base: null, waiting: 0, oldest: null, won: 0, wonBase: null }, []) || "";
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
    return { totals: {}, snapshot: {}, raw: m, note: "окно последних 24 часов" };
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
const langOf = async (chat: string): Promise<P.Lang> => { const l = chat ? await priv("tglang:" + chat) : null; return l === "hy" || l === "en" ? l : "ru"; };
async function sendReport(to: Dest, r: { summary: string; detail: string; file: string; lang: string | null }) { P.setLang(r.lang); await say(to, r.summary + "\n\n" + P.inFile()); await sendFile(to, r.file, r.detail); }
async function runReports(force?: string) {
  const today = ymd(new Date()); const d = new Date(today + "T12:00:00Z"); const kinds = force ? [force] : ["day"];
  if (!force && d.getUTCDay() === 1) kinds.push("week");
  if (!force && today.endsWith("-01")) kinds.push("month");
  const chat = await owner(), lang = await langOf(chat || ""); const res: any[] = [];
  for (const k of kinds) {
    const [a, b] = period(k, today);
    const ex = await db(`ai_reports?select=id,sent_at&kind=eq.${k}&p_from=eq.${a}`);
    if (ex?.[0]?.sent_at && !force) { res.push({ k, skip: "already sent" }); continue; }
    const r = await buildReport(k, a, b, lang); let err: string | null = null, sent: string | null = null;
    if (chat && env("TG_TOKEN")) { try { await sendReport(chat, r); sent = new Date().toISOString(); } catch (e) { err = String(e); } } else err = "Telegram не подключён";
    await db("ai_reports" + (ex?.[0] ? `?id=eq.${ex[0].id}` : ""), { method: ex?.[0] ? "PATCH" : "POST", body: JSON.stringify({ kind: k, p_from: a, p_to: b, summary: r.summary, detail: r.detail, stats: r.stats, sent_at: sent, error: err }) });
    res.push({ k, a, b, sent: !!sent, err });
  }
  return res;
}
async function runAlerts() {
  const chat = await owner(); if (!chat || !env("TG_TOKEN")) return { skip: "no telegram" };
  await P.loadNames(SITE); const list = await rpc("ai_alert_candidates", { p_minutes: 15 }) as any[]; const out: any[] = [];
  for (const p of list) {
    const lead = await db(`crm_leads?select=id,status,created_at&visitor_id=eq.${encodeURIComponent(p.visitor_id)}&order=created_at.desc&limit=1`).catch(() => []);
    await known([p]); const lang = await langOf(chat);
    P.setLang(lang); const text = P.alert({ ...p, lead: p.lead || !!lead?.[0] }), markup = { inline_keyboard: [[{ text: P.openDetails(), url: `${SITE}ai/#v=${encodeURIComponent(p.visitor_id)}` }]] };
    let ok = true; try { await say(chat, text, markup); } catch { ok = false; }
    await db("ai_alerts?on_conflict=visitor_id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ visitor_id: p.visitor_id, sent_at: new Date().toISOString(), score: p.score, ok }) });
    out.push({ v: p.visitor_id, ok });
  }
  return out;
}

/* ---------------- telegram webhook ---------------- */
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
async function toCrm(body: Record<string, unknown>, chat: string, lang: string) {
  try { const j = await crmAdmin({ ...body, lang }); if (j?.reply) await tg("sendMessage", { chat_id: chat, text: String(j.reply).slice(0, 4000), reply_markup: j.markup, protect_content: true }); }
  catch (e) { console.error(e); P.setLang(lang); await tg("sendMessage", { chat_id: chat, text: P.crmDown() }); }
}
async function askLang(to: Dest, lang: string, group: boolean) {
  const row = (g: string) => P.LANGS.map(([k, text]) => ({ text, callback_data: g + "lang_" + k }));
  P.setLang(lang); const a = P.langAsk(), b = P.langGroup();
  await say(to, a, { inline_keyboard: [row("")] }); if (group) await say(to, b, { inline_keyboard: [row("g")] });
}
async function onTelegram(upd: any) {
  // Reports go to ONE team group (the owner adds colleagues to the group in Telegram) or to one private chat.
  const cb = upd.callback_query;
  if (cb) {
    const id = String(cb.from?.id || ""), lc = String(cb.data || "").match(/^(g?)lang_(ru|hy|en)$/);
    if (lc) {
      const own = await owner(), group = !!lc[1]; if (group && !(own && isGroup(own) && await isStaff(id, own))) { P.setLang(await langOf(id)); await tg("answerCallbackQuery", { callback_query_id: cb.id, text: P.denied() }); return; }
      await setPriv("tglang:" + (group ? own : id), lc[2]); P.setLang(lc[2]); const text = group ? P.langGroupSet() : P.langSet();
      await tg("answerCallbackQuery", { callback_query_id: cb.id, text }).catch(() => {});
      if (cb.message?.chat?.type === "private") { const st = await isStaff(id, own); P.setLang(lc[2]); await say(String(cb.message.chat.id), text + (st ? "\n\n" + P.help() : "")); if (!st) await toCrm({ text: "/start", chat_type: "private", from: cb.from }, String(cb.message.chat.id), lc[2]); }
      return;
    }
    if (/^crm_/.test(cb.data || "")) await crmAdmin({ callback: { id: cb.id, data: cb.data, from: cb.from, message: cb.message && { chat: { id: cb.message.chat.id }, message_id: cb.message.message_id } } });
    return;
  }
  const m = upd.message || upd.edited_message;
  if (m?.migrate_to_chat_id) { if (String(m.chat.id) === await owner()) await setPriv("tg_owner_chat", String(m.migrate_to_chat_id)); return; } // Telegram gives an upgraded group a new id
  if (!m?.text || !["private", "group", "supergroup"].includes(m.chat?.type)) return;
  const chat = String(m.chat.id); let text = String(m.text).trim().slice(0, 500); const own = await owner(), user = String(m.from?.id || ""), lg = await langOf(user); const priv1 = m.chat.type === "private"; const code1 = /^\/start(?:@\w+)?\s+[a-f0-9]{8,}$/i.test(text);
  if (priv1 && !code1 && (/^\/(login|register)\b/i.test(text) || /^\/start\s+(bind_|join_|login$)/i.test(text) || (chat !== own && (/^\/start\b/i.test(text) || !(await isStaff(chat, own)))))) { // CRM sign-in, access requests and every other private chat: handled by crm-admin, no access to reports here
    if (/^\/lang\b/i.test(text)) return askLang(chat, lg, false);
    await toCrm({ text, chat_type: m.chat.type, from: { id: m.from?.id, username: m.from?.username, first_name: m.from?.first_name, last_name: m.from?.last_name } }, chat, lg);
    if (/^\/start\b/i.test(text) && !(await priv("tglang:" + user))) await askLang(chat, lg, false);
    return;
  }
  const mm = text.match(/^\/start(?:@\w+)?\s+([a-f0-9]{8,})$/i);
  if (mm) { // a valid one-time code (re)binds the chat, e.g. moving reports from a private chat to a team group
    const code = await priv("tg_pair_code");
    if (code && eq(mm[1].toLowerCase(), code.split(":")[0]) && Date.now() < +code.split(":")[1]) {
      await setPriv("tg_pair_code", null); const main = await bindChat(chat, own);
      P.setLang(lg); await say(chat, (main ? P.bound(!priv1) : P.boundPrivate()) + "\n\n" + P.help());
    } else if (priv1) { P.setLang(lg); await say(chat, P.pairOld()); }
    return;
  }
  if (!priv1) { // in a group answer only commands or messages that mention/reply to the bot
    const me = (await priv("tg_bot_username")) || (await tg("getMe", {})).username || ""; const at = me ? new RegExp("@" + me + "\\b", "i") : null;
    const toBot = text.startsWith("/") || (at && at.test(text)) || m.reply_to_message?.from?.is_bot;
    if (!toBot) return; if (/^\/\w+@/.test(text) && at && !at.test(text.split(/\s/)[0])) return; // a command for another bot
    if (at) text = text.replace(at, "").trim();
    if (/^\/connect\b/i.test(text)) {
      const staff = chat === own || await isStaff(user, own); if (staff && chat !== own) await bindChat(chat, own);
      P.setLang(lg); return say(chat, chat === own ? P.already() : staff ? P.bound(true) + "\n\n" + P.help() : P.onlyStaff());
    }
    if (chat !== own) { P.setLang(lg); return say(chat, P.notBound()); } // no data for unknown groups
  }
  const eph = Number(m.ephemeral_message_id) || 0;
  const to: Dest = priv1 ? chat : { chat, user, eph, lang: lg };
  // Hide a question that was typed openly. Works only if the bot may delete messages in the group.
  if (!priv1 && !eph && m.message_id) try { await tg("deleteMessage", { chat_id: chat, message_id: m.message_id }); } catch { /* no such right */ }
  const cmd = text.split(/\s|@/)[0].toLowerCase(), arg = text.replace(/^\/\w+(@\w+)?/, "").trim();
  const tell = (f: () => string) => { P.setLang(lg); return say(to, f()); }; // builds the text in the asker's language
  try {
    if (cmd === "/start" || cmd === "/help") return await tell(P.help);
    if (cmd === "/lang") return await askLang(to, lg, isGroup(own) && await isStaff(user, own));
    if (["/day", "/today", "/week", "/month"].includes(cmd)) { const k = cmd.slice(1); const [a, b] = period(k); return await sendReport(to, await buildReport(k === "today" ? "manual" : k, a, b, lg)); }
    if (cmd === "/status") return await tell(() => P.status(connectors()));
    if (cmd === "/seo") { const [a, b] = period("30d"); const rows = await db(`ai_platform_daily?select=*&day=gte.${a}&day=lt.${b}&platform=eq.Search%20Console`); return await tell(() => P.search(rows)); }
    if (cmd === "/link" || cmd === "/qr") {
      const L = arg ? await makeLink(arg) : null; if (!L) return await tell(P.linkHelp);
      await tell(() => P.linkDone(L.name, L.src, L.url)); return await sendQr(to, L.url, L.name);
    }
    if (cmd === "/links") { const [a, b] = period("30d"); const rows = await rpc("ai_links_stats", { p_from: startOf(a).toISOString(), p_to: startOf(addDays(b, 1)).toISOString() }); return await tell(() => (P.linksBlock(rows, 20) || P.noLinks()) + "\n\n" + P.newLink()); }
    if (cmd === "/visitors") return await say(to, (await answer("страна " + (arg || "за неделю"), lg)).text);
    if (cmd === "/hot") return await say(to, await hot(lg));
    if (cmd === "/ask") { if (!arg) return await tell(P.askHint); text = arg; }
    const r = await answer(cmd === "/v" ? "посетитель " + arg : text, lg);
    const llm = !r.understood && !!env("LOCAL_AI") && priv1 && chat === own; // its late answer goes to the main chat, so never for a question asked in a group
    await db("ai_chat", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ channel: "telegram", question: text, answer: r.text, status: r.understood ? "answered" : llm ? "pending_llm" : "not_understood" }) });
    await say(to, r.text);
  } catch (e) { console.error(e); await tell(() => P.failed("")); }
}

/* ---------------- admin API (CRM login) ---------------- */
async function isAdmin(req: Request) {
  const tok = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""); if (!tok) return false;
  const r = await fetch(SB + "/rest/v1/rpc/is_crm_admin", { method: "POST", headers: { apikey: ANON || SRK, Authorization: "Bearer " + tok, "Content-Type": "application/json" }, body: "{}" });
  return r.ok && (await r.json()) === true;
}
// Bot menu and the text people see before pressing Start. Report commands are listed only in the staff chat.
async function botProfile() {
  // is_ephemeral: other group members see neither the command nor the answer.
  const own = await owner();
  for (const [lang] of P.LANGS) { // Russian is the default; Armenian and English are shown to people with that Telegram language
    P.setLang(lang); const code = lang === "ru" ? {} : { language_code: lang }, hidden = isGroup(own) ? { is_ephemeral: true } : {};
    const staff = P.CMDS.map(([command]) => ({ command, description: P.cmdText(command), ...hidden })), priv0 = [{ command: "login", description: P.loginCmd() }, { command: "lang", description: P.cmdText("lang") }], conn = [{ command: "connect", description: P.connectCmd() }], about = P.about();
    if (own) await tg("setMyCommands", { commands: staff, scope: { type: "chat", chat_id: own }, ...code });
    await tg("setMyCommands", { commands: priv0, ...code });
    await tg("setMyCommands", { commands: conn, scope: { type: "all_group_chats" }, ...code });
    await tg("setMyDescription", { description: about, ...code });
  }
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
  if (a === "chat") { const q = String(body.q || "").slice(0, 500); const r = await answer(q, null); await db("ai_chat", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ channel: "admin", question: q, answer: r.text, status: r.understood ? "answered" : "not_understood" }) }); return r; }
  if (a === "preview") { const k = ["day", "week", "month", "today", "7d", "30d"].includes(body.kind) ? body.kind : "day"; const [x, y] = period(k); return buildReport(["day", "week", "month"].includes(k) ? k : "manual", x, y, null); }
  if (a === "words") { // plain names for the panel instead of codes
    const people = (Array.isArray(body.people) ? body.people : []).slice(0, 1000); await P.loadNames(SITE); await known(people); P.setLang(null);
    const pages = Object.fromEntries((Array.isArray(body.pages) ? body.pages : []).slice(0, 500).map((k: any) => [String(k), P.pageName(String(k))]));
    return { pages, stats: body.stats ? P.plainStats(body.stats) : null, people: P.plainPeople(people).map((p, i) => ({ ...p, no: people[i].no })), platforms: Array.isArray(body.platforms) ? Object.fromEntries(body.platforms.slice(0, 20).map((x: any) => [x.platform, P.platforms([x])])) : null };
  }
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

export const _test = { buildReport, answer, period, onTelegram, runAlerts, runReports };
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
      if (task === "preview") { const q = new URL(req.url).searchParams, k = q.get("kind") || "day", [x, y] = period(k), r = await buildReport(k, x, y, q.get("lang")); return json({ summary: r.summary, detail: r.detail, file: r.file }); } // reads only, sends nothing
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
