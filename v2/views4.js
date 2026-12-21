// ---------- recent period recap (3 game days / week / month) ----------
window.cpPS = window.cpPS || {per: 'days3'};
// a "game day" is the Almaty evening: shift by +5h (UTC+5) and −6h so late-night maps count to the same evening
window.cpDayKey = iso => new Date(Date.parse(iso) - 3600e3).toISOString().slice(0, 10);
window.cpPeriod = function (perArg) {
  const P = dash.data('pm'), H = dash.data('eloHist'), Pl = dash.data('players');
  if (P.status !== 'ok' || H.status !== 'ok' || Pl.status !== 'ok') return null;
  const per = perArg || window.cpPS.per;
  const maxD = P.data.reduce((m, r) => r.date > m ? r.date : m, '');
  let rows, label;
  if (per.startsWith('day:')) {
    const d = per.slice(4);
    rows = P.data.filter(r => window.cpDayKey(r.date) === d);
    label = d.slice(8, 10) + '.' + d.slice(5, 7);
  } else if (per === 'days3') {
    const days = [...new Set(P.data.map(r => window.cpDayKey(r.date)))].sort().slice(-3);
    rows = P.data.filter(r => days.includes(window.cpDayKey(r.date)));
    label = days.map(d => d.slice(8, 10) + '.' + d.slice(5, 7)).join(', ');
  } else if (per === 'week') {
    const from = new Date(Date.parse(maxD) - 7 * 864e5).toISOString();
    rows = P.data.filter(r => r.date >= from);
    label = window.cp.date(from) + ' – ' + window.cp.date(maxD);
  } else {
    // calendar-month seasons by Almaty game day: this month or the previous one
    const cur = window.cpDayKey(maxD).slice(0, 7);
    let y = +cur.slice(0, 4), mo = +cur.slice(5, 7);
    if (per === 'prevmonth') { mo -= 1; if (mo === 0) { mo = 12; y -= 1; } }
    const key = y + '-' + String(mo).padStart(2, '0');
    rows = P.data.filter(r => window.cpDayKey(r.date).slice(0, 7) === key);
    label = 'Сезон: ' + window.cp.monthName(key).toLowerCase();
  }
  const mids = new Set(rows.map(r => r.mid));
  const names = {}; Pl.data.forEach(p => names[p.pid] = p.name);
  const by = {};
  rows.forEach(r => {
    const x = by[r.pid] || (by[r.pid] = {pid: r.pid, name: names[r.pid], n: 0, rt: 0, w: 0, k: 0, d: 0, a: 0, adrR: 0, R: 0, aces: 0, k4: 0, hs: 0, best: null, delta: 0, clutch: 0});
    x.n++; x.rt += r.rating; x.w += r.won; x.k += r.k; x.d += r.d; x.a += r.a; x.adrR += r.adr * r.R; x.R += r.R; x.aces += r.k5; x.k4 += r.k4; x.hs += r.hs * r.k / 100; x.clutch += r.clutch;
    if (!x.best || r.rating > x.best.rating) x.best = r;
  });
  H.data.forEach(h => { if (mids.has(h.mid) && by[h.pid]) by[h.pid].delta += h.delta; });
  const list = Object.values(by).map(x => ({...x, rating: x.rt / x.n, adr: x.adrR / x.R, kd: x.d ? x.k / x.d : null, winrate: x.w / x.n * 100, hsp: x.k ? x.hs / x.k * 100 : 0}));
  return {rows, list, maps: mids.size, label};
};
dash.draw('perLabel', el => { const p = window.cpPeriod(); el.textContent = p ? p.label + ' · ' + p.maps + ' карт' : '—'; });
window.cpRenderAwards = function (el, p, w) {
  const cp = window.cp; el.replaceChildren(); if (!p || !p.list.length) return;
  const minN = Math.max(2, Math.ceil(p.maps * 0.4));
  const reg = p.list.filter(x => x.n >= minN);
  const top = (arr, f) => arr.slice().sort((a, b) => f(b) - f(a))[0];
  const b = (e, t, v, s, pid) => { const d = cp.el('div', 'cp-badge'); d.append(cp.el('div', 'e', e), cp.el('div', 'k', t), cp.el('div', 'v', v), cp.el('div', 'k', s || '')); if (pid) { d.style.cursor = 'pointer'; d.addEventListener('click', () => window.cpGoPlayer(pid)); } el.append(d); };
  if (reg.length) {
    const m = top(reg, x => x.rating); b('👑', 'MVP ' + w, m.name, 'рейтинг ' + cp.f2(m.rating) + ' · ' + m.n + ' игр', m.pid);
    const up = top(reg, x => x.delta); b('📈', 'Больше всех очков', up.name, cp.sgn(up.delta, 0) + ' очков лиги', up.pid);
    const dn = top(reg, x => -x.delta); b('📉', 'Больше всех потерял', dn.name, cp.sgn(dn.delta, 0) + ' очков лиги', dn.pid);
    const ent = top(reg, x => x.adr); b('💢', 'Больше всех урона', ent.name, 'ADR ' + cp.f0(ent.adr), ent.pid);
  }
  const g = p.list.map(x => x.best).filter(Boolean).sort((a, c) => c.rating - a.rating)[0];
  if (g) b('⭐', 'Игра ' + w, (p.list.find(x => x.pid === g.pid) || {}).name, cp.f2(g.rating) + ' · ' + g.k + '/' + g.d + ' · ' + g.map, g.pid);
  const fr = top(p.list, x => x.k); b('🔫', 'Больше всех киллов', fr.name, fr.k + ' за ' + fr.n + ' игр', fr.pid);
  const ac = top(p.list, x => x.aces * 10 + x.k4); if (ac && (ac.aces || ac.k4)) b('💥', 'Мультикиллы', ac.name, (ac.aces ? ac.aces + ' эйс · ' : '') + ac.k4 + '× 4k', ac.pid);
  const cl = top(p.list, x => x.clutch); if (cl && cl.clutch) b('🧠', 'Клатч-мастер', cl.name, cl.clutch + ' клатч(а)', cl.pid);
  if (reg.length) { const feed = top(reg, x => x.d / x.n); b('🍗', 'Кормилец (антинаграда)', feed.name, (feed.d / feed.n).toFixed(1) + ' смертей за игру', feed.pid); }
};
dash.draw('perAwards', el => window.cpRenderAwards(el, window.cpPeriod(), 'периода'));
dash.draw('nightAwards', el => { const d = window.cpNS && window.cpNS.day || (window.cpDays && window.cpDays()[0]); window.cpRenderAwards(el, d ? window.cpPeriod('day:' + d) : null, 'вечера'); });
dash.draw('perTable', el => {
  const p = window.cpPeriod(), cp = window.cp; el.replaceChildren(); if (!p) return;
  p.list.filter(x => x.n >= 2).sort((a, b) => b.rating - a.rating).forEach((x, i) => {
    const tr = el.insertRow();
    [i + 1, x.name, x.n, cp.f2(x.rating), cp.pct(x.winrate), cp.sgn(x.delta, 0), cp.f2(x.kd), cp.f0(x.adr), cp.f0(x.hsp) + '%'].forEach((v, j) => {
      const td = tr.insertCell(); td.textContent = v; if (j === 1) { td.className = 'l'; td.style.cursor = 'pointer'; td.addEventListener('click', () => window.cpGoPlayer(x.pid)); }
      if (j === 5) td.className = x.delta >= 0 ? 'cp-up' : 'cp-down';
    });
  });
});
dash.draw('dayRecaps', el => {
  const P = dash.data('pm'), Pl = dash.data('players'), cp = window.cp; el.replaceChildren();
  if (P.status !== 'ok' || Pl.status !== 'ok') return;
  const names = {}; Pl.data.forEach(p => names[p.pid] = p.name);
  const days = [...new Set(P.data.map(r => window.cpDayKey(r.date)))].sort().slice(-3).reverse();
  days.forEach(day => {
    const R = P.data.filter(r => window.cpDayKey(r.date) === day);
    const maps = [...new Set(R.map(r => r.mid))];
    const by = {}; R.forEach(r => { const x = by[r.pid] || (by[r.pid] = {pid: r.pid, n: 0, rt: 0, k: 0, d: 0}); x.n++; x.rt += r.rating; x.k += r.k; x.d += r.d; });
    const L = Object.values(by).map(x => ({...x, avg: x.rt / x.n}));
    const mvp = L.slice().sort((a, b) => b.avg - a.avg)[0], worst = L.slice().sort((a, b) => a.avg - b.avg)[0];
    const best = R.slice().sort((a, b) => b.rating - a.rating)[0];
    const mapsList = [...new Set(R.map(r => r.map))].join(', ');
    const card = cp.el('div', 'cp-day');
    const dt = new Date(day + 'T12:00:00Z');
    const wd = ['вс','пн','вт','ср','чт','пт','сб'][dt.getUTCDay()];
    card.append(cp.el('div', 'cp-day-d', day.slice(8, 10) + '.' + day.slice(5, 7) + ' · ' + wd), cp.el('div', 'cp-day-m', maps.length + ' карт · ' + mapsList));
    const ul = cp.el('ul', 'cp-day-l');
    const li = (k, v) => { const x = cp.el('li'); x.append(cp.el('span', null, k), cp.el('b', null, v)); ul.append(x); };
    li('MVP дня', names[mvp.pid] + ' · ' + cp.f2(mvp.avg));
    li('Лучшая игра', names[best.pid] + ' · ' + best.k + '/' + best.d + ' · ' + cp.f2(best.rating));
    li('Самый тяжёлый вечер', names[worst.pid] + ' · ' + cp.f2(worst.avg));
    li('Игроков', String(L.length));
    card.append(ul);
    const ob = cp.el('button', 'cp-btn cp-mt', 'Весь вечер →'); ob.type = 'button'; ob.addEventListener('click', () => window.cpOpenNight(day)); card.append(ob);
    el.append(card);
  });
});
document.querySelectorAll('.cp-per').forEach(b => b.addEventListener('click', () => {
  window.cpPS.per = b.getAttribute('data-p');
  document.querySelectorAll('.cp-per').forEach(x => x.classList.toggle('on', x === b));
  ['perLabel', 'perAwards', 'perTable'].forEach(n => dash.draw(n));
}));
