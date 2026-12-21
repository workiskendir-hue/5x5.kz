// Telegram-бот лиги: сбор кнопками в чате, привязка Steam, топ, итоги вечера.
// Секрет TG_TOKEN (от @BotFather). Вебхук ставится через /api/tg/setup (только админ).
// Состояние сбора — тот же объект, что у сайта (/api/state): data.sbor, data.push.

const TZ = env => Number(env.TZ_OFFSET || 5);
const local = env => new Date(Date.now() + TZ(env) * 3600e3);
const dayStr = env => local(env).toDateString();                        // как new Date().toDateString() у игрока в Алматы
const hhmm = env => { const d = local(env); return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); };
const DOW = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'], MON = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const human = env => { const d = local(env); return DOW[d.getUTCDay()] + ', ' + d.getUTCDate() + ' ' + MON[d.getUTCMonth()]; };
const esc = s => String(s).replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'}[c]));
const normT = t => { const m = /^(\d{1,2})(?::?(\d{2}))?$/.exec(t); if (!m) return null; const h = +m[1], mi = +(m[2] || 0); return h < 24 && mi < 60 ? String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0') : null; };

export function makeTg({kget, kset, db, json, sign, verifySid}) {
  const api = async (env, method, body) => {
    const r = await fetch('https://api.telegram.org/bot' + env.TG_TOKEN + '/' + method, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body || {})});
    return r.json().catch(() => ({}));
  };
  let botCache = null;
  const botData = async (env, origin) => { const r = await env.ASSETS.fetch(new Request(origin + '/bot.json')); return r.ok ? r.json() : {sid2pid: {}, nick: {}, top: [], night: {}}; };
  const hookSecret = async env => (await sign(env, 'tg-hook')).replace(/[^A-Za-z0-9]/g, '').slice(0, 32);

  // ---- общее состояние сбора ----
  async function mutate(env, fn) {
    for (let i = 0; i < 4; i++) {
      const row = await kget(env, 'state'); const cur = row ? row.v : {v: 0, data: {}};
      const data = JSON.parse(JSON.stringify(cur.data || {})); data.push = data.push || [];
      const res = fn(data); if (res === false) return {data: cur.data, changed: false};
      const next = {v: cur.v + 1, data, by: 'telegram', at: Date.now()}; const D = await db(env);
      const r = row ? await D.prepare('UPDATE kv SET v = ?, ver = ver + 1 WHERE k = ? AND ver = ?').bind(JSON.stringify(next), 'state', row.ver).run()
                    : await D.prepare('INSERT OR IGNORE INTO kv (k, v, ver) VALUES (?, ?, 1)').bind('state', JSON.stringify(next)).run();
      if (r.meta.changes) return {data, changed: true, res};
    }
    throw new Error('state busy');
  }
  const push = (env, data, title, body) => { data.push.unshift({t: hhmm(env), ts: Date.now(), title, body, aud: 'all', obs: [], from: 'telegram'}); if (data.push.length > 120) data.push.length = 120; };
  const today = (env, data) => (data.sbor && data.sbor.day === dayStr(env)) ? data.sbor : null;
  const active = g => g.order.filter(p => (g.avail[p] || []).length && !g.veto.includes(p));
  const cnt = (g, s) => active(g).filter(p => g.avail[p].includes(s));
  function resetTeams(g) { g.vi = 0; g.approved = null; g.match = null; }
  function toggle(env, data, pid, slot, nickOf) {
    const g = today(env, data); if (!g) return 'nosbor';
    if (g.veto.includes(pid)) return 'veto';
    const was = (g.avail[pid] || []).slice();
    if (!g.order.includes(pid)) g.order.push(pid);
    let now;
    if (slot === null) now = [];
    else now = was.includes(slot) ? was.filter(x => x !== slot) : [...was, slot].sort();
    g.avail[pid] = now;
    if (!was.length && now.length) push(env, data, '+1: ' + nickOf(pid), 'Через Telegram · ' + now.join(', '));
    else if (was.length && !now.length) push(env, data, '−1: ' + nickOf(pid), 'Снял плюс через Telegram');
    if (!g.lock) {
      const full = g.slots.find(s => cnt(g, s).length >= 10);
      if (full) { const c = cnt(g, full); g.lock = full; g.roster = c.slice(0, 10); g.bench = c.slice(10); g.ask = null; resetTeams(g); push(env, data, 'Состав собран: ' + full, g.roster.map(nickOf).join(', ')); }
    } else {
      const ok = now.includes(g.lock), inR = g.roster.includes(pid), inB = g.bench.includes(pid);
      if (ok && !inR && !inB) { if (g.roster.length < 10 && !(g.match && g.match.created)) { g.roster.push(pid); resetTeams(g); } else g.bench.push(pid); }
      else if (!ok && (inR || inB) && !(g.match && g.match.created)) {
        g.bench = g.bench.filter(x => x !== pid);
        if (inR) { g.roster = g.roster.filter(x => x !== pid); resetTeams(g); const r = g.bench.shift(); if (r) g.roster.push(r); push(env, data, nickOf(pid) + ' снялся с ' + g.lock, r ? nickOf(r) + ' заходит из запаса' : 'Снова ' + g.roster.length + '/10'); }
      }
    }
    return 'ok';
  }
  function startSbor(env, data, pid, slots) {
    if (today(env, data)) return false;
    data.sbor = {by: pid || null, chat: [], day: dayStr(env), slots, avail: {}, order: [], veto: [], released: [], declined: {}, ask: null, lock: null, roster: [], bench: [], vi: 0, approved: null, match: null, via: 'telegram'};
    push(env, data, 'Собираем КС на сегодня', 'Когда можешь: ' + slots.join(' · ') + '? Отметь в Telegram или на сайте');
  }

  // ---- сообщение-опрос ----
  function render(env, g, B, origin) {
    const nk = p => esc(B.nick[p] || p);
    if (!g) return {text: 'Сегодня сбора нет. Начни: /ks 20 21 22', kb: []};
    let t = '<b>КС сегодня?</b> · ' + human(env) + '\n\n';
    for (const s of g.slots) { const c = cnt(g, s); t += (g.lock === s ? '✅ ' : '') + '<b>' + s + '</b> — ' + c.length + '/10' + (c.length ? ': ' + c.map(nk).join(', ') : '') + '\n'; }
    if (g.lock) t += '\n<b>Играем в ' + g.lock + '</b>: ' + g.roster.map(nk).join(', ') + (g.bench.length ? '\nЗапас: ' + g.bench.map(nk).join(', ') : '') + (g.match && g.match.created ? '\nЛобби создано — заходите' : '');
    const no = Object.keys(g.avail).filter(p => g.order.includes(p) && !(g.avail[p] || []).length);
    if (no.length) t += '\n\nНе могут: ' + no.map(nk).join(', ');
    t += '\n\n<i>Жми время, ещё раз — снять. Можно несколько.</i>';
    const kb = [g.slots.map(s => ({text: s + ' · ' + cnt(g, s).length, callback_data: 's:' + s})), [{text: 'Не смогу', callback_data: 'x'}, {text: 'Открыть сбор', url: origin + '/#play'}]];
    return {text: t, kb};
  }
  async function refreshPolls(env, origin, data) {
    const B = await botData(env, origin); const g = today(env, data);
    const row = await kget(env, 'tg:polls'); const polls = (row && row.v.day === dayStr(env)) ? row.v.items : [];
    const {text, kb} = render(env, g, B, origin);
    await Promise.all(polls.map(p => api(env, 'editMessageText', {chat_id: p.chat, message_id: p.msg, text, parse_mode: 'HTML', reply_markup: {inline_keyboard: kb}, link_preview_options: {is_disabled: true}})));
  }
  async function addChat(env, chat) { const r = await kget(env, 'tg:chats'); const s = new Set(r ? r.v : []); if (!s.has(chat)) { s.add(chat); await kset(env, 'tg:chats', [...s]); } }
  async function pidOf(env, origin, uid) { const r = await kget(env, 'tgu:' + uid); if (!r) return null; const B = await botData(env, origin); return B.sid2pid[r.v.sid] || null; }

  async function onMessage(env, origin, m) {
    const chat = m.chat.id, text = (m.text || '').trim(), uid = m.from && m.from.id;
    const cmd = (text.split(/\s+/)[0] || '').split('@')[0].toLowerCase(), args = text.split(/\s+/).slice(1);
    const say = (t, extra) => api(env, 'sendMessage', Object.assign({chat_id: chat, text: t, parse_mode: 'HTML', link_preview_options: {is_disabled: true}}, extra || {}));
    if (cmd === '/start' && args[0] && args[0].startsWith('L')) {
      const sid = await verifySid(env, args[0].slice(1));
      if (!sid) return say('Ссылка устарела. Возьми новую на сайте: Профиль → Настройки → «Привязать Telegram».');
      await kset(env, 'tgu:' + uid, {sid, at: Date.now()});
      const B = await botData(env, origin); const pid = B.sid2pid[sid];
      return say(pid ? 'Готово: ты — <b>' + esc(B.nick[pid] || pid) + '</b>. Теперь можно отмечаться на КС кнопками в чате.' : 'Steam привязан, но в лиге тебя пока нет — появишься после первого загруженного матча.');
    }
    if (cmd === '/start' || cmd === '/help') return say('<b>5x5.kz</b> — бот лиги.\n\n/ks 20 21 22 — собрать КС на сегодня (время — через пробел)\n/top — топ лиги за 90 дней\n/night — итоги последнего вечера\n/link — привязать свой Steam\n\nДобавь бота в чат компании — итоги вечера будут приходить сами.');
    if (cmd === '/link') return say('Открой сайт → меню профиля → «Настройки» → «Привязать Telegram»:\n' + origin + '/#home');
    if (cmd === '/top') {
      const B = await botData(env, origin);
      return say('<b>Топ лиги · 90 дней</b>\n\n' + B.top.map((p, i) => (i + 1) + '. ' + esc(p.name) + ' — ' + p.rating.toFixed(2) + ' <i>(' + p.maps + ' карт)</i>').join('\n') + '\n\n' + origin);
    }
    if (cmd === '/night') { await addChat(env, chat); return say(nightText(await botData(env, origin), origin)); }
    if (cmd === '/ks' || cmd === '/sbor') {
      await addChat(env, chat);
      const slots = [...new Set(args.map(normT).filter(Boolean))].sort();
      const pid = uid ? await pidOf(env, origin, uid) : null;
      const {data} = await mutate(env, d => startSbor(env, d, pid, slots.length ? slots : ['20:00', '21:00', '22:00']));
      const B = await botData(env, origin); const {text: t, kb} = render(env, today(env, data), B, origin);
      const r = await say(t, {reply_markup: {inline_keyboard: kb}});
      if (r.ok) { const row = await kget(env, 'tg:polls'); const items = (row && row.v.day === dayStr(env)) ? row.v.items : []; items.push({chat, msg: r.result.message_id}); await kset(env, 'tg:polls', {day: dayStr(env), items: items.slice(-10)}); }
      return;
    }
  }
  async function onCallback(env, origin, q) {
    const ans = (text, alert) => api(env, 'answerCallbackQuery', {callback_query_id: q.id, text, show_alert: !!alert});
    const pid = await pidOf(env, origin, q.from.id);
    if (!pid) return ans('Сначала привяжи Steam: напиши боту /link', true);
    const B = await botData(env, origin); const nickOf = p => B.nick[p] || p;
    const slot = q.data === 'x' ? null : (q.data || '').slice(2);
    const {data, res} = await mutate(env, d => toggle(env, d, pid, slot, nickOf));
    if (res === 'nosbor') return ans('Сегодняшний сбор уже закрыт', true);
    if (res === 'veto') return ans('Тебя сняли с сегодняшней игры', true);
    const mine = (today(env, data).avail[pid] || []);
    await ans(mine.length ? 'Ты: ' + mine.join(', ') : 'Снял отметки');
    await refreshPolls(env, origin, data);
  }
  function nightText(B, origin) {
    const n = B.night || {}; if (!n.key) return 'Матчей пока нет.';
    const d = new Date(n.key + 'T12:00:00Z');
    let t = '<b>Итоги вечера · ' + DOW[d.getUTCDay()] + ', ' + d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + '</b>\n\n';
    t += n.maps.map(m => esc(m.map) + ' — ' + m.a + ':' + m.b).join('\n');
    if (n.mvp && n.mvp.length) t += '\n\n🏆 MVP: <b>' + esc(n.mvp[0].name) + '</b> — рейтинг ' + n.mvp[0].rating.toFixed(2) + ' за ' + n.mvp[0].maps + ' карт' + (n.mvp.length > 1 ? '\nДальше: ' + n.mvp.slice(1).map(p => esc(p.name) + ' ' + p.rating.toFixed(2)).join(', ') : '');
    return t + '\n\nВсё по вечеру: ' + origin + '/#nights';
  }

  return {
    async handle(req, env, url) {
      const origin = (env.SITE_URL || url.origin).replace(/\/$/, '');
      if (!env.TG_TOKEN) return json({error: 'no_tg_token'}, 503);
      if (url.pathname === '/api/tg/hook') {
        if (req.headers.get('X-Telegram-Bot-Api-Secret-Token') !== await hookSecret(env)) return json({error: 'forbidden'}, 403);
        let u; try { u = await req.json(); } catch (e) { return json({ok: true}); }
        try { if (u.message) await onMessage(env, origin, u.message); else if (u.callback_query) await onCallback(env, origin, u.callback_query); } catch (e) { console.log('tg', e && e.stack || e); }
        return json({ok: true});
      }
      return null;
    },
    async setup(env, origin) {
      const me = await api(env, 'getMe');
      const hook = await api(env, 'setWebhook', {url: origin + '/api/tg/hook', secret_token: await hookSecret(env), allowed_updates: ['message', 'callback_query'], drop_pending_updates: true});
      await api(env, 'setMyCommands', {commands: [{command: 'ks', description: 'Собрать КС на сегодня: /ks 20 21 22'}, {command: 'top', description: 'Топ лиги за 90 дней'}, {command: 'night', description: 'Итоги последнего вечера'}, {command: 'link', description: 'Привязать Steam'}]});
      if (me.ok) await kset(env, 'tg:bot', me.result.username);
      await kset(env, 'tg:origin', origin);
      return {bot: me.ok ? me.result.username : null, hook: hook.ok};
    },
    async botName(env) { const r = await kget(env, 'tg:bot'); if (r) return r.v; const me = await api(env, 'getMe'); if (me.ok) { await kset(env, 'tg:bot', me.result.username); return me.result.username; } return null; },
    async cron(env) {     // итоги вечера в чаты, когда появился новый вечер
      if (!env.TG_TOKEN) return;
      const o = await kget(env, 'tg:origin'); const origin = (env.SITE_URL || (o && o.v) || '').replace(/\/$/, ''); if (!origin) return;
      const B = await botData(env, origin); const key = B.night && B.night.key; if (!key) return;
      const last = await kget(env, 'tg:night');
      if (last && last.v === key) return;
      await kset(env, 'tg:night', key);
      if (!last) return;                                  // первый запуск: не шлём старый вечер
      const chats = await kget(env, 'tg:chats'); for (const c of (chats ? chats.v : [])) await api(env, 'sendMessage', {chat_id: c, text: nightText(B, origin), parse_mode: 'HTML', link_preview_options: {is_disabled: true}});
    },
    async refreshPolls(env, origin) { const row = await kget(env, 'state'); if (row) await refreshPolls(env, origin, row.v.data || {}); }
  };
}
