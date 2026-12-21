/* Arahet CRM: sends site leads and visitor actions to the Arahet CRM (Supabase).
   Leads: window.ArahetCRM.sendLead(form) -> Promise<true>, rejects when the server did not confirm.
   Actions: every ev(...) the site pushes to dataLayer is copied to the CRM, plus a session_start with the traffic source.
   No names or phones are sent with actions, only an anonymous random visitor id. */
(function () {
  'use strict';
  var URL_ = 'https://gjpzofjgrmqxtsppjdpo.supabase.co/rest/v1/';
  var KEY = 'sb_publishable_-eJR4l9VLD8qhDlb5PpOUA_tUVCrPh0';
  // Only send from the real site, never from previews, local files or the claude.ai artifact.
  var LIVE = /^https?:$/.test(location.protocol) && !/claude|localhost|127\.0\.0\.1/.test(location.hostname);
  if (window.ARAHET_CRM_FORCE) LIVE = true;
  try { if (window.parent !== window && window.parent.__ARAHET_DRAFT) LIVE = false; } catch (e) {} // preview inside the visual editor: never send

  function rid() { return (Date.now().toString(36) + Math.random().toString(36).slice(2, 10)).slice(0, 24); }
  function store(s, k) { try { var v = s.getItem(k); if (!v) { v = rid(); s.setItem(k, v); } return v; } catch (e) { return rid(); } }
  // Consent (cookie banner): 'all' = analytics allowed, 'min' = declined, null = not chosen yet.
  // Without 'all' the visitor id lives only for this tab session (prefix s-), so no return history is kept.
  // With 'all' a random id is kept in localStorage for at most 30 days (not extended on each visit).
  function consent() { try { return localStorage.getItem('arahet-consent'); } catch (e) { return null; } }
  var newSession = false;
  try { newSession = !sessionStorage.getItem('arahet-sid'); } catch (e) {}
  var SID = store(sessionStorage, 'arahet-sid');
  function keepVid() {
    try {
      var raw = localStorage.getItem('arahet-vid'), o = null;
      try { o = JSON.parse(raw); } catch (e) { o = raw ? { id: raw, until: Date.now() + 30 * 864e5 } : null; }
      if (!o || !o.id || !(o.until > Date.now()) || o.until > Date.now() + 31 * 864e5) o = { id: rid(), until: Date.now() + 30 * 864e5 };
      localStorage.setItem('arahet-vid', JSON.stringify(o)); return String(o.id).slice(0, 40);
    } catch (e) { return 's-' + SID; }
  }
  function dropVid() { try { localStorage.removeItem('arahet-vid'); } catch (e) {} }
  var CONS = consent();
  var VID = CONS === 'all' ? keepVid() : (dropVid(), 's-' + SID);

  function utm() {
    var u = {};
    try { u = JSON.parse(sessionStorage.getItem('arahet-utm')) || {}; } catch (e) {}
    if (!Object.keys(u).length) {
      try {
        var q = new URLSearchParams(location.search);
        ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid', 'fbclid'].forEach(function (k) { var v = q.get(k); if (v) u[k] = v.slice(0, 100); });
      } catch (e) {}
    }
    return Object.keys(u).length ? u : null;
  }
  function referrer() {
    var r = '';
    try { r = sessionStorage.getItem('arahet-crm-ref'); if (r === null) { r = document.referrer || ''; if (r && new URL(r).hostname === location.hostname) r = ''; sessionStorage.setItem('arahet-crm-ref', r); } } catch (e) { r = document.referrer || ''; }
    return (r || '').slice(0, 500) || null;
  }
  function lang() { try { return (localStorage.getItem('arahet-lang') || document.documentElement.lang || 'ru').slice(0, 5); } catch (e) { return 'ru'; } }
  function device() { var w = window.innerWidth || 1024; return w < 700 ? 'phone' : w < 1100 ? 'tablet' : 'desktop'; }
  function page() { return ((location.hash || '#home').slice(1) || 'home').slice(0, 300); }
  function s(v, n) { return v === undefined || v === null || v === '' ? null : String(v).slice(0, n); }

  function post(table, rows, keepalive) {
    return fetch(URL_ + table, {
      method: 'POST', keepalive: !!keepalive,
      headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(rows)
    });
  }

  /* ---------- actions ---------- */
  var Q = [], timer = null, SKIP = /^(gtm\.|consent|optimize)/;
  function row(name, p) {
    p = p || {};
    var props = {};
    Object.keys(p).forEach(function (k) { if (['item_id', 'item_name', 'item_category', 'page'].indexOf(k) < 0) props[k] = p[k]; });
    return {
      event: s(name, 60), visitor_id: VID, session_id: SID,
      page: s(p.page || page(), 300), item_id: s(p.item_id, 120), item_name: s(p.item_name, 200), item_category: s(p.item_category, 80),
      referrer: referrer(), utm: utm(), lang: lang(), device: device(),
      props: Object.keys(props).length ? (JSON.stringify(props).length > 3500 ? { truncated: true } : props) : null
    };
  }
  function safeProps(r) { try { if (r.props) JSON.stringify(r.props); } catch (e) { r.props = null; } return r; }
  function track(name, p) {
    if (!LIVE || !name || SKIP.test(name) || CONS === 'min') return;
    var r;
    try { r = safeProps(row(name, p)); } catch (e) { return; }
    Q.push(r);
    if (Q.length >= 20) flush(); else if (!timer) timer = setTimeout(flush, 3000);
  }
  function flush(keep) {
    clearTimeout(timer); timer = null;
    if (!Q.length) return;
    var batch = Q.splice(0, 50);
    post('crm_events', batch, keep).catch(function () {});
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(true); });

  // Copy every dataLayer event the site sends (view_item, add_to_cart, click_phone, picker_done ...).
  var dl = window.dataLayer = window.dataLayer || [];
  function take(o) {
    if (!(o && typeof o === 'object' && !Array.isArray(o) && typeof o.event === 'string' && o.length === undefined)) return;
    if (o.event === 'consent_all' && CONS !== 'all') { CONS = 'all'; VID = keepVid(); Q.forEach(function (r) { r.visitor_id = VID; }); clarityTag(); }
    if (o.event === 'consent_min') { flush(); CONS = 'min'; dropVid(); VID = 's-' + SID; Q.length = 0; return; }
    if (o.event === 'page_view_spa') pageSwitch(o.page);
    var c = {}; for (var k in o) if (k !== 'event') c[k] = o[k]; track(o.event, c);
  }

  /* active time per page: counted only while the tab is visible and focused (max 15 s per tick) */
  var curPage = page(), active = 0, tickAt = Date.now();
  function tick() { var t = Date.now(); if (document.visibilityState === 'visible' && document.hasFocus()) active += Math.max(0, Math.min(15000, t - tickAt)); tickAt = t; }
  function sendTime() { tick(); if (active >= 1000) track('page_time', { page: curPage, ms: Math.round(active) }); active = 0; }
  function pageSwitch(next) { sendTime(); curPage = String(next || page()).slice(0, 300); }
  setInterval(tick, 5000);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') sendTime(); else tickAt = Date.now(); });
  addEventListener('pagehide', function () { sendTime(); flush(true); });

  /* link Microsoft Clarity recordings: filter by custom tag arahet_sid (and arahet_vid with consent) */
  function clarityTag() { try { if (window.clarity && CONS === 'all') { window.clarity('set', 'arahet_sid', SID); window.clarity('set', 'arahet_vid', VID); } } catch (e) {} }
  var ctry = 0, ct = setInterval(function () { if (window.clarity || ++ctry > 20) { clarityTag(); clearInterval(ct); } }, 1500);

  /* button and link clicks: visible label only (max 50 chars), never field values */
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a,button'); if (!a || a.closest('form')) return;
    var lab = (a.getAttribute('aria-label') || a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 50); if (!lab) return;
    var h = a.getAttribute('href') || ''; var to = h.charAt(0) === '#' ? h.slice(0, 80) : (/^(tel|mailto):/.test(h) ? h.split(':')[0] : (h ? (function () { try { return new URL(h, location.href).hostname; } catch (x) { return ''; } })() : ''));
    track('click', { label: lab, to: to });
  }, true);

  function envInfo() {
    var ua = navigator.userAgent || '', br = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /YaBrowser/.test(ua) ? 'Yandex' : /SamsungBrowser/.test(ua) ? 'Samsung' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Other';
    var os = /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Other';
    var tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
    return { tz: tz.slice(0, 40), br: br, os: os, scr: (screen.width || 0) + 'x' + (screen.height || 0), vw: innerWidth + 'x' + innerHeight, dpr: Math.round((devicePixelRatio || 1) * 10) / 10, consent: CONS || 'none' };
  }
  dl.forEach(take);
  var orig = dl.push;
  dl.push = function () { for (var i = 0; i < arguments.length; i++) take(arguments[i]); return orig.apply(dl, arguments); };

  if (newSession) { var ei = envInfo(); ei.landing = (location.pathname + location.hash).slice(0, 200); track('session_start', ei); }

  /* ---------- leads ---------- */
  function val(f, n) { var e = f.elements[n]; if (!e) return null; if (e.type === 'checkbox') return e.checked; return (e.value || '').trim() || null; }
  function sendLead(f) {
    var lead = {
      form: s(f.getAttribute('data-crm') || f.id || 'lead', 40),
      name: s(val(f, 'n'), 120), phone: s(val(f, 'p'), 40), email: s(val(f, 'e'), 160),
      company: s(val(f, 'c'), 200), address: s(val(f, 'a'), 300), place_type: s(val(f, 't'), 80), people: s(val(f, 'v'), 40),
      interest: s(val(f, 'i'), 120), message: s(val(f, 'm'), 3000), lead_source: s(val(f, 'src'), 300),
      page: page(), referrer: referrer(), utm: utm(), lang: lang(), visitor_id: VID, session_id: SID,
      consent: val(f, 'ok') === true
    };
    if (!LIVE) return Promise.reject(new Error('preview'));
    return post('crm_leads', lead).then(function (r) {
      if (r.status === 201) { flush(); return true; }
      return r.text().then(function (t) { throw new Error('crm ' + r.status + ' ' + t.slice(0, 200)); });
    });
  }

  window.ArahetCRM = { sendLead: sendLead, track: track, live: LIVE, get visitor() { return VID; }, session: SID, consent: function () { return CONS; } };
})();
