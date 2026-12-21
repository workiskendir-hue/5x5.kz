// ---------- Play (demo): lobby like a real platform ----------
// Players only join; teams come from the approved balance; host swaps players, picks the map, can pass host, launches.
window.cpL = window.cpL || null;
window.cpToast = function (msg) {
  let t = document.getElementById('cp-toast');
  if (!t) { t = document.createElement('div'); t.id = 'cp-toast'; t.className = 'cp-toast'; document.body.append(t); }
  t.textContent = msg; t.classList.add('on'); clearTimeout(t.__h); t.__h = setTimeout(() => t.classList.remove('on'), 2600);
};
window.cpMapPool = function () {
  const M = dash.data('matches'); if (M.status !== 'ok') return [];
  const cnt = {}; M.data.forEach(m => { if (m.map) cnt[m.map] = (cnt[m.map] || 0) + 1; });
  const active = ['Mirage', 'Inferno', 'Dust II', 'Nuke', 'Ancient', 'Anubis', 'Train', 'Overpass'];
  const pool = Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(([m, n]) => ({map: m, n})).filter(x => active.includes(x.map)).slice(0, 7);
  active.forEach(m => { if (pool.length < 7 && !pool.find(x => x.map === m)) pool.push({map: m, n: cnt[m] || 0}); });
  return pool;
};
const CPG = {'Inferno': ['#5a2a0e', '#c2652a', '#f0a35e'], 'Dust II': ['#5a4220', '#c9a15a', '#f3d79a'], 'Mirage': ['#4e3520', '#d0a070', '#f6d3a2'], 'Nuke': ['#142836', '#4f7d99', '#a9d0e6'], 'Ancient': ['#16301e', '#4f8a5a', '#a6d9a7'], 'Anubis': ['#2e2a12', '#a8935a', '#e8d9a2'], 'Train': ['#1f2328', '#68737e', '#c4ccd4'], 'Overpass': ['#1e2c24', '#6b8f74', '#c0dcc6']};
const cpGrad = (m, a) => { const g = CPG[m] || ['#111', '#333', '#666']; return 'linear-gradient(' + (a || 120) + 'deg,' + g[0] + ',' + g[1] + ' 60%,' + g[2] + ')'; };
const CP_SEQ = {1: ['ban', 'ban', 'ban', 'ban', 'ban', 'ban'], 3: ['ban', 'ban', 'pick', 'pick', 'ban', 'ban']};

function cpLobbyInit() {
  const Ld = dash.data('league'), P = dash.data('pm'); if (Ld.status !== 'ok' || P.status !== 'ok') return null;
  const byPid = {}; Ld.data.forEach(r => byPid[r.pid] = r);
  // who will "join": players from the latest evenings, most recent first
  const seen = [], days = [...new Set(P.data.map(r => window.cpDayKey(r.date)))].sort().reverse();
  for (const d of days) { P.data.filter(r => window.cpDayKey(r.date) === d).forEach(r => { if (!seen.includes(r.pid) && byPid[r.pid] && byPid[r.pid].games >= 5) seen.push(r.pid); }); if (seen.length >= 14) break; }
  const host = (window.cpMe && byPid[window.cpMe]) ? window.cpMe : seen[0];
  const queue = seen.filter(p => p !== host).slice(0, 9);
  const pool = window.cpMapPool();
  return {byPid, host, queue, A: [host], B: [], chat: [{sys: 1, t: byPid[host].name + ' создал лобби'}], bo: 1, picks: [], stage: 'wait', tab: 'chat', joinT: null, launched: 0, pA: null};
}
const cpLobby = () => window.cpL || (window.cpL = cpLobbyInit());
const cpAll = L => [...L.A, ...L.B];
const cpN = L => L.conn ? L.conn.size : cpAll(L).length;
const cpRedraw = () => ['evStepper', 'evGather', 'evBalance', 'evApprove', 'evSeats', 'evPaste', 'lobbyTop', 'lobbyTeamA', 'lobbyTeamB', 'lobbyCenter', 'lobbySide', 'lobbyVeto'].forEach(n => dash.draw(n));
function cpSay(L, t, sys) { L.chat.push({sys: sys ? 1 : 0, t}); if (L.chat.length > 40) L.chat.shift(); }
function cpJoinAll() {
  const L = cpLobby(); if (!L || L.joinT) return;
  const step = () => {
    if (!L.queue.length) { L.joinT = null; cpSay(L, L.conn ? 'Все 10 на месте — хост выбирает карту и запускает' : 'Лобби заполнено 10/10 — хост может делить команды', 1); cpRedraw(); return; }
    const pid = L.queue.shift();
    if (L.conn) L.conn.add(pid); else (L.A.length <= L.B.length && L.A.length < 5 ? L.A : L.B).push(pid);
    cpSay(L, L.byPid[pid].name + ' зашёл в лобби', 1); cpRedraw();
    L.joinT = setTimeout(step, 420);
  };
  L.joinT = setTimeout(step, 250);
}
function cpStr(L, pid) { return window.cpStrengthOn(L.byPid[pid], L.bo === 1 && L.picks[0] ? L.picks[0] : ''); }
function cpTeamP(L) { if (L.A.length !== 5 || L.B.length !== 5) return null; const avg = T => T.reduce((s, p) => s + cpStr(L, p), 0) / 5; return 1 / (1 + Math.exp(-10 * (avg(L.A) - avg(L.B)))); }
function cpBalance(shuffle) {
  const L = cpLobby(), all = cpAll(L);
  if (all.length !== 10) { window.cpToast('Нужно 10 игроков в лобби, сейчас ' + all.length); return; }
  const res = [], cur = [];
  (function rec(st) {
    if (cur.length === 5) { const inA = new Set(cur); if (!inA.has(0)) return; const A = all.filter((_, i) => inA.has(i)), B = all.filter((_, i) => !inA.has(i)); const avg = T => T.reduce((s, p) => s + cpStr(L, p), 0) / 5; res.push({A, B, d: Math.abs(avg(A) - avg(B))}); return; }
    for (let i = st; i < 10; i++) { cur.push(i); rec(i + 1); cur.pop(); }
  })(0);
  res.sort((x, y) => x.d - y.d);
  const pick = shuffle ? res[Math.floor(Math.random() * Math.min(8, res.length))] : res[0];
  L.A = pick.A; L.B = pick.B; L.stage = 'teams'; L.launched = 0;
  const p = cpTeamP(L); cpSay(L, (shuffle ? 'Перемешано' : 'Автобаланс') + ': шансы ' + Math.round(p * 100) + '% / ' + Math.round((1 - p) * 100) + '%', 1); cpRedraw();
}
const cpCap = (L, T) => T.slice().sort((a, b) => cpStr(L, b) - cpStr(L, a))[0];
function cpMaps(L) { return L.picks.length === L.bo ? L.picks.slice() : null; }
const cpAvatar = (name, pid) => { const cp = window.cp, h = [...pid].reduce((s, c) => s + c.charCodeAt(0) * 37, 0) % 360; const a = cp.el('div', 'lb-ava', name.replace(/[^A-Za-zА-Яа-я0-9]/g, '').slice(0, 2).toUpperCase() || '?'); a.style.background = 'linear-gradient(135deg,hsl(' + h + ',70%,45%),hsl(' + ((h + 60) % 360) + ',70%,30%))'; return a; };

// ----- top banner -----
dash.draw('lobbyTop', el => {
  const L = cpLobby(), cp = window.cp; el.replaceChildren(); if (!L) return;
  const maps = cpMaps(L), shown = L.picks[0] || null;
  el.style.background = shown ? cpGrad(shown) : 'linear-gradient(120deg,#0b0b10,#1b1430 60%,#2a1d4a)';
  const l = cp.el('div', 'lb-top-l');
  const back = cp.el('button', 'lb-ibtn', '← Матчи'); back.type = 'button'; back.addEventListener('click', () => window.cpToast('Список лобби появится вместе с сервером'));
  const link = cp.el('button', 'lb-ibtn', '🔗'); link.type = 'button'; link.title = 'Скопировать ссылку-приглашение'; link.addEventListener('click', () => window.cpToast('Ссылка-приглашение скопирована (демо)'));
  l.append(back, link);
  const mid = cp.el('div', 'lb-top-m'); mid.append(cp.el('span', 'lb-pill', 'Игроков ' + cpN(L) + '/10'));
  const r = cp.el('div', 'lb-top-r'); const leave = cp.el('button', 'lb-ibtn lb-leave'); leave.append(cp.el('span', 'lb-lf', 'Покинуть лобби'), cp.el('span', 'lb-ls', 'Выйти')); leave.type = 'button';
  leave.addEventListener('click', () => { clearTimeout(L.joinT); window.cpL = null; if (window.cpE && window.cpE.step === 4) cpEvLobby(); cpRedraw(); window.cpToast('Лобби пересоздано'); }); r.append(leave);
  const title = cp.el('div', 'lb-top-title'); title.append(cp.el('small', null, maps ? (L.bo === 1 ? 'Bo1 · играем' : 'Bo3 · ' + maps.join(' → ')) : 'Карту выбирает хост' + (L.bo === 3 ? ' · ' + L.picks.length + '/3' : '')), cp.el('b', null, shown || 'Выбор карты'));
  el.append(l, mid, r, title);
});

// ----- teams -----
function cpTeam(el, side) {
  const L = cpLobby(), cp = window.cp; el.replaceChildren(); if (!L) return;
  const T = L[side], p = cpTeamP(L);
  const hd = cp.el('div', 'lb-th');
  const ic = cp.el('div', 'lb-tic ' + (side === 'A' ? 'ct' : 't'), side === 'A' ? '◆' : '▲');
  const nm = cp.el('div', 'lb-tn'); nm.append(cp.el('b', null, 'Команда ' + (side === 'A' ? 'A' : 'B')), cp.el('small', null, 'Ср. очки: ' + (T.length ? Math.round(T.reduce((s, x) => s + L.byPid[x].elo, 0) / T.length) : '—')));
  hd.append(ic, nm); if (p != null) hd.append(cp.el('span', 'lb-tp', Math.round((side === 'A' ? p : 1 - p) * 100) + '%'));
  el.append(hd);
  const cap = T.length === 5 && L.stage !== 'wait' ? cpCap(L, T) : null; if (L.seats) hd.append(cp.el('span', 'lb-seatpill', 'места ' + L.seats[side]));
  for (let i = 0; i < 5; i++) {
    const pid = T[i];
    if (!pid) { const e = cp.el('div', 'lb-slot empty'); e.append(cp.el('span', 'lb-plus', '+'), cp.el('span', null, 'Свободно')); el.append(e); continue; }
    const r = L.byPid[pid], off = L.conn && !L.conn.has(pid), s = cp.el('div', 'lb-slot' + (pid === window.cpMe ? ' me' : '') + (off ? ' off' : ''));
    const top = cp.el('div', 'lb-p'); const av = cpAvatar(r.name, pid);
    if (pid === L.host) av.append(cp.el('i', 'lb-crown', '♛'));
    const info = cp.el('div', 'lb-pi'); const n = cp.el('b', null, r.name); n.addEventListener('click', () => window.cpGoPlayer(pid));
    info.append(n, cp.el('small', null, off ? 'ещё не зашёл' : (pid === L.host ? 'хост' : '')));
    top.append(av, info, cp.el('span', 'lb-elo', String(r.elo)));
    const st = cp.el('div', 'lb-st');
    [[Math.round(r.winrate) + '%', 'Победы'], [cp.f2(r.kd), 'KD'], [cp.f0(r.adr), 'ADR'], [cp.f0(r.hs) + '%', 'HS'], [cp.f2(r.rating), 'Рейт.']].forEach(([v, k]) => { const c = cp.el('div'); c.append(cp.el('b', null, v), cp.el('small', null, k)); st.append(c); });
    s.append(top, st);
    if (L.stage === 'teams' && !L.launched) {
      const ctl = cp.el('div', 'lb-ctl');
      const sw = cp.el('button', 'lb-cbtn' + (L.swap && L.swap.pid === pid ? ' on' : ''), L.swap && L.swap.pid === pid ? 'отмена' : '⇄ обмен'); sw.type = 'button'; sw.title = 'Поменять с игроком другой команды';
      ctl.append(sw);
      if (pid !== L.host) { const hb = cp.el('button', 'lb-cbtn', '♛ хост'); hb.type = 'button'; hb.title = 'Сделать хостом'; hb.addEventListener('click', e => { e.stopPropagation(); L.host = pid; cpSay(L, r.name + ' теперь хост', 1); cpRedraw(); }); ctl.append(hb); }
      top.append(ctl);
    }
    if (L.stage === 'teams' && !L.launched) {
      if (L.swap && L.swap.pid === pid) s.classList.add('sw'); if (L.swap && L.swap.side !== side) s.classList.add('target');
      s.classList.add('can'); s.title = 'Нажми, затем выбери игрока из другой команды — поменяются местами';
      s.addEventListener('click', e => {
        if (e.target.closest('.lb-pi b') || (e.target.closest('.lb-cbtn') && !e.target.closest('.lb-cbtn').textContent.includes('обмен') && !e.target.closest('.lb-cbtn').textContent.includes('отмена'))) return;
        if (!L.swap || L.swap.side === side) { L.swap = L.swap && L.swap.pid === pid ? null : {pid, side}; cpRedraw(); return; }
        const o = L.swap, Ta = L[o.side], Tb = L[side], i = Ta.indexOf(o.pid), j = Tb.indexOf(pid);
        Ta[i] = pid; Tb[j] = o.pid; L.swap = null;
        const p2 = cpTeamP(L); cpSay(L, 'Хост поменял: ' + L.byPid[o.pid].name + ' ⇄ ' + r.name + ' · шансы ' + Math.round(p2 * 100) + '/' + Math.round((1 - p2) * 100));
        cpRedraw();
      });
    }
    el.append(s);
  }
}
dash.draw('lobbyTeamA', el => cpTeam(el, 'A'));
dash.draw('lobbyTeamB', el => cpTeam(el, 'B'));

// ----- center -----
dash.draw('lobbyCenter', el => {
  const L = cpLobby(), cp = window.cp; el.replaceChildren(); if (!L) return;
  const n = cpN(L), maps = cpMaps(L);
  let label = 'Ожидание игроков', cls = '', act = null;
  if (L.conn && n < 10) { label = 'Ждём игроков в лобби · ' + n + '/10'; cls = 'wait'; }
  else if (n === 10 && L.stage === 'wait') { label = 'Поделить команды'; cls = 'go'; act = () => cpBalance(false); }
  else if (L.stage === 'teams' && !maps) { label = L.bo === 3 ? 'Хост выбирает карты · ' + L.picks.length + '/3' : 'Хост выбирает карту'; cls = 'wait'; }
  else if (L.stage === 'teams' && maps && !L.launched) { label = 'Запустить матч'; cls = 'go'; act = () => cpLaunch(); }
  else if (L.launched === 1) { label = 'Запускаем сервер…'; cls = 'wait'; }
  else if (L.launched === 2) { label = 'Подключиться'; cls = 'go'; act = () => window.cpToast('Демо: настоящий сервер ещё не поднят'); }
  const b = cp.el('button', 'lb-main ' + cls, label); b.type = 'button'; b.disabled = !act; if (act) b.addEventListener('click', act);
  el.append(b);
  if (n < 10 && !L.joinT) { const inv = cp.el('button', 'lb-link', L.conn ? '＋ Позвать в лобби (демо: зайдут сами)' : '＋ Пригласить игроков (демо: зайдут сами)'); inv.type = 'button'; inv.addEventListener('click', cpJoinAll); el.append(inv); }
  else if (L.joinT) el.append(cp.el('div', 'lb-joining', 'Игроки заходят…'));
  if (L.launched) {
    const log = cp.el('ol', 'cp-launch-log');
    ['Сервер в Астане выделен', 'Конфиг матча загружен (MatchZy)', 'Игроки закреплены за командами', 'Карта ' + (maps ? maps[0] : ''), 'Ждём !ready'].slice(0, L.launched === 2 ? 5 : L.logN || 0).forEach(t => log.append(cp.el('li', 'ok', t)));
    el.append(log);
    if (L.launched === 2) { const c = cp.el('div', 'cp-connect'); c.append(cp.el('span', 'cp-demo', 'ДЕМО'), cp.el('code', null, 'connect 000.000.000.000:27015')); el.append(c); }
  }
  const info = cp.el('div', 'lb-info');
  [['Карта', maps ? maps.join(', ') : 'выбирает хост'], ['Формат', '5×5 · Bo' + L.bo], ['Локация', 'Астана'], ['Хост', L.byPid[L.host].name]].forEach(([k, v]) => { const r = cp.el('div', 'lb-ir'); r.append(cp.el('span', null, k), cp.el('b', null, v)); info.append(r); });
  el.append(info);
  const tools = cp.el('div', 'lb-tools');
  [['⚖', 'Автобаланс', () => cpBalance(false)], ['⤨', 'Перемешать', () => cpBalance(true)], ['⇄', 'Поменять стороны', () => { const t = L.A; L.A = L.B; L.B = t; cpRedraw(); }], ['✕', 'Сбросить лобби', () => { clearTimeout(L.joinT); window.cpL = null; if (window.cpE && window.cpE.step === 4) cpEvLobby(); cpRedraw(); }]].filter(x => !(L.conn && (x[1] === 'Автобаланс' || x[1] === 'Перемешать'))).forEach(([i, t, f]) => { const b = cp.el('button', 'lb-tool', i); b.type = 'button'; b.title = t; b.setAttribute('aria-label', t); b.addEventListener('click', f); tools.append(b); });
  el.append(tools, cp.el('p', 'lb-hint', L.swap ? 'Выбран ' + L.byPid[L.swap.pid].name + ' — теперь нажми игрока из другой команды' : (L.conn ? 'Хост меняет игроков: «⇄ обмен» у одного, потом у игрока другой команды' : 'Хост: ⚖ автобаланс · ⤨ перемешать · ⇄ стороны · ✕ сброс')));
});
function cpLaunch() {
  const L = cpLobby(); L.launched = 1; L.logN = 0; cpSay(L, 'Хост запустил матч', 1); cpRedraw();
  const t = () => { L.logN++; if (L.logN >= 5) { L.launched = 2; cpSay(L, 'Сервер готов — подключайтесь', 1); } cpRedraw(); if (L.launched === 1) setTimeout(t, 600); };
  setTimeout(t, 600);
}

// ----- host map pick -----
dash.draw('lobbyVeto', el => {
  const L = cpLobby(), cp = window.cp; el.replaceChildren();
  const card = el.closest('.cp-card'); const ok = L && L.stage === 'teams';
  if (card) card.classList.toggle('lb-off', !ok); if (!ok) return;
  const pool = window.cpMapPool();
  const st = cp.el('p', 'cp-veto-st');
  st.append(cp.el('b', null, L.byPid[L.host].name + ' (хост)'), document.createTextNode(L.bo === 1 ? ' выбирает карту' : ' выбирает 3 карты по порядку · ' + L.picks.length + '/3'));
  el.append(st);
  const grid = cp.el('div', 'cp-maps');
  pool.forEach(m => {
    const k = L.picks.indexOf(m.map);
    const t = cp.el('button', 'cp-map' + (k >= 0 ? ' pick' : '')); t.type = 'button'; t.style.setProperty('--g', cpGrad(m.map, 135));
    t.append(cp.el('b', null, m.map), cp.el('small', null, m.n ? 'у нас ' + window.cpPl(m.n, 'карта', 'карты', 'карт') : 'ещё не играли'));
    if (k >= 0) t.append(cp.el('span', 'cp-map-tag', L.bo === 1 ? 'ИГРАЕМ' : 'КАРТА ' + (k + 1)));
    t.disabled = !!L.launched;
    t.addEventListener('click', () => {
      if (k >= 0) L.picks.splice(k, 1);
      else if (L.bo === 1) L.picks = [m.map];
      else if (L.picks.length < 3) L.picks.push(m.map);
      else { window.cpToast('Уже 3 карты — сними одну'); return; }
      if (k < 0) cpSay(L, 'Хост выбрал ' + m.map + (L.bo === 3 ? ' (карта ' + L.picks.length + ')' : ''));
      cpRedraw();
    });
    grid.append(t);
  });
  el.append(grid, cp.el('p', 'cp-cap cp-mt', 'Пул — наши 7 самых частых карт. Нажми ещё раз, чтобы снять выбор.'));
});

// ----- side panel: chat / settings -----
dash.draw('lobbySide', el => {
  const L = cpLobby(), cp = window.cp; el.replaceChildren(); if (!L) return;
  const tabs = cp.el('div', 'lb-tabs');
  [['chat', 'Чат'], ['set', 'Настройки']].forEach(([k, t]) => { const b = cp.el('button', 'lb-tab' + (L.tab === k ? ' on' : ''), t); b.type = 'button'; b.addEventListener('click', () => { L.tab = k; dash.draw('lobbySide'); }); tabs.append(b); });
  el.append(tabs);
  if (L.tab === 'chat') {
    const box = cp.el('div', 'lb-chat');
    L.chat.forEach(m => box.append(cp.el('div', 'lb-msg' + (m.sys ? ' sys' : ''), m.t)));
    const f = cp.el('form', 'lb-say'); const i = document.createElement('input'); i.placeholder = 'Сообщение…'; i.maxLength = 120; const s = cp.el('button', 'cp-btn', '→'); s.type = 'submit';
    f.append(i, s); f.addEventListener('submit', e => { e.preventDefault(); const v = i.value.trim(); if (!v) return; cpSay(L, (L.byPid[window.cpMe || L.host] || {}).name + ': ' + v); dash.draw('lobbySide'); });
    el.append(box, f); setTimeout(() => { box.scrollTop = box.scrollHeight; }, 0); return;
  }
  const set = cp.el('div', 'lb-set');
  const row = (label, ctl) => { const r = cp.el('div', 'lb-sr'); r.append(cp.el('span', null, label), ctl); set.append(r); };
  const seg = (opts, cur, on) => { const g = cp.el('div', 'lb-seg'); opts.forEach(([v, t]) => { const b = cp.el('button', cur === v ? 'on' : '', t); b.type = 'button'; b.addEventListener('click', () => { on(v); L.launched = 0; cpRedraw(); }); g.append(b); }); return g; };
  row('Best of', seg([[1, '1'], [3, '3']], L.bo, v => { L.bo = v; L.picks = L.picks.slice(0, v === 1 ? 1 : 3); }));
  row('Выбор карты', cp.el('b', 'lb-val', 'Хост'));
  row('Режим', seg([['5x5', '5×5']], '5x5', () => {}));
  row('Локация', cp.el('b', 'lb-val', '🇰🇿 Астана'));
  row('Запуск матча', cp.el('b', 'lb-val', 'Начинает хост'));
  row('Игроки', cp.el('b', 'lb-val', 'только заходят'));
  row('Тип лобби', cp.el('b', 'lb-val', 'Только лига'));
  row('Скины', cp.el('b', 'lb-val', 'скоро'));
  el.append(set, cp.el('p', 'cp-cap', 'Настройки меняет только хост. Сейчас это демо: всё работает в браузере.'));
});

// ----- login & retake -----
dash.draw('playLogin', el => {
  const cp = window.cp; el.replaceChildren();
  const b = window.cpSteam ? window.cpSteam.button('cp-steam') : cp.el('button', 'cp-steam');
  el.append(b);
});
dash.draw('playRetake', el => {
  const cp = window.cp; el.replaceChildren();
  ['Dust II', 'Inferno', 'Mirage'].map(x => ({map: x})).forEach(m => {
    const c = cp.el('div', 'cp-srv'); c.style.setProperty('--g', cpGrad(m.map, 135));
    const top = cp.el('div', 'cp-srv-top'); top.append(cp.el('span', 'cp-srv-mode', 'RETAKE'), cp.el('span', 'cp-srv-st', 'скоро'));
    c.append(top, cp.el('div', 'cp-srv-map', m.map), cp.el('div', 'cp-srv-meta', '0/9 · 128 тик · Астана'));
    const b = cp.el('button', 'cp-btn', 'Играть'); b.type = 'button'; b.addEventListener('click', () => window.cpToast('Ретейк ' + m.map + ' появится после запуска сервера'));
    c.append(b); el.append(c);
  });
});

// =================== Event flow: Telegram → balance → seating → lobby ===================
window.cpE = window.cpE || {step: 1, sel: new Set(), vars: [], vi: 0, pcs: 20, seats: [], time: '20:00'};
const cpCopy = (txt, ok) => { try { navigator.clipboard.writeText(txt).then(() => window.cpToast(ok || 'Скопировано'), () => window.cpToast('Не получилось скопировать')); } catch (e) { window.cpToast('Не получилось скопировать'); } };
const cpEvNames = () => { const L = dash.data('league'); const m = {}; if (L.status === 'ok') L.data.forEach(r => m[r.pid] = r); return m; };
function cpEvGo(n) {
  const E = window.cpE; E.step = n;
  document.querySelectorAll('[data-evstep]').forEach(x => x.classList.toggle('lb-off', +x.getAttribute('data-evstep') !== n));
    cpRedraw(); try { document.getElementById('play').scrollIntoView({block: 'start'}); } catch (e) {}
}
window.cpEvGo = cpEvGo;
dash.draw('evStepper', el => {
  const E = window.cpE, cp = window.cp; el.replaceChildren();
  document.querySelectorAll('[data-evstep]').forEach(x => x.classList.toggle('lb-off', +x.getAttribute('data-evstep') !== E.step));
  const can = n => n === 1 || (n === 2 && E.sel.size === 10) || (n === 3 && E.vars.length) || (n === 4 && E.vars.length);
  [['Сбор', 'из Telegram'], ['Баланс', 'до клуба'], ['Утверждение', 'в чате'], ['Матч', 'по составам']].forEach(([t, s], i) => {
    const n = i + 1, b = cp.el('button', 'ev-step' + (E.step === n ? ' on' : '') + (E.step > n ? ' done' : '')); b.type = 'button'; b.disabled = !can(n);
    b.append(cp.el('i', null, E.step > n ? '✓' : String(n)), cp.el('b', null, t), cp.el('small', null, s));
    b.addEventListener('click', () => cpEvGo(n)); el.append(b);
  });
});

// Step 1: gather
dash.draw('evGather', el => {
  const E = window.cpE, cp = window.cp, Ld = dash.data('league'); el.replaceChildren(); if (Ld.status !== 'ok') return;
  const top = cp.el('div', 'ev-tg');
  const msg = 'Кто сегодня катает? Ставьте + 🔥\nСбор в ' + E.time + ', нужно 10. Список и баланс тут: ' + (location.href.split('#')[0]) + '#play';
  const tb = cp.el('button', 'ev-tgbtn', '✈ Скопировать сбор для Telegram'); tb.type = 'button'; tb.addEventListener('click', () => cpCopy(msg, 'Сообщение для чата скопировано'));
  const tm = cp.el('label', 'ev-time'); const ti = document.createElement('input'); ti.type = 'time'; ti.value = E.time; ti.onchange = () => { E.time = ti.value; }; tm.append(document.createTextNode('Сбор в '), ti);
  top.append(tb, tm); el.append(top);
  const pw = cp.el('div', 'ev-paste'); E.tg = E.tg || {};
  window.cpTGPaste(pw, E.tg, pids => { E.sel = new Set(pids.slice(0, 10)); E.vars = []; E.seats = []; cpRedraw(); }, 10);
  el.append(pw);
  const head = cp.el('div', 'cp-row'); head.append(cp.el('b', 'ev-count' + (E.sel.size === 10 ? ' full' : ''), 'Собрано ' + E.sel.size + '/10'), cp.el('span', 'cp-cap', 'Или отметь вручную, кто поставил «+»'));
  el.append(head);
  const chips = cp.el('div', 'cp-chips');
  Ld.data.filter(r => r.games >= 5 && (r.active || E.sel.has(r.pid))).slice().sort((a, b) => b.elo - a.elo).forEach(r => {
    const lab = cp.el('label', 'cp-chip' + (E.sel.has(r.pid) ? ' on' : '')); const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = E.sel.has(r.pid);
    cb.addEventListener('change', () => { if (cb.checked && E.sel.size >= 10) { cb.checked = false; window.cpToast('Уже 10 человек'); return; } cb.checked ? E.sel.add(r.pid) : E.sel.delete(r.pid); E.vars = []; E.seats = []; cpRedraw(); });
    lab.append(cb, document.createTextNode(' ' + r.name + ' '), cp.el('small', null, String(r.elo))); chips.append(lab);
  });
  el.append(chips);
  const nx = cp.el('button', 'lb-main' + (E.sel.size === 10 ? ' go' : ''), E.sel.size === 10 ? 'Сделать баланс →' : 'Нужно ещё ' + (10 - E.sel.size)); nx.type = 'button'; nx.disabled = E.sel.size !== 10;
  nx.addEventListener('click', () => { cpEvBalance(); cpEvGo(2); }); el.append(nx);
});

// Step 2: balance
function cpEvBalance() {
  const E = window.cpE, byPid = cpEvNames(), all = [...E.sel], res = [], cur = [];
  const str = p => window.cpStrengthOn(byPid[p], '');
  (function rec(st) {
    if (cur.length === 5) { const inA = new Set(cur); if (!inA.has(0)) return; const A = all.filter((_, i) => inA.has(i)), B = all.filter((_, i) => !inA.has(i)); const avg = T => T.reduce((s, p) => s + str(p), 0) / 5; const a = avg(A), b = avg(B); res.push({A, B, d: Math.abs(a - b), pA: 1 / (1 + Math.exp(-10 * (a - b)))}); return; }
    for (let i = st; i < 10; i++) { cur.push(i); rec(i + 1); cur.pop(); }
  })(0);
  res.sort((x, y) => x.d - y.d); E.vars = res.slice(0, 12); E.vi = 0; E.seats = [];
}
const cpEvTeams = () => { const E = window.cpE; return E.vars[E.vi]; };
function cpEvTeamBox(cp, byPid, T, name, p, seats) {
  const box = cp.el('div', 'lb-team'); const hd = cp.el('div', 'lb-th');
  hd.append(cp.el('div', 'lb-tic ' + (name === 'A' ? 'ct' : 't'), name === 'A' ? '◆' : '▲'));
  const nm = cp.el('div', 'lb-tn'); nm.append(cp.el('b', null, 'Команда ' + name), cp.el('small', null, 'Ср. очки: ' + Math.round(T.reduce((s, x) => s + byPid[x].elo, 0) / 5))); hd.append(nm, cp.el('span', 'lb-tp', Math.round(p * 100) + '%'));
  box.append(hd);
  T.slice().sort((a, b) => byPid[b].elo - byPid[a].elo).forEach((pid, i) => {
    const r = byPid[pid], row = cp.el('div', 'ev-pl');
    row.append(cpAvatar(r.name, pid), cp.el('b', null, r.name));
    if (seats) row.append(cp.el('span', 'ev-seatno', 'ПК ' + seats[i]));
    row.append(cp.el('span', 'lb-elo', String(r.elo))); box.append(row);
  });
  return box;
}
dash.draw('evBalance', el => {
  const E = window.cpE, cp = window.cp; el.replaceChildren(); const v = cpEvTeams(); if (!v) return;
  const byPid = cpEvNames();
  const g = cp.el('div', 'ev-teams'); g.append(cpEvTeamBox(cp, byPid, v.A, 'A', v.pA), cp.el('div', 'ev-vs', 'VS'), cpEvTeamBox(cp, byPid, v.B, 'B', 1 - v.pA)); el.append(g);
  const row = cp.el('div', 'cp-row cp-gap cp-mt');
  const nx = cp.el('button', 'cp-btn', '⤨ Другой вариант'); nx.type = 'button'; nx.addEventListener('click', () => { E.vi = (E.vi + 1) % E.vars.length; E.seats = []; cpRedraw(); });
  const txt = () => { const T = x => x.map(p => byPid[p].name).join(', '); return 'Баланс на ' + E.time + ':\n🔷 A (' + Math.round(v.pA * 100) + '%): ' + T(v.A) + '\n🔶 B (' + Math.round((1 - v.pA) * 100) + '%): ' + T(v.B); };
  const cpb = cp.el('button', 'cp-btn', '✈ Скопировать в Telegram'); cpb.type = 'button'; cpb.addEventListener('click', () => cpCopy(txt(), 'Баланс скопирован — кидай в чат'));
  row.append(nx, cp.el('span', 'cp-cap', 'Вариант ' + (E.vi + 1) + ' из ' + E.vars.length + ' · по той же модели, что «Баланс»'));
  el.append(row);
  const go = cp.el('button', 'lb-main go cp-mt', 'Отправить составы на утверждение →'); go.type = 'button'; go.addEventListener('click', () => cpEvGo(3)); el.append(go);
});

// Step 3: seating in the club
dash.draw('evSeats', el => {
  const E = window.cpE, cp = window.cp; el.replaceChildren(); const v = cpEvTeams(); if (!v) return;
  const byPid = cpEvNames();
  const cfg = cp.el('div', 'cp-row cp-gap');
  const sel = document.createElement('select'); sel.className = 'dash-select'; [10, 15, 20, 25, 30].forEach(n => sel.append(new Option(n + ' ПК в зале', n))); sel.value = E.pcs;
  sel.onchange = () => { E.pcs = +sel.value; E.seats = E.seats.filter(x => x <= E.pcs); cpRedraw(); };
  const au = cp.el('button', 'cp-btn', 'Авто: два ряда рядом'); au.type = 'button';
  au.addEventListener('click', () => { const busy = new Set(cpBusy(E.pcs)); for (let st = 1; st + 9 <= E.pcs; st += 5) { const r = Array.from({length: 10}, (_, i) => st + i); if (r.every(x => !busy.has(x))) { E.seats = r; cpRedraw(); return; } } window.cpToast('Нет двух свободных рядов подряд — выбери вручную'); });
  const cl = cp.el('button', 'cp-btn', 'Сбросить'); cl.type = 'button'; cl.addEventListener('click', () => { E.seats = []; cpRedraw(); });
  cfg.append(sel, au, cl, cp.el('span', 'cp-cap', 'Серые — заняты (пример). Первые 5 выбранных — команда A, следующие 5 — B.'));
  el.append(cfg);
  const busy = new Set(cpBusy(E.pcs)), sorted = E.seats.slice().sort((a, b) => a - b), aSeats = sorted.slice(0, 5), bSeats = sorted.slice(5);
  const hall = cp.el('div', 'ev-hall'); hall.append(cp.el('div', 'ev-screen', 'вход / ресепшн'));
  const grid = cp.el('div', 'ev-grid');
  for (let i = 1; i <= E.pcs; i++) {
    const t = aSeats.includes(i) ? 'a' : bSeats.includes(i) ? 'b' : '';
    const b = cp.el('button', 'ev-pc' + (busy.has(i) ? ' busy' : '') + (t ? ' ' + t : '')); b.type = 'button'; b.disabled = busy.has(i);
    b.append(cp.el('b', null, String(i)), cp.el('small', null, busy.has(i) ? 'занят' : t ? 'команда ' + t.toUpperCase() : 'свободен'));
    b.addEventListener('click', () => { const k = E.seats.indexOf(i); if (k >= 0) E.seats.splice(k, 1); else if (E.seats.length < 10) E.seats.push(i); else window.cpToast('Уже выбрано 10 мест'); cpRedraw(); });
    grid.append(b);
  }
  hall.append(grid); el.append(hall);
  if (E.seats.length === 10) {
    const g = cp.el('div', 'ev-teams cp-mt'); g.append(cpEvTeamBox(cp, byPid, v.A, 'A', v.pA, aSeats), cp.el('div', 'ev-vs', 'VS'), cpEvTeamBox(cp, byPid, v.B, 'B', 1 - v.pA, bSeats)); el.append(g);
    const rng = a => a[0] + (a[4] === a[0] + 4 ? '–' + a[4] : ', ' + a.slice(1).join(', '));
    const ord = T => T.slice().sort((x, y) => byPid[y].elo - byPid[x].elo);
    const txt = '🖥 Бронь на ' + E.time + ' — места ' + sorted.join(', ') + '\n🔷 A (ПК ' + rng(aSeats) + '): ' + ord(v.A).map((p, i) => byPid[p].name + ' — ' + aSeats[i]).join(', ') + '\n🔶 B (ПК ' + rng(bSeats) + '): ' + ord(v.B).map((p, i) => byPid[p].name + ' — ' + bSeats[i]).join(', ');
    const row = cp.el('div', 'cp-row cp-gap cp-mt');
    const c1 = cp.el('button', 'cp-btn', '✈ Рассадка в Telegram'); c1.type = 'button'; c1.addEventListener('click', () => cpCopy(txt, 'Рассадка скопирована'));
    const c2 = cp.el('button', 'cp-btn', 'Забронировать в Langame'); c2.type = 'button'; c2.addEventListener('click', () => window.cpToast('Подставим ссылку на ваш клуб в Langame — скажи какой'));
    row.append(c1, c2); el.append(row);
  } else el.append(cp.el('p', 'ev-need', 'Выбери места: ' + E.seats.length + '/10'));
});
function cpBusy(n) { const b = [2, 3, 8, 23, 29]; return b.filter(x => x <= n && n > 10); }

// Step 4: lobby with fixed teams
function cpEvLobby() {
  const E = window.cpE, F = E.final; if (!F) return;
  const L = cpLobbyInit(); if (!L) return;
  const sorted = E.seats.slice().sort((a, b) => a - b);
  L.A = F.A.slice(); L.B = F.B.slice(); L.stage = 'teams';
  L.host = (window.cpMe && [...F.A, ...F.B].includes(window.cpMe)) ? window.cpMe : F.A[0];
  L.conn = new Set([L.host]); L.queue = [...F.A, ...F.B].filter(p => p !== L.host);
  if (sorted.length === 10) L.seats = {A: 'ПК ' + sorted[0] + '–' + sorted[4], B: 'ПК ' + sorted[5] + '–' + sorted[9]};
  L.chat = [{sys: 1, t: 'Матч создан по составу #' + F.code + (F.changed ? ' (версия из чата)' : '')}, {sys: 1, t: 'Каждый, кто заходит, сразу попадает в свою команду'}];
  window.cpL = L;
}

// ---- approval code & message ----
function cpCode(A, B) { const k = [A.slice().sort().join(','), B.slice().sort().join(',')].sort().join('|'); let h = 7; for (const c of k) h = (h * 31 + c.charCodeAt(0)) >>> 0; const al = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let o = ''; for (let i = 0; i < 4; i++) { o += al[h % al.length]; h = Math.floor(h / al.length); } return o; }
function cpEvMsg() {
  const E = window.cpE, v = cpEvTeams(), byPid = cpEvNames(); if (!v) return '';
  const T = x => x.slice().sort((a, b) => byPid[b].elo - byPid[a].elo).map(p => byPid[p].name).join(', ');
  return '⚔️ Матч лиги · ' + E.time + ' · состав #' + cpCode(v.A, v.B) + '\n🔷 Команда A: ' + T(v.A) + '\n🔶 Команда B: ' + T(v.B) + '\nШансы ' + Math.round(v.pA * 100) + '/' + Math.round((1 - v.pA) * 100) + '. Ок — ставьте ✅, хотите поменяться — пишите.';
}

// Step 3: approve in chat
dash.draw('evApprove', el => {
  const E = window.cpE, cp = window.cp; el.replaceChildren(); const v = cpEvTeams(); if (!v) return;
  const pre = cp.el('pre', 'ev-msg', cpEvMsg()); el.append(pre);
  const row = cp.el('div', 'cp-row cp-gap');
  const c = cp.el('button', 'ev-tgbtn', '✈ Скопировать для Telegram'); c.type = 'button'; c.addEventListener('click', () => cpCopy(cpEvMsg(), 'Скопировано — кидай в чат на утверждение'));
  row.append(c, cp.el('span', 'cp-cap', 'Код #' + cpCode(v.A, v.B) + ' — по нему сайт потом узнает утверждённый состав'));
  el.append(row);
  const chk = cp.el('div', 'ev-checks');
  [['ok', '✅ Составы приняты в чате'], ['booked', '🖥 Места в клубе забронированы (вручную)']].forEach(([k, t]) => {
    const lab = cp.el('label', 'ev-check' + (E[k] ? ' on' : '')); const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!E[k];
    cb.addEventListener('change', () => { E[k] = cb.checked; cpRedraw(); }); lab.append(cb, document.createTextNode(' ' + t)); chk.append(lab);
  });
  el.append(chk, cp.el('p', 'cp-cap', 'Если в чате решили поменяться — правьте прямо сообщение в Telegram. На шаге «Матч» вставите финальную версию, и сайт возьмёт её.'));
  const go = cp.el('button', 'lb-main' + (E.ok ? ' go' : ''), E.ok ? 'К созданию матча →' : 'Ждём ✅ в чате'); go.type = 'button'; go.disabled = !E.ok; go.addEventListener('click', () => cpEvGo(4)); el.append(go);
});

// Step 4: paste approved teams → create match
function cpParseTeams(txt) {
  const Ld = dash.data('league'), byPid = cpEvNames(); const keys = [];
  Ld.data.forEach(r => [r.name, ...String(r.aliases || '').split(/[,;]\s*/)].map(x => x.trim().toLowerCase()).filter(x => x.length >= 2).forEach(k => keys.push([k, r.pid])));
  const find = tok => { const t = tok.trim().toLowerCase().replace(/^[^\wа-я]+|[^\wа-я#✚]+$/gi, ''); if (!t) return null; const ex = keys.find(([k]) => k === t); return ex ? ex[1] : null; };
  const lines = txt.split(/\n/); let A = null, B = null; const unknown = [];
  lines.forEach(l => {
    const m = l.match(/(?:🔷|команда\s*a|team\s*a|\bA\b)[^:]*:(.*)$/i), n = l.match(/(?:🔶|команда\s*b|team\s*b|\bB\b)[^:]*:(.*)$/i);
    const take = s => s.split(/,|;/).map(x => x.trim()).filter(Boolean).map(x => { const p = find(x); if (!p) unknown.push(x); return p; }).filter(Boolean);
    if (m && !A) A = take(m[1]); else if (n && !B) B = take(n[1]);
  });
  const code = (txt.match(/#([A-Z0-9]{4})/) || [])[1] || null;
  const errs = [];
  if (!A || !B) errs.push('Не нашёл строки «Команда A:» и «Команда B:»');
  else {
    if (A.length !== 5) errs.push('В команде A ' + A.length + ' из 5');
    if (B.length !== 5) errs.push('В команде B ' + B.length + ' из 5');
    const all = [...A, ...B]; if (new Set(all).size !== all.length) errs.push('Кто-то записан дважды');
  }
  if (unknown.length) errs.push('Не узнал: ' + unknown.join(', '));
  return {A, B, code, errs};
}
dash.draw('evPaste', el => {
  const E = window.cpE, cp = window.cp; el.replaceChildren();
  const box = el.closest('[data-evstep]'); const lobby = document.querySelector('.lb-wrap[data-evlobby]');
  if (lobby) lobby.classList.toggle('lb-off', !(E.step === 4 && E.final && E.created));
  if (E.created && E.final) {
    const r = cp.el('div', 'ev-locked'); r.append(cp.el('b', null, '🔒 Матч создан по составу #' + E.final.code), cp.el('span', 'cp-cap', 'Игроки заходят — сервер сам кидает каждого в свою команду.'));
    const re = cp.el('button', 'cp-btn', 'Вставить другие составы'); re.type = 'button'; re.addEventListener('click', () => { E.created = false; E.final = null; window.cpL = null; cpRedraw(); });
    r.append(re); el.append(r); return;
  }
  const ta = document.createElement('textarea'); ta.className = 'ev-ta'; ta.rows = 4; ta.placeholder = 'Вставь сюда утверждённое сообщение с составами из Telegram (то, где «⚔️ Матч лиги · состав #…»)'; ta.value = E.pasted || '';
  const row = cp.el('div', 'cp-row cp-gap');
  const ck = cp.el('button', 'cp-btn primary', 'Вставить составы'); ck.type = 'button';
  ck.addEventListener('click', () => { E.pasted = ta.value; const r = cpParseTeams(ta.value); E.parsed = r; cpRedraw(); });
  const demo = cp.el('button', 'cp-btn', 'Демо: взять из шага 3'); demo.type = 'button'; demo.addEventListener('click', () => { E.pasted = cpEvMsg(); E.parsed = cpParseTeams(E.pasted); cpRedraw(); });
  row.append(ck, demo); el.append(ta, row);
  const R = E.parsed;
  if (R) {
    if (R.errs.length) { const w = cp.el('div', 'ev-warn'); R.errs.forEach(x => w.append(cp.el('div', null, '⚠ ' + x))); el.append(w); }
    else {
      const byPid = cpEvNames(), str = p => window.cpStrengthOn(byPid[p], ''), avg = T => T.reduce((s, p) => s + str(p), 0) / 5, pA = 1 / (1 + Math.exp(-10 * (avg(R.A) - avg(R.B))));
      const real = cpCode(R.A, R.B), changed = R.code && R.code !== real;
      const info = cp.el('div', 'ev-okmsg');
      info.append(cp.el('b', null, '✓ Составы распознаны' + (R.code ? ' · #' + R.code : '')));
      if (changed) info.append(cp.el('div', 'ev-chg', 'В чате состав поменяли после баланса — берём версию из чата. Новые шансы: ' + Math.round(pA * 100) + '/' + Math.round((1 - pA) * 100)));
      el.append(info);
      const g = cp.el('div', 'ev-teams cp-mt'); g.append(cpEvTeamBox(cp, byPid, R.A, 'A', pA), cp.el('div', 'ev-vs', 'VS'), cpEvTeamBox(cp, byPid, R.B, 'B', 1 - pA)); el.append(g);
      const go = cp.el('button', 'lb-main go cp-mt', 'Создать матч с этими составами'); go.type = 'button';
      go.addEventListener('click', () => { E.final = {A: R.A, B: R.B, code: R.code || real, changed}; E.created = true; cpEvLobby(); cpRedraw(); setTimeout(() => { const l = document.querySelector('.lb-wrap[data-evlobby]'); if (l) l.scrollIntoView({block: 'start', behavior: 'smooth'}); }, 50); });
      el.append(go);
      return;
    }
  }
  const lock = cp.el('button', 'lb-main', 'Матч не создастся, пока нет составов'); lock.type = 'button'; lock.disabled = true; el.append(lock);
});
