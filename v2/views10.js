// Картинки для сторис 1080×1920: итоги вечера и карточка игрока. Рисуем canvas, отдаём PNG (поделиться / скачать).
(function () {
  const W = 1080, H = 1920, LIME = '#d4ff00', BG = '#0b0b0d', MUTED = 'rgba(255,255,255,.55)', FONT = 'system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif';
  const MON = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const site = () => (window.CP_CFG && CP_CFG.site_url) || location.origin;
  const f = (c, w, s) => c.font = w + ' ' + s + 'px ' + FONT;
  const fit = (c, t, max, w, s) => { f(c, w, s); while (c.measureText(t).width > max && s > 20) f(c, w, --s); return s; };
  const logo = new Image(); logo.src = 'brand/5x5-kz.svg';

  function base(c, kicker, title) {
    c.fillStyle = BG; c.fillRect(0, 0, W, H);
    const g = c.createRadialGradient(W * .85, 140, 0, W * .85, 140, 900); g.addColorStop(0, 'rgba(212,255,0,.16)'); g.addColorStop(1, 'rgba(212,255,0,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(255,255,255,.05)'; c.lineWidth = 2; for (let x = 0; x < W; x += 90) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    if (logo.complete && logo.naturalWidth) { const h = 64, w = h * logo.naturalWidth / logo.naturalHeight; c.drawImage(logo, 80, 110, w, h); }
    else { f(c, '800', 60); c.fillStyle = '#fff'; c.fillText('5x5', 80, 168); }
    f(c, '700', 34); c.fillStyle = LIME; c.fillText(kicker.toUpperCase(), 80, 300);
    c.fillStyle = '#fff'; fit(c, title, W - 160, '800', 104); c.fillText(title, 80, 410);
    c.fillStyle = LIME; c.fillRect(80, 450, 120, 8);
    f(c, '600', 34); c.fillStyle = MUTED; const u = site().replace(/^https?:\/\//, ''); c.fillText(u, 80, H - 110);
    f(c, '700', 34); c.fillStyle = LIME; c.textAlign = 'right'; c.fillText((window.CP_CFG && CP_CFG.league) || 'Лига', W - 80, H - 110); c.textAlign = 'left';
  }
  function box(c, x, y, w, h, fill) { c.fillStyle = fill || 'rgba(255,255,255,.05)'; c.beginPath(); c.roundRect(x, y, w, h, 28); c.fill(); }

  function night() {
    const N = window.cpNight(); if (!N || !N.mids.length) return null;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
    const d = new Date(window.cpNS.day + 'T12:00:00Z');
    base(c, 'Итоги вечера', d.getUTCDate() + ' ' + MON[d.getUTCMonth()]);
    // карты
    let y = 530; const maps = N.mids.slice(0, 5);
    maps.forEach(mid => {
      const m = N.meta[mid] || {}; const rs = N.rows.filter(r => r.mid === mid);
      const a = m.score_a != null ? m.score_a : '', b = m.score_b != null ? m.score_b : '';
      box(c, 80, y, W - 160, 120);
      f(c, '700', 46); c.fillStyle = '#fff'; c.fillText(String(m.map || rs[0] && rs[0].map || 'Карта').replace(/^de_/, '').replace(/^./, s => s.toUpperCase()), 120, y + 76);
      const sc = (a !== '' ? a + ' : ' + b : (m.score || ''));
      f(c, '800', 56); c.fillStyle = LIME; c.textAlign = 'right'; c.fillText(sc, W - 120, y + 80); c.textAlign = 'left';
      y += 140;
    });
    // таблица вечера
    const by = {}; N.rows.forEach(r => { const x = by[r.pid] || (by[r.pid] = {pid: r.pid, n: 0, w: 0, rt: 0, k: 0, d: 0}); x.n++; x.w += r.won; x.rt += r.rating; x.k += r.k; x.d += r.d; });
    const half = Math.ceil(maps.length / 2), top = Object.values(by).filter(x => x.n >= Math.min(half, N.mids.length)).sort((a, b) => b.rt / b.n - a.rt / a.n);
    y += 30; const mvp = top[0];
    if (mvp) {
      box(c, 80, y, W - 160, 230, 'rgba(212,255,0,.10)'); c.strokeStyle = LIME; c.lineWidth = 3; c.beginPath(); c.roundRect(80, y, W - 160, 230, 28); c.stroke();
      f(c, '700', 32); c.fillStyle = LIME; c.fillText('MVP ВЕЧЕРА', 120, y + 64);
      c.fillStyle = '#fff'; fit(c, N.names[mvp.pid] || mvp.pid, 560, '800', 86); c.fillText(N.names[mvp.pid] || mvp.pid, 120, y + 165);
      f(c, '800', 96); c.fillStyle = LIME; c.textAlign = 'right'; c.fillText((mvp.rt / mvp.n).toFixed(2), W - 120, y + 140);
      f(c, '600', 30); c.fillStyle = MUTED; c.fillText('рейтинг · ' + mvp.w + '/' + mvp.n + ' побед · ' + mvp.k + '/' + mvp.d, W - 120, y + 192); c.textAlign = 'left';
      y += 270;
    }
    f(c, '600', 30); c.fillStyle = MUTED; c.fillText('ИГРОК', 120, y); c.textAlign = 'right'; c.fillText('K/D', W - 330, y); c.fillText('РЕЙТИНГ', W - 120, y); c.textAlign = 'left'; y += 24;
    const rows = top.slice(1, Math.max(1, Math.min(top.length, Math.floor((H - 200 - y) / 78))));
    rows.forEach((x, i) => {
      y += 78; f(c, '600', 40); c.fillStyle = MUTED; c.fillText(String(i + 2), 120, y);
      c.fillStyle = '#fff'; fit(c, N.names[x.pid] || x.pid, 480, '700', 42); c.fillText(N.names[x.pid] || x.pid, 190, y);
      f(c, '600', 40); c.fillStyle = MUTED; c.textAlign = 'right'; c.fillText(x.k + '/' + x.d, W - 330, y);
      f(c, '800', 42); c.fillStyle = (x.rt / x.n) >= 1 ? LIME : '#fff'; c.fillText((x.rt / x.n).toFixed(2), W - 120, y); c.textAlign = 'left';
    });
    return {cv, name: '5x5-vecher-' + window.cpNS.day + '.png'};
  }

  function player() {
    const r = window.cpCur(); if (!r) return null; const L = dash.data('league').data; const rank = L.findIndex(x => x.pid === r.pid) + 1;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
    base(c, 'Карточка игрока', r.name);
    let y = 540;
    box(c, 80, y, W - 160, 300, 'rgba(212,255,0,.10)');
    f(c, '700', 32); c.fillStyle = LIME; c.fillText('РЕЙТИНГ', 120, y + 70);
    f(c, '900', 190); c.fillStyle = '#fff'; c.fillText(Number(r.rating).toFixed(2), 110, y + 250);
    f(c, '700', 32); c.fillStyle = LIME; c.textAlign = 'right'; c.fillText('МЕСТО', W - 120, y + 70);
    f(c, '900', 150); c.fillStyle = LIME; c.fillText('#' + rank, W - 120, y + 230);
    f(c, '600', 30); c.fillStyle = MUTED; c.fillText('из ' + L.length, W - 120, y + 275); c.textAlign = 'left';
    y += 340;
    const cells = [[r.elo, 'очки лиги'], [r.games, 'карт'], [window.cp.pct(r.winrate), 'побед'], [Number(r.kd).toFixed(2), 'K/D'], [Math.round(r.adr), 'ADR'], [Number(r.form).toFixed(2), 'форма']];
    const cw = (W - 160 - 40) / 3;
    cells.forEach((k, i) => {
      const x = 80 + (i % 3) * (cw + 20), yy = y + Math.floor(i / 3) * 240;
      box(c, x, yy, cw, 220);
      f(c, '800', 76); c.fillStyle = '#fff'; c.fillText(String(k[0]), x + 36, yy + 120);
      f(c, '600', 32); c.fillStyle = MUTED; c.fillText(k[1], x + 36, yy + 176);
    });
    y += 520;
    f(c, '600', 34); c.fillStyle = MUTED; c.fillText('Играет с ' + window.cp.date(r.first_played) + (r.role ? ' · ' + r.role : ''), 80, y);
    return {cv, name: '5x5-' + String(r.name).replace(/[^\w\u0400-\u04ff-]+/g, '_') + '.png'};
  }

  async function give(make) {
    if (!logo.complete) await new Promise(r => { logo.onload = logo.onerror = r; setTimeout(r, 1500); });
    const o = make(); if (!o) return;
    const blob = await new Promise(r => o.cv.toBlob(r, 'image/png'));
    const file = new File([blob], o.name, {type: 'image/png'});
    try { if (navigator.canShare && navigator.canShare({files: [file]})) { await navigator.share({files: [file]}); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = o.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  window.cpStory = {night, player, give};
  function btn(sel, make) {
    const row = document.querySelector(sel); if (!row || row.querySelector('.cp-story')) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'cp-btn cp-story'; b.textContent = '↗ Сторис'; b.title = 'Картинка 1080×1920 для сторис';
    b.addEventListener('click', () => give(make)); row.append(b);
  }
  btn('#nights .cp-row', night); btn('#player .cp-row', player);
})();
