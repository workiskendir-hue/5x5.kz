// ---------- персональная главная: топ-бар с профилем, герой «Я», мои матчи ----------
(function () {
  const cp = () => window.cp;
  const E_ = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const nm = r => { const a = (window.CP_NAMES || {})[r.name] || []; return a[1] || a[0] || r.name; };
  const steamU = () => (window.cpSteam && window.cpSteam.user()) || null;
  const via = () => (window.cpMeVia ? window.cpMeVia() : 'manual');
  const actList = L => L.data.filter(r => r.games >= 5 && r.active && window.cpIsKTL(r)).slice().sort((a, b) => b.elo - a.elo);
  function avatar(me, size) {
    const u = steamU(), w = E_('div', 'cp-ava' + (size ? ' ' + size : ''));
    if (u && u.avatar && window.cpSteam.pid() === me.pid) { const i = E_('img'); i.src = u.avatar; i.alt = ''; w.append(i); }
    else w.textContent = (nm(me) || '?').slice(0, 1).toUpperCase();
    return w;
  }
  const redrawAll = () => ['topBar', 'meHero', 'myMatches', 'meCard', 'ladderTable'].forEach(n => dash.draw(n));
  window.cpMeRedraw = redrawAll;
  const _set = window.cpSetMe;
  window.cpSetMe = function (pid) { _set(pid); redrawAll(); };

  document.addEventListener('click', e => { const a = e.target.closest('.cp-foot [data-go]'); if (!a) return; e.preventDefault(); window.cpOpen(a.dataset.go); window.scrollTo(0, 0); });

  const closeMenus = t => document.querySelectorAll('.cp-tb-menu:not([hidden])').forEach(m => { if (!t || !m.contains(t)) { m.hidden = true; const b = m.previousElementSibling; if (b) b.setAttribute('aria-expanded', 'false'); } });
  document.addEventListener('click', e => closeMenus(e.target));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenus(null); });

  // ----- полоса «Войди через Steam» под топ-баром (для гостей, на всех страницах) -----
  function steamBar(top, anon) {
    let bar = document.getElementById('cpSteamBar');
    if (!bar) { bar = E_('div', 'cp-steambar'); bar.id = 'cpSteamBar'; top.after(bar); }
    bar.replaceChildren();
    const u = steamU();
    const show = anon && via() !== 'manual';
    bar.hidden = !show; document.body.classList.toggle('cp-has-steambar', show);
    if (!show) return;
    const t = E_('div', 'cp-steambar-t');
    if (u) {
      t.append(E_('b', null, 'Steam «' + (u.name || u.sid) + '» пока не в лиге'), E_('span', null, 'Сыграй с нами кастомку на CyberShoke или FastCup — после неё сайт узнает тебя автоматически. Вошёл не тем аккаунтом? Выйди и зайди с основного.'));
      bar.classList.add('warn'); bar.append(t);
      const out = E_('button', 'cp-btn', 'Сменить аккаунт'); out.type = 'button'; out.addEventListener('click', () => window.cpSteam.logout()); bar.append(out);
      return;
    }
    bar.classList.remove('warn');
    t.append(E_('b', null, 'Войди через Steam — сайт узнает тебя по нашим матчам'), E_('span', null, 'Твоё место и очки, отметка на сегодняшнюю игру, уведомления о сборе и скины. Пароль Steam мы не видим — только публичный профиль.'));
    bar.append(t, window.cpSteam.button('cp-steam cp-steambar-btn'));
  }

  // ----- топ-бар (на всех страницах платформы) -----
  dash.draw('topBar', el => {
    const L = dash.data('league'); el.replaceChildren(); if (L.status !== 'ok') return;
    const left = E_('div', 'cp-tb-l');
    const home = E_('button', 'cp-tb-league'); home.type = 'button'; home.innerHTML = '<span class="cp-tb-dot"></span><b>' + ((window.CP_CFG || {}).league || 'Лига') + '</b><small>5x5.kz</small>';
    home.addEventListener('click', () => window.cpOpen('home'));
    left.append(home);
    const right = E_('div', 'cp-tb-r');
    const me = window.cpMe && L.data.find(r => r.pid === window.cpMe);
    steamBar(el, !me);
    if (!me) {
      if (via() === 'manual') right.append(window.cpMePicker(L.data.filter(r => r.games >= 5).slice().sort((a, b) => a.name.localeCompare(b.name))));
      else right.append(window.cpSteam ? window.cpSteam.button('cp-steam cp-tb-steam') : E_('span'));
      el.append(left, right); return;
    }
    const act = actList(L), i = act.findIndex(r => r.pid === me.pid);
    const chip = E_('button', 'cp-tb-me'); chip.type = 'button'; chip.setAttribute('aria-haspopup', 'menu'); chip.setAttribute('aria-expanded', 'false');
    const txt = E_('span', 'cp-tb-me-t'); txt.append(E_('b', null, nm(me)), E_('small', null, (i >= 0 ? '#' + (i + 1) + ' · ' : '') + Math.round(me.elo) + ' очков'));
    chip.append(avatar(me, 'sm'), txt, E_('i', 'cp-tb-caret', '▾'));
    const menu = E_('div', 'cp-tb-menu'); menu.setAttribute('role', 'menu'); menu.hidden = true;
    const u = steamU();
    const head = E_('div', 'cp-tb-menu-h'); head.append(E_('b', null, me.name), E_('small', null, via() === 'steam' && u ? 'Steam · ' + (u.name || u.sid) : 'выбран вручную (тест)'));
    menu.append(head);
    const item = (t, fn, cls) => { const b = E_('button', 'cp-tb-mi' + (cls ? ' ' + cls : ''), t); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.addEventListener('click', () => { menu.hidden = true; chip.setAttribute('aria-expanded', 'false'); fn(); }); menu.append(b); };
    item('Моя страница', () => window.cpOpen('home'));
    item('Мой профиль и статистика', () => window.cpGoPlayer(me.pid));
    item('Играть 5x5', () => window.cpOpen('play'));
    item('Настройки и наблюдатели', () => window.cp5Settings && window.cp5Settings());
    item('Последний вечер', () => window.cpOpen('nights'));
    if (via() === 'steam') item('Выйти', () => window.cpSteam.logout(), 'out');
    else item('Сбросить выбор (тест)', () => window.cpSetMe(null), 'out');
    chip.addEventListener('click', e => { e.stopPropagation(); const was = menu.hidden; closeMenus(null); menu.hidden = !was; chip.setAttribute('aria-expanded', String(!menu.hidden)); });
    const wrap = E_('div', 'cp-tb-mew'); wrap.append(chip, menu);
    // центр уведомлений
    const bw = E_('div', 'cp-tb-mew');
    const ib = window.cp5Inbox ? window.cp5Inbox() : {list: [], unread: 0, seen: 0};
    const bell = E_('button', 'cp-tb-bell'); bell.type = 'button'; bell.setAttribute('aria-label', 'Уведомления' + (ib.unread ? ', новых: ' + ib.unread : '')); bell.setAttribute('aria-haspopup', 'menu');
    bell.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
    if (ib.unread) bell.append(E_('span', 'cp-tb-badge', ib.unread > 9 ? '9+' : String(ib.unread)));
    const pan = E_('div', 'cp-tb-menu cp-tb-notif'); pan.hidden = true;
    const ph = E_('div', 'cp-tb-menu-h'); ph.append(E_('b', null, 'Уведомления'), E_('small', null, 'сбор, чат, составы, игра')); pan.append(ph);
    if (!ib.list.length) pan.append(E_('p', 'cp-tb-empty', 'Пока ничего. Сюда придут сборы, ответы на них и сообщения чата.'));
    ib.list.slice(0, 15).forEach(p => { const r = E_('button', 'cp-tb-n' + (p.ts > ib.seen ? ' new' : '')); r.type = 'button'; r.append(E_('b', null, p.title), E_('span', null, p.body), E_('i', null, p.t)); r.addEventListener('click', () => { pan.hidden = true; window.cpOpen('play'); }); pan.append(r); });
    bell.addEventListener('click', e => { e.stopPropagation(); const was = pan.hidden; closeMenus(null); pan.hidden = !was; if (!pan.hidden && window.cp5MarkSeen) { window.cp5MarkSeen(); const bd = bell.querySelector('.cp-tb-badge'); if (bd) bd.remove(); } });
    bw.append(bell, pan);
    const play = E_('button', 'cp-btn primary cp-tb-play', 'Играть 5x5'); play.type = 'button'; play.addEventListener('click', () => window.cpOpen('play'));
    right.append(play, bw, wrap);
    el.append(left, right);
  });

  // ----- герой «Я» на главной -----
  dash.draw('meHero', el => {
    const L = dash.data('league'), P = dash.data('pm'), H = dash.data('eloHist'); el.replaceChildren(); if (L.status !== 'ok') return;
    const me = window.cpMe && L.data.find(r => r.pid === window.cpMe);
    const act = actList(L);
    if (!me) {
      el.classList.add('anon');
      const t = E_('div', 'cp-hero-anon');
      t.append(E_('p', 'cp-eyebrow', ((window.CP_CFG || {}).league || 'Лига') + ' · ' + act.length + ' активных игроков'), E_('h1', null, 'Твоя страница в лиге'));
      const su = via() !== 'manual' && steamU();
      t.append(E_('p', 'cp-cap', via() === 'manual' ? 'Выбери себя сверху справа — здесь появятся твоё место, очки, форма и последние матчи.' : su ? 'Ты вошёл через Steam, но этого аккаунта ещё нет в наших матчах. Сыграй кастомку с лигой — и страница заполнится сама.' : 'Один клик через Steam — и сайт узнает тебя по нашим матчам. Регистрации нет, пароль Steam мы не видим.'));
      if (via() !== 'manual' && !su) {
        const ul = E_('ul', 'cp-hero-why');
        [['Твоё место', 'очки лиги, рейтинг 3.0, форма и сколько до игрока выше'], ['Сбор на игру', 'отметься на вечер, выбери время, получи состав и лобби'], ['Уведомления', 'кто записался, составы готовы, счёт по картам'], ['Скины', 'ножи, перчатки и агенты — сохраняются к твоему Steam ID']]
          .forEach(([b, x]) => { const li = E_('li'); li.append(E_('b', null, b), E_('span', null, x)); ul.append(li); });
        t.append(ul);
      }
      const r = E_('div', 'cp-row cp-gap cp-mt');
      r.append(via() === 'manual' ? window.cpMePicker(L.data.filter(x => x.games >= 5).slice().sort((a, b) => a.name.localeCompare(b.name))) : window.cpSteam.button('cp-steam cp-hero-steam'));
      const lad = E_('button', 'cp-btn', 'Смотреть рейтинг лиги'); lad.type = 'button'; lad.addEventListener('click', () => window.cpOpen('ladder')); r.append(lad);
      t.append(r); el.append(t); return;
    }
    el.classList.remove('anon');
    const i = act.findIndex(r => r.pid === me.pid), mv = window.cpRankMove && window.cpRankMove();
    const mine = P.status === 'ok' ? P.data.filter(r => r.pid === me.pid) : [];
    const wins = mine.filter(r => r.won).length;
    let wk = 0, lastDay = 0;
    if (H.status === 'ok') {
      const maxD = H.data.reduce((m, h) => h.date > m ? h.date : m, ''); const from = new Date(Date.parse(maxD) - 7 * 864e5).toISOString();
      H.data.forEach(h => { if (h.pid !== me.pid) return; if (h.date >= from) wk += h.delta; if (mv && window.cpDayKey(h.date) === mv.last) lastDay += h.delta; });
    }
    const top = E_('div', 'cp-hero-top');
    const id = E_('div', 'cp-hero-id');
    const nmw = E_('div');
    const u = steamU();
    nmw.append(E_('p', 'cp-eyebrow', ((window.CP_CFG || {}).league || 'Лига') + (via() === 'steam' ? ' · вход через Steam' : '')), E_('h1', null, nm(me)));
    const sub = E_('p', 'cp-hero-sub'); sub.append(E_('span', 'cp-hero-nick', me.name));
    if (i >= 0) { sub.append(E_('span', 'cp-hero-rank', '#' + (i + 1) + ' из ' + act.length)); const pr = mv && mv.prevRank[me.pid]; if (pr && pr !== i + 1) sub.append(E_('span', pr > i + 1 ? 'cp-up' : 'cp-down', (pr > i + 1 ? '▲' : '▼') + Math.abs(pr - (i + 1)))); }
    else sub.append(E_('span', 'cp-hero-rank', 'не играл 60 дней'));
    if (me.role && me.role !== '—') sub.append(E_('span', 'cp-tag', me.role));
    nmw.append(sub);
    id.append(avatar(me, 'lg'), nmw);
    const acts = E_('div', 'cp-hero-acts');
    const b1 = E_('button', 'cp-btn primary', 'Играть 5x5'); b1.type = 'button'; b1.addEventListener('click', () => window.cpOpen('play'));
    const b2 = E_('button', 'cp-btn', 'Мой профиль'); b2.type = 'button'; b2.addEventListener('click', () => window.cpGoPlayer(me.pid));
    acts.append(b1, b2);
    top.append(id, acts);
    const k = E_('div', 'cp-hero-kpis');
    const kpi = (v, l, d, cls) => { const b = E_('div', 'cp-hero-kpi'); b.append(E_('b', null, v), E_('span', null, l)); if (d != null) b.append(E_('em', cls || '', d)); k.append(b); };
    const sg = (x, n) => cp().sgn(x, n || 0);
    kpi(String(Math.round(me.elo)), 'очки лиги', sg(wk) + ' за неделю', wk >= 0 ? 'cp-up' : 'cp-down');
    kpi(cp().f2(me.rating), 'рейтинг 3.0');
    kpi(cp().f2(me.form), 'форма', sg(me.form - me.rating, 2), me.form >= me.rating ? 'cp-up' : 'cp-down');
    kpi(sg(lastDay), 'последний вечер', mv ? mv.last.split('-').reverse().slice(0, 2).join('.') : null);
    kpi(mine.length ? Math.round(wins / mine.length * 100) + '%' : '—', 'побед', mine.length + ' карт');
    const t = E_('p', 'cp-hero-target');
    if (i > 0) { const up = act[i - 1]; t.append(document.createTextNode('До #' + i + ' ' + up.name + ' — '), E_('b', null, Math.round(up.elo - me.elo) + ' очков'), document.createTextNode(', примерно ' + window.cpPl(Math.max(1, Math.ceil((up.elo - me.elo) / 18)), 'победа', 'победы', 'побед') + '.')); }
    else if (i === 0) { const dn = act[1]; t.append(document.createTextNode('Ты первый в лиге. Отрыв от ' + (dn ? dn.name : '—') + ': '), E_('b', null, dn ? Math.round(me.elo - dn.elo) + ' очков' : '—')); }
    el.append(top, k, t);
  });

  // ----- мои последние матчи -----
  dash.draw('myMatches', el => {
    const P = dash.data('pm'), H = dash.data('eloHist'), M = dash.data('matches'); el.replaceChildren();
    const card = el.closest('.cp-card');
    if (card) card.classList.toggle('cp-off', !window.cpMe);
    if (!window.cpMe || P.status !== 'ok') return;
    const mine = P.data.filter(r => r.pid === window.cpMe).sort((a, b) => b.date < a.date ? -1 : 1).slice(0, 10);
    const dl = {}; if (H.status === 'ok') H.data.forEach(h => { if (h.pid === window.cpMe) dl[h.mid] = h.delta; });
    const mm = {}; if (M.status === 'ok') M.data.forEach(m => mm[m.mid] = m);
    if (!mine.length) { el.append(E_('p', 'cp-cap', 'Пока нет матчей.')); return; }
    const t = E_('table', 'cp-table cp-mym'); const th = E_('thead'); const hr = E_('tr');
    ['Дата', 'Карта', 'Счёт', 'K–D', 'ADR', 'Рейтинг', 'Очки'].forEach((x, j) => hr.append(E_('th', j < 2 ? 'l' : null, x))); th.append(hr); t.append(th);
    const tb = E_('tbody');
    mine.forEach(r => {
      const m = mm[r.mid], tr = E_('tr', r.won ? 'w' : 'l'); tr.tabIndex = 0; tr.title = 'Открыть вечер';
      const d = r.date.slice(5, 10).split('-').reverse().join('.');
      const sc = m ? (r.team === 'A' ? m.score_a + ':' + m.score_b : m.score_b + ':' + m.score_a) : (r.won ? 'W' : 'L');
      const dd = dl[r.mid];
      tr.append(E_('td', 'l', d), E_('td', 'l', r.map), E_('td', 'cp-mym-sc', sc), E_('td', null, r.k + '–' + r.d), E_('td', null, Math.round(r.adr)), E_('td', null, cp().f2(r.rating)), E_('td', dd >= 0 ? 'cp-up' : 'cp-down', dd == null ? '—' : cp().sgn(dd, 0)));
      const go = () => window.cpOpenNight(window.cpDayKey(r.date));
      tr.addEventListener('click', go); tr.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
      tb.append(tr);
    });
    t.append(tb); const w = E_('div', 'cp-tablewrap'); w.append(t); el.append(w);
  });
})();
