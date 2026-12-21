// ---------- nights, "me", rank arrows, derbies, milestones ----------
window.cpNS = window.cpNS || {day: null};
window.cpPl = (n, a, b, c) => { const m = n % 10, h = n % 100; return n + ' ' + (m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c); };
window.cpMe = (function () { try { return localStorage.getItem('cpMe'); } catch (e) { return null; } })();
window.cpSetMe = function (pid) { window.cpMe = pid || null; try { pid ? localStorage.setItem('cpMe', pid) : localStorage.removeItem('cpMe'); } catch (e) {} ['meCard', 'ladderTable'].forEach(n => dash.draw(n)); };

// standings before the latest game day -> rank movement
window.cpRankMove = function () {
  const H = dash.data('eloHist'), L = dash.data('league');
  if (H.status !== 'ok' || L.status !== 'ok') return null;
  const days = [...new Set(H.data.map(h => window.cpDayKey(h.date)))].sort();
  const last = days[days.length - 1];
  const before = {};
  H.data.forEach(h => { if (window.cpDayKey(h.date) < last) before[h.pid] = h.elo; });
  const act = L.data.filter(r => r.games >= 5 && r.active && window.cpIsKTL(r));
  const nowRank = {}, prevRank = {};
  act.slice().sort((a, b) => b.elo - a.elo).forEach((r, i) => nowRank[r.pid] = i + 1);
  act.filter(r => before[r.pid] != null).sort((a, b) => before[b.pid] - before[a.pid]).forEach((r, i) => prevRank[r.pid] = i + 1);
  return {nowRank, prevRank, before, last};
};

// ----- "me" card -----
dash.draw('meCard', el => {
  const L = dash.data('league'), cp = window.cp; el.replaceChildren();
  if (L.status !== 'ok') return;
  const act = L.data.filter(r => r.games >= 5 && r.active && window.cpIsKTL(r)).slice().sort((a, b) => b.elo - a.elo);
  const me = window.cpMe && L.data.find(r => r.pid === window.cpMe);
  const pl5 = L.data.filter(r => r.games >= 5).slice().sort((a, b) => a.name.localeCompare(b.name));
  const pick = window.cpMePicker ? window.cpMePicker(pl5) : cp.el('span');
  if (!me) { const p = cp.el('p', 'cp-cap', window.cpMeVia && window.cpMeVia() === 'manual' ? 'Выбери себя — и здесь будет твоё место, очки за неделю и сколько осталось до соседа сверху.' : 'Войди через Steam — сайт сам узнает тебя по матчам и покажет твоё место, очки за неделю и сколько до соседа сверху.'); el.append(p, pick); return; }
  const H = dash.data('eloHist'), mv = window.cpRankMove();
  const i = act.findIndex(r => r.pid === me.pid);
  const head = cp.el('div', 'cp-me-head');
  head.append(cp.el('div', 'cp-me-name', me.name), cp.el('div', 'cp-me-rank', i >= 0 ? '#' + (i + 1) + ' среди активных' : 'не играл последние 60 дней')); { const mv0 = window.cpRankMove(); if (mv0 && mv0.prevRank[me.pid] && mv0.nowRank[me.pid]) { const d = mv0.prevRank[me.pid] - mv0.nowRank[me.pid]; if (d) head.lastChild.append(cp.el('span', 'cp-mv ' + (d > 0 ? 'cp-up' : 'cp-down'), (d > 0 ? ' ▲' : ' ▼') + Math.abs(d))); } }
  el.append(head);
  const k = cp.el('div', 'cp-kpis');
  const kpi = (v, l, d, cls) => { const b = cp.el('div', 'cp-kpi'); b.append(cp.el('div', 'v', v), cp.el('div', 'k', l)); if (d) b.append(cp.el('div', 'd ' + (cls || ''), d)); k.append(b); };
  let wk = 0, lastDay = 0;
  if (H.status === 'ok') {
    const maxD = H.data.reduce((m, h) => h.date > m ? h.date : m, '');
    const from = new Date(Date.parse(maxD) - 7 * 864e5).toISOString();
    H.data.forEach(h => { if (h.pid !== me.pid) return; if (h.date >= from) wk += h.delta; if (mv && window.cpDayKey(h.date) === mv.last) lastDay += h.delta; });
  }
  kpi(me.elo, 'очки');
  kpi(cp.sgn(wk, 0), 'за неделю', null);
  kpi(cp.sgn(lastDay, 0), 'последний вечер');
  kpi(cp.f2(me.form), 'форма', cp.sgn(me.form - me.rating), me.form >= me.rating ? 'cp-up' : 'cp-down');
  el.append(k);
  const t = cp.el('p', 'cp-me-target');
  if (i > 0) { const up = act[i - 1]; t.append(document.createTextNode('До ' + up.name + ' (#' + i + ') — ')); t.append(cp.el('b', null, (up.elo - me.elo) + ' очков')); t.append(document.createTextNode(', это примерно ' + window.cpPl(Math.max(1, Math.ceil((up.elo - me.elo) / 18)), 'удачная карта', 'удачные карты', 'удачных карт') + '.')); }
  else if (i === 0) { const dn = act[1]; t.append(document.createTextNode('Ты первый. Отрыв от ' + (dn ? dn.name : '—') + ': ')); t.append(cp.el('b', null, dn ? (me.elo - dn.elo) + ' очков' : '—')); }
  if (i >= 0 && i < act.length - 1 && i > 0) { const dn = act[i + 1]; t.append(document.createTextNode(' Сзади ' + dn.name + ', отставание ' + (me.elo - dn.elo) + '.')); }
  const open = cp.el('button', 'cp-btn', 'Мой профиль'); open.type = 'button'; open.addEventListener('click', () => window.cpGoPlayer(me.pid));
  const foot = cp.el('div', 'cp-me-foot'); foot.append(pick, open); el.append(t, foot);
});

// ----- nights -----
window.cpDays = function () { const P = dash.data('pm'); if (P.status !== 'ok') return []; return [...new Set(P.data.map(r => window.cpDayKey(r.date)))].sort().reverse(); };
window.cpOpenNight = function (day) { window.cpNS.day = day; window.cpOpen('nights'); ['nightSelect', 'nightAwards', 'nightSummary', 'nightMaps'].forEach(n => dash.draw(n)); };
dash.draw('nightSelect', sel => {
  const days = window.cpDays(), s = window.cpNS, P = dash.data('pm');
  if (!s.day && days.length) s.day = days[0];
  const cnt = {}; if (P.status === 'ok') P.data.forEach(r => { const d = window.cpDayKey(r.date); (cnt[d] = cnt[d] || new Set()).add(r.mid); });
  const wd = ['вс','пн','вт','ср','чт','пт','сб'];
  sel.replaceChildren(...days.map(d => new Option(d.slice(8, 10) + '.' + d.slice(5, 7) + '.' + d.slice(0, 4) + ' · ' + wd[new Date(d + 'T12:00:00Z').getUTCDay()] + ' · ' + window.cpPl(cnt[d] ? cnt[d].size : 0, 'карта', 'карты', 'карт'), d)));
  if (s.day) sel.value = s.day;
  sel.onchange = () => { s.day = sel.value; ['nightAwards', 'nightSummary', 'nightMaps'].forEach(n => dash.draw(n)); };
});
window.cpNight = function () {
  const P = dash.data('pm'), H = dash.data('eloHist'), Pl = dash.data('players'), Mt = dash.data('matches');
  if (P.status !== 'ok' || H.status !== 'ok' || Pl.status !== 'ok' || Mt.status !== 'ok' || !window.cpNS.day) return null;
  const names = {}; Pl.data.forEach(p => names[p.pid] = p.name);
  const rows = P.data.filter(r => window.cpDayKey(r.date) === window.cpNS.day);
  const mids = [...new Set(rows.map(r => r.mid))];
  const meta = {}; Mt.data.forEach(m => { if (mids.includes(m.mid)) meta[m.mid] = m; });
  const dl = {}; H.data.forEach(h => { if (mids.includes(h.mid)) dl[h.mid + '|' + h.pid] = h.delta; });
  mids.sort((a, b) => (meta[a] ? meta[a].date : '') < (meta[b] ? meta[b].date : '') ? -1 : 1);
  return {rows, mids, meta, dl, names};
};
dash.draw('nightSummary', el => {
  const N = window.cpNight(), cp = window.cp; el.replaceChildren(); if (!N) return;
  const by = {};
  N.rows.forEach(r => { const x = by[r.pid] || (by[r.pid] = {pid: r.pid, n: 0, w: 0, rt: 0, k: 0, d: 0, delta: 0, sw: 0}); x.n++; x.sw += r.swing || 0; x.w += r.won; x.rt += r.rating; x.k += r.k; x.d += r.d; x.delta += N.dl[r.mid + '|' + r.pid] || 0; });
  const tbl = cp.el('table', 'cp-table'); const th = tbl.createTHead().insertRow();
  ['#', 'Игрок', 'Победы', 'Рейтинг', 'Swing', 'K/D', 'Очки ±'].forEach((h, j) => { const c = document.createElement('th'); c.textContent = h; if (j === 1) c.className = 'l'; th.append(c); });
  const tb = tbl.createTBody();
  Object.values(by).sort((a, b) => b.rt / b.n - a.rt / a.n).forEach((x, i) => {
    const tr = tb.insertRow();
    [i === 0 ? '👑' : i + 1, N.names[x.pid], x.w + '/' + x.n, cp.f2(x.rt / x.n), (x.sw / x.n >= 0 ? '+' : '') + (x.sw / x.n).toFixed(1) + '%', x.k + '/' + x.d, cp.sgn(x.delta, 0)].forEach((v, j) => {
      const td = tr.insertCell(); td.textContent = v; if (j === 1) { td.className = 'l'; td.style.cursor = 'pointer'; td.addEventListener('click', () => window.cpGoPlayer(x.pid)); } if (j === 6) td.className = x.delta >= 0 ? 'cp-up' : 'cp-down';
    });
  });
  const wrap = cp.el('div', 'cp-tablewrap'); wrap.append(tbl); el.append(wrap);
});
dash.draw('nightMaps', el => {
  const N = window.cpNight(), cp = window.cp; el.replaceChildren(); if (!N) return;
  N.mids.forEach((mid, idx) => {
    const m = N.meta[mid] || {}; const R = N.rows.filter(r => r.mid === mid);
    const card = cp.el('div', 'cp-night-map');
    const hd = cp.el('div', 'cp-night-h');
    hd.append(cp.el('b', null, 'Карта ' + (idx + 1) + ' · ' + (m.map || '')), cp.el('span', 'cp-night-score', (m.score_a ?? '?') + ' : ' + (m.score_b ?? '?')), cp.el('span', 'cp-cap', (m.plat || '') + ' · ' + (m.date ? d3.utcFormat('%H:%M')(new Date(Date.parse(m.date) + 5 * 3600e3)) : '')));
    card.append(hd);
    ['A', 'B'].forEach(T => {
      const tbl = cp.el('table', 'cp-table cp-small'); const th = tbl.createTHead().insertRow();
      const won = R.find(r => r.team === T && r.won);
      [(won ? '🏆 ' : '') + 'Команда ' + T, 'K', 'D', 'A', 'ADR', 'Swing', 'Рейт.', '±'].forEach((h, j) => { const c = document.createElement('th'); c.textContent = h; if (j === 0) c.className = 'l'; th.append(c); });
      const tb = tbl.createTBody();
      R.filter(r => r.team === T).sort((a, b) => b.rating - a.rating).forEach(r => {
        const tr = tb.insertRow(); const dlt = N.dl[mid + '|' + r.pid] || 0;
        [N.names[r.pid], r.k, r.d, r.a, cp.f0(r.adr), (r.swing_est ? '~' : '') + (r.swing >= 0 ? '+' : '') + (r.swing ?? 0).toFixed(1) + '%', cp.f2(r.rating), cp.sgn(dlt, 0)].forEach((v, j) => { const td = tr.insertCell(); td.textContent = v; if (j === 0) td.className = 'l'; if (j === 5) td.className = (r.swing || 0) >= 0 ? 'cp-up' : 'cp-down'; if (j === 7) td.className = dlt >= 0 ? 'cp-up' : 'cp-down'; });
      });
      const w = cp.el('div', 'cp-tablewrap'); w.append(tbl); card.append(w);
    });
    el.append(card);
  });
});

// ----- derbies -----
dash.draw('derbies', el => {
  const P = dash.data('pm'), L = dash.data('league'), cp = window.cp; el.replaceChildren();
  if (P.status !== 'ok' || L.status !== 'ok') return;
  const ok = new Set(L.data.filter(r => r.games >= 30).map(r => r.pid)); const names = {}; L.data.forEach(r => names[r.pid] = r.name);
  const byM = {}; P.data.forEach(r => { if (ok.has(r.pid)) (byM[r.mid] = byM[r.mid] || []).push(r); });
  const D = {};
  Object.values(byM).forEach(g => { for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) { const a = g[i], b = g[j]; if (a.team === b.team) continue; const [x, y] = a.pid < b.pid ? [a, b] : [b, a]; const k = x.pid + '|' + y.pid; const e = D[k] || (D[k] = {a: x.pid, b: y.pid, n: 0, wa: 0, last: ''}); e.n++; e.wa += x.won; if (x.date > e.last) e.last = x.date; } });
  const list = Object.values(D).filter(e => e.n >= 40).sort((p, q) => q.n - p.n).slice(0, 12);
  const tb = el; list.forEach(e => {
    const tr = tb.insertRow(); const wb = e.n - e.wa; const lead = e.wa === wb ? 'ничья' : (e.wa > wb ? names[e.a] : names[e.b]) + ' +' + Math.abs(e.wa - wb);
    [names[e.a], e.wa + ' : ' + wb, names[e.b], e.n, lead].forEach((v, j) => { const td = tr.insertCell(); td.textContent = v; if (j === 0 || j === 2 || j === 4) td.className = 'l'; if (j === 1) td.className = 'cp-derby-score'; });
  });
});

// ----- milestones -----
dash.draw('milestones', el => {
  const P = dash.data('pm'), H = dash.data('eloHist'), L = dash.data('league'), cp = window.cp; el.replaceChildren();
  if (P.status !== 'ok' || H.status !== 'ok' || L.status !== 'ok') return;
  const names = {}; L.data.forEach(r => names[r.pid] = r.name);
  const reg = new Set(L.data.filter(r => r.games >= 30).map(r => r.pid));
  const ev = [];
  const rows = P.data.slice().sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.mid < b.mid ? -1 : 1));
  const cnt = {}, streak = {}, aces = {}, runEv = {};
  rows.forEach(r => {
    if (!reg.has(r.pid)) return;
    cnt[r.pid] = (cnt[r.pid] || 0) + 1;
    if (cnt[r.pid] % 100 === 0) ev.push({date: r.date, pid: r.pid, e: '🏟️', t: cnt[r.pid] + '-я карта в лиге'});
    streak[r.pid] = r.won ? (streak[r.pid] || 0) + 1 : 0;
    if (streak[r.pid] >= 5) { const x = runEv[r.pid]; if (x) { x.date = r.date; x.t = streak[r.pid] + ' побед подряд'; } else ev.push(runEv[r.pid] = {date: r.date, pid: r.pid, e: '🔥', t: '5 побед подряд'}); }
    if (!r.won) runEv[r.pid] = null;
    if (r.k5) { aces[r.pid] = (aces[r.pid] || 0) + r.k5; if (aces[r.pid] === r.k5) ev.push({date: r.date, pid: r.pid, e: '💥', t: 'первый эйс в лиге (' + r.map + ')'}); else if ([5, 10, 15, 20, 25, 30].some(x => aces[r.pid] - r.k5 < x && aces[r.pid] >= x)) ev.push({date: r.date, pid: r.pid, e: '💥', t: aces[r.pid] + '-й эйс'}); }
  });
  const peak = {};
  H.data.forEach(h => { if (!reg.has(h.pid)) return; const lv = Math.floor(h.elo / 100) * 100; if (lv >= 1200 && (peak[h.pid] == null || lv > peak[h.pid])) { if (peak[h.pid] != null) ev.push({date: h.date, pid: h.pid, e: '📈', t: 'впервые ' + lv + '+ очков'}); peak[h.pid] = lv; } else if (peak[h.pid] == null) peak[h.pid] = Math.max(lv, 1100); });
  ev.sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 20).forEach(x => {
    const li = cp.el('li'); li.append(cp.el('span', 'cp-date', cp.date(x.date)));
    const body = cp.el('span'); body.append(cp.el('span', 'cp-tag', x.e)); const who = cp.el('b', null, names[x.pid]); who.style.cursor = 'pointer'; who.addEventListener('click', () => window.cpGoPlayer(x.pid)); body.append(who, document.createTextNode(' — ' + x.t)); li.append(body); el.append(li);
  });
});
