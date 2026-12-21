// ---------- player profile ----------
window.cpCur = function () {
  const L = dash.data('league'), s = window.cpS;
  if (L.status !== 'ok') return null;
  if (!s.player || !L.data.find(r => r.pid === s.player)) s.player = L.data[0] && L.data[0].pid;
  return L.data.find(r => r.pid === s.player);
};
function cpPlayerOptions(sel, cur, onPick) {
  const L = dash.data('league');
  const rows = L.status === 'ok' ? L.data.filter(r => r.games >= 5).slice().sort((a, b) => a.name.localeCompare(b.name)) : [];
  sel.replaceChildren(...rows.map(r => new Option(r.name + ' (' + r.games + ')', r.pid)));
  if (cur) sel.value = cur;
  sel.onchange = () => onPick(sel.value);
}
const CP_PLAYER_DRAWS = ['playerAliases','playerKpis','eloChart','playerMaps','playerSides','playerWeapons','playerMates','playerNemesis','playerVictims','playerBadges','playerLast'];
dash.draw('playerSelect', sel => { const r = window.cpCur(); cpPlayerOptions(sel, r && r.pid, v => { window.cpS.player = v; CP_PLAYER_DRAWS.forEach(n => dash.draw(n)); }); });
dash.draw('playerAliases', el => {
  const r = window.cpCur(); if (!r) { el.textContent = '—'; return; }
  el.textContent = (r.aliases ? 'Другие ники: ' + r.aliases + ' · ' : '') + 'Роль: ' + r.role + ' · играет с ' + window.cp.date(r.first_played);
});
dash.draw('playerKpis', el => {
  const r = window.cpCur(), cp = window.cp; el.replaceChildren(); if (!r) return;
  const L = dash.data('league').data; const rank = L.findIndex(x => x.pid === r.pid) + 1;
  const k = (v, label, d, dcls) => { const b = cp.el('div', 'cp-kpi'); b.append(cp.el('div', 'v', v), cp.el('div', 'k', label)); if (d) b.append(cp.el('div', 'd ' + (dcls || ''), d)); el.append(b); };
  k(r.elo, 'очки лиги', '#' + rank + ' из ' + L.length);
  k(cp.f2(r.rating), 'рейтинг за всё время');
  k(cp.f2(r.form), 'текущая форма', cp.sgn(r.form - r.rating) + ' к рейтингу', r.form >= r.rating ? 'cp-up' : 'cp-down');
  k(r.n30 >= 3 ? cp.f2(r.r30) : '—', '30 дней', r.n30 + ' карт');
  k(r.games, 'карт сыграно', cp.pct(r.winrate) + ' побед');
  k(cp.f2(r.kd), 'K/D', 'ADR ' + cp.f0(r.adr));
  k(cp.pct(r.entry), 'энтри', r.fk + ' первых киллов');
  k(r.faceit || '—', 'уровень Faceit');
});
dash.draw('eloChart', el => {
  const H = dash.data('eloHist'), r = window.cpCur(), cp = window.cp;
  el.replaceChildren();
  if (H.status === 'error') { el.textContent = 'Не удалось загрузить данные.'; return; }
  if (H.status !== 'ok' || !r) return;
  const pts = H.data.filter(h => h.pid === r.pid).map(h => ({...h, t: new Date(h.date)}));
  if (pts.length < 2) { el.textContent = 'Мало матчей.'; return; }
  const W = el.clientWidth || 600, Ht = 240, m = {t: 16, r: 16, b: 26, l: 44};
  const x = d3.scaleUtc().domain(d3.extent(pts, p => p.t)).range([m.l, W - m.r]);
  const y = d3.scaleLinear().domain(d3.extent(pts, p => p.elo)).nice().range([Ht - m.b, m.t]);
  const svg = d3.select(el).append('svg').attr('width', W).attr('height', Ht).attr('role', 'img').attr('aria-label', 'Очки лиги ' + r.name + ' по матчам');
  svg.append('g').selectAll('line').data(y.ticks(5)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', d => y(d)).attr('y2', d => y(d)).style('stroke', 'var(--cds-chart-grid)');
  if (y.domain()[0] < 1000 && y.domain()[1] > 1000) svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(1000)).attr('y2', y(1000)).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '4 3');
  svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickSize(0)).call(g => g.select('.domain').remove());
  svg.append('g').attr('transform', `translate(0,${Ht - m.b})`).call(d3.axisBottom(x).ticks(Math.max(2, Math.floor(W / 110))).tickSize(0).tickFormat(d3.utcFormat('%m.%y'))).call(g => g.select('.domain').remove());
  svg.append('path').datum(pts).attr('fill', 'none').style('stroke', dash.colors[0]).attr('stroke-width', 1.6).attr('d', d3.line().x(p => x(p.t)).y(p => y(p.elo)));
  const tip = d3.select(el).append('div').attr('class', 'cp-tip').style('display', 'none');
  const dot = svg.append('circle').attr('r', 4).style('fill', dash.colors[0]).style('display', 'none');
  svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', W - m.l - m.r).attr('height', Ht - m.t - m.b).style('fill', 'transparent')
    .on('pointermove', ev => {
      const [px] = d3.pointer(ev); const t = x.invert(px); const i = Math.min(pts.length - 1, d3.bisector(p => p.t).center(pts, t)); const p = pts[i];
      dot.style('display', null).attr('cx', x(p.t)).attr('cy', y(p.elo));
      tip.style('display', null).text(cp.date(p.date) + ' · ' + p.map + ' · ' + (p.won ? 'победа' : 'поражение') + ' · рейтинг ' + cp.f2(p.rating) + ' · ' + p.elo.toFixed(0) + ' (' + cp.sgn(p.delta, 1) + ')')
        .style('left', Math.min(x(p.t) + 10, W - 330) + 'px').style('top', (y(p.elo) - 34) + 'px');
    })
    .on('pointerleave', () => { tip.style('display', 'none'); dot.style('display', 'none'); });
});
window.cpMine = function () { const P = dash.data('pm'), r = window.cpCur(); if (P.status !== 'ok' || !r) return null; return P.data.filter(x => x.pid === r.pid); };
dash.draw('playerMaps', el => {
  const L = window.cpMine(), cp = window.cp; el.replaceChildren(); if (!L) return;
  const by = {}; L.forEach(r => { const x = by[r.map] || (by[r.map] = {map: r.map, n: 0, w: 0, rt: 0}); x.n++; x.w += r.won; x.rt += r.rating; });
  Object.values(by).sort((a, b) => b.n - a.n).forEach(x => {
    const tr = el.insertRow(); const avgR = x.rt / x.n;
    [x.map, x.n, cp.pct(x.w / x.n * 100), cp.f2(avgR)].forEach((v, j) => { const td = tr.insertCell(); td.textContent = v; if (j === 0) td.className = 'l'; });
  });
});
function cpBars(el, items, max, fmt, color) {
  const cp = window.cp;
  items.forEach(([label, v, sub]) => {
    const row = cp.el('div', 'cp-bar'); const t = cp.el('div', 't'); const f = cp.el('div', 'f');
    f.style.width = Math.max(2, Math.min(100, v / max * 100)) + '%'; f.style.background = color || dash.colors[0]; t.append(f);
    row.append(cp.el('span', null, label), t, cp.el('span', 'n', fmt(v) + (sub || ''))); el.append(row);
  });
}
dash.draw('playerSides', el => {
  const L = window.cpMine(), cp = window.cp; el.replaceChildren(); if (!L) return;
  const S = side => { const rows = L.filter(r => r[side + '_k'] != null); const k = rows.reduce((s, r) => s + r[side + '_k'], 0), d = rows.reduce((s, r) => s + r[side + '_d'], 0); return d ? k / d : null; };
  const t = S('t'), ct = S('ct');
  cpBars(el, [['K/D за T', t || 0], ['K/D за CT', ct || 0]], Math.max(1.6, t || 0, ct || 0), v => cp.f2(v));
  el.append(cp.el('p', 'cp-cap', t != null && ct != null ? ((ct > t ? 'Сильнее в защите (CT)' : 'Сильнее в атаке (T)') + ': разница ' + cp.f2(Math.abs(ct - t)) + ' K/D.') : ''));
});
dash.draw('playerWeapons', el => {
  const Wp = dash.data('weapons'), r = window.cpCur(), cp = window.cp; el.replaceChildren();
  if (Wp.status !== 'ok' || !r) return;
  const rows = Wp.data.filter(w => w.pid === r.pid).sort((a, b) => b.kills - a.kills);
  const total = rows.reduce((s, w) => s + w.kills, 0);
  cpBars(el, rows.slice(0, 6).map(w => [w.weapon, w.kills / total * 100, ' · ' + w.kills]), Math.max(...rows.slice(0, 6).map(w => w.kills / total * 100)), v => Math.round(v) + '%');
});
dash.draw('playerMates', el => {
  const P = dash.data('pairs'), r = window.cpCur(), cp = window.cp; el.replaceChildren();
  if (P.status !== 'ok' || !r) return;
  const rows = P.data.filter(p => p.a === r.pid || p.b === r.pid).map(p => ({name: p.a === r.pid ? p.b_name : p.a_name, games: p.games, winrate: p.winrate}))
    .sort((a, b) => b.winrate - a.winrate).slice(0, 5);
  if (!rows.length) { el.append(cp.el('li', 'cp-cap', 'Мало общих матчей.')); return; }
  rows.forEach(x => el.append(cp.li2(x.name, cp.pct(x.winrate) + ' из ' + x.games)));
});
function cpDuelList(el, asVictim) {
  const D = dash.data('duels'), L = dash.data('league'), r = window.cpCur(), cp = window.cp; el.replaceChildren();
  if (D.status !== 'ok' || L.status !== 'ok' || !r) return;
  const N = {}; L.data.forEach(x => N[x.pid] = x.name);
  const back = {}; D.data.forEach(d => back[d.killer + '>' + d.victim] = d.kills);
  const rows = D.data.filter(d => asVictim ? d.victim === r.pid : d.killer === r.pid).filter(d => N[asVictim ? d.killer : d.victim])
    .sort((a, b) => b.kills - a.kills).slice(0, 5);
  rows.forEach(d => {
    const other = asVictim ? d.killer : d.victim;
    const rev = back[(asVictim ? r.pid : other) + '>' + (asVictim ? other : r.pid)] || 0;
    el.append(cp.li2(N[other], d.kills + ' : ' + rev));
  });
}
dash.draw('playerNemesis', el => cpDuelList(el, true));
dash.draw('playerVictims', el => cpDuelList(el, false));
dash.draw('playerBadges', el => {
  const L = window.cpMine(), r = window.cpCur(), cp = window.cp; el.replaceChildren(); if (!L || !r) return;
  const best = f => L.reduce((m, x) => f(x) > f(m) ? x : m, L[0]);
  const b = (e, t, v, s) => { const d = cp.el('div', 'cp-badge'); d.append(cp.el('div', 'e', e), cp.el('div', 'k', t), cp.el('div', 'v', v), cp.el('div', 'k', s || '')); el.append(d); };
  const k = best(x => x.k); b('🔫', 'Рекорд киллов', k.k, k.map + ', ' + cp.date(k.date));
  const rt = best(x => x.rating); b('⭐', 'Лучший матч', cp.f2(rt.rating), rt.map + ', ' + cp.date(rt.date));
  b('💥', 'Эйсы', r.aces, r.k4 + ' раз 4k');
  b('🧠', 'Клатчи', r.clutches, 'выигранных раундов в меньшинстве');
  b('🔥', 'Серия побед', r.best_streak, 'лучшая подряд');
  b('🎯', 'HS %', cp.f0(r.hs) + '%', 'KAST ' + cp.f0(r.kast) + '%');
});
dash.draw('playerLast', el => {
  const L = window.cpMine(), cp = window.cp; el.replaceChildren(); if (!L) return;
  L.slice().sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 10).forEach(x => {
    const tr = el.insertRow();
    [cp.date(x.date), x.plat, x.map, x.won ? 'победа' : 'поражение', x.k, x.d, x.a, cp.f0(x.adr), cp.f2(x.rating)].forEach((v, j) => {
      const td = tr.insertCell(); td.textContent = v; if (j < 3) td.className = 'l'; if (j === 3) td.className = x.won ? 'cp-up' : 'cp-down';
    });
  });
});

// ---------- chemistry ----------
dash.draw('h2hA', sel => { const L = dash.data('league'); if (L.status === 'ok' && !window.cpS.h2hA) window.cpS.h2hA = L.data[0].pid; cpPlayerOptions(sel, window.cpS.h2hA, v => { window.cpS.h2hA = v; dash.draw('h2hBody'); }); });
dash.draw('h2hB', sel => { const L = dash.data('league'); if (L.status === 'ok' && !window.cpS.h2hB) window.cpS.h2hB = L.data[1].pid; cpPlayerOptions(sel, window.cpS.h2hB, v => { window.cpS.h2hB = v; dash.draw('h2hBody'); }); });
dash.draw('h2hBody', el => {
  const L = dash.data('league'), D = dash.data('duels'), P = dash.data('pm'), cp = window.cp, s = window.cpS; el.replaceChildren();
  if (!cp.ok('league', 'duels', 'pm')) return;
  const A = L.data.find(r => r.pid === s.h2hA), B = L.data.find(r => r.pid === s.h2hB); if (!A || !B) return;
  const g = cp.el('div', 'cp-h2h');
  const line = (label, va, vb, fa, higherBetter) => {
    const a = cp.el('div', 'a', fa(va)), m = cp.el('div', 'm', label), b = cp.el('div', null, fa(vb));
    if (va != null && vb != null && va !== vb) ((higherBetter ? va > vb : va < vb) ? a : b).classList.add('win');
    g.append(a, m, b);
  };
  const hdr = (x) => { const d = cp.el('div', x === A ? 'a' : null); d.append(cp.el('b', null, x.name)); return d; };
  g.append(hdr(A), cp.el('div', 'm', ''), hdr(B));
  line('очки лиги', A.elo, B.elo, v => v, true);
  line('рейтинг', A.rating, B.rating, cp.f2, true);
  line('форма', A.form, B.form, cp.f2, true);
  line('K/D', A.kd, B.kd, cp.f2, true);
  line('ADR', A.adr, B.adr, cp.f0, true);
  line('HS %', A.hs, B.hs, cp.f0, true);
  line('энтри %', A.entry, B.entry, cp.f0, true);
  line('клатчи', A.clutches, B.clutches, v => v, true);
  const kab = (D.data.find(d => d.killer === A.pid && d.victim === B.pid) || {}).kills || 0;
  const kba = (D.data.find(d => d.killer === B.pid && d.victim === A.pid) || {}).kills || 0;
  line('убийства друг друга', kab, kba, v => v, true);
  const byM = {}; P.data.forEach(r => { if (r.pid === A.pid || r.pid === B.pid) (byM[r.mid] = byM[r.mid] || {})[r.pid] = r; });
  let opp = 0, aw = 0, tog = 0, tw = 0;
  Object.values(byM).forEach(m => { const a = m[A.pid], b = m[B.pid]; if (!a || !b) return; if (a.team === b.team) { tog++; tw += a.won; } else { opp++; aw += a.won; } });
  line('победы друг против друга', aw, opp - aw, v => v, true);
  el.append(g);
  el.append(cp.el('p', 'cp-cap', 'Друг против друга: ' + opp + ' матчей. В одной команде: ' + tog + ' матчей, ' + (tog ? Math.round(tw / tog * 100) + '% побед' : 'нет данных') + '.'));
});
dash.draw('pairsTable', el => {
  const P = dash.data('pairs'), cp = window.cp; el.replaceChildren();
  if (P.status === 'error') { const td = el.insertRow().insertCell(); td.colSpan = 5; td.textContent = 'Не удалось загрузить данные.'; return; }
  if (P.status !== 'ok') return;
  P.data.filter(p => p.games >= 15).forEach(p => {
    const tr = el.insertRow(); tr.setAttribute('data-key', encodeURIComponent(p.pair));
    [p.a_name, p.b_name, p.games, cp.pct(p.winrate), cp.sgn(p.lift, 1)].forEach((v, j) => { const td = tr.insertCell(); td.textContent = v; if (j < 2) td.className = 'l'; if (j === 4) td.className = p.lift >= 0 ? 'cp-up' : 'cp-down'; });
  });
});

// ---------- balance 2.0 ----------
window.cpStrengthOn = function (row, map) {
  if (!map) return row.strength;
  const P = dash.data('pm'); if (P.status !== 'ok') return row.strength;
  const L = P.data.filter(r => r.pid === row.pid && r.map === map);
  const R = L.reduce((s, r) => s + r.R, 0), S = L.reduce((s, r) => s + r.R * r.rating, 0);
  const onMap = (S + 200 * row.rating) / (R + 200);
  return row.strength + 0.5 * (onMap - row.rating);
};
window.cpCompute = function () {
  const s = window.cpS, L = dash.data('league'), Pr = dash.data('pairs');
  s.variants = []; s.vi = 0;
  if (L.status !== 'ok') return;
  const ppl = [...s.sel].map(pid => L.data.find(r => r.pid === pid)).filter(Boolean).map(r => ({...r, str: window.cpStrengthOn(r, s.map)}));
  const n = ppl.length; if (n < 2 || n > 16) return;
  const duo = new Set();
  if (s.splitDuos && Pr.status === 'ok') {
    const inSel = new Set(ppl.map(p => p.pid));
    Pr.data.filter(p => p.games >= 15 && inSel.has(p.a) && inSel.has(p.b)).sort((a, b) => b.lift - a.lift).slice(0, Math.max(1, Math.floor(n / 4))).forEach(p => duo.add(p.pair));
  }
  const k = Math.floor(n / 2), res = [], cur = [];
  (function rec(start) {
    if (cur.length === k) {
      const inA = new Set(cur); if (n % 2 === 0 && !inA.has(0)) return;
      const A = ppl.filter((_, i) => inA.has(i)), B = ppl.filter((_, i) => !inA.has(i));
      const avg = T => T.reduce((x, r) => x + r.str, 0) / T.length;
      const a = avg(A), b = avg(B); let pen = 0;
      if (duo.size) for (const T of [A, B]) for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { if (duo.has([T[i].pid, T[j].pid].sort().join('|'))) pen += 0.02; }
      res.push({A, B, a, b, diff: Math.abs(a - b), score: Math.abs(a - b) + pen, pA: 1 / (1 + Math.exp(-10 * (a - b)))});
      return;
    }
    for (let i = start; i < n; i++) { cur.push(i); rec(i + 1); cur.pop(); }
  })(0);
  res.sort((x, y) => x.score - y.score);
  s.variants = res.slice(0, 15);
};
dash.draw('mapSelect', sel => {
  const P = dash.data('pm'), s = window.cpS;
  const cnt = {}; if (P.status === 'ok') P.data.forEach(r => cnt[r.map] = (cnt[r.map] || 0) + 1);
  const maps = Object.keys(cnt).filter(m => cnt[m] >= 100).sort((a, b) => cnt[b] - cnt[a]);
  sel.replaceChildren(new Option('Любая карта', ''), ...maps.map(m => new Option(m, m)));
  sel.value = s.map || '';
  sel.onchange = () => { s.map = sel.value; if (s.split) window.cpCompute(); dash.draw('teams'); };
});
dash.draw('selCount', el => { const n = window.cpS.sel.size; el.textContent = n ? 'Выбрано: ' + n : 'Никто не выбран'; });
dash.draw('roster', el => {
  const L = dash.data('league'), s = window.cpS, cp = window.cp; el.replaceChildren();
  if (L.status === 'error') { el.textContent = 'Не удалось загрузить игроков.'; return; }
  if (L.status !== 'ok') return;
  const rows = L.data.filter(r => r.games >= 5).slice().sort((a, b) => b.strength - a.strength);
  [['Играют сейчас (за 60 дней)', rows.filter(r => r.active)], ['Давно не играли', rows.filter(r => !r.active)]].forEach(([title, list]) => {
    if (!list.length) return;
    const g = cp.el('div'), chips = cp.el('div', 'cp-chips');
    g.append(cp.el('div', 'cp-gtitle', title));
    list.forEach(r => {
      const lab = cp.el('label', 'cp-chip' + (s.sel.has(r.pid) ? ' on' : ''));
      const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = s.sel.has(r.pid);
      cb.addEventListener('change', () => { cb.checked ? s.sel.add(r.pid) : s.sel.delete(r.pid); lab.classList.toggle('on', cb.checked); if (s.split) window.cpCompute(); dash.draw('selCount'); dash.draw('teams'); });
      lab.append(cb, cp.el('span', null, r.name), cp.el('small', null, cp.f2(r.strength)));
      chips.append(lab);
    });
    g.append(chips); el.append(g);
  });
});
dash.draw('teams', el => {
  const s = window.cpS, cp = window.cp; el.replaceChildren();
  if (!s.split) return;
  if (s.sel.size < 2) { el.append(cp.el('p', 'cp-cap', 'Отметьте хотя бы двух игроков.')); return; }
  if (s.sel.size > 16) { el.append(cp.el('p', 'cp-cap', 'Отметьте не больше 16 игроков.')); return; }
  const v = s.variants[s.vi]; if (!v) return;
  const wrap = cp.el('div', 'cp-teams');
  [['Команда A', v.A, v.a], ['Команда B', v.B, v.b]].forEach(([name, T, avg]) => {
    const box = cp.el('div', 'cp-team'), h = cp.el('h4');
    h.append(cp.el('span', null, name), cp.el('span', null, 'сила ' + avg.toFixed(2)));
    const ol = cp.el('ol');
    T.slice().sort((a, b) => b.str - a.str).forEach(r => { const li = cp.el('li'); li.append(cp.el('span', null, r.name + (r.role && r.role !== '—' ? ' · ' + r.role : '')), cp.el('span', null, r.str.toFixed(2))); ol.append(li); });
    box.append(h, ol); wrap.append(box);
  });
  const bar = cp.el('div', 'cp-prob');
  const pa = Math.round(v.pA * 100);
  const a = cp.el('div', null, 'A ' + pa + '%'), b = cp.el('div', null, 'B ' + (100 - pa) + '%');
  a.style.width = pa + '%'; a.style.background = dash.colors[0]; b.style.width = (100 - pa) + '%'; b.style.background = dash.colors[1] || 'var(--cds-chart-muted)'; b.style.justifyContent = 'flex-end';
  bar.append(a, b);
  const vd = cp.el('p', 'cp-verdict', 'Вариант ' + (s.vi + 1) + ' из ' + s.variants.length + (s.map ? ' · карта ' + s.map : '') + '. Шанс победы ' + pa + ' на ' + (100 - pa) + ' — ' +
    (Math.abs(pa - 50) <= 3 ? 'команды почти равны.' : Math.abs(pa - 50) <= 8 ? 'небольшой перевес.' : 'заметный перевес, попробуйте другой состав.'));
  el.append(wrap, bar, vd);
});
document.querySelectorAll('#cp-split').forEach(b => b.addEventListener('click', () => { window.cpS.split = true; window.cpCompute(); dash.draw('teams'); }));
document.querySelectorAll('#cp-next').forEach(b => b.addEventListener('click', () => { const s = window.cpS; if (!s.variants.length) return; s.vi = (s.vi + 1) % s.variants.length; dash.draw('teams'); }));
document.querySelectorAll('#cp-clear').forEach(b => b.addEventListener('click', () => { const s = window.cpS; s.sel.clear(); s.variants = []; s.split = false; dash.draw('roster'); dash.draw('teams'); dash.draw('selCount'); }));
document.querySelectorAll('#cp-split-duos').forEach(c => c.addEventListener('change', () => { window.cpS.splitDuos = c.checked; if (window.cpS.split) window.cpCompute(); dash.draw('teams'); }));
