// ---------- Вход через Steam (OpenID через функцию /api/steam/*) ----------
(function () {
  const KEY = 'cpSteamUser';
  const T = k => { const l = (window.cpLang && window.cpLang()) || 'ru'; const D = window.LD_I18N || {}; return (D[l] && D[l][k]) || (D.ru && D.ru[k]); };
  const b64d = s => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4))));
  let user = null; try { user = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
  const live = () => /^https?:$/.test(location.protocol) && !/^(localhost|127\.)/.test(location.hostname);
  function pidOf(sid) { return (window.CP_STEAM || {})[sid] || null; }
  const api = window.cpSteam = {
    user: () => user,
    pid: () => user && pidOf(user.sid),
    login() { if (!live()) { (window.cpToast || alert)(T('steam_local')); return; } try { sessionStorage.setItem('cpSteamBack', (location.hash || '#home').replace('#', '')); } catch (e) {} location.href = '/api/steam/login'; },
    logout() { user = null; try { localStorage.removeItem(KEY); } catch (e) {} syncMe(); refresh(); },
    button(cls) {
      const b = document.createElement('button'); b.type = 'button'; b.className = cls || 'cp-steam';
      const icon = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="15.5" cy="9" r="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 14l7 3" stroke="currentColor" stroke-width="2"/><circle cx="10" cy="17" r="2" fill="currentColor"/></svg>';
      b.setAttribute('data-steam', '1'); paint(b, icon); return b;
    }
  };
  function paint(b, icon) {
    icon = icon || b.dataset.icon || ''; b.dataset.icon = icon;
    b.replaceChildren();
    if (user) {
      if (user.avatar) { const i = document.createElement('img'); i.src = user.avatar; i.alt = ''; i.width = 18; i.height = 18; i.className = 'cp-steam-ava'; b.append(i); } else b.insertAdjacentHTML('beforeend', icon);
      const s = document.createElement('span'); s.textContent = user.name || user.sid; b.append(s);
      const e = document.createElement('em'); e.textContent = T('steam_out'); b.append(e);
      b.title = 'Steam ' + user.sid;
      b.onclick = () => api.logout();
    } else {
      b.insertAdjacentHTML('beforeend', icon);
      const s = document.createElement('span'); s.textContent = T('steam_in'); b.append(s);
      b.onclick = () => api.login();
    }
  }
  function refresh() {
    const mine = live() && user && pidOf(user.sid);
    document.querySelectorAll('#landing [data-t="demo"]').forEach(b => { b.textContent = mine ? T('my_league') : T('demo'); });
    document.querySelectorAll('#landing [data-t="h_cta1"]').forEach(b => { if (mine) b.textContent = T('my_league') + ' →'; });
    if (window.cpMeRedraw) window.cpMeRedraw();
    document.querySelectorAll('[data-steam]').forEach(b => {
      if (b.classList.contains('ld-steam')) { b.onclick = () => (user ? api.logout() : api.login()); const sp = b.querySelector('span'); if (sp) { sp.textContent = user ? (user.name || 'Steam') + ' · ' + T('steam_out') : T('steam_in'); sp.removeAttribute('data-t'); } }
      else paint(b);
    });
  }
  api.refresh = refresh;
  api.live = live;
  // кто я: на живом сайте — только через Steam; в локальном файле — ручной выбор (для тестов)
  window.cpMeVia = () => (live() ? (user && pidOf(user.sid) ? 'steam' : null) : 'manual');
  window.cpMePicker = function (players, onPick) {
    if (live()) {
      if (user && pidOf(user.sid)) { const s = document.createElement('span'); s.className = 'cp-me-via'; s.textContent = 'вход через Steam'; return s; }
      return api.button('cp-steam');
    }
    const sel = document.createElement('select'); sel.className = 'dash-select'; sel.setAttribute('aria-label', 'Кто ты');
    sel.append(new Option(window.cpMe ? 'Сменить (тест)' : 'Кто ты? (тест)', ''), ...players.map(r => new Option(r.name, r.pid)));
    sel.onchange = () => { if (sel.value) { window.cpSetMe(sel.value); if (onPick) onPick(sel.value); } };
    return sel;
  };
  function syncMe() {
    if (!window.cpSetMe || !live()) return;
    const want = user ? pidOf(user.sid) : null;
    if ((window.cpMe || null) !== (want || null)) window.cpSetMe(want);
    if (window.cp5Redraw) window.cp5Redraw();
  }
  function whenReady(fn) { const go = () => setTimeout(fn, 0); document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', go) : go(); }
  // возврат из Steam: #steam=<payload>.<sig>  или  #steam_error=<код>
  const h = window.__H0 || location.hash || '';
  if (h.startsWith('#steam=') || h.startsWith('#steam_error=')) {
    let back = 'home'; try { back = sessionStorage.getItem('cpSteamBack') || 'home'; if (back === 'landing' || !back) back = 'home'; } catch (e) {}
    if (h.startsWith('#steam=')) {
      try {
        const tok = decodeURIComponent(h.slice(7)); const [pl] = tok.split('.');
        const d = JSON.parse(b64d(pl));
        user = {sid: d.sid, name: d.name || null, avatar: d.avatar || null, token: tok, at: Date.now()};
        localStorage.setItem(KEY, JSON.stringify(user));
      } catch (e) { user = null; }
    }
    history.replaceState(null, '', location.pathname + (/openid\./.test(location.search) ? '' : location.search) + '#' + back);
    whenReady(() => {
      if (h.startsWith('#steam_error=')) { (window.cpToast || alert)('Steam: ' + decodeURIComponent(h.slice(13))); window.cpOpen(back); return; }
      const pid = user && pidOf(user.sid);
      if (window.cpSetMe) { if (pid) window.cpSetMe(pid); else if (live()) window.cpSetMe(null); }
      if (window.cp5Redraw) window.cp5Redraw();
      window.cpOpen(back);
      const r = pid && (dash.data('league').data || []).find(x => x.pid === pid);
      (window.cpToast || alert)(pid ? T('steam_hi')((window.CP_NAMES && r && (window.CP_NAMES[r.name] || [])[1]) || (r && r.name) || '') : T('steam_unknown'));
      refresh();
    });
  } else if (/openid\./.test(location.search)) { history.replaceState(null, '', location.pathname + location.hash); whenReady(() => { syncMe(); refresh(); }); }
  else whenReady(() => { if (live()) syncMe(); else if (user && !window.cpMe && pidOf(user.sid) && window.cpSetMe) window.cpSetMe(pidOf(user.sid)); refresh(); });
})();
