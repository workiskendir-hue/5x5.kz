// 5x5.kz — Cloudflare Worker: сайт (static assets из ./site) + API.
//   /api/steam/login|return|verify — вход через Steam (OpenID 2.0)
//   /api/state    — общий сбор/чат/уведомления (версия + оптимистичная блокировка)
//   /api/loadout  — скины игрока (формат WeaponPaints)
//   /api/players  — аватарки и ники Steam (кэш 12 ч)
//   /api/prices   — цены скинов (собираются GitHub Actions раз в неделю → site/prices.json)
// Хранилище: D1 (binding DB), таблица kv(k, v, ver). Секреты: STEAM_API_KEY, SESSION_SECRET (необязателен).
import {createHmac, randomBytes, timingSafeEqual} from 'node:crypto';
import {Buffer} from 'node:buffer';
import {makeTg} from './tg.mjs';

const json = (o, status = 200, h) => new Response(JSON.stringify(o), {status, headers: Object.assign({'Content-Type': 'application/json', 'Cache-Control': 'no-store'}, h || {})});
const go = to => new Response(null, {status: 302, headers: {Location: to, 'Cache-Control': 'no-store'}});
const b64u = buf => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

// ---- хранилище ----
let ready = false;
async function db(env) {
  if (!ready) { await env.DB.prepare('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL, ver INTEGER NOT NULL DEFAULT 0)').run(); ready = true; }
  return env.DB;
}
async function kget(env, k) { const r = await (await db(env)).prepare('SELECT v, ver FROM kv WHERE k = ?').bind(k).first(); return r ? {v: JSON.parse(r.v), ver: r.ver} : null; }
async function kset(env, k, v) { await (await db(env)).prepare('INSERT INTO kv (k, v, ver) VALUES (?, ?, 1) ON CONFLICT(k) DO UPDATE SET v = excluded.v, ver = kv.ver + 1').bind(k, JSON.stringify(v)).run(); }

// ---- подпись токенов ----
let secret = null;
async function getSecret(env) {
  if (env.SESSION_SECRET) return env.SESSION_SECRET;
  if (secret) return secret;
  const r = await kget(env, 'secret');
  if (r) return (secret = r.v);
  const s = randomBytes(32).toString('hex');
  await (await db(env)).prepare('INSERT OR IGNORE INTO kv (k, v, ver) VALUES (?, ?, 1)').bind('secret', JSON.stringify(s)).run();
  return (secret = (await kget(env, 'secret')).v);
}
const sign = async (env, payload) => b64u(createHmac('sha256', await getSecret(env)).update(payload).digest());
async function verifyToken(env, tok) {
  if (!tok || typeof tok !== 'string') return null;
  const [payload, sig] = tok.split('.'); if (!payload || !sig) return null;
  const a = Buffer.from(await sign(env, payload)), b = Buffer.from(sig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try { const d = JSON.parse(Buffer.from(payload, 'base64').toString()); return /^\d{17}$/.test(d.sid || '') ? d : null; } catch (e) { return null; }
}
const userOf = (env, req) => verifyToken(env, (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''));

// ---- Steam OpenID ----
const OP = 'https://steamcommunity.com/openid/login', NS = 'http://specs.openid.net/auth/2.0';
export async function verifyAssertion(params, origin, fetchImpl = fetch) {
  if (params.get('openid.mode') !== 'id_res') return {error: 'cancelled'};
  if (params.get('openid.op_endpoint') !== OP) return {error: 'bad_op'};
  if (!(params.get('openid.return_to') || '').startsWith(origin + '/api/steam/return')) return {error: 'bad_return'};
  const m = /^https:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/.exec(params.get('openid.claimed_id') || '');
  if (!m || params.get('openid.identity') !== params.get('openid.claimed_id')) return {error: 'bad_id'};
  const signed = (params.get('openid.signed') || '').split(',');
  for (const f of ['claimed_id', 'identity', 'return_to', 'op_endpoint']) if (!signed.includes(f)) return {error: 'unsigned_' + f};
  const body = new URLSearchParams(); for (const [k, v] of params) if (k.startsWith('openid.')) body.set(k, v);
  body.set('openid.mode', 'check_authentication');
  const t = await (await fetchImpl(OP, {method: 'POST', headers: {'Content-Type': 'application/x-www-form-urlencoded'}, body: body.toString()})).text();
  return /is_valid\s*:\s*true/.test(t) ? {sid: m[1]} : {error: 'not_valid'};
}
async function steam(req, env, url, origin) {
  const action = url.pathname.split('/').filter(Boolean).pop();
  if (action === 'login') {
    const q = new URLSearchParams({'openid.ns': NS, 'openid.mode': 'checkid_setup', 'openid.return_to': origin + '/api/steam/return', 'openid.realm': origin, 'openid.identity': NS + '/identifier_select', 'openid.claimed_id': NS + '/identifier_select'});
    return go(OP + '?' + q);
  }
  if (action === 'return') {
    let res; try { res = await verifyAssertion(url.searchParams, origin); } catch (e) { res = {error: 'steam_unreachable'}; }
    if (res.error) return go(origin + '/#steam_error=' + encodeURIComponent(res.error));
    let name = null, avatar = null;
    if (env.STEAM_API_KEY) { try { const j = await (await fetch('https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/?key=' + encodeURIComponent(env.STEAM_API_KEY.trim()) + '&steamids=' + res.sid)).json(); const p = j.response.players[0]; name = p.personaname; avatar = p.avatarmedium; } catch (e) {} }
    const payload = b64u(JSON.stringify({sid: res.sid, name, avatar, iat: Math.floor(Date.now() / 1000)}));
    return go(origin + '/#steam=' + payload + '.' + await sign(env, payload));
  }
  if (action === 'verify') { const d = await verifyToken(env, url.searchParams.get('token') || ''); return json({ok: !!d, sid: d ? d.sid : null}); }
  return json({error: 'not_found'}, 404);
}

// ---- общий сбор ----
async function state(req, env) {
  const user = await userOf(env, req); if (!user) return json({error: 'auth'}, 401);
  const row = await kget(env, 'state'); const cur = row ? row.v : {v: 0, data: {}};
  if (req.method === 'GET') return json(cur);
  if (req.method !== 'PUT') return json({error: 'method'}, 405);
  const raw = await req.text(); if (raw.length > 400 * 1024) return json({error: 'too_big'}, 413);
  let body; try { body = JSON.parse(raw); } catch (e) { return json({error: 'bad_json'}, 400); }
  if (!body || typeof body.data !== 'object' || body.data === null) return json({error: 'bad_body'}, 400);
  if (body.v !== cur.v) return json(cur, 409);
  const next = {v: cur.v + 1, data: body.data, by: user.sid, at: Date.now()};
  const D = await db(env);
  const r = row
    ? await D.prepare('UPDATE kv SET v = ?, ver = ver + 1 WHERE k = ? AND ver = ?').bind(JSON.stringify(next), 'state', row.ver).run()
    : await D.prepare('INSERT OR IGNORE INTO kv (k, v, ver) VALUES (?, ?, 1)').bind('state', JSON.stringify(next)).run();
  if (!r.meta.changes) { const now = await kget(env, 'state'); return json(now ? now.v : cur, 409); }
  return json({v: next.v});
}

// ---- скины ----
const side = x => {
  const o = {skins: {}, knife: null, glove: null, agent: null}; if (!x || typeof x !== 'object') return o;
  for (const [k, v] of Object.entries(x.skins || {})) {
    if (!/^\d{1,5}$/.test(k) || !v) continue;
    const paint = parseInt(v.paint, 10); if (!(paint >= 0 && paint < 100000)) continue;
    const wear = Math.min(1, Math.max(0, Number(v.wear) || 0)), seed = Math.min(1000, Math.max(0, parseInt(v.seed, 10) || 0));
    o.skins[k] = {paint, wear: Math.round(wear * 1e4) / 1e4, seed};
  }
  if (typeof x.knife === 'string' && /^weapon_[a-z0-9_]{2,40}$/.test(x.knife)) o.knife = x.knife;
  if (x.glove && /^\d{1,5}$/.test(String(x.glove.defindex)) && /^\d{1,6}$/.test(String(x.glove.paint))) o.glove = {defindex: +x.glove.defindex, paint: +x.glove.paint};
  if (typeof x.agent === 'string' && /^[a-z0-9_/]{3,80}$/.test(x.agent)) o.agent = x.agent;
  return o;
};
async function loadout(req, env) {
  const user = await userOf(env, req); if (!user) return json({error: 'auth'}, 401);
  const key = 'loadout/' + user.sid;
  if (req.method === 'GET') { const r = await kget(env, key); return json(r ? r.v : {t: side(), ct: side()}); }
  if (req.method !== 'PUT') return json({error: 'method'}, 405);
  const raw = await req.text(); if (raw.length > 64 * 1024) return json({error: 'too_big'}, 413);
  let b; try { b = JSON.parse(raw); } catch (e) { return json({error: 'bad_json'}, 400); }
  await kset(env, key, {t: side(b.t), ct: side(b.ct), at: Date.now()});
  return json({ok: true});
}

// ---- аватарки Steam ----
async function players(req, env, url) {
  const ids = [...new Set((url.searchParams.get('ids') || '').split(',').filter(x => /^\d{17}$/.test(x)))].slice(0, 100);
  if (!ids.length) return json({});
  const row = await kget(env, 'players'); let cache = row ? row.v : {};
  const fresh = Date.now() - (cache._at || 0) < 12 * 3600e3;
  const miss = ids.filter(i => !fresh || !cache[i]);
  if (miss.length && env.STEAM_API_KEY) {
    try {
      const j = await (await fetch('https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/?key=' + encodeURIComponent(env.STEAM_API_KEY.trim()) + '&steamids=' + miss.join(','))).json();
      if (!fresh) cache = {_at: Date.now()};
      (j.response.players || []).forEach(p => { cache[p.steamid] = {name: p.personaname, avatar: p.avatarmedium}; });
      await kset(env, 'players', cache);
    } catch (e) {}
  }
  const out = {}; ids.forEach(i => { if (cache[i]) out[i] = cache[i]; });
  return json(out, 200, {'Cache-Control': 'public, max-age=600'});
}


// ---- импорт матчей CyberShoke (закладка) ----
const ADMINS = env => String(env.ADMIN_SIDS || '').split(',').filter(Boolean);
const CORS = {'Access-Control-Allow-Origin': 'https://cybershoke.net', 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type'};
async function importKey(env) {
  const r = await kget(env, 'importkey'); if (r) return r.v;
  const k = randomBytes(18).toString('hex'); await kset(env, 'importkey', k); return k;
}
async function knownIds(env, origin) {
  try { const r = await env.ASSETS.fetch(new Request(origin + '/cs_ids.json')); return new Set(r.ok ? await r.json() : []); } catch (e) { return new Set(); }
}
async function imports(req, env, url) {
  const p = url.pathname;
  if (req.method === 'OPTIONS') return new Response(null, {status: 204, headers: CORS});
  if (p === '/api/import/key') {
    const u = await userOf(env, req); if (!u || !ADMINS(env).includes(u.sid)) return json({error: 'forbidden'}, 403);
    return json({key: await importKey(env)});
  }
  const row = await kget(env, 'import/pending'); let q = row ? row.v : [];
  const known = await knownIds(env, url.origin);
  q = q.filter(it => it.ids.some(id => !known.has(id)));          // уже загруженное выпадает само
  if (p === '/api/import/pending') return json({items: q});
  if (p === '/api/import/ids') return json({known: [...known], pending: [].concat(...q.map(it => it.ids))}, 200, CORS);
  if (p === '/api/import' && req.method === 'POST') {
    const raw = await req.text(); if (raw.length > 300 * 1024) return json({error: 'too_big'}, 413, CORS);
    let b; try { b = JSON.parse(raw); } catch (e) { return json({error: 'bad_json'}, 400, CORS); }
    const key = await importKey(env); const a = Buffer.from(String(b.key || '')), k = Buffer.from(key);
    if (a.length !== k.length || !timingSafeEqual(a, k)) return json({error: 'bad_key'}, 403, CORS);
    const txt = String(b.txt || ''); const ids = [...txt.matchAll(/^M (\d+),/gm)].map(m => +m[1]);
    if (!ids.length || !/^S \d{17}/.test(txt)) return json({error: 'bad_txt'}, 400, CORS);
    q.push({at: Date.now(), ids, txt}); await kset(env, 'import/pending', q.slice(-20));
    let dispatched = false;
    if (env.GH_TOKEN) { try { const r = await fetch('https://api.github.com/repos/' + (env.GH_REPO || 'workiskendir-hue/5x5-kz') + '/dispatches', {method: 'POST', headers: {Authorization: 'Bearer ' + env.GH_TOKEN, Accept: 'application/vnd.github+json', 'User-Agent': '5x5-kz', 'Content-Type': 'application/json'}, body: JSON.stringify({event_type: 'import'})}); dispatched = r.status === 204; } catch (e) {} }
    return json({ok: true, ids, dispatched}, 200, CORS);
  }
  return json({error: 'not_found'}, 404, CORS);
}

// ---- Telegram ----
const tgSig = async (env, sid) => (await sign(env, 'tglink:' + sid)).slice(0, 12);
async function verifySid(env, payload) { const sid = payload.slice(0, 17), sig = payload.slice(18); return /^\d{17}$/.test(sid) && sig && sig === await tgSig(env, sid) ? sid : null; }
const tg = makeTg({kget, kset, db, json, sign, verifySid});
async function tgRoutes(req, env, url, origin) {
  if (url.pathname === '/api/tg/hook') return (await tg.handle(req, env, url)) || json({ok: true});
  if (!env.TG_TOKEN) return json({error: 'no_tg_token'}, 503);
  const u = await userOf(env, req); if (!u) return json({error: 'auth'}, 401);
  if (url.pathname === '/api/tg/link') { const bot = await tg.botName(env); if (!bot) return json({error: 'no_bot'}, 503); return json({url: 'https://t.me/' + bot + '?start=L' + u.sid + '_' + await tgSig(env, u.sid), bot}); }
  if (url.pathname === '/api/tg/setup') { if (!ADMINS(env).includes(u.sid)) return json({error: 'forbidden'}, 403); return json(await tg.setup(env, origin)); }
  return json({error: 'not_found'}, 404);
}

export default {
  async scheduled(ev, env, ctx) { ctx.waitUntil(tg.cron(env).catch(e => console.log('cron', e))); },
  async fetch(req, env, ctx) {
    const url = new URL(req.url), p = url.pathname;
    const origin = (env.SITE_URL || url.origin).replace(/\/$/, '');
    try {
      if (p.startsWith('/api/steam/')) return await steam(req, env, url, origin);
      if (p.startsWith('/api/tg/')) return await tgRoutes(req, env, url, origin);
      if (p === '/api/state') { const r = await state(req, env); if (req.method === 'PUT' && r.status === 200 && env.TG_TOKEN) ctx.waitUntil(tg.refreshPolls(env, origin).catch(() => {})); return r; }
      if (p === '/api/loadout') return await loadout(req, env);
      if (p === '/api/import' || p.startsWith('/api/import/')) return await imports(req, env, url);
      if (p === '/api/players') return await players(req, env, url);
      if (p === '/api/prices') { const r = await env.ASSETS.fetch(new Request(url.origin + '/prices.json')); if (!r.ok) return json({error: 'no_prices'}, 503); return new Response(r.body, {headers: {'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600'}}); }
      if (p.startsWith('/api/')) return json({error: 'not_found'}, 404);
    } catch (e) { return json({error: 'server', detail: String(e && e.message || e).slice(0, 200)}, 500); }
    return env.ASSETS.fetch(req);
  }
};
