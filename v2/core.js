// ---------- state & helpers ----------
window.cpS = window.cpS || {
  tab: 'home', sort: {key: 'elo', dir: -1}, activeOnly: true, club: 'ktl',
  player: null, h2hA: null, h2hB: null, month: null,
  sel: new Set(), map: '', splitDuos: false, variants: [], vi: 0, split: false
};
window.cp = {
  f2: v => (v == null || isNaN(+v)) ? '—' : (+v).toFixed(2),
  f0: v => (v == null || isNaN(+v)) ? '—' : Math.round(+v).toString(),
  pct: v => (v == null || isNaN(+v)) ? '—' : Math.round(+v) + '%',
  sgn: (v, d) => (v == null || isNaN(+v)) ? '—' : ((+v > 0 ? '+' : '') + (+v).toFixed(d == null ? 2 : d)),
  date: s => s ? d3.utcFormat('%d.%m.%Y')(new Date(s)) : '—',
  dateShort: s => s ? d3.utcFormat('%d.%m')(new Date(s)) : '—',
  monthName: m => {
    const ru = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
    return ru[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4);
  },
  el: (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; },
  li2: (a, b, bcls) => { const li = document.createElement('li'); const d = document.createElement('div'); d.className = 'cp-li';
    const x = document.createElement('span'); x.textContent = a; const y = document.createElement('span'); y.textContent = b; if (bcls) y.className = bcls;
    d.append(x, y); li.append(d); return li; },
  avg: a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null,
  ok: (...ids) => ids.every(id => dash.data(id).status === 'ok'),
  failed: (...ids) => ids.some(id => dash.data(id).status === 'error')
};

// ---------- model: Elo, form, career (one pass over all matches in date order) ----------
window.cpModel = function (pm) {
  if (window.__cpM && window.__cpM.pm === pm) return window.__cpM;
  const byM = new Map();
  for (const r of pm) { if (!byM.has(r.mid)) byM.set(r.mid, []); byM.get(r.mid).push(r); }
  const mids = [...byM.keys()].sort((a, b) => { const x = byM.get(a)[0].date, y = byM.get(b)[0].date; return x < y ? -1 : x > y ? 1 : (a < b ? -1 : 1); });
  const elo = {}, ew = {}, car = {}, hist = [];
  const decay = Math.exp(-Math.log(2) / 40);
  for (const mid of mids) {
    const rows = byM.get(mid);
    const A = rows.filter(r => r.team === 'A'), B = rows.filter(r => r.team === 'B');
    if (A.length && B.length) {
      const E = r => elo[r.pid] ?? 1000;
      const ea = A.reduce((s, r) => s + E(r), 0) / A.length, eb = B.reduce((s, r) => s + E(r), 0) / B.length;
      const pA = 1 / (1 + Math.pow(10, (eb - ea) / 400));
      const mr = rows.reduce((s, r) => s + r.rating, 0) / rows.length;
      const me = rows.reduce((t, r) => t + E(r), 0) / rows.length;
      // win/loss vs expectation + personal play vs what is expected at this player's level (keeps points from drifting)
      const deltas = rows.map(r => 24 * (r.won - (r.team === 'A' ? pA : 1 - pA)) + 60 * ((r.rating - mr) - (E(r) - me) / 1000));
      rows.forEach((r, i) => {
        elo[r.pid] = E(r) + deltas[i];
        hist.push({pid: r.pid, mid, date: r.date, map: r.map, plat: r.plat, won: r.won, rating: r.rating, elo: Math.round(elo[r.pid] * 10) / 10, delta: Math.round(deltas[i] * 10) / 10});
      });
    }
    for (const r of rows) {
      const w = ew[r.pid] || [0, 0]; ew[r.pid] = [w[0] * decay + 1, w[1] * decay + r.rating];
      const c = car[r.pid] || [0, 0]; car[r.pid] = [c[0] + r.R, c[1] + r.R * r.rating];
    }
  }
  const strength = pid => {
    const c = car[pid] || [0, 0], w = ew[pid] || [0, 0];
    const career = (c[1] + 400) / (c[0] + 400), form = (w[1] + 5) / (w[0] + 5);
    return {career, form, strength: 0.5 * career + 0.5 * form};
  };
  window.__cpM = {pm, elo, ew, car, hist, strength, mids, byM};
  return window.__cpM;
};

dash.calc('eloHist', {
  inputs: ['pm'],
  title: 'Очки лиги по матчам',
  description: 'Очки каждого игрока после каждой карты: 24 × (результат − ожидание по средним очкам команд) + 60 × (рейтинг игрока − средний рейтинг карты − (очки игрока − средние очки карты) / 1000).',
  fn: (pm) => window.cpModel(pm).hist
});

dash.calc('leagueTotals', {
  inputs: ['matches'],
  title: 'Всего матчей',
  fn: (matches) => [{matches: matches.length}]
});

dash.calc('league', {
  inputs: ['pm', 'players'],
  title: 'Таблица лиги',
  description: 'По каждому игроку: очки лиги (Elo), «Рейтинг 3.0» за всё время (взвешен по раундам), форма (полураспад 40 матчей), рейтинг за 30 дней, сила для баланса и средние показатели.',
  fn: (pm, players) => {
    const M = window.cpModel(pm);
    const maxDate = pm.reduce((m, r) => r.date > m ? r.date : m, '');
    const t30 = new Date(Date.parse(maxDate) - 30 * 864e5).toISOString(), t60 = new Date(Date.parse(maxDate) - 60 * 864e5).toISOString();
    const by = {};
    for (const r of pm) (by[r.pid] = by[r.pid] || []).push(r);
    const rows = players.filter(p => by[p.pid]).map(p => {
      const L = by[p.pid].slice().sort((a, b) => a.date < b.date ? -1 : 1);
      const S = f => L.reduce((s, r) => s + (+r[f] || 0), 0);
      const R = S('R'), k = S('k'), d = S('d');
      const st = M.strength(p.pid);
      const l30 = L.filter(r => r.date >= t30), l10 = L.slice(-10);
      let streak = 0, best = 0; for (const r of L) { streak = r.won ? streak + 1 : 0; best = Math.max(best, streak); }
      const fk = S('fk'), fd = S('fd');
      return {
        pid: p.pid, name: p.name, aliases: p.aliases, faceit: p.faceit,
        elo: Math.round(M.elo[p.pid] ?? 1000), games: L.length, wins: S('won'),
        winrate: Math.round(S('won') / L.length * 1000) / 10,
        rating: Math.round(L.reduce((s, r) => s + r.rating * r.R, 0) / R * 1000) / 1000,
        form: Math.round(st.form * 1000) / 1000, strength: Math.round(st.strength * 1000) / 1000,
        r30: l30.length ? Math.round(l30.reduce((s, r) => s + r.rating, 0) / l30.length * 1000) / 1000 : null, n30: l30.length,
        last10: Math.round(l10.reduce((s, r) => s + r.rating, 0) / l10.length * 1000) / 1000,
        kd: d ? Math.round(k / d * 100) / 100 : null,
        adr: Math.round(L.reduce((s, r) => s + r.adr * r.R, 0) / R * 10) / 10,
        hs: k ? Math.round(L.reduce((s, r) => s + r.hs * r.k, 0) / k * 10) / 10 : null,
        kast: (() => { const K = L.filter(r => r.kast != null), KR = K.reduce((s, r) => s + r.R, 0); return KR ? Math.round(K.reduce((s, r) => s + r.kast * r.R, 0) / KR * 10) / 10 : null; })(),
        fk, fd, entry: fk + fd ? Math.round(fk / (fk + fd) * 1000) / 10 : null,
        clutches: S('clutch'), clutch_pg: S('clutch') / L.length, aces: S('k5'), k4: S('k4'), assists_pr: S('a') / R, fk_pr: fk / R,
        max_kills: Math.max(...L.map(r => r.k)), best_rating: Math.max(...L.map(r => r.rating)), best_streak: best,
        first_played: L[0].date.slice(0, 10), last_played: L[L.length - 1].date.slice(0, 10),
        active: L[L.length - 1].date >= t60
      };
    });
    // role by strongest relative trait among regulars
    const reg = rows.filter(r => r.games >= 30);
    const z = (f, r) => { const v = reg.map(x => x[f]); const m = v.reduce((s, x) => s + x, 0) / v.length; const sd = Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / v.length) || 1; return (r[f] - m) / sd; };
    rows.forEach(r => {
      if (r.games < 30) { r.role = '—'; return; }
      const c = [['Энтри', z('fk_pr', r)], ['Фраггер', z('adr', r)], ['Саппорт', z('assists_pr', r)], ['Клатчер', z('clutch_pg', r)]];
      c.sort((a, b) => b[1] - a[1]);
      r.role = c[0][1] > 0.5 ? c[0][0] : 'Универсал';
    });
    rows.forEach(r => { delete r.assists_pr; delete r.fk_pr; delete r.clutch_pg; });
    rows.sort((a, b) => b.elo - a.elo);
    return rows;
  }
});

dash.calc('pairs', {
  inputs: ['pm', 'league'],
  title: 'Пары игроков в одной команде',
  description: 'Сколько матчей двое сыграли в одной команде и как часто выигрывали; химия — винрейт пары минус средний винрейт двух игроков.',
  fn: (pm, league) => {
    const L = {}; league.forEach(r => L[r.pid] = r);
    const byMT = {};
    for (const r of pm) (byMT[r.mid + r.team] = byMT[r.mid + r.team] || []).push(r);
    const P = {};
    for (const g of Object.values(byMT)) {
      for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
        const [a, b] = [g[i].pid, g[j].pid].sort();
        const key = a + '|' + b; const x = P[key] || (P[key] = {pair: key, a, b, games: 0, wins: 0});
        x.games++; x.wins += g[i].won;
      }
    }
    return Object.values(P).filter(x => x.games >= 10 && L[x.a] && L[x.b]).map(x => {
      const wr = x.wins / x.games * 100;
      return {pair: x.pair, a: x.a, b: x.b, a_name: L[x.a].name, b_name: L[x.b].name, games: x.games, wins: x.wins,
        winrate: Math.round(wr * 10) / 10, lift: Math.round((wr - (L[x.a].winrate + L[x.b].winrate) / 2) * 10) / 10};
    }).sort((p, q) => q.lift - p.lift);
  }
});

dash.calc('events', {
  inputs: ['pm', 'players'],
  title: 'Яркие моменты',
  description: 'Матчи с эйсом, 4k, 30+ киллами, рейтингом 2.0+ или двумя и более клатчами.',
  fn: (pm, players) => {
    const N = {}; players.forEach(p => N[p.pid] = p.name);
    const out = [];
    for (const r of pm) {
      const tags = [];
      if (r.k5) tags.push(r.k5 > 1 ? 'Эйс ×' + r.k5 : 'Эйс');
      if (r.k4) tags.push(r.k4 > 1 ? '4k ×' + r.k4 : '4k');
      if (r.k >= 30) tags.push(r.k + ' киллов');
      if (r.rating >= 2) tags.push('рейтинг ' + r.rating.toFixed(2));
      if (r.clutch >= 2) tags.push(r.clutch + ' клатча');
      if (tags.length) out.push({date: r.date, mid: r.mid, pid: r.pid, name: N[r.pid], map: r.map, plat: r.plat, k: r.k, d: r.d, rating: r.rating, won: r.won, tags: tags.join(' · '), score: tags.length + (r.k5 ? 2 : 0)});
    }
    return out.sort((a, b) => a.date < b.date ? 1 : -1);
  }
});

// ---------- tabs ----------
window.cpOpen = function (id) {
  const ok = ['home', 'ladder', 'player', 'weapons', 'chem', 'balance', 'season', 'nights', 'play', 'skins', 'faq', 'privacy'];
  if (!ok.includes(id)) id = 'home';
  window.cpS.tab = id;
  document.querySelectorAll('.cp-page').forEach(s => { s.hidden = s.id !== id; });
  document.querySelectorAll('.cp-tab').forEach(b => b.classList.toggle('on', b.getAttribute('data-tab') === id));
  try { dash.setLink(id); } catch (e) {}
};
document.querySelectorAll('.cp-tab').forEach(b => b.addEventListener('click', () => window.cpOpen(b.getAttribute('data-tab'))));
window.cpOpen((location.hash || '').replace('#', '') || 'home');
window.cpGoPlayer = function (pid) { window.cpS.player = pid; window.cpOpen('player'); ['playerSelect','playerAliases','playerKpis','eloChart','playerMaps','playerSides','playerWeapons','playerMates','playerNemesis','playerVictims','playerBadges','playerLast'].forEach(n => dash.draw(n)); };

window.CP_GUESTS = (window.CP_CFG && window.CP_CFG.guests) || [];
window.cpIsKTL = r => !window.CP_GUESTS.includes(r.name);
document.querySelectorAll('.cp-club button').forEach(b => b.addEventListener('click', () => { window.cpS.club = b.dataset.club; document.querySelectorAll('.cp-club button').forEach(x => x.classList.toggle('on', x === b)); dash.draw('ladderTable'); }));
document.querySelectorAll('#cp-active-only').forEach(c => c.addEventListener('change', () => { window.cpS.activeOnly = c.checked; dash.draw('ladderTable'); }));
document.querySelectorAll('.cp-table th[data-sort]').forEach(th => th.addEventListener('click', () => {
  const s = window.cpS, k = th.getAttribute('data-sort');
  s.sort = {key: k, dir: s.sort.key === k ? -s.sort.dir : (['name', 'role'].includes(k) ? 1 : -1)};
  dash.draw('ladderTable');
}));
