// ---------- Landing page: live numbers, previews, navigation ----------
(function () {
  const root = document.getElementById('landing'); if (!root) return;
  const D = window.LD_I18N || {ru: {}};
  const LANGS = ['ru', 'en', 'kk'];
  let lang = 'ru';
  try { lang = localStorage.getItem('cpLang') || ''; } catch (e) {}
  if (!LANGS.includes(lang)) lang = 'ru';
  window.cpLang = () => lang;
  const T = k => (D[lang] && D[lang][k] != null) ? D[lang][k] : D.ru[k];
  const LOC = {ru: 'ru-RU', en: 'en-US', kk: 'kk-KZ'};
  const fmt = n => Math.round(n).toLocaleString(LOC[lang] || 'ru-RU');
  // RU — из разметки
  const RU = {}; root.querySelectorAll('[data-t]').forEach(e => { if (!(e.dataset.t in RU)) RU[e.dataset.t] = e.innerHTML; });
  const L = dash.data('league'), P = dash.data('pm'), M = dash.data('matches');
  const ok = L.status === 'ok' && P.status === 'ok' && M.status === 'ok';
  const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };

  // stats
  if (ok) {
    const maps = M.data.length, rounds = M.data.reduce((s, m) => s + (m.rounds || 0), 0), kills = P.data.reduce((s, r) => s + r.k, 0);
    const players = L.data.filter(r => r.games >= 30).length, swingMaps = new Set(P.data.filter(r => r.swing_est === 0).map(r => r.mid)).size;
    const S = [[maps, 'st_maps'], [rounds, 'st_rounds'], [kills, 'st_kills'], [players, 'st_players'], [swingMaps, 'st_swing']];
    const box = document.getElementById('ldStats');
    S.forEach(([v, k]) => { const d = el('div', 'ld-stat ld-rv'); const b = el('b', null, '0'); b.dataset.to = v; const sp = el('span', null, T(k)); sp.dataset.tk = k; d.append(b, sp); box.append(d); });
    const pr = document.getElementById('ldProof');
    const lastD = P.data.reduce((m, r) => r.date > m ? r.date : m, '').slice(0, 10).split('-').reverse().join('.');
    pr.append(el('span', 'ld-dot'), el('span', 'ld-proof-t'));
    window.__ldProof = () => { pr.querySelector('.ld-proof-t').textContent = T('proof')(fmt(maps), players, lastD); };
  }

  // hero card: live top-5
  function heroCard() {
    if (!ok) return;
    const card = document.getElementById('ldHeroCard'); card.replaceChildren();
    const act = L.data.filter(r => r.games >= 5 && r.active && window.cpIsKTL(r)).sort((a, b) => b.elo - a.elo).slice(0, 5);
    const h = el('div', 'ld-hc-h'); h.append(el('b', null, T('hc_title')), el('span', 'ld-live', 'LIVE')); card.append(h);
    const max = act[0] ? act[0].elo : 1;
    act.forEach((r, i) => {
      const row = el('div', 'ld-hc-row'); row.style.setProperty('--w', (40 + 60 * r.elo / max) + '%'); row.style.animationDelay = (0.15 + i * 0.08) + 's';
      row.append(el('i', null, String(i + 1)), el('span', null, r.name), el('small', null, 'R ' + r.rating.toFixed(2)), el('b', null, fmt(r.elo)));
      row.addEventListener('click', () => window.cpGoPlayer(r.pid)); card.append(row);
    });
    const sw = el('div', 'ld-hc-sw');
    const last = P.data.reduce((m, r) => r.date > m ? r.date : m, ''); const day = window.cpDayKey(last);
    const rows = P.data.filter(r => window.cpDayKey(r.date) === day); const by = {};
    rows.forEach(r => { const x = by[r.pid] || (by[r.pid] = {n: 0, s: 0}); x.n++; x.s += r.swing || 0; });
    const names = {}; L.data.forEach(r => names[r.pid] = r.name);
    const top = Object.entries(by).map(([p, x]) => [p, x.s / x.n]).sort((a, b) => b[1] - a[1]).slice(0, 3);
    sw.append(el('p', null, T('hc_sw')));
    top.forEach(([p, v]) => { const r = el('div', 'ld-hc-bar'); r.append(el('span', null, names[p]), el('i', null), el('b', null, (v >= 0 ? '+' : '') + v.toFixed(1) + '%')); r.querySelector('i').style.setProperty('--w', Math.min(100, Math.abs(v) * 6) + '%'); sw.append(r); });
    card.append(sw);
    const go = el('button', 'ld-btn small', T('hc_go')); go.type = 'button'; go.addEventListener('click', () => { window.cpOpen('ladder'); window.scrollTo(0, 0); }); card.append(go);
  }

  // features
  const FT = ['play', 'ladder', 'balance', 'nights', 'player', 'weapons', 'chem', 'season', 'play', 'skins', 'home'];
  const FI = ['📣', '📈', '⚖️', '🌙', '🎯', '🔫', '🤝', '🏆', '🎮', '✨', '📣'];
  function features() {
    const fg = document.getElementById('ldFeatures'); const first = !fg.children.length; const F = T('feats');
    if (!first) { [...fg.children].forEach((c, i) => { c.querySelector('b').textContent = F[i][0]; c.querySelector('p').textContent = F[i][1]; c.querySelector('.ld-more').textContent = T('more'); }); return; }
    FT.forEach((tab, i) => {
      const c = el('button', 'ld-feat ld-rv'); c.type = 'button'; c.style.transitionDelay = (i % 3) * 0.06 + 's';
      c.append(el('span', 'ld-ico', FI[i]), el('b', null, F[i][0]), el('p', null, F[i][1]), el('span', 'ld-more', T('more')));
      c.addEventListener('click', () => window.cpOpen(tab)); fg.append(c);
    });
  }
  // weights
  const WV = [33, 25, 14, 14, 8, 6];
  function weights() {
    const wl = document.getElementById('ldWeights'); wl.replaceChildren(); const W = T('weights');
    WV.forEach((v, i) => { const li = el('li'); li.append(el('span', null, W[i]), el('i', null), el('b', null, v + '%')); li.querySelector('i').style.setProperty('--w', v * 3 + '%'); wl.append(li); });
  }
  // round example (numbers from the league model)
  const RP = [[47, ''], [67, '+20'], [49, '−18'], [64, '+15'], [37, '−27'], [67, '+30'], [91, '+24'], [100, '+9']];
  function round() {
    const rr = document.getElementById('ldRound'); rr.replaceChildren(); const RT = T('round');
    RP.forEach(([p, d], i) => { const r = el('div', 'ld-rr'); r.style.setProperty('--p', p + '%'); r.style.animationDelay = (i * 0.12) + 's'; r.append(el('span', null, RT[i]), el('i', null), el('b', null, p + '%'), el('em', d.startsWith('−') ? 'neg' : '', d)); rr.append(r); });
  }

  function apply(l) {
    lang = LANGS.includes(l) ? l : 'ru';
    try { localStorage.setItem('cpLang', lang); } catch (e) {}
    document.documentElement.lang = lang === 'kk' ? 'kk' : lang;
    root.querySelectorAll('[data-t]').forEach(e => { const k = e.dataset.t; const v = lang === 'ru' ? RU[k] : (D[lang] || {})[k]; if (v != null) e.innerHTML = v; else if (RU[k] != null) e.innerHTML = RU[k]; });
    root.querySelectorAll('[data-tk]').forEach(e => { e.textContent = T(e.dataset.tk); });
    root.querySelectorAll('[data-lang]').forEach(b => { b.classList.toggle('on', b.dataset.lang === lang); b.setAttribute('aria-pressed', b.dataset.lang === lang); });
    root.querySelectorAll('b[data-to][data-done]').forEach(b => b.textContent = fmt(+b.dataset.to));
    if (window.__ldProof) window.__ldProof();
    heroCard(); features(); weights(); round();
    if (window.cpSteam) window.cpSteam.refresh();
  }
  root.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', () => apply(b.dataset.lang)));
  apply(lang);

  // navigation
  const scrollTo = id => { const t = id === 'top' ? root : document.getElementById(id); if (t) t.scrollIntoView({behavior: 'smooth', block: 'start'}); root.classList.remove('menu'); };
  root.querySelectorAll('[data-ld]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); if (window.cpS.tab !== 'landing') window.cpOpen('landing'); setTimeout(() => scrollTo(a.dataset.ld), 30); }));
  root.querySelectorAll('[data-go]:not(.ld-hc-row)').forEach(a => a.addEventListener('click', e => { e.preventDefault(); window.cpOpen(a.dataset.go); window.scrollTo(0, 0); }));
  root.querySelectorAll('[data-contact]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); (window.cpToast || alert)(T('contact')); }));
  const bg = root.querySelector('.ld-burger'); bg.addEventListener('click', () => { const on = root.classList.toggle('menu'); bg.setAttribute('aria-expanded', on); });
  const head = root.querySelector('.ld-head');
  window.addEventListener('scroll', () => head.classList.toggle('solid', window.scrollY > 20), {passive: true});

  // reveal + counters
  const count = b => { const to = +b.dataset.to, t0 = performance.now(); const step = now => { const k = Math.min(1, (now - t0) / 1200); b.textContent = fmt(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); };
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; e.target.classList.add('in'); const b = e.target.querySelector('b[data-to]'); if (b && !b.dataset.done) { b.dataset.done = 1; count(b); } io.unobserve(e.target); }), {threshold: 0.15}) : null;
  root.querySelectorAll('.ld-rv').forEach(x => io ? io.observe(x) : x.classList.add('in'));
  if (!io) root.querySelectorAll('b[data-to]').forEach(b => b.textContent = fmt(+b.dataset.to));
})();
