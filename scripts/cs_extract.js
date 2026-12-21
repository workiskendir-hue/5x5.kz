// Выгрузка матчей CyberShoke в формат raw/<day>/t.txt (для parse.py).
// Запуск: открыть https://cybershoke.net/ru/profile/<YOUR_STEAMID64>/sessions (залогинен),
// взять id матчей из ссылок /ru/match/<id> (текущее лобби из шапки не брать), задать IDS и выполнить в консоли.
// Результат в window.TXT — забирать кусками по 1000 символов: TXT.slice(0,1000), TXT.slice(1000,2000)...
const IDS = [/* 14774546, ... */];
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(id) { for (let i = 0; i < 6; i++) { const r = await fetch('/api/api/v1/custom-matches/lobbys/info', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({id_lobby: String(id), players_waiting_all: false, waiting_players_sort: 'join_new'})}); const t = await r.text(); if (t.startsWith('{')) return JSON.parse(t).data; await sleep(6000); } throw 'rate'; }
(async () => {
  const D = {}; for (const id of IDS) { D[id] = await get(id); await sleep(2500); }
  const S = [], N = [], lines = [];
  const si = (sid, name) => { let i = S.indexOf(sid); if (i < 0) { S.push(sid); N.push(name || sid); i = S.length - 1; } return i; };
  const sideOf = (start, r) => { const sw = s => s === 'T' ? 'CT' : 'T'; if (r <= 12) return start; if (r <= 24) return sw(start); return Math.floor((r - 25) / 3) % 2 === 0 ? sw(start) : start; };
  for (const id of IDS) {
    const d = D[id], st = d.match_more_stats.maps['1'].stats, T2 = st.teams.team_2, T3 = st.teams.team_3;
    const sb = {}; ['team_2', 'team_3'].forEach(t => st.scoreboard[t].list.forEach(p => sb[p.steamid64] = p));
    const L = [...T2.players, ...T3.players], li = s => L.indexOf(s);   // 0-4 = team_2, 5-9 = team_3
    L.forEach(s => si(s, sb[s] ? (sb[s].name.name || sb[s].name) : s));
    lines.push('M ' + [id, d.match_stats.unixtime_start, st.map.name, st.total_rounds, st.teams.winner, T2.score, T3.score, T2.start_side].join(','));
    lines.push('L ' + L.map(s => S.indexOf(s)).join(','));
    const side = {}; L.forEach(s => side[s] = {T: [0, 0], CT: [0, 0]}); const duel = {}, rl = [];
    st.rounds.timeline.forEach(r => {
      const s2 = sideOf(T2.start_side, r.round), sd = sid => T2.players.includes(sid) ? s2 : (s2 === 'T' ? 'CT' : 'T'), ev = [];
      (r.kills || []).forEach(k => { const ks = k.killer && k.killer.steamid64, vs = k.victim && k.victim.steamid64;
        ev.push([k.tick, (li(ks) >= 0 ? li(ks) : 'x') + '' + (li(vs) >= 0 ? li(vs) : 'x')]);
        if (vs && side[vs]) side[vs][sd(vs)][1]++;
        if (ks && side[ks] && ks !== vs && (T2.players.includes(ks) !== T2.players.includes(vs))) { side[ks][sd(ks)][0]++; const a = S.indexOf(ks), b = S.indexOf(vs); duel[a] = duel[a] || {}; duel[a][b] = (duel[a][b] || 0) + 1; } });
      (r.bomb_attempts || []).filter(b => b.kind === 'planted').forEach(b => { const ps = b.player && b.player.steamid64; ev.push([b.tick, 'P' + (li(ps) >= 0 ? li(ps) : 'x')]); });
      ev.sort((a, b) => a[0] - b[0]);
      rl.push('R ' + r.round + ' ' + (r.winner === 'team_2' ? 2 : 3) + ' ' + Math.round((r.equip.team_2 || 0) / 50) + ' ' + Math.round((r.equip.team_3 || 0) / 50) + ' ' + ev.map(e => e[1]).join(''));
    });
    L.forEach(s => { const p = sb[s] || {}, lv = (d.players[s] && d.players[s].faceit_skill_level) || 0;
      lines.push('P ' + [S.indexOf(s), T2.players.includes(s) ? 2 : 3, lv, p.k, p.d, p.a, p.adr, p.hs_pc, p.kast, p.fk, p.fd, p.k1, p.k2, p.k3, p.k4, p.k5, p.v1, p.v2, p.v3, p.v4, p.v5, side[s].T[0], side[s].T[1], side[s].CT[0], side[s].CT[1]].map(x => x == null ? 0 : x).join(',')); });
    lines.push('D ' + Object.entries(duel).map(([a, o]) => a + ':' + Object.entries(o).map(([b, c]) => b + '=' + c).join('.')).join(' '));
    lines.push(...rl);
  }
  window.TXT = ['S ' + S.join(','), 'N ' + N.join('|'), ...lines].join('\n');
  console.log('TXT', window.TXT.length);
})();
