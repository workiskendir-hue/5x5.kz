// ---------- Играть: сбор 5x5 → составы → матч → итог, с наблюдателями и пушами ----------
(function () {
  const KEY = 'cp5x5';
  const DEV = /[?&]dev=1\b/.test(location.search);

  const ALL_SLOTS = ['17:00', '18:00', '19:00', '20:00', '21:00', '22:00', '23:00', '00:00'];
  const sk = t => { const h = parseInt(t); return (h < 6 ? h + 24 : h); };
  const sortT = a => a.slice().sort((x, y) => sk(x) - sk(y));
  const FEM = ['Жена', 'Девушка', 'Мама', 'Сестра'];
  let S = load();
  function blank() { return {sbor: null, obs: {}, push: [], actor: null}; }
  function load() { try { return Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || 'null') || {}); } catch (e) { return blank(); } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  // ---- общий сервер: сбор, чат и уведомления видят все (на живом сайте после входа через Steam) ----
  let V = -1, busy = false;
  const live = () => !!(window.cpSteam && window.cpSteam.live && window.cpSteam.live());
  const token = () => { const u = window.cpSteam && window.cpSteam.user(); return u && u.token && !/\.unsigned$/.test(u.token) ? u.token : null; };
  const shared = () => live() && !!token();
  function applyRemote(d) { V = d.v; S.sbor = (d.data && d.data.sbor) || null; S.push = (d.data && d.data.push) || []; save(); }
  async function api(method, body) {
    const r = await fetch('/api/state', {method, headers: {'Authorization': 'Bearer ' + token(), 'Content-Type': 'application/json'}, body: body ? JSON.stringify(body) : undefined, cache: 'no-store'});
    let j = null; try { j = await r.json(); } catch (e) {}
    return {status: r.status, j};
  }
  async function pull(force) {
    if (!shared() || busy) return;
    try { const {status, j} = await api('GET'); if (status === 200 && j && (force || j.v !== V)) { applyRemote(j); redraw(); } else if (status === 401) authLost(); } catch (e) {}
  }
  let authWarned = false;
  function authLost() { if (authWarned) return; authWarned = true; window.cpToast && window.cpToast('Войди через Steam ещё раз, чтобы сбор синхронизировался с ребятами'); }
  async function commit(fn) {
    if (!shared()) { fn(); save(); redraw(); return; }
    busy = true;
    try {
      if (V < 0) { const g = await api('GET'); if (g.status === 200) applyRemote(g.j); else if (g.status === 401) { authLost(); fn(); save(); redraw(); return; } }
      for (let i = 0; i < 4; i++) {
        fn(); save(); redraw();
        const {status, j} = await api('PUT', {v: V, data: {sbor: S.sbor, push: S.push.slice(0, 120)}});
        if (status === 200) { V = j.v; return; }
        if (status === 409 && j) { applyRemote(j); continue; }
        if (status === 401) { authLost(); return; }
        window.cpToast && window.cpToast('Не удалось сохранить, попробуй ещё раз'); return;
      }
    } catch (e) { window.cpToast && window.cpToast('Нет связи с сервером'); } finally { busy = false; }
  }
  setInterval(() => { if (document.visibilityState !== 'visible') return; const fast = window.cpS && window.cpS.tab === 'play'; if (fast || (Date.now() / 3000 | 0) % 5 === 0) pull(); }, 3000);
  setTimeout(() => { if (live() && window.cpSteam.user() && !token()) authLost(); pull(true); }, 300);
  window.cp5Pull = pull;

  // ---- helpers ----
  const E_ = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const B = (c, x, fn) => { const b = E_('button', c, x); b.type = 'button'; b.addEventListener('click', fn); return b; };
  const now = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const byPid = () => { const L = dash.data('league'); const m = {}; if (L.status === 'ok') L.data.forEach(r => m[r.pid] = r); return m; };
  const nick = pid => (byPid()[pid] || {}).name || pid;
  const nm = pid => { const n = nick(pid), a = (window.CP_NAMES || {})[n] || []; return a[1] || a[0] || n; };
  const roster5 = () => { const L = dash.data('league'); return L.status === 'ok' ? L.data.filter(r => r.games >= 5 && r.active && window.cpIsKTL(r)).slice().sort((a, b) => a.name.localeCompare(b.name)) : []; };
  const obsOf = pid => S.obs[pid] || [];
  const verb = (label, f, m) => FEM.includes(label) ? f : m;
  // actor: {pid} — игрок, {obsOf, i} — наблюдатель игрока
  const actor = () => { const a = DEV && S.actor; if (a && (a.pid || a.obsOf)) return a; return window.cpMe ? {pid: window.cpMe} : null; };
  const actorPid = () => { const a = actor(); return a && a.pid; };

  // ---- push ----
  // aud: 'all' | {pids:[...]} ; obs: [pids] — продублировать наблюдателям этих игроков
  function push(title, body, aud, o) {
    o = o || {};
    const p = Object.assign({t: now(), ts: Date.now(), title, body, aud: aud || 'all', obs: []}, o);
    // группировка плюсов: тот же тип в течение 3 минут — одним пушем
    let last = null;
    for (const q of S.push) { if (q.kind === o.kind && o.kind) { last = q; break; } if (q.aud === 'all' && q.kind !== 'chat') break; }
    if (o.kind === 'chat' && last && Date.now() - last.ts < 180000) {
      last.n = (last.n || 1) + 1; last.title = '💬 Чат сбора · ' + window.cpPl(last.n, 'новое сообщение', 'новых сообщения', 'новых сообщений');
      last.body = body; last.t = p.t; last.ts = p.ts; last.aud = {pids: [...new Set([...(last.aud.pids || []), ...(aud.pids || [])])]}; last.from = null;
      return;
    }
    if (o.kind === 'plus' && last && Date.now() - last.ts < 180000) {
      last.who = [...new Set([...(last.who || []), ...o.who])];
      last.title = '+' + last.who.length + ': ' + last.who.map(nm).join(', ');
      last.body = body; last.t = p.t; last.ts = p.ts; last.n = (last.n || 1) + 1; if (last.from !== o.from) last.from = null;
      return;
    }
    S.push.unshift(p); if (S.push.length > 120) S.push.length = 120;
  }
  function pushObs(pid, title, body, o) { if (obsOf(pid).length) push(title, body, {obsOf: [pid]}, o); }
  const inbox = a => S.push.filter(p => {
    if (!a) return false;
    if (a.pid) return p.from !== a.pid && (p.aud === 'all' || (p.aud.pids && p.aud.pids.includes(a.pid)));
    return (p.aud.obsOf && p.aud.obsOf.includes(a.obsOf)) || (p.obs || []).includes(a.obsOf);
  });
  const audLabel = p => {
    let s = p.aud === 'all' ? 'всем в лиге' : p.aud.pids ? (p.aud.pids.length === 1 ? nm(p.aud.pids[0]) : p.aud.pids.length + ' игрокам') : 'наблюдателю ' + p.aud.obsOf.map(nick).join(', ');
    const o = (p.obs || []).filter(x => obsOf(x).length);
    if (o.length) s += ' + наблюдатели (' + o.length + ')';
    return s;
  };

  // ---- сбор: правила ----
  const stageOf = g => !g || !g.lock ? 1 : !(g.match && g.match.launched) ? 2 : !g.match.done ? 3 : 4;
  let view = null, lastStage = null;
  function syncView(g) { const st = stageOf(g); if (st !== lastStage) { view = st; lastStage = st; } if (!view || view > st) view = st; return st; }
  const G = () => (S.sbor && S.sbor.day === new Date().toDateString()) ? S.sbor : null;
  const active = () => { const g = G(); return g ? g.order.filter(p => (g.avail[p] || []).length && !g.veto.includes(p)) : []; };
  const cnt = s => active().filter(p => G().avail[p].includes(s));
  function bestSlot() { const g = G(); return g.slots.map(s => [s, cnt(s).length]).sort((a, b) => b[1] - a[1])[0]; }

  function startSbor(pid, slots) {
    S.sbor = {by: pid, chat: [], day: new Date().toDateString(), slots: sortT(slots), avail: {}, order: [], veto: [], released: [], declined: {}, ask: null, lock: null, roster: [], bench: [], vi: 0, approved: null, match: null};
    push(nm(pid) + ' собирает КС на сегодня', 'Когда можешь: ' + sortT(slots).join(' · ') + '? Отметь все подходящие', 'all', {obs: Object.keys(S.obs), from: pid});
    setAvail(pid, [sortT(slots)[0]], true);
  }
  function quickStart(pid, time, pids) {
    const roster = pids.slice(0, 10), bench = pids.slice(10);
    S.sbor = {by: pid, chat: [], day: new Date().toDateString(), slots: [time], avail: {}, order: pids.slice(), veto: [], released: [], declined: {}, ask: null, lock: time, roster, bench, vi: 0, approved: null, match: null, quick: true};
    pids.forEach(p => S.sbor.avail[p] = [time]);
    push('Состав на ' + time + ' готов', roster.map(nm).join(', ') + (bench.length ? '. Запас: ' + bench.map(nm).join(', ') : '') + '. Дальше — составы команд.', 'all', {obs: pids, from: pid, big: true});
  }
  function editSlots(pid, slots) {
    const g = G(); if (!g || g.lock) return;
    const ns = sortT(slots), removed = g.slots.filter(x => !ns.includes(x)), added = ns.filter(x => !g.slots.includes(x));
    if (!added.length && !removed.length) return;
    g.slots = ns;
    Object.keys(g.avail).forEach(p => { g.avail[p] = g.avail[p].filter(x => ns.includes(x)); });
    if (g.ask && !ns.includes(g.ask.slot)) g.ask = null;
    push(nm(pid) + ' поменял время сбора', (added.length ? 'Добавлено: ' + added.join(', ') + '. ' : '') + (removed.length ? 'Убрано: ' + removed.join(', ') + '. ' : '') + 'Проверь свои отметки.', 'all', {from: pid});
    evaluate();
  }
  function cancelSbor(pid) {
    const g = G(); if (!g || (g.match && g.match.created)) return;
    push(nm(pid) + ' отменил сбор', 'КС сегодня не будет' + (g.lock ? ' в ' + g.lock : '') + '. Можно собрать заново.', 'all', {obs: g.order, from: pid, big: true});
    S.sbor = null; window.cpL = null; if (window.cpE) { window.cpE.created = false; window.cpE.final = null; }
  }
  function say(pid, text) {
    const g = G(); if (!g) return; text = text.trim().slice(0, 300); if (!text) return;
    (g.chat = g.chat || []).push({pid, text, t: now(), ts: Date.now()});
    const to = [...new Set([...g.order, g.by])].filter(p => p !== pid);
    push('💬 ' + nm(pid), text, {pids: to}, {kind: 'chat', from: pid});
  }
  function setAvail(pid, slots, quiet) {
    const g = G(); if (!g) return;
    if (g.veto.includes(pid)) { window.cpToast('Тебя сняли с сегодняшней игры'); return; }
    const was = (g.avail[pid] || []).length;
    if (!g.order.includes(pid)) g.order.push(pid);
    g.avail[pid] = slots.slice().sort();
    if (g.ask && slots.includes(g.ask.slot) && g.ask.need.includes(pid) && !g.ask.yes.includes(pid)) g.ask.yes.push(pid);
    if (!was && slots.length) {
      const b = bestSlot();
      push('+1: ' + nm(pid), 'Лучшее время пока ' + b[0] + ' — ' + b[1] + '/10', 'all', {kind: 'plus', who: [pid], from: pid});
      pushObs(pid, nick(pid) + ' плюсанулся на КС', 'Может в ' + slots.join(', ') + (g.lock ? '. Игра в ' + g.lock : ''));
    } else if (was && !slots.length) {
      const b = bestSlot();
      push('−1: ' + nm(pid), g.lock ? 'Снял плюс с игры в ' + g.lock : 'Снял плюс. Лучшее время ' + b[0] + ' — ' + b[1] + '/10', 'all');
      pushObs(pid, nick(pid) + ' снял плюс', 'Сегодня не играет');
    } else if (!quiet) push(nm(pid) + ' поменял время', 'Теперь: ' + slots.join(', '), 'all');
    if (g.lock) return afterLockChange(pid);
    evaluate(!was && slots.length ? pid : null);
  }
  function evaluate(joiner) {
    const g = G(); if (!g || g.lock) return;
    const full = g.slots.find(s => cnt(s).length >= 10);
    if (full) return lock(full);
    if (g.ask && cnt(g.ask.slot).length < 10 && g.ask.need.every(p => g.ask.yes.includes(p) || g.ask.no.includes(p))) g.ask = null;
    const act = active();
    if (act.length >= 10 && joiner && !g.ask) {
      // кто добрал десятку — задаёт время; пуш только тем, кому надо подвинуться
      const s = g.avail[joiner][0];
      const need = act.filter(p => !g.avail[p].includes(s));
      if (!need.length) return;
      g.ask = {slot: s, by: joiner, need, yes: [], no: []};
      push(nm(joiner) + ' — десятый, но может только в ' + s, 'Все 10 есть, общего времени нет. На ' + s + ' уже ' + cnt(s).length + '/10. Сможешь в ' + s + '?', {pids: need}, {ask: true});
    }
  }
  function answer(pid, yes) {
    const g = G(), A = g && g.ask; if (!A || !A.need.includes(pid) || A.yes.includes(pid) || A.no.includes(pid)) return;
    if (yes) { A.yes.push(pid); g.avail[pid] = [...new Set([...g.avail[pid], A.slot])].sort(); }
    else { A.no.push(pid); push(nm(pid) + ' не может в ' + A.slot, 'На ' + A.slot + ' ' + cnt(A.slot).length + '/10 — нужен ещё один. Кто позовёт?', 'all'); }
    if (cnt(A.slot).length >= 10) { g.ask = null; return lock(A.slot); }
    evaluate();
  }
  function lock(s) {
    const g = G(); const c = cnt(s);
    g.lock = s; g.roster = c.slice(0, 10); g.bench = c.slice(10); g.ask = null; resetTeams();
    push('Состав собран: ' + s, g.roster.map(nm).join(', ') + (g.bench.length ? '. Запас: ' + g.bench.map(nm).join(', ') : ''), 'all', {obs: g.roster.concat(g.bench), big: true});
  }
  function afterLockChange(pid) {
    const g = G(); const ok = !g.veto.includes(pid) && (g.avail[pid] || []).includes(g.lock);
    const inR = g.roster.includes(pid), inB = g.bench.includes(pid);
    if (ok && !inR && !inB) {
      if (g.roster.length < 10) { g.roster.push(pid); resetTeams(); push(nm(pid) + ' заходит в основу', 'Снова ' + g.roster.length + '/10 на ' + g.lock, 'all', {obs: [pid]}); }
      else { g.bench.push(pid); push(nm(pid) + ' в запасе на ' + g.lock, 'Основа полная — зайдёт, если кто-то снимется', {pids: [pid]}, {obs: [pid]}); }
    } else if (!ok && (inR || inB)) {
      g.bench = g.bench.filter(x => x !== pid);
      if (inR) {
        g.roster = g.roster.filter(x => x !== pid); resetTeams();
        const r = g.bench.shift();
        if (r) { g.roster.push(r); push('Ты в игре в ' + g.lock, nm(pid) + ' снялся — ты из запаса в основе', {pids: [r]}, {obs: [r]}); push(nm(r) + ' заходит из запаса', 'Снялся ' + nm(pid) + '. Состав снова 10/10', 'all'); }
        else push('На ' + g.lock + ' снова 9/10', 'Нужен один — кто позовёт?', 'all');
      }
    }
  }
  function resetTeams() { const g = G(); if (!g) return; const had = g.approved; g.vi = 0; g.approved = null; g._vars = null; if (had && !g.match) push('Составы пересобираются', 'Состав поменялся — утвердите составы заново', {pids: g.roster}); }
  function veto(pid, o) {
    o = o || {label: 'Наблюдатель'};
    const g = G(); if (!g || (g.match && g.match.created) || g.veto.includes(pid) || !(g.avail[pid] || []).length) return;
    g.veto.push(pid);
    push(o.label + ' ' + nick(pid) + ' ' + verb(o.label, 'сняла', 'снял') + ' его с КС 😄', 'Минус ' + nm(pid) + (g.lock ? ' на ' + g.lock : '') + '.', 'all', {obs: [pid]});
    if (g.lock) afterLockChange(pid); else evaluate();
  }
  function release(pid, o) {
    o = o || {label: 'Наблюдатель'};
    const g = G(); if (!g || g.released.includes(pid) || g.veto.includes(pid)) return;
    g.released.push(pid);
    push(o.label + ' ' + nick(pid) + ' ' + verb(o.label, 'отпустила', 'отпустил') + ' его на КС ✅', 'Официально: ' + nm(pid) + ' играет' + (g.lock ? ' в ' + g.lock : ''), 'all', {obs: [pid]});
  }

  // ---- составы ----
  function vars() {
    const g = G(); if (!g || g.roster.length !== 10) return [];
    if (!g._vars) { const E = window.cpE; E.sel = new Set(g.roster); E.time = g.lock; cpEvBalance(); g._vars = E.vars.map(v => ({A: v.A, B: v.B, pA: v.pA})); }
    return g._vars;
  }
  function approve(pid) {
    const g = G(), v = vars()[g.vi]; if (!v) return;
    g.approved = {A: v.A, B: v.B, pA: v.pA, code: cpCode(v.A, v.B), by: pid};
    push('Составы утверждены · #' + g.approved.code, '🔷 ' + v.A.map(nm).join(', ') + '\n🔶 ' + v.B.map(nm).join(', ') + ' · шансы ' + Math.round(v.pA * 100) + '/' + Math.round((1 - v.pA) * 100), 'all', {obs: g.roster});
  }
  function createMatch(pid) {
    const g = G(), a = g.approved; if (!a) return;
    g.match = {created: true, host: pid, launched: false, maps: [], bo: 3, done: false, at: now()};
    push('Лобби создано — заходите', 'Хост ' + nm(pid) + ' · Bo' + cfgOf(g).bo + ': ' + mapsOf(g).join(', '), {pids: g.roster});
    g.roster.forEach(p => pushObs(p, nick(p) + ' скоро в игре', 'Лобби создано, игра в ' + g.lock + '. Примерно до ' + eta(3)));
  }
  const POOL = ['Ancient', 'Anubis', 'Dust II', 'Inferno', 'Mirage', 'Nuke', 'Overpass', 'Train'];
  const DEF_MAPS = ['Inferno', 'Dust II', 'Mirage', 'Nuke', 'Ancient'];
  const CFG0 = {bo: 3, mr: 12, ot: 1, ff: 0, knife: 1, pause: 1, skins: 1};
  const cfgOf = g => Object.assign({}, CFG0, g.cfg || {});
  const mapsOf = g => { const n = cfgOf(g).bo, M = (g.maps || []).slice(0, n); DEF_MAPS.forEach(d => { if (M.length < n && !M.includes(d)) M.push(d); }); return M; };
  function setCfg(k, v) { const g = G(); if (!g || (g.match && g.match.launched)) return; g.cfg = Object.assign(cfgOf(g), {[k]: v}); if (k === 'bo') g.maps = mapsOf(g); }
  const canEdit = (a, g) => !!(a && a.pid && !(g.match && g.match.launched) && (g.match ? g.match.host === a.pid : g.roster.includes(a.pid)));
  function setMap(i, m) { const g = G(); if (!g || (g.match && g.match.launched)) return; const M = mapsOf(g).slice(); const j = M.indexOf(m); if (j >= 0) M[j] = M[i]; M[i] = m; g.maps = M; }
  function rebalance() { const g = G(), V = vars(); if (!g || !V.length || (g.match && g.match.launched)) return; g.vi = (g.vi + 1) % V.length; if (g.approved) { const v = V[g.vi]; g.approved = Object.assign(g.approved, {A: v.A, B: v.B, pA: v.pA, code: cpCode(v.A, v.B)}); } }
  function openLobby(pid) { const g = G(); if (!g || g.match || g.roster.length !== 10) return; approve(pid); createMatch(pid); }
  function launch(pid) {
    const g = G(); if (!g || !g.match || g.match.launched) return;
    g.match.launched = true; g.match.bo = cfgOf(g).bo; g.match.cfg = cfgOf(g); g.match.start = now(); g.match.startTs = Date.now(); g.match.maps = mapsOf(g).map(m => ({map: m, res: null}));
    push('Матч начался · Bo' + g.match.bo, mapsOf(g).join(' → ') + ' · шансы ' + Math.round(g.approved.pA * 100) + '/' + Math.round((1 - g.approved.pA) * 100), 'all', {obs: g.roster});
  }
  function buildLobby() {
    const g = G(), a = g.approved, E = window.cpE;
    E.final = {A: a.A, B: a.B, code: a.code}; E.created = true; E.seats = []; E.step = 4; E.time = g.lock;
    cpEvLobby(); const L = window.cpL; if (!L) return;
    const h = g.match.host; L.host = h; L.conn = new Set([h]); L.queue = [...a.A, ...a.B].filter(p => p !== h);
    L.chat = [{sys: 1, t: 'Матч создан по составу #' + a.code}, {sys: 1, t: nick(h) + ' — хост. Остальные заходят по ссылке из пуша'}];
  }
  const eta = maps => { const g = G(); const st = g.lock ? parseInt(g.lock) * 60 : 21 * 60; const m = st + 50 * maps; return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  // запуск матча в лобби → в сбор
  const origLaunch = window.cpLaunch;
  window.cpLaunch = function () {
    origLaunch();
    const g = G(), L = window.cpL; if (!g || !g.match || !L) return;
    const picks = L.picks.slice(), bo = L.bo;
    commit(() => { const g2 = G(); if (!g2 || !g2.match) return; g2.match.launched = true; g2.match.bo = bo; g2.match.maps = picks.map(m => ({map: m, res: null}));
      push('Матч начался · ' + picks.join(', '), 'Bo' + bo + ' · шансы ' + Math.round(g2.approved.pA * 100) + '/' + Math.round((1 - g2.approved.pA) * 100), 'all', {obs: g2.roster}); });
  };
  const teamOf = p => G().approved.A.includes(p) ? 'A' : 'B';
  function mapResult(win) {
    const g = G(), m = g.match; const cur = m.maps.find(x => !x.res); if (!cur) return;
    const lose = Math.floor(Math.random() * 11) + 2; const T = g.approved[win];
    const top = T[Math.floor(Math.random() * 5)];
    cur.res = {win, a: win === 'A' ? 13 : lose, b: win === 'B' ? 13 : lose, top};
    const wa = m.maps.filter(x => x.res && x.res.win === 'A').length, wb = m.maps.filter(x => x.res && x.res.win === 'B').length;
    const i = m.maps.indexOf(cur) + 1;
    push('Карта ' + i + ' · ' + cur.map + ': ' + cur.res.a + ':' + cur.res.b, 'Победа команды ' + win + ' · топ-1 карты ' + nm(top) + ' · по картам ' + wa + ':' + wb, 'all');
    g.roster.forEach(p => { const me = teamOf(p), w = me === win; const my = me === 'A' ? [wa, wb] : [wb, wa];
      pushObs(p, nick(p) + ': ' + (w ? 'победа' : 'поражение') + ' на ' + cur.map, (me === 'A' ? cur.res.a + ':' + cur.res.b : cur.res.b + ':' + cur.res.a) + (top === p ? ' · топ-1 карты 🔥' : '') + ' · по картам ' + my[0] + ':' + my[1]); });
    const need = Math.ceil(m.bo / 2);
    if (wa >= need || wb >= need) finish(wa >= need ? 'A' : 'B', wa, wb);
    else if (!m.maps.find(x => !x.res)) finish(wa > wb ? 'A' : 'B', wa, wb);
  }
  function finish(win, wa, wb) {
    const g = G(), m = g.match; m.done = true; m.end = now(); m.endTs = Date.now(); m.win = win; m.wa = wa; m.wb = wb; m.maps = m.maps.filter(x => x.res);
    const tops = m.maps.map(x => x.res.top); const mvp = tops.sort((a, b) => tops.filter(x => x === b).length - tops.filter(x => x === a).length)[0]; m.mvp = mvp;
    push('Вечер закрыт · ' + wa + ':' + wb, 'Победа команды ' + win + '. Чаще всех топ-1: ' + nm(mvp) + '. Статистика вечера — после загрузки матча с площадки', 'all');
    g.roster.forEach(p => { const me = teamOf(p); const my = me === 'A' ? [wa, wb] : [wb, wa];
      pushObs(p, 'Итог вечера: ' + nick(p), (me === win ? 'Победа ' : 'Поражение ') + my[0] + ':' + my[1] + ' по картам' + (tops.includes(p) ? ' · топ-1 на ' + tops.filter(x => x === p).length + ' карт' : '') + '. Закончил в ' + m.end + ' — едет домой 🚗', {big: true}); });
  }

  // ---- UI ----
  function act(fn) { return () => commit(fn); }
  function redraw() { ['g5Steps', 'g5Main', 'g5Live', 'g5Dev', 'topBar'].forEach(n => dash.draw(n)); try { cpRedraw(); } catch (e) {} }
  window.cp5Redraw = redraw;
  window.cp5Inbox = function () {
    const a = actor(); if (!a) return {list: [], unread: 0};
    const key = a.pid || ('o:' + a.obsOf); S.seen = S.seen || {};
    const list = inbox(a).slice(0, 40); const seen = S.seen[key] || 0;
    return {list, unread: list.filter(p => p.ts > seen).length, seen};
  };
  window.cp5MarkSeen = function () { const a = actor(); if (!a) return; S.seen = S.seen || {}; S.seen[a.pid || ('o:' + a.obsOf)] = Date.now(); save(); };

  // ----- настройки профиля: наблюдатели (открывается из меню профиля) -----
  window.cp5Settings = function () {
    const me = window.cpMe; if (!me) return;
    let dlg = document.getElementById('cpSettings');
    if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'cpSettings'; dlg.className = 'cp-dlg'; document.body.append(dlg); dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); }); }
    const paint = () => {
      dlg.replaceChildren();
      const h = E_('div', 'cp-dlg-h'); h.append(E_('div'), B('cp-dlg-x', '✕', () => dlg.close())); h.firstChild.append(E_('p', 'cp-eyebrow', 'Настройки профиля'), E_('h2', null, nm(me) + ' · ' + nick(me)));
      const sec = E_('section', 'cp-dlg-s');
      sec.append(E_('h3', null, 'Наблюдатели'), E_('p', 'g5-p', 'Например, жена: видит, когда ты плюсанулся на КС, время игры, счёт по картам и итог вечера. Может нажать «Отпускаю» или снять тебя с игры до создания лобби.'));
      const list = E_('div', 'cp-obs-list');
      obsOf(me).forEach((o, i) => { const r = E_('div', 'cp-obs-row'); r.append(E_('b', null, o.label), E_('span', null, o.phone), B('cp-btn ghost', 'Убрать', () => { S.obs[me].splice(i, 1); if (!S.obs[me].length) delete S.obs[me]; save(); paint(); })); list.append(r); });
      if (!obsOf(me).length) list.append(E_('p', 'g5-note', 'Пока никого.'));
      const f = E_('form', 'g5-obs-add'); const ls = E_('select', 'dash-select'); ['Жена', 'Девушка', 'Мама', 'Брат', 'Друг'].forEach(x => ls.append(new Option(x, x)));
      const ph = E_('input', 'g5-in'); ph.type = 'tel'; ph.placeholder = '+7 7__ ___ __ __'; ph.required = true; ph.setAttribute('aria-label', 'Телефон наблюдателя');
      f.append(ls, ph, E_('button', 'cp-btn primary', 'Добавить'));
      f.addEventListener('submit', e => { e.preventDefault(); const v = ph.value.trim(); if (v.replace(/\D/g, '').length < 10) { window.cpToast('Номер — 10+ цифр'); return; }
        (S.obs[me] = S.obs[me] || []).push({label: ls.value, phone: v});
        push('Вас добавили наблюдателем', nick(me) + ' добавил вас: будете видеть его сборы, счёт и итог вечера', {obsOf: [me]});
        save(); paint(); redraw(); });
      sec.append(list, f, E_('p', 'g5-note', 'Уведомления наблюдателю начнут приходить, когда выйдет приложение 5x5.kz.'));
      dlg.append(h, sec);
      const su = window.cpSteam && window.cpSteam.user && window.cpSteam.user();
      if (su && su.token && /^https?:/.test(location.protocol)) {
        const tgs = E_('section', 'cp-dlg-s cp-imp'); dlg.append(tgs);
        fetch('/api/tg/link', {headers: {Authorization: 'Bearer ' + su.token}}).then(r => r.ok ? r.json() : null).then(j => {
          if (!j || !j.url) { tgs.remove(); return; }
          const a = E_('a', 'cp-btn primary', 'Привязать Telegram'); a.href = j.url; a.target = '_blank'; a.rel = 'noopener';
          tgs.append(E_('h3', null, 'Telegram'), E_('p', 'g5-p', 'Привяжи свой Telegram — и отмечайся на КС кнопками прямо в чате компании. Бот: @' + j.bot + '. В чате напиши /ks 20 21 22, чтобы начать сбор.'), a);
        }).catch(() => tgs.remove());
        const imp = E_('section', 'cp-dlg-s cp-imp'); dlg.append(imp);
        fetch('/api/import/key', {headers: {Authorization: 'Bearer ' + su.token}}).then(r => r.ok ? r.json() : null).then(j => {
          if (!j || !j.key) { imp.remove(); return; }
          const code = "javascript:(function(){var s=document.createElement('script');s.src='" + location.origin + "/cs-import.js?k=" + j.key + "&t='+Date.now();document.body.appendChild(s)})()";
          const a = E_('a', 'cp-btn primary cp-imp-bm', '⇪ Отправить в 5x5'); a.href = code; a.addEventListener('click', e => { e.preventDefault(); window.cpToast('Перетащи кнопку на панель закладок, а не нажимай здесь'); });
          imp.append(E_('h3', null, 'Импорт матчей с CyberShoke'), E_('p', 'g5-p', 'Перетащи кнопку на панель закладок браузера. После игры открой свою страницу «Сессии» на CyberShoke и нажми закладку — новые матчи сами попадут на сайт.'), a, E_('p', 'g5-note', 'Закладка личная: в ней твой ключ импорта. Не отправляй её другим.'));
          const tb = E_('button', 'cp-btn', 'Подключить Telegram-бота'); tb.type = 'button';
          tb.addEventListener('click', () => fetch('/api/tg/setup', {headers: {Authorization: 'Bearer ' + su.token}}).then(r => r.json()).then(x => window.cpToast(x.bot ? 'Бот @' + x.bot + ' подключён' + (x.hook ? '' : ', но вебхук не встал') : (x.error === 'no_tg_token' ? 'Сначала добавь секрет TG_TOKEN в Cloudflare' : 'Не вышло: ' + (x.error || '?')))).catch(() => window.cpToast('Сеть недоступна')));
          imp.append(E_('p', 'g5-p', 'Telegram-бот: создай его у @BotFather, добавь токен секретом TG_TOKEN в Cloudflare и нажми кнопку — бот получит вебхук и команды.'), tb);
        }).catch(() => imp.remove());
      }
    };
    paint(); if (!dlg.open) dlg.showModal();
  };

  dash.draw('g5Steps', el => {
    el.replaceChildren(); const g = G();
    const st = syncView(g), v = view;
    [['Сбор', 'кто и во сколько'], ['Лобби', 'составы, карты, настройки'], ['Игра', 'счёт по картам'], ['Итог', 'кто победил, MVP']].forEach(([t, sub], i) => {
      const n = i + 1, d = E_(n <= st ? 'button' : 'div', 'g5-step' + (v === n ? ' on' : '') + (st > n ? ' done' : '') + (st === n ? ' cur' : '') + (n > st ? ' off' : ''));
      if (n <= st) { d.type = 'button'; d.addEventListener('click', () => goView(n)); }
      d.append(E_('i', null, st > n ? '✓' : String(n)), E_('div', null)); d.lastChild.append(E_('b', null, t), E_('small', null, st === n && v !== n ? 'сейчас здесь' : sub)); el.append(d);
    });
  });

  function slotRow(s, a) {
    const g = G(); const c = cnt(s); const mine = a && a.pid && (g.avail[a.pid] || []).includes(s);
    const r = E_('div', 'g5-slot' + (mine ? ' mine' : '') + (g.ask && g.ask.slot === s ? ' ask' : '') + (c.length >= 10 ? ' full' : ''));
    const t = E_('div', 'g5-slot-t'); t.append(E_('b', null, s), E_('span', 'g5-n', c.length + '/10'));
    const seg = E_('div', 'g5-seg10'); for (let i = 0; i < 10; i++) seg.append(E_('i', i < c.length ? 'f' : null));
    const av = E_('div', 'g5-av'); c.forEach(p => { const x = E_('span', 'g5-chip' + (p === actorPid() ? ' me' : ''), nm(p)); x.title = nick(p); av.append(x); });
    if (!c.length) av.append(E_('span', 'g5-note', 'пока никого'));
    const mid = E_('div', 'g5-slot-m'); mid.append(seg, av);
    r.append(t, mid);
    if (a && a.pid && !g.lock && !g.veto.includes(a.pid)) {
      r.append(B('g5-tog' + (mine ? ' on' : ''), mine ? '✓ Иду' : 'Могу', act(() => { const cur = g.avail[a.pid] || []; setAvail(a.pid, mine ? cur.filter(x => x !== s) : [...cur, s]); })));
    } else r.append(E_('span'));
    return r;
  }
  function chips(title, arr, cls) { if (!arr.length) return null; const w = E_('div'); w.append(E_('p', 'g5-sub', title)); const d = E_('div', 'g5-av'); arr.forEach(p => d.append(E_('span', 'g5-chip ' + (cls || '') + (p === actorPid() ? ' me' : ''), nm(p)))); w.append(d); return w; }
  function teamBox(T, name, p) { return cpEvTeamBox(window.cp, byPid(), T, name, p); }

  const DOW = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
  const MON = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const today = () => { const d = new Date(); return DOW[d.getDay()][0].toUpperCase() + DOW[d.getDay()].slice(1) + ', ' + d.getDate() + ' ' + MON[d.getMonth()]; };
  function gatherCard(a) {
    const g = G(); const c = E_('div', 'cp-card g5-card g5-gather');
    const h = E_('div', 'g5-g-head');
    const ht = E_('div'); ht.append(E_('p', 'cp-eyebrow', today()), E_('h2', 'g5-g-title', !g ? 'КС сегодня?' : g.lock ? 'Играем в ' + g.lock : 'Собираемся на КС'));
    h.append(ht, E_('span', 'g5-pill ' + (!g ? '' : g.lock ? 'ok' : 'open'), !g ? 'никто не собирает' : g.lock ? 'десятка собрана' : 'идёт сбор'));
    c.append(h);
    if (!a || !a.pid) {
      const w = E_('div', 'g5-login'); w.append(E_('p', 'g5-p', g ? 'Войди, чтобы отметить, когда можешь.' : 'Войди, чтобы начать сбор или отметиться.'));
      w.append(window.cpMeVia && window.cpMeVia() === 'manual' ? window.cpMePicker(roster5(), () => redraw()) : window.cpSteam.button('cp-steam'));
      c.append(w);
      if (!g) return c;
    }
    if (!g) {
      c.append(E_('p', 'g5-lead', 'Предложи время — всей лиге придёт уведомление. Каждый отметит часы, когда может, и десятка соберётся сама.'));
      const pick = new Set(['20:00', '21:00', '22:00']); const row = E_('div', 'g5-times');
      ALL_SLOTS.forEach(s => { const b = B('g5-time' + (pick.has(s) ? ' on' : ''), s, () => { pick.has(s) ? pick.delete(s) : pick.add(s); b.classList.toggle('on'); b.setAttribute('aria-pressed', pick.has(s)); }); b.setAttribute('aria-pressed', pick.has(s)); row.append(b); });
      c.append(E_('p', 'g5-sub', 'Варианты времени'), row, B('lb-main go g5-start', 'Собрать КС на сегодня', act(() => { if (!pick.size) { window.cpToast('Выбери хотя бы одно время'); return; } startSbor(a.pid, [...pick]); })));
      c.append(quickPanel(a));
      return c;
    }
    if (!g.lock) {
      const b = bestSlot(), need = Math.max(0, 10 - b[1]);
      const sum = E_('div', 'g5-sum');
      const big = E_('div', 'g5-sum-big'); big.append(E_('b', null, b[1] + '/10'), E_('span', null, b[1] ? 'лучшее время ' + b[0] : 'пока никто не отметился'));
      sum.append(big, E_('p', 'g5-p', need ? 'Нужно ещё ' + window.cpPl(need, 'человек', 'человека', 'человек') + '. Собирает ' + nm(g.by) + '.' : 'Десятка есть!'));
      c.append(sum);
    }
    if (a && a.pid && g.ask && g.ask.need.includes(a.pid) && !g.ask.yes.includes(a.pid) && !g.ask.no.includes(a.pid)) {
      const k = E_('div', 'g5-ask'); k.append(E_('b', null, nm(g.ask.by) + ' — десятый, но может только в ' + g.ask.slot), E_('span', null, 'Без него игры не будет. Сможешь в ' + g.ask.slot + '?'));
      const r = E_('div', 'g5-ask-b'); r.append(B('cp-btn primary', 'Да, в ' + g.ask.slot, act(() => answer(a.pid, true))), B('cp-btn', 'Не могу', act(() => answer(a.pid, false)))); k.append(r); c.append(k);
    } else if (g.ask) c.append(E_('div', 'g5-wait', 'Ждём ответа: сдвинуться на ' + g.ask.slot + ' — согласились ' + g.ask.yes.length + ' из ' + g.ask.need.length));
    if (!g.lock) { const list = E_('div', 'g5-slots'); g.slots.forEach(s => list.append(slotRow(s, a))); c.append(list); }
    else {
      const grid = E_('div', 'g5-roster'); g.roster.forEach((p, i) => { const x = E_('div', 'g5-rp' + (p === actorPid() ? ' me' : '')); x.append(E_('i', null, String(i + 1)), E_('b', null, nm(p)), E_('small', null, nick(p))); grid.append(x); });
      for (let i = g.roster.length; i < 10; i++) { const x = E_('div', 'g5-rp empty'); x.append(E_('i', null, String(i + 1)), E_('b', null, 'свободно')); grid.append(x); }
      c.append(grid);
      const bn = chips('Запас', g.bench, 'bench'); if (bn) c.append(bn);
      c.append(B('lb-main go g5-start', 'Перейти в лобби →', () => goView(2)));
      if (a && a.pid && !g.veto.includes(a.pid) && !(g.avail[a.pid] || []).includes(g.lock) && !(g.match && g.match.created)) c.append(B('cp-btn primary', 'Я тоже могу в ' + g.lock, act(() => setAvail(a.pid, [...(g.avail[a.pid] || []), g.lock]))));
    }
    const out = chips('Сняты наблюдателями', g.veto, 'out'); if (out) c.append(out);
    const foot = E_('div', 'g5-g-foot');
    if (a && a.pid) {
      const my = g.avail[a.pid] || [];
      foot.append(E_('span', 'g5-p', g.veto.includes(a.pid) ? 'Тебя сняли с сегодняшней игры' : my.length ? 'Ты отметил: ' + my.join(', ') : 'Ты ещё не отметился'));
      if (my.length && !(g.match && g.match.created)) foot.append(B('cp-btn ghost g5-minus', 'Не смогу сегодня', act(() => setAvail(a.pid, []))));
    }
    const canManage = a && a.pid && a.pid === g.by && !(g.match && g.match.created);
    if (canManage) {
      const mg = E_('div', 'g5-manage');
      if (!g.lock) mg.append(B('cp-btn ghost', editOpen ? 'Закрыть' : 'Изменить время', () => { editOpen = !editOpen; redraw(); }));
      mg.append(B('cp-btn ghost danger', 'Отменить сбор', () => { if (confirmCancel) { confirmCancel = false; act(() => cancelSbor(a.pid))(); } else { confirmCancel = true; redraw(); setTimeout(() => { confirmCancel = false; redraw(); }, 4000); } }));
      if (confirmCancel) mg.lastChild.textContent = 'Точно отменить? Нажми ещё раз';
      foot.append(mg);
    }
    if (foot.children.length) c.append(foot);
    if (canManage && editOpen && !g.lock) {
      const pick = new Set(g.slots); const row = E_('div', 'g5-times');
      ALL_SLOTS.forEach(x => { const b = B('g5-time' + (pick.has(x) ? ' on' : ''), x, () => { pick.has(x) ? pick.delete(x) : pick.add(x); b.classList.toggle('on'); }); row.append(b); });
      const ed = E_('div', 'g5-edit'); ed.append(E_('p', 'g5-sub', 'Время сбора — отметки на убранное время снимутся'), row, B('cp-btn primary', 'Сохранить', act(() => { if (!pick.size) { window.cpToast('Оставь хотя бы одно время'); return; } editSlots(a.pid, [...pick]); editOpen = false; })));
      c.append(ed);
    }
    return c;
  }
  let editOpen = false, confirmCancel = false;
  const Q = {open: false, text: '', time: null, off: new Set(), extra: []};
  function quickPanel(a) {
    const w = E_('div', 'g5-quick' + (Q.open ? ' open' : ''));
    if (!Q.open) { w.append(B('g5-quick-t', 'Состав уже собрали в чате? Вставь его и сразу переходи к командам →', () => { Q.open = true; redraw(); setTimeout(() => { const t = document.querySelector('.g5-quick textarea'); if (t) t.focus(); }, 0); })); return w; }
    const h = E_('div', 'g5-card-h'); h.append(E_('b', null, 'Готовый состав'), B('sk2-x', '✕', () => { Q.open = false; redraw(); })); w.append(h);
    w.append(E_('p', 'g5-p', 'Вставь сообщение из Telegram или просто имена и ники через запятую — сайт узнает всех. Нужно 10 человек.'));
    const ta = E_('textarea', 'g5-in g5-quick-ta'); ta.rows = 4; ta.placeholder = 'Например: Нурлан, Киря, Atlas, Pixel, …'; ta.value = Q.text; ta.setAttribute('aria-label', 'Состав');
    const res = E_('div', 'g5-quick-res');
    const paint = () => {
      res.replaceChildren();
      const r = window.cpParseTG ? window.cpParseTG(Q.text) : {hits: []};
      const pids = [...new Set([...r.hits.map(x => x.pid), ...Q.extra])].filter(p => !Q.off.has(p));
      const L = byPid(); const chipsW = E_('div', 'g5-av');
      pids.forEach(p => { const ch = B('g5-chip g5-chip-x', nm(p) + ' ✕', () => { Q.off.add(p); Q.extra = Q.extra.filter(x => x !== p); paint(); }); ch.title = 'Убрать ' + nick(p); chipsW.append(ch); });
      const add = E_('select', 'dash-select'); add.setAttribute('aria-label', 'Добавить игрока'); add.append(new Option('+ добавить игрока', ''), ...roster5().filter(r => !pids.includes(r.pid)).map(r => new Option(nm(r.pid) + ' · ' + r.name, r.pid)));
      add.onchange = () => { if (add.value) { Q.extra.push(add.value); Q.off.delete(add.value); paint(); } };
      chipsW.append(add);
      const n = pids.length;
      res.append(E_('p', 'g5-sub', 'Узнал: ' + n + '/10' + (n > 10 ? ' · лишние пойдут в запас' : '')), chipsW);
      if (r.amb && r.amb.length) res.append(E_('p', 'g5-note', 'Не понял, кто это: ' + r.amb.map(x => x.token).join(', ') + ' — добавь вручную.'));
      if (r.unknown && r.unknown.length) res.append(E_('p', 'g5-note', 'Не нашёл в лиге: ' + r.unknown.join(', ')));
      const times = E_('div', 'g5-times'); Q.time = Q.time || '21:00';
      ALL_SLOTS.forEach(x => times.append(B('g5-time sm' + (Q.time === x ? ' on' : ''), x, () => { Q.time = x; paint(); })));
      res.append(E_('p', 'g5-sub', 'Во сколько играем'), times);
      const go = B('lb-main' + (n >= 10 ? ' go' : '') + ' g5-start', n >= 10 ? 'Дальше — составы команд' : 'Нужно ещё ' + window.cpPl(10 - n, 'игрок', 'игрока', 'игроков'), act(() => { if (n < 10) return; quickStart(a.pid, Q.time, pids); Q.open = false; Q.text = ''; Q.off.clear(); Q.extra = []; }));
      go.disabled = n < 10; res.append(go);
    };
    ta.addEventListener('input', () => { Q.text = ta.value; paint(); });
    w.append(ta, res); paint();
    return w;
  }
  function chatCard(a) {
    const g = G(); if (!g) return null;
    const c = E_('div', 'cp-card g5-card g5-chat');
    c.append(E_('div', 'g5-card-h'));
    c.firstChild.append(E_('h2', 'cp-h', 'Чат сбора'), E_('span', 'cp-cap', 'сообщения приходят участникам сбора уведомлением'));
    const list = E_('div', 'g5-chat-list');
    const msgs = (g.chat || []).slice(-40);
    if (!msgs.length) list.append(E_('p', 'g5-note', 'Пока тихо. Напиши, если опоздаешь или есть идея по картам.'));
    msgs.forEach(m => { const r = E_('div', 'g5-msg' + (a && m.pid === a.pid ? ' me' : '')); r.append(E_('b', null, nm(m.pid)), E_('span', null, m.text), E_('i', null, m.t)); list.append(r); });
    c.append(list);
    if (a && a.pid) {
      const f = E_('form', 'g5-chat-f'); const inp = E_('input', 'g5-in'); inp.placeholder = 'Сообщение…'; inp.maxLength = 300; inp.setAttribute('aria-label', 'Сообщение в чат сбора');
      f.append(inp, E_('button', 'cp-btn primary', 'Отправить'));
      f.addEventListener('submit', e => { e.preventDefault(); if (!inp.value.trim()) return; const txt = inp.value; inp.value = ''; commit(() => say(a.pid, txt)); setTimeout(() => { const i = document.querySelector('.g5-chat-f .g5-in'); if (i) i.focus(); const l = document.querySelector('.g5-chat-list'); if (l) l.scrollTop = l.scrollHeight; }, 0); });
      c.append(f);
    }
    setTimeout(() => { list.scrollTop = list.scrollHeight; }, 0);
    return c;
  }
  // ---- аватарки Steam ----
  const AV = (() => { try { const c = JSON.parse(localStorage.getItem('cp5ava') || 'null'); return c && Date.now() - c.at < 12 * 3600e3 ? c : {at: Date.now(), m: {}}; } catch (e) { return {at: Date.now(), m: {}}; } })();
  let avAsked = false;
  const sidsOf = pid => Object.keys(window.CP_STEAM || {}).filter(s => window.CP_STEAM[s] === pid);
  function loadAvatars(pids) {
    if (avAsked || !live()) return; const ids = [].concat(...pids.map(sidsOf)).filter(s => !AV.m[s]); if (!ids.length) return;
    avAsked = true;
    fetch('/api/players?ids=' + ids.slice(0, 100).join(',')).then(r => r.ok ? r.json() : {}).then(j => { Object.assign(AV.m, j); try { localStorage.setItem('cp5ava', JSON.stringify(AV)); } catch (e) {} if (Object.keys(j).length) dash.draw('g5Main'); }).catch(() => {});
  }
  function ava(pid) {
    const me = window.cpSteam && window.cpSteam.user && window.cpSteam.user();
    let src = null; sidsOf(pid).some(s => (src = (AV.m[s] || {}).avatar || (me && me.sid === s && me.avatar) || null));
    if (src) { const i = E_('img', 'g5-ava'); i.src = src; i.alt = ''; i.loading = 'lazy'; i.width = 36; i.height = 36; return i; }
    const h = [...pid].reduce((x, c) => x + c.charCodeAt(0) * 37, 0) % 360;
    const d = E_('span', 'g5-ava', nick(pid).replace(/[^A-Za-zА-Яа-я0-9]/g, '').slice(0, 2).toUpperCase() || '?');
    d.style.background = 'linear-gradient(135deg,hsl(' + h + ',60%,42%),hsl(' + ((h + 60) % 360) + ',60%,26%))'; return d;
  }

  function teamCol(T, side, p, g) {
    const by = byPid(), col = E_('div', 'g5-team ' + side);
    const hd = E_('div', 'g5-team-h'); const avg = T.length ? Math.round(T.reduce((s, x) => s + ((by[x] || {}).elo || 0), 0) / T.length) : 0;
    hd.append(E_('b', null, 'Команда ' + (side === 'a' ? 'A' : 'B')), E_('span', 'g5-team-p', Math.round(p * 100) + '%'), E_('small', null, 'ср. ' + avg));
    col.append(hd);
    T.slice().sort((x, y) => ((by[y] || {}).elo || 0) - ((by[x] || {}).elo || 0)).forEach(pid => {
      const r = E_('div', 'g5-pl' + (pid === actorPid() ? ' me' : '') + (g.match && g.match.host === pid ? ' host' : ''));
      const t = E_('div', 'g5-pl-t'); t.append(E_('b', null, nick(pid)), E_('small', null, nm(pid) !== nick(pid) ? nm(pid) : ''));
      r.append(ava(pid), t, E_('span', 'g5-pl-e', String((by[pid] || {}).elo || '—')));
      col.append(r);
    });
    for (let i = T.length; i < 5; i++) { const r = E_('div', 'g5-pl empty'); r.append(E_('span', 'g5-ava'), E_('div', 'g5-pl-t', 'свободно')); col.append(r); }
    return col;
  }
  let mapOpen = -1;
  const dur = ms => { const mn = Math.max(1, Math.round(ms / 60000)); return mn >= 60 ? Math.floor(mn / 60) + ' ч ' + (mn % 60) + ' мин' : mn + ' мин'; };
  function mainAction(a, g) {
    const m = g.match, inR = a && a.pid && g.roster.includes(a.pid), host = a && m && a.pid === m.host;
    if (g.roster.length !== 10) return B('lb-main g5-lb-btn', 'Ждём десятого', () => {});
    if (!m) { const b = B('lb-main go g5-lb-btn', inR ? 'Создать лобби' : 'Создаёт любой из десятки', act(() => openLobby(a.pid))); b.disabled = !inR; return b; }
    if (!m.launched) { const b = B('lb-main go g5-lb-btn', host ? 'Начать матч' : 'Стартует хост', act(() => launch(a.pid))); b.disabled = !host; return b; }
    return B('lb-main go g5-lb-btn', m.done ? 'Итог →' : 'К игре →', () => goView(m.done ? 4 : 3));
  }
  function mapCol(a, g, V) {
    const col = E_('div', 'g5-mid'), m = g.match, M = m && m.launched ? m.maps.map(x => x.map) : mapsOf(g), cfg = m && m.cfg ? m.cfg : cfgOf(g);
    const can = canEdit(a, g);
    const ma = mainAction(a, g); if (ma) col.append(ma);
    col.append(E_('div', 'g5-bo', 'Bo' + cfg.bo));
    const list = E_('div', 'g5-maps');
    M.forEach((name, i) => {
      const x = m && m.launched ? m.maps[i] : null, res = x && x.res;
      const cur = m && m.launched && !m.done && m.maps.findIndex(y => !y.res) === i;
      const t = E_(can ? 'button' : 'div', 'g5-mapc' + (res ? ' done' : '') + (cur ? ' live' : ''));
      if (can) { t.type = 'button'; t.title = 'Поменять карту'; t.addEventListener('click', () => { mapOpen = mapOpen === i ? -1 : i; dash.draw('g5Main'); }); }
      t.style.setProperty('--g', cpGrad(name, 135));
      t.append(E_('small', null, 'Карта ' + (i + 1)), E_('b', null, name));
      t.append(E_('span', 'g5-mapc-s', res ? res.a + ' : ' + res.b : cur ? 'идёт' : can ? 'сменить' : ''));
      list.append(t);
      if (mapOpen === i && can) {
        const pk = E_('div', 'g5-mappick');
        POOL.forEach(n => { const b = B('g5-mp' + (n === name ? ' on' : '') + (M.includes(n) && n !== name ? ' used' : ''), n, act(() => { setMap(i, n); mapOpen = -1; })); b.style.setProperty('--g', cpGrad(n, 135)); pk.append(b); });
        list.append(pk);
      }
    });
    col.append(list);
    if (!(m && m.launched) && V.length > 1) {
      const rb = B('cp-btn g5-rebal', '⤨ Другой баланс', act(rebalance)); rb.disabled = !can;
      col.append(rb, E_('small', 'g5-cap', 'вариант ' + (g.vi + 1) + ' из ' + V.length));
    }
    if (m && m.launched) {
      const wa = m.maps.filter(y => y.res && y.res.win === 'A').length, wb = m.maps.filter(y => y.res && y.res.win === 'B').length;
      col.append(E_('div', 'g5-score', wa + ' : ' + wb));
    }
    return col;
  }
  function hostBlock(g) {
    const m = g.match, w = E_('div', 'g5-host');
    if (!m) { w.classList.add('empty'); const t = E_('div', 'g5-host-t'); t.append(E_('small', null, 'Хост лобби'), E_('b', null, 'пока нет'), E_('span', null, 'кто создаст лобби — тот хост')); w.append(E_('span', 'g5-ava g5-host-ava'), t); return w; }
    const t = E_('div', 'g5-host-t'); t.append(E_('small', null, 'Хост лобби'), E_('b', null, nick(m.host)));
    const times = ['лобби ' + m.at]; if (m.start) times.push('старт ' + m.start); if (m.end) times.push('конец ' + m.end);
    t.append(E_('span', null, times.join(' · ')));
    const av = ava(m.host); av.classList.add('g5-host-ava'); w.append(av, t); return w;
  }
  const SET = [
    ['bo', 'Формат', [[1, 'Bo1'], [3, 'Bo3'], [5, 'Bo5']]],
    ['mr', 'Раунды', [[12, 'MR12'], [15, 'MR15']]],
    ['ot', 'Овертайм', [[1, 'MR3'], [0, 'нет']]],
    ['ff', 'Огонь по своим', [[1, 'вкл'], [0, 'выкл']]],
    ['knife', 'Ножевой раунд', [[1, 'вкл'], [0, 'выкл']]],
    ['pause', 'Тех. паузы', [[1, 'вкл'], [0, 'выкл']]],
    ['skins', 'Скины 5x5', [[1, 'вкл'], [0, 'выкл']]]
  ];
  function settingsBox(a, g) {
    const m = g.match, cfg = m && m.cfg ? m.cfg : cfgOf(g), can = canEdit(a, g);
    const w = E_('div', 'g5-set'); const h = E_('div', 'g5-set-h'); h.append(E_('b', null, 'Настройки матча'), E_('span', 'cp-cap', can ? 'можно менять' : m && m.launched ? 'зафиксированы' : m ? 'меняет хост' : 'меняет любой из десятки')); w.append(h);
    SET.forEach(([k, label, opts]) => {
      const r = E_('div', 'g5-sr'); r.append(E_('span', null, label));
      const sg = E_('div', 'g5-seg'); opts.forEach(([v, t]) => { const b = B(cfg[k] === v ? 'on' : '', t, act(() => setCfg(k, v))); b.disabled = !can; sg.append(b); }); r.append(sg); w.append(r);
    });
    [['Режим', 'Соревновательный 5×5'], ['Выбор карт', 'хост, до старта'], ['Сервер', 'Астана · скоро'], ['Лобби', 'только лига']].forEach(([k, v]) => { const r = E_('div', 'g5-sr'); r.append(E_('span', null, k), E_('b', null, v)); w.append(r); });
    return w;
  }
  function resultBanner(g) {
    const m = g.match; if (!m || !m.done) return null;
    const w = E_('div', 'g5-res ' + (m.win === 'A' ? 'a' : 'b'));
    const t = E_('div'); t.append(E_('small', null, 'Итог вечера'), E_('b', null, 'Победа команды ' + m.win + ' · ' + m.wa + ':' + m.wb));
    const facts = E_('div', 'g5-res-f');
    [['MVP', m.mvp ? nick(m.mvp) : '—'], ['Карты', m.maps.map(x => x.map + ' ' + x.res.a + ':' + x.res.b).join(' · ')], ['Время', (m.start || '') + '–' + (m.end || '') + (m.startTs && m.endTs ? ' · ' + dur(m.endTs - m.startTs) : '')]].forEach(([k, v]) => { const f = E_('div'); f.append(E_('small', null, k), E_('b', null, v)); facts.append(f); });
    w.append(t, facts); return w;
  }
  function retakeStrip() {
    const w = E_('div', 'g5-rt'); const h = E_('div', 'g5-rt-h'); h.append(E_('b', null, 'Разминка'), E_('span', 'cp-cap', 'ретейки, пока собираются'), E_('span', 'g5-pill', 'скоро')); w.append(h);
    const row = E_('div', 'g5-rt-row');
    ['Dust II', 'Inferno', 'Mirage'].forEach(n => { const b = B('g5-rt-b', '', () => window.cpToast('Ретейк ' + n + ' заработает, когда запустим сервер')); b.style.setProperty('--g', cpGrad(n, 135)); b.append(E_('b', null, n), E_('small', null, '0/9 · Retake')); row.append(b); });
    w.append(row); return w;
  }
  // ---- экраны по шагам ----
  function goView(n) { view = n; mapOpen = -1; redraw(); try { document.querySelector('#play .g5-steps, #play .ev-stepper').scrollIntoView({block: 'start', behavior: 'smooth'}); } catch (e) {} }
  window.cp5Go = goView;
  function headLine(g, extra) {
    const m = g.match, bits = [today(), 'начало ' + g.lock];
    if (m) bits.push('хост ' + nick(m.host));
    if (g.approved) bits.push('#' + g.approved.code);
    if (extra) bits.push(extra);
    return E_('p', 'cp-eyebrow', bits.join(' · '));
  }
  function seriesOf(m) { return [m.maps.filter(y => y.res && y.res.win === 'A').length, m.maps.filter(y => y.res && y.res.win === 'B').length]; }
  function miniTeam(T, side, g, win) {
    const w = E_('div', 'g5-mt ' + side + (win ? ' win' : ''));
    w.append(E_('b', null, 'Команда ' + (side === 'a' ? 'A' : 'B')));
    const l = E_('div', 'g5-mt-l'); T.forEach(p => { const r = E_('span', 'g5-mt-p' + (p === actorPid() ? ' me' : '')); r.append(ava(p), E_('span', null, nick(p))); l.append(r); }); w.append(l);
    return w;
  }
  function gameCard(a) {
    const g = G(); if (!g || !g.match || !g.match.launched) return null; const m = g.match, [wa, wb] = seriesOf(m);
    const c = E_('div', 'cp-card g5-card g5-game');
    const h = E_('div', 'g5-lb-head'), ht = E_('div');
    ht.append(headLine(g, 'Bo' + m.bo), E_('h2', 'g5-g-title', m.done ? 'Игра завершена' : 'Идёт игра · с ' + m.start));
    h.append(ht);
    if (!m.done) h.append(B('lb-main go g5-lb-btn', 'Подключиться', () => window.cpToast('Подключение появится, когда запустим сервер')));
    else h.append(B('lb-main go g5-lb-btn', 'Смотреть итог →', () => goView(4)));
    c.append(h);
    const sb = E_('div', 'g5-sb');
    const s = E_('div', 'g5-sb-s'); s.append(E_('b', null, wa + ' : ' + wb), E_('small', null, 'по картам'));
    sb.append(miniTeam(g.approved.A, 'a', g, m.done && m.win === 'A'), s, miniTeam(g.approved.B, 'b', g, m.done && m.win === 'B'));
    c.append(sb);
    const rows = E_('div', 'g5-gmaps');
    const all = m.done ? m.maps : m.maps;
    all.forEach((x, i) => {
      const cur = !m.done && m.maps.findIndex(y => !y.res) === i;
      const r = E_('div', 'g5-gm' + (x.res ? ' done' : '') + (cur ? ' live' : '')); r.style.setProperty('--g', cpGrad(x.map, 100));
      const l = E_('div'); l.append(E_('small', null, 'Карта ' + (i + 1)), E_('b', null, x.map));
      r.append(l, E_('span', 'g5-gm-s', x.res ? x.res.a + ' : ' + x.res.b : cur ? 'идёт' : 'ждёт'), E_('span', 'g5-gm-n', x.res ? 'победа ' + x.res.win + ' · топ ' + nick(x.res.top) : ''));
      rows.append(r);
    });
    c.append(rows);
    if (!m.done) c.append(E_('p', 'g5-note', 'Счёт по картам подтягивается с сервера после каждой карты.'));
    const ch = chatCard(a); if (ch) { ch.className = 'g5-chat g5-lb-chat'; ch.querySelector('.g5-card-h').replaceChildren(E_('h2', 'cp-h', 'Чат')); c.append(ch); }
    return c;
  }
  function resultCard(a) {
    const g = G(); if (!g || !g.match || !g.match.done) return null; const m = g.match;
    const c = E_('div', 'cp-card g5-card g5-result');
    const h = E_('div', 'g5-lb-head'), ht = E_('div');
    ht.append(headLine(g, (m.start || '') + '–' + (m.end || '') + (m.startTs && m.endTs ? ' · ' + dur(m.endTs - m.startTs) : '')), E_('h2', 'g5-g-title', 'Победа команды ' + m.win + ' · ' + m.wa + ':' + m.wb));
    h.append(ht); c.append(h);
    const facts = E_('div', 'g5-res-f');
    [['MVP вечера', m.mvp ? nick(m.mvp) : '—'], ['Формат', 'Bo' + m.bo], ['Карты', m.maps.map(x => x.map + ' ' + x.res.a + ':' + x.res.b).join(' · ')]].forEach(([k, v]) => { const f = E_('div'); f.append(E_('small', null, k), E_('b', null, v)); facts.append(f); });
    c.append(facts);
    const by = byPid(), grid = E_('div', 'g5-res-teams');
    grid.append(teamCol(g.approved.A, 'a', g.approved.pA, g), teamCol(g.approved.B, 'b', 1 - g.approved.pA, g));
    grid.querySelector('.g5-team.' + (m.win === 'A' ? 'a' : 'b')).classList.add('win');
    c.append(grid);
    c.append(E_('p', 'g5-note', 'Подробная статистика и очки лиги появятся на странице вечера, когда матч загрузится с площадки.'));
    return c;
  }
  // ======== Лобби в структуре CyberShoke ========
  const IC = {
    back: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 18l-6-6 6-6"/></svg>',
    link: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg>',
    exit: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M9 16l-4-4 4-4M5 12h11"/></svg>',
    map: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/></svg>',
    fmt: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 4l16 16M20 4L4 20M4 9V4h5M20 15v5h-5"/></svg>',
    loc: '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><rect x="4" y="13" width="3.5" height="7" rx="1"/><rect x="10.2" y="9" width="3.5" height="11" rx="1"/><rect x="16.5" y="4" width="3.5" height="16" rx="1"/></svg>',
    host: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="10" cy="8" r="4"/><path d="M3 20c0-4 3-6 7-6 2 0 3.5.5 4.5 1.3M17 14l2 2 3-4"/></svg>',
    clock: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    bal: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z"/></svg>',
    shuf: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
    swap: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 12v-2a4 4 0 0 1 4-4h14M7 22l-4-4 4-4"/><path d="M21 12v2a4 4 0 0 1-4 4H3"/></svg>',
    clear: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>',
    plus: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    send: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M2 11l20-9-9 20-2-9z"/></svg>',
    ct: '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="#7cbcff" stroke-width="1.6"><path d="M12 2l3 6 6 1-4.5 4.5 1 6.5L12 17l-5.5 3 1-6.5L3 9l6-1z"/></svg>',
    t: '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="#ffc978" stroke-width="1.6"><path d="M12 3c3 3 6 5 6 10a6 6 0 0 1-12 0c0-5 3-7 6-10z"/><path d="M12 10v7M9.5 14h5"/></svg>'
  };
  const ic = (k, cls) => { const s = E_('span', 'g5-ic' + (cls ? ' ' + cls : '')); s.innerHTML = IC[k]; return s; };
  const mapImg = n => (window.CP_MAPIMG || {})[n] || null;
  const mapBg = (n, shade) => { const u = mapImg(n); return (shade || 'linear-gradient(180deg,rgba(8,8,12,.25),rgba(8,8,12,.85))') + ',' + (u ? 'url(' + u + ') center/cover' : cpGrad(n, 135)); };
  let sideTab = 'chat', chatOpen = {all: true, team: true};

  function sayTeam(pid, text) {
    const g = G(); if (!g || !g.approved) return; text = text.trim().slice(0, 300); if (!text) return;
    const T = g.approved.A.includes(pid) ? 'A' : 'B';
    g.tchat = g.tchat || {A: [], B: []}; g.tchat[T].push({pid, text, t: now(), ts: Date.now()});
    push('💬 ' + nm(pid) + ' · команда ' + T, text, {pids: g.approved[T].filter(p => p !== pid)}, {kind: 'chat', from: pid});
  }
  function swapSides() { const g = G(); if (!g || (g.match && g.match.launched)) return; const v = g.approved || vars()[g.vi]; if (!v) return; const x = {A: v.B, B: v.A, pA: 1 - v.pA}; if (g.approved) Object.assign(g.approved, x, {code: cpCode(x.A, x.B)}); else { g._vars[g.vi] = x; } }
  function bestBalance() { const g = G(); if (!g || (g.match && g.match.launched)) return; g.vi = 0; const v = vars()[0]; if (g.approved && v) Object.assign(g.approved, {A: v.A, B: v.B, pA: v.pA, code: cpCode(v.A, v.B)}); }
  function closeLobby(pid) { const g = G(); if (!g || !g.match || g.match.launched || g.match.host !== pid) return; g.match = null; g.approved = null; push('Лобби закрыто', nm(pid) + ' закрыл лобби — составы снова можно менять', {pids: g.roster}); }

  function pCard(pid, g) {
    const r = byPid()[pid] || {}, m = g.match;
    const c = E_('div', 'g5-pc' + (pid === actorPid() ? ' me' : '')); c.style.setProperty('--bg', mapImg(mapsOf(g)[0]) ? 'url(' + mapImg(mapsOf(g)[0]) + ')' : 'none');
    const top = E_('div', 'g5-pc-top');
    const av = E_('div', 'g5-pc-av'); av.append(ava(pid)); if (m && m.host === pid) av.append(E_('span', 'g5-crown', '♛'));
    const rt = r.rating || 0; av.append(E_('span', 'g5-pc-r ' + (rt >= 1.1 ? 'hi' : rt >= .95 ? 'mid' : 'lo'), rt ? rt.toFixed(2) : '—'));
    const nmw = E_('div', 'g5-pc-n'); nmw.append(E_('b', null, nick(pid)), E_('small', null, (nm(pid) !== nick(pid) ? nm(pid) + ' · ' : '') + (r.elo || '—') + ' очк.'));
    top.append(av, nmw); c.append(top);
    const st = E_('div', 'g5-pc-st');
    [[Math.round(r.winrate || 0) + '%', 'Победы'], [(r.kd || 0).toFixed(2), 'KD'], [Math.round(r.adr || 0), 'ADR'], [Math.round(r.hs || 0) + '%', 'HS'], [Math.round(r.kast || 0) + '%', 'KAST']].forEach(([v, k]) => { const d = E_('div'); d.append(E_('b', null, String(v)), E_('small', null, k)); st.append(d); });
    c.append(st); return c;
  }
  function teamPanel(T, side, p, g) {
    const by = byPid(), w = E_('div', 'g5-tp ' + side + (g.match && g.match.done && g.match.win === side.toUpperCase() ? ' win' : ''));
    const h = E_('div', 'g5-tp-h'); const avg = T.length ? Math.round(T.reduce((s, x) => s + ((by[x] || {}).elo || 0), 0) / T.length) : null;
    const nmw = E_('div'); nmw.append(E_('b', null, 'Команда ' + side.toUpperCase()), E_('small', null, 'СР. ОЧКИ: ' + (avg || '—')));
    h.append(ic(side === 'a' ? 'ct' : 't', 'g5-tp-i'), nmw, E_('span', 'g5-tp-p', Math.round(p * 100) + '%'));
    w.append(h);
    T.slice().sort((x, y) => ((by[y] || {}).elo || 0) - ((by[x] || {}).elo || 0)).forEach(pid => w.append(pCard(pid, g)));
    for (let i = T.length; i < 5; i++) { const e = E_('div', 'g5-pc empty'); e.append(ic('plus')); w.append(e); }
    return w;
  }
  function centerCol(a, g, V) {
    const m = g.match, cfg = m && m.cfg ? m.cfg : cfgOf(g), can = canEdit(a, g), full = g.roster.length === 10;
    const col = E_('div', 'g5-cc');
    const host = a && m && a.pid === m.host, inR = a && a.pid && g.roster.includes(a.pid);
    let label = 'Ожидание игроков', fn = null, go = false;
    if (!full) label = 'Ждём игроков · ' + g.roster.length + '/10';
    else if (!m) { label = inR ? 'Создать лобби' : 'Лобби создаёт любой из десятки'; fn = inR ? act(() => openLobby(a.pid)) : null; go = inR; }
    else if (!m.launched) { label = host ? 'Начать матч' : 'Ожидание старта от хоста'; fn = host ? act(() => launch(a.pid)) : null; go = host; }
    else if (!m.done) { label = 'Подключиться'; fn = () => window.cpToast('Подключение появится, когда запустим сервер'); go = true; }
    else { label = 'Итоги матча'; fn = () => goView(4); go = true; }
    const b = B('g5-cc-main' + (go ? ' go' : ''), label, fn || (() => {})); b.disabled = !fn; col.append(b);
    const inv = B('g5-cc-inv', '', () => { const u = location.origin + location.pathname + '#play'; try { navigator.clipboard.writeText(u).then(() => window.cpToast('Ссылка на лобби скопирована'), () => window.cpToast(u)); } catch (e) { window.cpToast(u); } });
    inv.append(ic('host'), E_('span', null, 'Пригласить игроков')); col.append(inv);
    const info = E_('div', 'g5-cc-info');
    const M = m && m.launched ? m.maps.map(x => x.map) : mapsOf(g);
    [['map', cfg.bo === 1 ? 'Карта' : 'Карты', M.join(', ')], ['fmt', 'Формат', '5x5 · Bo' + cfg.bo], ['loc', 'Локация', '🇰🇿 Astana'], ['clock', 'Начало', g.lock + (m && m.start ? ' · старт ' + m.start : '')], ['host', 'Хост', m ? nick(m.host) : '—']].forEach(([i, k, v]) => { const r = E_('div', 'g5-cc-r'); r.append(ic(i), E_('span', null, k), E_('b', null, v)); info.append(r); });
    col.append(info);
    // карты картинками
    const mp = E_('div', 'g5-cc-maps');
    M.forEach((n, i) => {
      const x = m && m.launched ? m.maps[i] : null, res = x && x.res, cur = m && m.launched && !m.done && m.maps.findIndex(y => !y.res) === i;
      const t = E_(can ? 'button' : 'div', 'g5-cc-map' + (cur ? ' live' : '') + (res ? ' done' : '')); t.style.background = mapBg(n, 'linear-gradient(180deg,rgba(0,0,0,.05),rgba(0,0,0,.75))');
      if (can) { t.type = 'button'; t.title = 'Поменять карту'; t.addEventListener('click', () => { mapOpen = mapOpen === i ? -1 : i; dash.draw('g5Main'); }); }
      t.append(E_('small', null, String(i + 1)), E_('b', null, n)); if (res) t.append(E_('em', null, res.a + ':' + res.b)); else if (cur) t.append(E_('em', null, 'идёт'));
      mp.append(t);
    });
    col.append(mp);
    if (mapOpen >= 0 && can) {
      const pk = E_('div', 'g5-pick'); pk.append(E_('p', 'g5-sub', 'Карта ' + (mapOpen + 1) + ' — выбери'));
      const gr = E_('div', 'g5-pick-g');
      POOL.forEach(n => { const i0 = mapOpen; const bb = B('g5-pk' + (n === M[i0] ? ' on' : '') + (M.includes(n) && n !== M[i0] ? ' used' : ''), '', act(() => { setMap(i0, n); mapOpen = -1; })); bb.style.background = mapBg(n, 'linear-gradient(180deg,rgba(0,0,0,0),rgba(0,0,0,.7))'); bb.append(E_('b', null, n)); gr.append(bb); });
      pk.append(gr); col.append(pk);
    }
    if (!(m && m.launched)) {
      const tools = E_('div', 'g5-tools');
      [['bal', 'Лучший баланс', act(bestBalance)], ['shuf', 'Другой вариант баланса', act(rebalance)], ['swap', 'Поменять команды сторонами', act(swapSides)], ['clear', m ? 'Закрыть лобби' : 'Отменить сбор', m ? act(() => closeLobby(a.pid)) : () => { if (a && a.pid === g.by) { if (confirmCancel) { confirmCancel = false; act(() => cancelSbor(a.pid))(); } else { confirmCancel = true; window.cpToast('Нажми ещё раз, чтобы отменить сбор'); setTimeout(() => { confirmCancel = false; }, 4000); } } }]].forEach(([i, t, f]) => {
        const tb = B('g5-tool', '', f); tb.append(ic(i)); tb.title = t; tb.setAttribute('aria-label', t);
        const ok = i === 'clear' ? (m ? host : a && a.pid === g.by) : can && full; tb.disabled = !ok; tools.append(tb);
      });
      col.append(tools);
      if (V.length > 1) col.append(E_('small', 'g5-cap', 'баланс: вариант ' + (g.vi + 1) + ' из ' + V.length));
    }
    if (m && m.launched) { const [wa, wb] = seriesOf(m); col.append(E_('div', 'g5-score', wa + ' : ' + wb)); }
    return col;
  }
  function chatBox(title, icon, msgs, a, onSend, key, ph) {
    const w = E_('div', 'g5-cb' + (chatOpen[key] ? '' : ' shut'));
    const h = B('g5-cb-h', '', () => { chatOpen[key] = !chatOpen[key]; dash.draw('g5Main'); }); h.append(ic(icon), E_('b', null, title), E_('span', 'g5-cb-car', chatOpen[key] ? '⌃' : '⌄')); w.append(h);
    if (!chatOpen[key]) return w;
    const list = E_('div', 'g5-cb-list');
    if (!msgs.length) { const e = E_('div', 'g5-cb-empty'); e.append(E_('b', null, 'Здесь пока ничего нет…'), E_('span', null, 'Будем надеяться, что тиммейты будут общительными')); list.append(e); }
    msgs.slice(-60).forEach(x => { const r = E_('div', 'g5-cm' + (x.sys ? ' sys' : '') + (a && x.pid === a.pid ? ' me' : '')); if (x.sys) r.append(E_('span', null, x.text)); else r.append(E_('b', null, nick(x.pid)), E_('span', null, x.text), E_('i', null, x.t)); list.append(r); });
    w.append(list);
    if (onSend) {
      const f = E_('form', 'g5-cb-f'); const inp = E_('input'); inp.placeholder = ph; inp.maxLength = 300; inp.setAttribute('aria-label', ph);
      const sb = E_('button', 'g5-cb-send'); sb.type = 'submit'; sb.setAttribute('aria-label', 'Отправить'); sb.innerHTML = IC.send;
      f.append(inp, sb); f.addEventListener('submit', e => { e.preventDefault(); if (!inp.value.trim()) return; const t = inp.value; inp.value = ''; commit(() => onSend(t)); setTimeout(() => { const i = document.querySelector('.g5-cb.' + key + ' input'); if (i) i.focus(); }, 0); });
      w.append(f);
    }
    w.classList.add(key); setTimeout(() => { list.scrollTop = list.scrollHeight; }, 0);
    return w;
  }
  const SET2 = [
    ['bo', 'Best of', 'map', [[1, '1'], [3, '3'], [5, '5']]],
    ['mr', 'Раунды', 'fmt', [[12, 'MR12'], [15, 'MR15']]],
    ['ot', 'Овертайм', 'clock', [[1, 'MR3'], [0, 'нет']]],
    ['ff', 'Огонь по своим', 'fmt', 'tog'],
    ['knife', 'Ножевой раунд', 'fmt', 'tog'],
    ['pause', 'Тех. паузы', 'clock', 'tog'],
    ['skins', 'Скины 5x5', 'host', 'tog']
  ];
  function sidePanel(a, g) {
    const w = E_('div', 'g5-side2'), tabs = E_('div', 'g5-stabs');
    [['chat', 'Чат'], ['set', 'Настройки']].forEach(([k, t]) => tabs.append(B('g5-stab' + (sideTab === k ? ' on' : ''), t, () => { sideTab = k; dash.draw('g5Main'); })));
    w.append(tabs);
    if (sideTab === 'chat') {
      const sys = [{sys: 1, text: 'Сбор на ' + g.lock + ' · ' + g.roster.length + '/10'}];
      if (g.match) sys.push({sys: 1, text: nick(g.match.host) + ' создал лобби в ' + g.match.at});
      w.append(chatBox('Общий чат', 'loc', sys.concat(g.chat || []), a, a && a.pid ? t => say(a.pid, t) : null, 'all', 'Сообщение всем'));
      const myT = g.approved && a && a.pid ? (g.approved.A.includes(a.pid) ? 'A' : g.approved.B.includes(a.pid) ? 'B' : null) : null;
      if (myT) w.append(chatBox('Чат команды ' + myT, 'host', ((g.tchat || {})[myT]) || [], a, t => sayTeam(a.pid, t), 'team', 'Сообщение команде'));
      else w.append(E_('p', 'g5-note', g.approved ? 'Чат команды видят только игроки команды.' : 'Чат команды появится, когда создадут лобби.'));
      return w;
    }
    const m = g.match, cfg = m && m.cfg ? m.cfg : cfgOf(g), can = canEdit(a, g);
    const box = E_('div', 'g5-set2');
    box.append(E_('p', 'g5-set2-n', can ? 'Настройки может менять ' + (m ? 'хост' : 'любой из десятки') : m && m.launched ? 'Матч идёт — настройки зафиксированы' : 'Настройки меняет хост'));
    SET2.forEach(([k, label, i, opts]) => {
      const r = E_('div', 'g5-s2'); r.append(ic(i), E_('span', null, label));
      if (opts === 'tog') { const t = B('g5-tog2' + (cfg[k] ? ' on' : ''), '', act(() => setCfg(k, cfg[k] ? 0 : 1))); t.setAttribute('role', 'switch'); t.setAttribute('aria-checked', !!cfg[k]); t.setAttribute('aria-label', label); t.disabled = !can; r.append(t); }
      else { const sg = E_('div', 'g5-seg2'); opts.forEach(([v, t]) => { const bb = B(cfg[k] === v ? 'on' : '', t, act(() => setCfg(k, v))); bb.disabled = !can; sg.append(bb); }); r.append(sg); }
      box.append(r);
    });
    const M = m && m.launched ? m.maps.map(x => x.map) : mapsOf(g);
    M.forEach((n, i) => {
      const r = E_('div', 'g5-s2'); r.append(ic('map'), E_('span', null, 'Карта ' + (i + 1)));
      const sel = E_('select', 'g5-sel'); sel.setAttribute('aria-label', 'Карта ' + (i + 1)); POOL.forEach(p => sel.append(new Option(p, p))); sel.value = n; sel.disabled = !can;
      sel.addEventListener('change', () => commit(() => setMap(i, sel.value))); r.append(sel); box.append(r);
    });
    [['fmt', 'Режим', '5x5 соревновательный'], ['map', 'Выбор карты', 'Выбирает хост'], ['loc', 'Локация', '🇰🇿 Astana'], ['host', 'Запуск матча', 'Начинает хост'], ['host', 'Тип лобби', 'Только лига']].forEach(([i, k, v]) => { const r = E_('div', 'g5-s2'); r.append(ic(i), E_('span', null, k), E_('b', 'g5-s2-v', v)); box.append(r); });
    w.append(box); return w;
  }
  function lobbyCard(a) {
    const g = G(); if (!g || !g.lock) return null;
    const m = g.match, full = g.roster.length === 10, V = full ? vars() : [];
    const v = m && g.approved ? g.approved : (V[g.vi] || null);
    const inR = a && a.pid && g.roster.includes(a.pid);
    const wrap = E_('div', 'g5-lobby2'), main = E_('div', 'g5-lb-main');
    // баннер
    const M = m && m.launched ? m.maps.map(x => x.map) : mapsOf(g);
    const ban = E_('div', 'g5-ban'); ban.style.background = mapBg(M[0], 'linear-gradient(180deg,rgba(6,6,10,.35),rgba(6,6,10,.55) 60%,rgba(6,6,10,.95))');
    const bl = E_('div', 'g5-ban-l');
    const back = B('g5-bbtn', '', () => goView(1)); back.append(ic('back'), E_('span', null, 'К сбору'));
    const lk = B('g5-bbtn sq', '', () => { const u = location.origin + location.pathname + '#play'; try { navigator.clipboard.writeText(u).then(() => window.cpToast('Ссылка на лобби скопирована')); } catch (e) {} }); lk.append(ic('link')); lk.title = 'Скопировать ссылку'; lk.setAttribute('aria-label', 'Скопировать ссылку на лобби');
    bl.append(back, lk);
    const cnt10 = E_('div', 'g5-ban-c', 'Игроков ' + g.roster.length + '/10');
    const br = E_('div', 'g5-ban-r');
    if (inR && !(m && m.created)) { const lv = B('g5-bbtn red', '', act(() => setAvail(a.pid, []))); lv.append(E_('span', null, 'Покинуть лобби'), ic('exit')); br.append(lv); }
    else if (m && !m.launched && a && a.pid === m.host) { const lv = B('g5-bbtn red', '', act(() => closeLobby(a.pid))); lv.append(E_('span', null, 'Закрыть лобби'), ic('exit')); br.append(lv); }
    const bt = E_('div', 'g5-ban-b'); bt.append(E_('p', 'cp-eyebrow', today() + ' · начало ' + g.lock + (g.approved ? ' · #' + g.approved.code : '')),
      E_('h2', 'g5-ban-t', !full ? 'Ждём десятого' : !m ? 'Составы готовы' : !m.launched ? 'Ждём игроков в лобби' : !m.done ? 'Идёт игра · ' + M[m.maps.findIndex(y => !y.res)] : 'Матч завершён'));
    ban.append(bl, cnt10, br, bt);
    main.append(ban);
    const A = v ? v.A : g.roster.slice(0, 5), Bt = v ? v.B : g.roster.slice(5), pA = v ? v.pA : .5;
    const cols = E_('div', 'g5-cols'); cols.append(teamPanel(A, 'a', pA, g), centerCol(a, g, V), teamPanel(Bt, 'b', 1 - pA, g));
    main.append(cols);
    // в ожидании и наблюдатели
    const low = E_('div', 'g5-low');
    const wt = E_('div', 'g5-lowp'); const wh = E_('div', 'g5-lowh'); wh.append(E_('b', null, 'В ожидании'), E_('span', 'g5-badge', String(g.bench.length))); wt.append(wh);
    const wl = E_('div', 'g5-lowl');
    g.bench.forEach(p => { const x = E_('div', 'g5-wp'); x.append(ava(p), E_('b', null, nick(p))); wl.append(x); });
    if (a && a.pid && !inR && !g.bench.includes(a.pid) && !g.veto.includes(a.pid) && !(m && m.created)) { const j = B('g5-wp add', '', act(() => setAvail(a.pid, [...(g.avail[a.pid] || []), g.lock]))); j.append(ic('plus'), E_('span', null, 'Я тоже могу в ' + g.lock)); wl.append(j); }
    if (!wl.children.length) { const e = E_('div', 'g5-wp empty'); e.append(ic('plus')); wl.append(e); }
    wt.append(wl);
    const ob = E_('div', 'g5-lowp'); const oh = E_('div', 'g5-lowh'); const obs = [].concat(...g.roster.map(p => obsOf(p).map(o => ({p, o}))));
    oh.append(E_('b', null, 'Наблюдатели'), E_('span', 'g5-badge', String(obs.length))); ob.append(oh);
    const ol = E_('div', 'g5-lowl');
    obs.forEach(({p, o}) => { const x = E_('div', 'g5-wp'); x.append(E_('span', 'g5-ava', '👀'), E_('b', null, o.label + ' · ' + nick(p))); ol.append(x); });
    if (!obs.length) { const e = B('g5-wp empty', '', () => window.cp5Settings && window.cp5Settings()); e.append(ic('plus')); e.title = 'Добавить наблюдателя'; ol.append(e); }
    ob.append(ol);
    low.append(wt, ob); main.append(low);
    wrap.append(main, sidePanel(a, g));
    loadAvatars(g.roster.concat(g.bench));
    return wrap;
  }

  function liveCard() {
    const g = G(); if (!g || !g.match || !g.match.launched) return null; const m = g.match;
    const c = E_('div', 'cp-card g5-card'); const h = E_('div', 'g5-card-h'); h.append(E_('h2', 'cp-h', 'Игра'), E_('span', 'g5-pill ' + (m.done ? '' : 'live'), m.done ? 'закончили в ' + m.end : 'идёт игра')); c.append(h);
    m.maps.forEach((x, i) => { const r = E_('div', 'g5-map ' + (x.res ? 'done ' + (x.res.win === 'A' ? 'w' : 'l') : (m.maps.findIndex(y => !y.res) === i && !m.done ? 'live' : 'wait')));
      r.append(E_('span', null, (i + 1) + ' · ' + x.map), E_('b', null, x.res ? x.res.a + ' : ' + x.res.b : '— : —'), E_('em', null, x.res ? 'A ' + (x.res.win === 'A' ? 'победа' : 'поражение') + ' · топ ' + nm(x.res.top) : '')); c.append(r); });
    if (!m.done) c.append(E_('p', 'g5-note', 'Счёт по картам придёт с площадки, по раундам — с нашего сервера. Пока результат вносится из тест-пульта справа.'));
    return c;
  }
  function observerView(a) {
    const g = G(), pid = a.obsOf, o = obsOf(pid)[a.i] || obsOf(pid)[0];
    const c = E_('div', 'cp-card g5-card obs');
    const h = E_('div', 'g5-card-h'); h.append(E_('b', null, (o ? o.label : 'Наблюдатель') + ' · смотрит за ' + nick(pid))); c.append(h);
    const my = g ? (g.avail[pid] || []) : [];
    let st = 'Сегодня никто не собирает';
    if (g) {
      if (g.veto.includes(pid)) st = 'Вы сняли его с сегодняшней игры';
      else if (g.match && g.match.done) st = 'Закончил в ' + g.match.end;
      else if (g.match && g.match.launched) st = 'Играет сейчас · примерно до ' + eta(g.match.maps.length);
      else if (g.lock && g.roster.includes(pid)) st = 'Играет в ' + g.lock + ' · примерно до ' + eta(3);
      else if (g.lock && g.bench.includes(pid)) st = 'В запасе на ' + g.lock;
      else if (my.length) st = 'Плюс на ' + my.join(', ') + ' · сбор идёт';
      else st = 'Сегодня не плюсовался';
    }
    c.append(E_('p', 'g5-big-st', st));
    if (g) c.append(E_('p', 'g5-p', g.lock ? 'Состав: ' + g.roster.map(nm).join(', ') : 'Сейчас: ' + g.slots.map(s => s + ' — ' + cnt(s).length + '/10').join(' · ')));
    if (g && my.length && !g.veto.includes(pid) && !(g.match && g.match.created)) {
      const r = E_('div', 'g5-ask-b');
      const rel = g.released.includes(pid);
      r.append(B('cp-btn' + (rel ? ' on' : ''), rel ? '✅ ' + verb(o.label, 'Отпустила', 'Отпустил') : 'Отпускаю ✅', act(() => release(pid, o))), B('cp-btn danger', 'Снять с игры', act(() => veto(pid, o))));
      c.append(r, E_('p', 'g5-note', 'Снять можно, пока не создано лобби. Всем придёт пуш, место займёт первый из запаса.'));
    }
    if (g && g.match && g.match.launched) { const lc = liveCard(); if (lc) { lc.classList.remove('cp-card'); c.append(lc); } }
    return c;
  }
  function inboxCard(a) {
    const box = E_('div', 'cp-card g5-card'); const L = inbox(a);
    box.append(E_('h2', 'cp-h', 'Мои уведомления · ' + L.length));
    L.slice(0, 8).forEach(p => { const r = E_('div', 'g5-n1' + (p.big ? ' big' : '') + (p.ask ? ' ask' : '')); r.append(E_('b', null, p.title), E_('span', null, p.body), E_('i', null, p.t)); box.append(r); });
    if (!L.length) box.append(E_('p', 'g5-p', 'Пока тихо'));
    return box;
  }

  dash.draw('g5Main', el => {
    el.replaceChildren(); if (!roster5().length) return;
    const a = actor();
    const lob = document.querySelector('.lb-wrap[data-evlobby]');
    if (lob) lob.classList.add('lb-off');
    if (DEV && a && a.obsOf) { el.append(observerView(a), inboxCard(a)); return; }
    const g = G(); syncView(g);
    const pl = document.getElementById('play'); if (pl) pl.classList.toggle('g5-wide', view === 2);
    if (view === 2) { el.append(lobbyCard(a)); return; }
    if (view === 3) { el.append(gameCard(a)); return; }
    if (view === 4) { el.append(resultCard(a)); return; }
    [gatherCard(a), chatCard(a)].forEach(x => x && el.append(x));
    if (!(g && g.match && g.match.launched)) { const rt = E_('div', 'cp-card g5-card'); rt.append(retakeStrip()); el.append(rt); }
  });
  dash.draw('g5Live', el => {
    el.replaceChildren(); if (!roster5().length) return; const a = actor();
    if (a && a.obsOf) return;
    if (DEV && a) el.append(inboxCard(a));
  });

  function renderTest(el) {
    el.replaceChildren(); const pl = roster5(); if (!pl.length) return;
    el.append(E_('b', null, 'Тест-пульт'), E_('p', 'cp-cap', 'Пока нет приложения у ребят — действуй за любого, чтобы проверить логику.'));
    const sel = E_('select', 'dash-select');
    const a = actor(); const cur = a ? (a.pid ? 'p:' + a.pid : 'o:' + a.obsOf + ':' + (a.i || 0)) : '';
    sel.append(new Option(window.cpMe ? 'Я сам (' + nick(window.cpMe) + ')' : '— выбери —', ''));
    const gp = E_('optgroup'); gp.label = 'Игрок'; pl.forEach(r => gp.append(new Option(r.name + ' · ' + nm(r.pid), 'p:' + r.pid))); sel.append(gp);
    const go = E_('optgroup'); go.label = 'Наблюдатель'; Object.keys(S.obs).forEach(p => S.obs[p].forEach((o, i) => go.append(new Option(o.label + ' ' + nick(p), 'o:' + p + ':' + i)))); if (go.children.length) sel.append(go);
    sel.value = S.actor ? cur : '';
    sel.onchange = act(() => { const v = sel.value; if (!v) S.actor = null; else if (v[0] === 'p') S.actor = {pid: v.slice(2)}; else { const [, p, i] = v.split(':'); S.actor = {obsOf: p, i: +i}; } });
    const lab = E_('label', 'g5-tl'); lab.append(E_('span', null, 'Действовать как'), sel); el.append(lab);
    if (!Object.keys(S.obs).length) el.append(E_('p', 'g5-note', 'Наблюдателя добавляет игрок у себя: «Мои наблюдатели» сверху.'));
    const g = G(); const row = E_('div', 'g5-tbtns');
    if (g && !g.lock) {
      row.append(B('cp-btn', '+1 случайный игрок', act(() => {
        const free = pl.filter(r => !(g.avail[r.pid] || []).length && !g.veto.includes(r.pid) && r.pid !== window.cpMe); if (!free.length) return;
        const r = free[Math.floor(Math.random() * free.length)]; const k = g.slots.filter(() => Math.random() < .5); setAvail(r.pid, k.length ? k : [g.slots[Math.floor(Math.random() * g.slots.length)]]);
      })));
      if (g.ask) row.append(B('cp-btn', 'Все спрошенные: «да»', act(() => g.ask && g.ask.need.slice().forEach(p => g.ask && answer(p, true)))));
    }
    if (g && g.match && g.match.launched && !g.match.done) row.append(B('cp-btn', 'Карта: победа A', act(() => mapResult('A'))), B('cp-btn', 'Карта: победа B', act(() => mapResult('B'))));
    row.append(B('cp-btn ghost', '↺ Новый сбор', act(() => { S.sbor = null; S.push = []; window.cpL = null; window.cpE.created = false; window.cpE.final = null; })));
    el.append(row);
  }

  function renderFeed(el) {
    el.replaceChildren();
    const h = E_('div', 'g5-feed-h'); h.append(E_('b', null, 'Все пуши системы'), E_('span', 'cp-cap', S.push.length + ' · кому ушло')); el.append(h);
    if (!S.push.length) el.append(E_('p', 'cp-cap', 'Здесь видно каждый пуш и кому он ушёл.'));
    S.push.slice(0, 60).forEach(p => {
      const r = E_('div', 'g5-f1' + (p.ask ? ' ask' : '') + (p.aud.obsOf || (p.obs || []).some(x => obsOf(x).length) ? ' obs' : ''));
      const d = E_('div'); d.append(E_('b', null, p.title + (p.n > 1 ? ' (сгруппировано ×' + p.n + ')' : '')), E_('span', null, p.body));
      r.append(E_('i', null, p.t), d, E_('em', null, audLabel(p))); el.append(r);
    });
  }
  dash.draw('g5Dev', el => {
    el.replaceChildren(); if (!DEV) return;
    const t = E_('div', 'cp-card g5-test'), f = E_('div', 'cp-card g5-feed'); renderTest(t); renderFeed(f);
    el.append(E_('p', 'g5-sub', 'Режим разработчика (?dev=1)'), t, f);
  });
})();
