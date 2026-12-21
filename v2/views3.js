// ---------- weapons page ----------
window.cpWClass = {
  'Винтовки': ['AK-47','M4A4','M4A1-S','Galil AR','FAMAS','AUG','SG 553'],
  'Снайперки': ['AWP','SSG 08','SCAR-20','G3SG1'],
  'Пистолеты': ['Desert Eagle','USP-S','Glock-18','P2000','P250','Five-SeveN','Tec-9','CZ75-Auto','Dual Berettas','R8 Revolver'],
  'ПП': ['MP9','MAC-10','MP7','MP5-SD','UMP-45','P90','PP-Bizon'],
  'Тяжёлое': ['Nova','XM1014','MAG-7','Sawed-Off','M249','Negev'],
  'Прочее': ['HE Grenade','Molotov','Incendiary Grenade','Knife','Zeus x27']
};
window.cpWS = window.cpWS || {weapon: 'AK-47', sort: 'kills'};
window.cpWRows = function () {
  const W = dash.data('weapons'), L = dash.data('league');
  if (W.status !== 'ok' || L.status !== 'ok') return null;
  const N = {}; L.data.forEach(r => N[r.pid] = r);
  const tot = {}; W.data.forEach(w => tot[w.pid] = (tot[w.pid] || 0) + w.kills);
  return W.data.filter(w => N[w.pid] && N[w.pid].games >= 5).map(w => ({...w, name: N[w.pid].name, share: tot[w.pid] ? w.kills / tot[w.pid] * 100 : 0, hsp: w.kills ? w.hs / w.kills * 100 : null}));
};
dash.draw('wSelect', sel => {
  const W = dash.data('weapons'), s = window.cpWS;
  const cnt = {}; if (W.status === 'ok') W.data.forEach(w => cnt[w.weapon] = (cnt[w.weapon] || 0) + w.kills);
  sel.replaceChildren();
  Object.entries(window.cpWClass).forEach(([cls, list]) => {
    const og = document.createElement('optgroup'); og.label = cls;
    list.filter(n => cnt[n] >= 30).sort((a, b) => cnt[b] - cnt[a]).forEach(n => og.append(new Option(n, n)));
    if (og.children.length) sel.append(og);
  });
  sel.value = s.weapon;
  sel.onchange = () => { s.weapon = sel.value; dash.draw('wTable'); dash.draw('wSummary'); };
});
dash.draw('wSummary', el => {
  const rows = window.cpWRows(), cp = window.cp, s = window.cpWS; el.replaceChildren(); if (!rows) return;
  const R = rows.filter(r => r.weapon === s.weapon);
  const k = R.reduce((a, r) => a + r.kills, 0), hs = R.reduce((a, r) => a + r.hs, 0);
  const accR = R.filter(r => r.acc != null), acc = accR.reduce((a, r) => a + r.acc * r.kills, 0) / Math.max(1, accR.reduce((a, r) => a + r.kills, 0));
  const k1 = (v, label) => { const b = cp.el('div', 'cp-kpi'); b.append(cp.el('div', 'v', v), cp.el('div', 'k', label)); el.append(b); };
  k1(k, 'киллов на всех'); k1(k ? Math.round(hs / k * 100) + '%' : '—', 'хедшотов'); k1(accR.length ? Math.round(acc) + '%' : '—', 'точность (попадания)'); k1(R.filter(r => r.kills > 0).length, 'игроков с киллами');
});
dash.draw('wTable', el => {
  const rows = window.cpWRows(), cp = window.cp, s = window.cpWS; el.replaceChildren(); if (!rows) return;
  const R = rows.filter(r => r.weapon === s.weapon && r.kills >= 5);
  const key = {kills: r => r.kills, hsp: r => r.kills >= 20 ? r.hsp : -1, acc: r => r.kills >= 20 && r.acc != null ? r.acc : -1, dmg: r => r.damage, share: r => r.share}[s.sort] || (r => r.kills);
  R.sort((a, b) => key(b) - key(a)).forEach((r, i) => {
    const tr = el.insertRow();
    [i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1, r.name, r.kills, cp.pct(r.hsp), r.acc != null ? Math.round(r.acc) + '%' : '—', cp.f0(r.damage), cp.pct(r.share)].forEach((v, j) => {
      const td = tr.insertCell(); td.textContent = v; if (j === 1) td.className = 'l';
    });
  });
  if (!R.length) { const td = el.insertRow().insertCell(); td.colSpan = 7; td.textContent = 'Мало киллов с этим оружием.'; }
});
dash.draw('wKings', el => {
  const rows = window.cpWRows(), cp = window.cp; el.replaceChildren(); if (!rows) return;
  const main = ['AK-47', 'M4A1-S', 'M4A4', 'AWP', 'Desert Eagle', 'USP-S', 'Glock-18', 'SSG 08', 'MP9', 'Galil AR', 'FAMAS', 'MAC-10'];
  const emoji = {'AK-47': '🔫', 'M4A1-S': '🔫', 'M4A4': '🔫', 'AWP': '🎯', 'Desert Eagle': '🦅', 'USP-S': '🔇', 'Glock-18': '🔫', 'SSG 08': '🎯', 'MP9': '💨', 'Galil AR': '🔫', 'FAMAS': '🔫', 'MAC-10': '💨'};
  main.forEach(w => {
    const R = rows.filter(r => r.weapon === w); if (!R.length) return;
    const byK = R.slice().sort((a, b) => b.kills - a.kills)[0];
    const hsR = R.filter(r => r.kills >= 100).sort((a, b) => b.hsp - a.hsp)[0];
    const b = cp.el('div', 'cp-badge'); b.style.cursor = 'pointer';
    b.append(cp.el('div', 'e', emoji[w] || '🔫'), cp.el('div', 'k', 'Король ' + w), cp.el('div', 'v', byK.name + ' · ' + byK.kills), cp.el('div', 'k', hsR ? 'Лучший HS: ' + hsR.name + ' ' + Math.round(hsR.hsp) + '%' : ''));
    b.addEventListener('click', () => { window.cpWS.weapon = w; dash.draw('wSelect'); dash.draw('wTable'); dash.draw('wSummary'); document.querySelectorAll('#wtable').forEach(x => x.scrollIntoView({behavior: 'smooth'})); });
    el.append(b);
  });
});
dash.draw('wSignature', el => {
  const rows = window.cpWRows(), cp = window.cp; el.replaceChildren(); if (!rows) return;
  const by = {}; rows.forEach(r => (by[r.pid] = by[r.pid] || []).push(r));
  const L = dash.data('league').data.filter(r => r.games >= 30);
  L.forEach(p => {
    const R = (by[p.pid] || []).slice().sort((a, b) => b.kills - a.kills); if (!R.length) return;
    const tot = R.reduce((a, r) => a + r.kills, 0), hs = R.reduce((a, r) => a + r.hs, 0);
    const awp = R.find(r => r.weapon === 'AWP'), pist = R.filter(r => window.cpWClass['Пистолеты'].includes(r.weapon)).reduce((a, r) => a + r.kills, 0);
    const tr = el.insertRow();
    [p.name, R[0].weapon + ' ' + Math.round(R[0].share) + '%', R[1] ? R[1].weapon + ' ' + Math.round(R[1].share) + '%' : '—', awp ? Math.round(awp.kills / tot * 100) + '%' : '0%', Math.round(pist / tot * 100) + '%', Math.round(hs / tot * 100) + '%'].forEach((v, j) => {
      const td = tr.insertCell(); td.textContent = v; if (j < 3) td.className = 'l';
    });
  });
});
document.querySelectorAll('.cp-wsort').forEach(b => b.addEventListener('click', () => {
  window.cpWS.sort = b.getAttribute('data-k');
  document.querySelectorAll('.cp-wsort').forEach(x => x.classList.toggle('on', x === b));
  dash.draw('wTable');
}));
