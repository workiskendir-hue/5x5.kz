// ---------- header ----------
dash.draw('firstDate', el => { const M = dash.data('matches'); el.textContent = M.status === 'ok' && M.data[0] ? window.cp.date(M.data[0].date) : '—'; });
dash.draw('nMatches', el => { const T = dash.data('leagueTotals'); el.textContent = T.status === 'ok' && T.data[0] ? T.data[0].matches : '—'; });
dash.draw('leaderName', el => { const L = dash.data('league'); el.textContent = L.status === 'ok' && L.data[0] ? L.data[0].name : '—'; });
dash.draw('leaderElo', el => { const L = dash.data('league'); el.textContent = L.status === 'ok' && L.data[0] ? L.data[0].elo : '—'; });

const cpFail = (el, msg) => { el.replaceChildren(); el.append(window.cp.el('li', 'cp-cap', msg || 'Не удалось загрузить данные.')); };

// ---------- home ----------
function cpFormList(el, dir) {
  const L = dash.data('league'), cp = window.cp;
  if (L.status === 'error') return cpFail(el);
  if (L.status !== 'ok') { el.replaceChildren(); return; }
  const rows = L.data.filter(r => r.n30 >= 5 && r.r30 != null).map(r => ({...r, diff: r.r30 - r.rating}))
    .sort((a, b) => dir * (b.diff - a.diff)).slice(0, 5);
  el.replaceChildren();
  if (!rows.length) { el.append(cp.el('li', 'cp-cap', 'За последние 30 дней мало матчей.')); return; }
  rows.forEach(r => {
    const li = cp.li2(r.name, cp.f2(r.r30) + ' (' + cp.sgn(r.diff) + ')', r.diff >= 0 ? 'cp-up' : 'cp-down');
    li.style.cursor = 'pointer'; li.addEventListener('click', () => window.cpGoPlayer(r.pid)); el.append(li);
  });
}
dash.draw('hotList', el => cpFormList(el, 1));
dash.draw('coldList', el => cpFormList(el, -1));

window.cpLatestMonth = function (pm) {
  const months = {}; pm.forEach(r => { const m = r.date.slice(0, 7); months[m] = (months[m] || 0) + 1; });
  const list = Object.keys(months).sort();
  // a month counts once it has at least 100 player-rows (10 maps)
  for (let i = list.length - 1; i >= 0; i--) if (months[list[i]] >= 100) return list[i];
  return list[list.length - 1];
};
window.cpMonthTable = function (pm, month, hist, names) {
  const rows = pm.filter(r => r.date.slice(0, 7) === month);
  const by = {};
  rows.forEach(r => { const x = by[r.pid] || (by[r.pid] = {pid: r.pid, n: 0, rt: 0, w: 0, k: 0, d: 0, adr: 0, R: 0, aces: 0, k4: 0, delta: 0}); x.n++; x.rt += r.rating; x.w += r.won; x.k += r.k; x.d += r.d; x.adr += r.adr * r.R; x.R += r.R; x.aces += r.k5; x.k4 += r.k4; });
  (hist || []).forEach(h => { if (h.date.slice(0, 7) === month && by[h.pid]) by[h.pid].delta += h.delta; });
  return Object.values(by).map(x => ({...x, name: names[x.pid] || x.pid, rating: x.rt / x.n, winrate: x.w / x.n * 100, kd: x.d ? x.k / x.d : null, adr: x.adr / x.R}));
};
dash.draw('mvpMonth', el => { const P = dash.data('pm'); el.textContent = P.status === 'ok' ? window.cp.monthName(window.cpLatestMonth(P.data)).toLowerCase() : '—'; });
dash.draw('mvpList', el => {
  const P = dash.data('pm'), Pl = dash.data('players'), cp = window.cp;
  if (P.status === 'error') return cpFail(el);
  if (P.status !== 'ok' || Pl.status !== 'ok') { el.replaceChildren(); return; }
  const names = {}; Pl.data.forEach(p => names[p.pid] = p.name);
  const t = window.cpMonthTable(P.data, window.cpLatestMonth(P.data), null, names).filter(x => x.n >= 5).sort((a, b) => b.rating - a.rating).slice(0, 5);
  el.replaceChildren();
  t.forEach((r, i) => { const li = cp.li2((i === 0 ? '👑 ' : '') + r.name, cp.f2(r.rating) + ' · ' + r.n + ' м.'); li.style.cursor = 'pointer'; li.addEventListener('click', () => window.cpGoPlayer(r.pid)); el.append(li); });
});

dash.draw('feed', el => {
  const E = dash.data('events'), cp = window.cp;
  if (E.status === 'error') return cpFail(el);
  if (E.status !== 'ok') { el.replaceChildren(); return; }
  el.replaceChildren();
  E.data.slice(0, 25).forEach(e => {
    const li = cp.el('li');
    const d = cp.el('span', 'cp-date', cp.date(e.date)); d.style.cursor = 'pointer'; d.title = 'Открыть вечер'; d.addEventListener('click', () => window.cpOpenNight(window.cpDayKey(e.date)));
    const body = cp.el('span');
    e.tags.split(' · ').forEach(t => body.append(cp.el('span', 'cp-tag', t)));
    const who = cp.el('b', null, e.name); who.style.cursor = 'pointer'; who.addEventListener('click', () => window.cpGoPlayer(e.pid));
    body.append(who, document.createTextNode(' · ' + e.map + ' · ' + e.k + '/' + e.d + ' · ' + (e.won ? 'победа' : 'поражение')));
    li.append(d, body); el.append(li);
  });
});

function cpDuos(el, best) {
  const P = dash.data('pairs'), cp = window.cp;
  if (P.status === 'error') return cpFail(el);
  if (P.status !== 'ok') { el.replaceChildren(); return; }
  const rows = P.data.filter(p => p.games >= 20).slice().sort((a, b) => best ? b.winrate - a.winrate : a.winrate - b.winrate).slice(0, 5);
  el.replaceChildren();
  rows.forEach(p => el.append(cp.li2(p.a_name + ' + ' + p.b_name, cp.pct(p.winrate) + ' из ' + p.games, best ? 'cp-up' : 'cp-down')));
}
dash.draw('topDuos', el => cpDuos(el, true));
dash.draw('badDuos', el => cpDuos(el, false));

// ---------- ladder ----------
dash.draw('ladderTable', el => {
  const L = dash.data('league'), s = window.cpS, cp = window.cp;
  el.replaceChildren();
  if (L.status === 'error') { const td = el.insertRow().insertCell(); td.colSpan = 17; td.textContent = 'Не удалось загрузить данные.'; return; }
  if (L.status !== 'ok') return;
  const {key, dir} = s.sort;
  const rows = L.data.filter(r => r.games >= 5 && (!s.activeOnly || r.active) && (s.club === 'all' || window.cpIsKTL(r))).sort((a, b) => {
    const x = a[key], y = b[key]; if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1;
    return (typeof x === 'string' ? x.localeCompare(y) : x - y) * dir;
  });
  rows.forEach((r, i) => {
    const tr = el.insertRow(); tr.setAttribute('data-key', encodeURIComponent(r.pid)); if (!r.active) tr.className = 'cp-old';
    tr.insertCell().textContent = i + 1;
    const nm = tr.insertCell(); nm.className = 'l'; const a = cp.el('a', null, r.name); a.href = '#player'; a.addEventListener('click', ev => { ev.preventDefault(); window.cpGoPlayer(r.pid); }); nm.append(a); if (!window.cpIsKTL(r)) nm.append(cp.el('span', 'cp-guest', 'гость'));
    const mv = window.cpRankMove && window.cpRankMove();
    if (mv && mv.prevRank[r.pid] && mv.nowRank[r.pid]) { const d = mv.prevRank[r.pid] - mv.nowRank[r.pid]; if (d) nm.append(cp.el('span', 'cp-mv ' + (d > 0 ? 'cp-up' : 'cp-down'), (d > 0 ? ' ▲' : ' ▼') + Math.abs(d))); }
    if (r.pid === window.cpMe) tr.classList.add('cp-meRow');
    const cells = [['role', r.role, 'l'], ['elo', r.elo], ['rating', cp.f2(r.rating)], ['form', cp.f2(r.form)], ['r30', r.n30 >= 3 ? cp.f2(r.r30) : '—'],
      ['games', r.games], ['winrate', cp.pct(r.winrate)], ['kd', cp.f2(r.kd)], ['adr', cp.f0(r.adr)], ['hs', cp.f0(r.hs)], ['kast', cp.f0(r.kast)],
      ['entry', cp.pct(r.entry)], ['clutches', r.clutches], ['faceit', r.faceit || '—'], ['last_played', cp.date(r.last_played)]];
    cells.forEach(([k, v, cls]) => {
      const td = tr.insertCell(); td.textContent = v; if (cls) td.className = cls;
      if ((k === 'form' || k === 'r30') && r[k] != null && !(k === 'r30' && r.n30 < 3)) { const d = r[k] - r.rating; if (Math.abs(d) >= 0.05) td.className = d > 0 ? 'cp-up' : 'cp-down'; }
    });
  });
});

// ---------- seasons ----------
dash.draw('monthSelect', sel => {
  const P = dash.data('pm'), s = window.cpS, cp = window.cp;
  const months = P.status === 'ok' ? [...new Set(P.data.map(r => r.date.slice(0, 7)))].sort().reverse() : [];
  if (!s.month && P.status === 'ok') s.month = window.cpLatestMonth(P.data);
  sel.replaceChildren(...months.map(m => new Option(cp.monthName(m), m)));
  if (s.month) sel.value = s.month;
  sel.onchange = () => { s.month = sel.value; dash.draw('seasonTable'); dash.draw('seasonAwards'); };
});
window.cpSeasonRows = function () {
  const P = dash.data('pm'), H = dash.data('eloHist'), Pl = dash.data('players');
  if (P.status !== 'ok' || H.status !== 'ok' || Pl.status !== 'ok' || !window.cpS.month) return null;
  const names = {}; Pl.data.forEach(p => names[p.pid] = p.name);
  return window.cpMonthTable(P.data, window.cpS.month, H.data, names).filter(x => x.n >= 3);
};
dash.draw('seasonTable', el => {
  const cp = window.cp; el.replaceChildren();
  if (cp.failed('pm', 'eloHist')) { const td = el.insertRow().insertCell(); td.colSpan = 10; td.textContent = 'Не удалось загрузить данные.'; return; }
  const rows = window.cpSeasonRows(); if (!rows) return;
  rows.sort((a, b) => b.rating - a.rating).forEach((r, i) => {
    const tr = el.insertRow();
    const v = [i + 1, r.name, r.n, cp.f2(r.rating), cp.pct(r.winrate), cp.sgn(r.delta, 0), cp.f2(r.kd), cp.f0(r.adr), r.aces || '', r.k4 || ''];
    v.forEach((x, j) => { const td = tr.insertCell(); td.textContent = x; if (j === 1) td.className = 'l'; if (j === 5) td.className = r.delta >= 0 ? 'cp-up' : 'cp-down'; });
  });
});
function cpBadge(el, e, title, value, who) {
  const cp = window.cp, b = cp.el('div', 'cp-badge');
  b.append(cp.el('div', 'e', e), cp.el('div', 'k', title), cp.el('div', 'v', value), cp.el('div', 'k', who || ''));
  el.append(b);
}
dash.draw('seasonAwards', el => {
  const cp = window.cp; el.replaceChildren();
  const rows = window.cpSeasonRows(); if (!rows || !rows.length) return;
  const reg = rows.filter(r => r.n >= 5);
  const top = (arr, f) => arr.slice().sort((a, b) => f(b) - f(a))[0];
  if (reg.length) {
    const mvp = top(reg, r => r.rating); cpBadge(el, '👑', 'MVP месяца', cp.f2(mvp.rating), mvp.name + ', ' + mvp.n + ' карт');
    const climb = top(reg, r => r.delta); cpBadge(el, '📈', 'Больше всех очков', cp.sgn(climb.delta, 0), climb.name);
    const fall = top(reg, r => -r.delta); cpBadge(el, '📉', 'Больше всех потерял', cp.sgn(fall.delta, 0), fall.name);
    const win = top(reg, r => r.winrate); cpBadge(el, '✅', 'Лучший винрейт', cp.pct(win.winrate), win.name);
  }
  const ace = top(rows, r => r.aces); if (ace && ace.aces) cpBadge(el, '💥', 'Больше всех эйсов', ace.aces, ace.name);
  const grind = top(rows, r => r.n); cpBadge(el, '🎮', 'Больше всех матчей', grind.n, grind.name);
});
dash.draw('hallOfFame', el => {
  const P = dash.data('pm'), L = dash.data('league'), Pl = dash.data('players'), cp = window.cp;
  el.replaceChildren();
  if (P.status !== 'ok' || L.status !== 'ok' || Pl.status !== 'ok') return;
  const names = {}; Pl.data.forEach(p => names[p.pid] = p.name);
  const best = (f) => P.data.reduce((m, r) => (m == null || f(r) > f(m)) ? r : m, null);
  const k = best(r => r.k); cpBadge(el, '🔫', 'Больше всех киллов за матч', k.k, names[k.pid] + ', ' + k.map + ', ' + cp.date(k.date));
  const rt = best(r => r.rating); cpBadge(el, '⭐', 'Лучший рейтинг за матч', cp.f2(rt.rating), names[rt.pid] + ', ' + rt.map + ', ' + cp.date(rt.date));
  const adr = best(r => r.adr); cpBadge(el, '💢', 'Больше всех урона (ADR)', cp.f0(adr.adr), names[adr.pid] + ', ' + adr.map);
  const top = f => L.data.filter(r => r.games >= 30).slice().sort((a, b) => f(b) - f(a))[0];
  const a = top(r => r.aces); cpBadge(el, '💥', 'Король эйсов', a.aces, a.name);
  const c = top(r => r.clutches); cpBadge(el, '🧠', 'Главный клатчер', c.clutches, c.name);
  const s = top(r => r.best_streak); cpBadge(el, '🔥', 'Самая длинная серия побед', s.best_streak, s.name);
  const g = top(r => r.games); cpBadge(el, '🏟️', 'Ветеран лиги', g.games + ' карт', g.name);
  const hs = top(r => r.hs); cpBadge(el, '🎯', 'Лучший HS %', cp.f0(hs.hs) + '%', hs.name);
});
