/* 5x5.kz — закладка «Отправить в 5x5»: забирает новые матчи со страницы сессий CyberShoke и отправляет на 5x5.kz */
(async () => {
  const me = document.currentScript || [...document.scripts].pop();
  const src = new URL(me.src), KEY = src.searchParams.get('k'), SITE = src.origin;
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;z-index:2147483647;right:20px;bottom:20px;max-width:360px;background:#0d0d12;color:#fff;border:1px solid #00ffff;border-radius:12px;padding:14px 16px;font:14px/1.4 system-ui;box-shadow:0 10px 40px rgba(0,0,0,.6)';
  const say = (t, done) => { box.innerHTML = '<b style="color:#00ffff">5x5.kz</b><br>' + t + (done ? '<br><span style="opacity:.6;font-size:12px">окно закроется через 15 с</span>' : ''); if (done) setTimeout(() => box.remove(), 15000); };
  document.body.append(box);
  try {
    if (!/cybershoke\.net$/.test(location.hostname)) return say('Открой свою страницу сессий на cybershoke.net и нажми закладку там.', 1);
    const ids = [...new Set([...document.querySelectorAll('a[href*="/match/"]')].map(a => +(a.getAttribute('href').match(/\/match\/(\d+)/) || [])[1]).filter(Boolean))];
    if (!ids.length) return say('Не вижу матчей. Открой вкладку «Сессии» в профиле CyberShoke.', 1);
    say('Проверяю, какие матчи уже есть…');
    const st = await (await fetch(SITE + '/api/import/ids')).json();
    const skip = new Set([...st.known, ...st.pending]);
    const fresh = ids.filter(id => !skip.has(id));
    if (!fresh.length) return say('Новых матчей нет — всё уже на сайте ✓', 1);
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const get = async id => { for (let i = 0; i < 6; i++) { const r = await fetch('/api/api/v1/custom-matches/lobbys/info', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({id_lobby: String(id), players_waiting_all: false, waiting_players_sort: 'join_new'})}); const t = await r.text(); if (t.startsWith('{')) return JSON.parse(t).data; await sleep(6000); } return null; };
    const D = {}, use = [];
    for (const id of fresh) {
      say('Забираю матч ' + (use.length + 1) + '… (#' + id + ')');
      const d = await get(id); await sleep(2000);
      const m = d && d.match_more_stats && d.match_more_stats.maps && d.match_more_stats.maps['1'];
      const s = m && m.stats;
      if (!s || d.lobby_status !== 3 || !s.teams || s.teams.team_2.players.length !== 5 || s.teams.team_3.players.length !== 5) continue;
      D[id] = d; use.push(id);
    }
    if (!use.length) return say('Новых завершённых матчей 5×5 нет (ретейки и текущее лобби не считаю).', 1);
    const S = [], N = [], lines = [];
    const si = (sid, name) => { let i = S.indexOf(sid); if (i < 0) { S.push(sid); N.push(String(name || sid).replace(/[|\n]/g, ' ')); i = S.length - 1; } return i; };
    const sideOf = (start, r) => { const sw = s => s === 'T' ? 'CT' : 'T'; if (r <= 12) return start; if (r <= 24) return sw(start); return Math.floor((r - 25) / 3) % 2 === 0 ? sw(start) : start; };
    const summ = [];
    for (const id of use.sort()) {
      const d = D[id], st2 = d.match_more_stats.maps['1'].stats, T2 = st2.teams.team_2, T3 = st2.teams.team_3;
      const sb = {}; ['team_2', 'team_3'].forEach(t => st2.scoreboard[t].list.forEach(p => sb[p.steamid64] = p));
      const L = [...T2.players, ...T3.players], li = s => L.indexOf(s);
      L.forEach(s => si(s, sb[s] ? (sb[s].name.name || sb[s].name) : s));
      lines.push('M ' + [id, d.match_stats.unixtime_start, st2.map.name, st2.total_rounds, st2.teams.winner, T2.score, T3.score, T2.start_side].join(','));
      lines.push('L ' + L.map(s => S.indexOf(s)).join(','));
      summ.push(st2.map.name.replace('de_', '') + ' ' + T2.score + ':' + T3.score);
      const side = {}; L.forEach(s => side[s] = {T: [0, 0], CT: [0, 0]}); const duel = {}, rl = [];
      st2.rounds.timeline.forEach(r => {
        const s2 = sideOf(T2.start_side, r.round), sd = sid => T2.players.includes(sid) ? s2 : (s2 === 'T' ? 'CT' : 'T'), ev = [];
        (r.kills || []).forEach(k => { const ks = k.killer && k.killer.steamid64, vs = k.victim && k.victim.steamid64;
          ev.push([k.tick, (li(ks) >= 0 ? li(ks) : 'x') + '' + (li(vs) >= 0 ? li(vs) : 'x')]);
          if (vs && side[vs]) side[vs][sd(vs)][1]++;
          if (ks && side[ks] && ks !== vs && (T2.players.includes(ks) !== T2.players.includes(vs))) { side[ks][sd(ks)][0]++; const a = S.indexOf(ks), b = S.indexOf(vs); duel[a] = duel[a] || {}; duel[a][b] = (duel[a][b] || 0) + 1; } });
        (r.bomb_attempts || []).filter(b => b.kind === 'planted').forEach(b => { const ps = b.player && b.player.steamid64; ev.push([b.tick, 'P' + (li(ps) >= 0 ? li(ps) : 'x')]); });
        ev.sort((a, b) => a[0] - b[0]);
        rl.push('R ' + r.round + ' ' + (r.winner === 'team_2' ? 2 : 3) + ' ' + Math.round(((r.equip || {}).team_2 || 0) / 50) + ' ' + Math.round(((r.equip || {}).team_3 || 0) / 50) + ' ' + ev.map(e => e[1]).join(''));
      });
      L.forEach(s => { const p = sb[s] || {}, lv = (d.players[s] && d.players[s].faceit_skill_level) || 0;
        lines.push('P ' + [S.indexOf(s), T2.players.includes(s) ? 2 : 3, lv, p.k, p.d, p.a, p.adr, p.hs_pc, p.kast, p.fk, p.fd, p.k1, p.k2, p.k3, p.k4, p.k5, p.v1, p.v2, p.v3, p.v4, p.v5, side[s].T[0], side[s].T[1], side[s].CT[0], side[s].CT[1]].map(x => x == null ? 0 : x).join(',')); });
      lines.push('D ' + Object.entries(duel).map(([a, o]) => a + ':' + Object.entries(o).map(([b, c]) => b + '=' + c).join('.')).join(' '));
      lines.push(...rl);
    }
    const txt = ['S ' + S.join(','), 'N ' + N.join('|'), ...lines].join('\n');
    say('Отправляю ' + use.length + ' матч(а) на 5x5.kz…');
    const r = await fetch(SITE + '/api/import', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({key: KEY, txt})});
    const j = await r.json();
    if (!r.ok) return say('Ошибка: ' + (j.error === 'bad_key' ? 'закладка устарела — возьми новую в настройках 5x5.kz' : j.error), 1);
    say('Отправил ✓ ' + summ.join(', ') + '<br>' + (j.dispatched ? 'Сайт обновится через 2–3 минуты.' : 'Сайт обновится в течение часа.'), 1);
  } catch (e) { say('Что-то пошло не так: ' + (e && e.message || e), 1); }
})();
