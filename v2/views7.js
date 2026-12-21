// ---------- Скины: каталог плагина WeaponPaints (github.com/Nereziel/cs2-WeaponPaints) ----------
(function () {
  const RAW = 'https://raw.githubusercontent.com/Nereziel/cs2-WeaponPaints/main/website/data/';
  const CATS = [
    ['mine', 'Мой набор'], ['knife', 'Ножи'], ['glove', 'Перчатки'], ['agent', 'Агенты'],
    ['pistol', 'Пистолеты', ['weapon_glock', 'weapon_usp_silencer', 'weapon_hkp2000', 'weapon_p250', 'weapon_deagle', 'weapon_fiveseven', 'weapon_tec9', 'weapon_cz75a', 'weapon_elite', 'weapon_revolver']],
    ['rifle', 'Винтовки', ['weapon_ak47', 'weapon_m4a1', 'weapon_m4a1_silencer', 'weapon_galilar', 'weapon_famas', 'weapon_sg556', 'weapon_aug']],
    ['sniper', 'Снайперские', ['weapon_awp', 'weapon_ssg08', 'weapon_scar20', 'weapon_g3sg1']],
    ['smg', 'ПП', ['weapon_mac10', 'weapon_mp9', 'weapon_mp7', 'weapon_mp5sd', 'weapon_ump45', 'weapon_p90', 'weapon_bizon']],
    ['heavy', 'Тяжёлое', ['weapon_nova', 'weapon_xm1014', 'weapon_mag7', 'weapon_sawedoff', 'weapon_m249', 'weapon_negev', 'weapon_taser']]
  ];
  const SIDE_ONLY = {weapon_glock: 't', weapon_tec9: 't', weapon_ak47: 't', weapon_galilar: 't', weapon_sg556: 't', weapon_g3sg1: 't', weapon_mac10: 't', weapon_sawedoff: 't', weapon_elite: null,
    weapon_usp_silencer: 'ct', weapon_hkp2000: 'ct', weapon_fiveseven: 'ct', weapon_m4a1: 'ct', weapon_m4a1_silencer: 'ct', weapon_famas: 'ct', weapon_aug: 'ct', weapon_scar20: 'ct', weapon_mp9: 'ct', weapon_mag7: 'ct'};
  const WEAR = [['Прямо с завода', 0, .07], ['Немного поношенное', .07, .15], ['После полевых', .15, .38], ['Поношенное', .38, .45], ['Закалённое в боях', .45, 1]];
  const wearName = w => (WEAR.find(x => w >= x[1] && w < x[2]) || WEAR[4])[0];
  const KEY = 'cpSkins2';
  const RCOL = ['#3a3a44', '#b0c3d9', '#5e98d9', '#4b69ff', '#8847ff', '#d32ce6', '#eb4b4b', '#e4ae39'];
  const RNAME = ['', 'Ширпотреб', 'Промышленное', 'Армейское', 'Запрещённое', 'Засекреченное', 'Тайное', 'Контрабанда'];
  const PR = (def, paint) => (ST.prices && ST.prices.items[def + ':' + (+paint || 0)]) || null;
  const PA = model => (ST.prices && ST.prices.agents[model]) || null;
  const kzt = usd => { const r = (ST.prices && ST.prices.usdKzt) || 0; return r ? Math.round(usd * r / (usd * r > 10000 ? 1000 : 10)) * (usd * r > 10000 ? 1000 : 10) : null; };
  const money = usd => { if (usd == null) return ''; const t = kzt(usd); return t ? t.toLocaleString('ru-RU') + ' ₸' : '$' + usd.toFixed(2); };
  async function loadPrices() {
    if (ST.prices || ST.pLoading || !(window.cpSteam && window.cpSteam.live && window.cpSteam.live())) return;
    ST.pLoading = true;
    try { const r = await fetch('/api/prices'); if (r.ok) { ST.prices = await r.json(); redraw(); } } catch (e) {}
    ST.pLoading = false;
  }
  const blank = () => ({skins: {}, knife: null, glove: null, agent: null});
  const E_ = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const B = (c, x, fn) => { const b = E_('button', c, x); b.type = 'button'; b.addEventListener('click', fn); return b; };

  const ST = {side: 't', cat: 'mine', weapon: 'weapon_ak47', preview: null, q: '', sort: 'def', prices: null, undo: null, data: null, loading: false, err: null, dirty: false, saving: false, savedAt: 0, remote: false};
  let LO = (function () { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } })() || {t: blank(), ct: blank()};
  const live = () => !!(window.cpSteam && window.cpSteam.live && window.cpSteam.live());
  const token = () => { const u = window.cpSteam && window.cpSteam.user(); return u && u.token && !/\.unsigned$/.test(u.token) ? u.token : null; };

  // ---- data ----
  async function loadData() {
    if (ST.data || ST.loading) return; ST.loading = true; redraw();
    try {
      const [s, g, a] = await Promise.all(['skins_en.json', 'gloves_en.json', 'agents_en.json'].map(f => fetch(RAW + f).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })));
      const byW = {}, names = {};
      s.forEach(x => { (byW[x.weapon_name] = byW[x.weapon_name] || []).push(x); if (!names[x.weapon_name]) names[x.weapon_name] = {def: x.weapon_defindex, name: x.paint_name.split('|')[0].trim()}; });
      ST.data = {byW, names, gloves: g.filter(x => x.weapon_defindex), agents: a.filter(x => x.model && x.model !== 'null'), knives: Object.keys(names).filter(w => /knife|bayonet/.test(w))};
    } catch (e) { ST.err = 'Не удалось загрузить каталог скинов. Проверь интернет и обнови страницу.'; }
    ST.loading = false; redraw();
  }
  async function loadRemote() {
    if (!live() || !token() || ST.remote) return; ST.remote = true;
    try { const r = await fetch('/api/loadout', {headers: {Authorization: 'Bearer ' + token()}, cache: 'no-store'}); if (r.ok) { const j = await r.json(); if (j && j.t) { LO = {t: Object.assign(blank(), j.t), ct: Object.assign(blank(), j.ct)}; saveLocal(); redraw(); } } } catch (e) {}
  }
  const saveLocal = () => { try { localStorage.setItem(KEY, JSON.stringify(LO)); } catch (e) {} };
  let tm = null;
  function changed() {
    saveLocal(); ST.dirty = true; redraw();
    clearTimeout(tm); tm = setTimeout(push, 900);
  }
  async function push() {
    if (!live() || !token()) { ST.dirty = false; ST.savedAt = Date.now(); redraw(); return; }
    ST.saving = true; redraw();
    try { const r = await fetch('/api/loadout', {method: 'PUT', headers: {Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json'}, body: JSON.stringify(LO)}); if (r.ok) { ST.dirty = false; ST.savedAt = Date.now(); } else window.cpToast && window.cpToast(r.status === 401 ? 'Войди через Steam ещё раз, чтобы сохранить' : 'Не удалось сохранить'); }
    catch (e) { window.cpToast && window.cpToast('Нет связи с сервером'); }
    ST.saving = false; redraw();
  }

  // ---- helpers ----
  const cur = () => LO[ST.side];
  const sideOk = w => !SIDE_ONLY[w] || SIDE_ONLY[w] === ST.side;
  const skinOf = w => { const d = ST.data; if (!d) return null; const def = d.names[w] && d.names[w].def; const c = cur().skins[def]; if (!c) return null; return (d.byW[w] || []).find(x => +x.paint === +c.paint) || null; };
  const short = n => (n || '').split('|').slice(1).join('|').trim() || 'Стандарт';
  function weaponsOf(cat) { const c = CATS.find(x => x[0] === cat); return c && c[2] ? c[2].filter(sideOk) : []; }
  function redraw() { ['skHead', 'skGrid', 'skPanel'].forEach(n => dash.draw(n)); }
  window.cpSkRedraw = redraw;

  // ---- готовые подборки ----
  const PACKS = [
    {id: 'exp', title: 'Самый дорогой', dot: '#e4ae39', mode: 'exp'},
    {id: 'budget', title: 'Бюджетный', dot: '#5e98d9', mode: 'budget'},
    {id: 'red', title: 'Красный', dot: '#eb4b4b', kw: ['crimson', 'blood', 'red', 'ruby', 'slaughter', 'cherry', 'vulcan', 'fire serpent', 'scarlet', 'hot rod', 'code red', 'bloodsport', 'magma', 'firestarter', 'blaze', 'wildfire', 'inferno']},
    {id: 'green', title: 'Зелёный', dot: '#4bd06b', kw: ['emerald', 'jade', 'green', 'toxic', 'venom', 'lime', 'hedge', 'spearmint', 'atomic', 'bamboo', 'gamma doppler', 'boreal', 'forest', 'acid', 'poison', 'jungle', 'nuclear']},
    {id: 'blue', title: 'Синий', dot: '#4b8bff', kw: ['sapphire', 'blue', 'cobalt', 'ocean', 'azure', 'frost', 'ice', 'aquamarine', 'water', 'tide', 'marine', 'navy', 'polar', 'night']},
    {id: 'gold', title: 'Золотой', dot: '#f2c14e', kw: ['gold', 'golden', 'lore', 'king', 'imperial', 'empress', 'emperor', 'sun', 'amber', 'yellow', 'tiger tooth', 'lion', 'medusa', 'gungnir']}
  ];
  const PACK_W = {t: ['weapon_ak47', 'weapon_awp', 'weapon_deagle', 'weapon_glock'], ct: ['weapon_m4a1_silencer', 'weapon_awp', 'weapon_deagle', 'weapon_usp_silencer']};
  function pickBest(cands, pack) {
    const lo = c => c.p && c.p[0] != null ? c.p[0] : null, ra = c => (c.p && c.p[2]) || 0;
    let L = cands.filter(c => +c.paint > 0);
    if (pack.kw) L = L.filter(c => pack.kw.some(k => c.name.toLowerCase().split('|').slice(1).join('|').includes(k)));
    if (pack.mode === 'budget') { const cheap = L.filter(c => lo(c) != null && lo(c) <= 5); if (cheap.length) L = cheap; else if (ST.prices) L = L.filter(c => lo(c) != null); L.sort((a, b) => ra(b) - ra(a) || (lo(a) ?? 1e9) - (lo(b) ?? 1e9)); return L[0] || null; }
    L.sort((a, b) => (lo(b) ?? -1) - (lo(a) ?? -1) || ra(b) - ra(a) || b.paint - a.paint);
    return L[0] || null;
  }
  function buildPack(pack) {
    const d = ST.data, side = ST.side, o = {skins: {}, knife: null, glove: null, agent: cur().agent};
    const knifeC = []; d.knives.forEach(w => (d.byW[w] || []).forEach(x => knifeC.push({w, def: d.names[w].def, paint: +x.paint, name: x.paint_name, p: PR(d.names[w].def, x.paint)})));
    const k = pickBest(knifeC, pack); if (k) { o.knife = k.w; o.skins[k.def] = {paint: k.paint, wear: .01, seed: 0}; }
    const g = pickBest(d.gloves.map(x => ({def: x.weapon_defindex, paint: +x.paint, name: x.paint_name, p: PR(x.weapon_defindex, x.paint)})), pack);
    if (g) { o.glove = {defindex: g.def, paint: g.paint}; o.skins[g.def] = {paint: g.paint, wear: .01, seed: 0}; }
    PACK_W[side].forEach(w => { if (!d.names[w]) return; const def = d.names[w].def; const c = pickBest((d.byW[w] || []).map(x => ({def, paint: +x.paint, name: x.paint_name, p: PR(def, x.paint)})), pack); if (c) o.skins[def] = {paint: c.paint, wear: .01, seed: 0}; });
    return o;
  }
  function applyPack(pack) {
    if (!ST.data) return;
    const prev = JSON.parse(JSON.stringify(cur())), o = buildPack(pack);
    LO[ST.side] = Object.assign(cur(), {knife: o.knife || cur().knife, glove: o.glove || cur().glove, skins: Object.assign({}, cur().skins, o.skins)});
    ST.undo = {prev, side: ST.side, title: pack.title, n: Object.keys(o.skins).length};
    ST.preview = null; ST.cat = 'mine';
    changed();
  }
  function previewPack(pack) { if (!ST.data) return; ST.preview = {pack, lo: Object.assign(blank(), buildPack(pack))}; ST.cat = 'mine'; ST.q = ''; redraw(); }
  // слоты набора: нож, перчатки, агент, основное оружие стороны + всё, на что выбран скин
  function slotsOf(lo, side) {
    const d = ST.data, out = [];
    const kn = lo.knife; const knDef = kn && d.names[kn] && d.names[kn].def;
    const ks = kn && (d.byW[kn] || []).find(x => +x.paint === +((lo.skins[knDef] || {}).paint || 0));
    out.push({slot: 'Нож', cat: 'knife', w: kn, name: kn ? d.names[kn].name.replace('★ ', '') + ' | ' + (ks ? short(ks.paint_name) : 'Стандарт') : 'Стандартный нож', img: ks ? ks.image : null, p: ks ? PR(knDef, ks.paint) : null});
    const g = lo.glove && d.gloves.find(x => x.weapon_defindex === lo.glove.defindex && +x.paint === +lo.glove.paint);
    out.push({slot: 'Перчатки', cat: 'glove', name: g ? g.paint_name.replace('★ ', '') : 'Стандартные', img: g && g.image, p: g ? PR(g.weapon_defindex, g.paint) : null});
    const a = lo.agent && d.agents.find(x => x.model === lo.agent);
    out.push({slot: 'Агент', cat: 'agent', name: a ? a.agent_name.split('|')[0].trim() : 'Стандартный', img: a && a.image, p: a ? PA(a.model) : null});
    const ws = new Set(PACK_W[side]);
    Object.keys(lo.skins).forEach(def => { const w = Object.keys(d.names).find(k => String(d.names[k].def) === def && !/knife|bayonet/.test(k)); if (w && (!SIDE_ONLY[w] || SIDE_ONLY[w] === side)) ws.add(w); });
    [...ws].forEach(w => { if (!d.names[w]) return; const def = d.names[w].def, c = lo.skins[def], x = c && (d.byW[w] || []).find(y => +y.paint === +c.paint);
      const cat = (CATS.find(cc => cc[2] && cc[2].includes(w)) || [])[0];
      out.push({slot: d.names[w].name, cat, w, name: x ? short(x.paint_name) : 'Стандарт', img: (x || (d.byW[w] || [])[0] || {}).image, p: x ? PR(def, x.paint) : null, wear: c && c.wear}); });
    return out;
  }
  function slotCards(list, onClick) {
    const grid = E_('div', 'sk2-mine');
    list.forEach(it => {
      const b = B('sk2-slot' + (it.p ? ' rar' : ''), '', () => onClick && onClick(it));
      if (it.p) b.style.setProperty('--rc', RCOL[it.p[2]] || RCOL[0]);
      const i = E_('img'); i.alt = ''; i.loading = 'lazy'; if (it.img) i.src = it.img; else b.classList.add('noimg');
      b.append(E_('small', 'sk2-slot-k', it.slot), i, E_('b', null, it.name));
      b.append(E_('small', 'sk2-price', it.p && it.p[0] != null ? 'от ' + money(it.p[0]) : it.img ? '' : '—'));
      grid.append(b);
    });
    return grid;
  }
  const total = list => list.reduce((s, it) => s + (it.p && it.p[0] != null ? it.p[0] : 0), 0);

  // ---- шапка: стороны, поиск, статус ----
  dash.draw('skHead', el => {
    el.replaceChildren(); loadData(); loadRemote(); loadPrices();
    const top = E_('div', 'sk2-top');
    const t = E_('div'); t.append(E_('p', 'cp-eyebrow', 'Скин-ченджер лиги'), E_('h2', 'sk2-title', 'Мой инвентарь'));
    const st = E_('span', 'sk2-status' + (ST.dirty || ST.saving ? ' busy' : ''));
    st.textContent = ST.saving ? 'Сохраняю…' : ST.dirty ? 'Есть изменения' : !live() ? 'Сохранено в этом браузере' : !token() ? 'Войди через Steam, чтобы сохранить' : ST.savedAt ? 'Сохранено ✓' : 'Синхронизировано со Steam ID';
    top.append(t, st); el.append(top);
    const bar = E_('div', 'sk2-bar');
    const seg = E_('div', 'sk2-seg');
    [['t', 'Атака (T)'], ['ct', 'Защита (CT)']].forEach(([k, l]) => seg.append(B(ST.side === k ? 'on' : '', l, () => { ST.side = k; if (!sideOk(ST.weapon)) { const w = weaponsOf(ST.cat)[0]; if (w) ST.weapon = w; } redraw(); })));
    const q = E_('input', 'g5-in sk2-q'); q.type = 'search'; q.placeholder = 'Поиск скина…'; q.value = ST.q; q.setAttribute('aria-label', 'Поиск скина');
    q.addEventListener('input', () => { ST.q = q.value; dash.draw('skGrid'); });
    bar.append(seg, q); el.append(bar);
    const cats = E_('div', 'sk2-cats');
    CATS.forEach(([k, l]) => cats.append(B('sk2-cat' + (ST.cat === k ? ' on' : ''), l, () => { ST.cat = k; ST.q = ''; ST.preview = null; if (CATS.find(x => x[0] === k)[2]) ST.weapon = weaponsOf(k)[0]; else if (k === 'knife') ST.weapon = cur().knife || (ST.data && ST.data.knives[0]) || null; redraw(); })));
    el.append(cats);
    const pk = E_('div', 'sk2-packs'); pk.append(E_('span', 'g5-sub', 'Готовые подборки'));
    PACKS.forEach(p => { const b = B('sk2-pack' + (ST.preview && ST.preview.pack.id === p.id ? ' on' : ''), '', () => previewPack(p)); const dt = E_('i'); dt.style.background = p.dot; b.append(dt, document.createTextNode(p.title)); b.title = 'Нож, перчатки и основное оружие для ' + (ST.side === 't' ? 'атаки' : 'защиты'); pk.append(b); });
    el.append(pk);
    if (ST.undo) {
      const u = E_('div', 'sk2-undo'); u.append(E_('span', null, 'Подборка «' + ST.undo.title + '» применена для ' + (ST.undo.side === 't' ? 'атаки' : 'защиты') + ' · ' + ST.undo.n + ' предметов'));
      u.append(B('cp-btn ghost', 'Отменить', () => { LO[ST.undo.side] = ST.undo.prev; ST.undo = null; changed(); }), B('sk2-x', '✕', () => { ST.undo = null; redraw(); }));
      el.append(u);
    }
  });

  // ---- список оружия категории (слева) ----
  dash.draw('skPanel', el => {
    el.replaceChildren(); const d = ST.data; if (!d) return;
    const list = E_('div', 'sk2-list');
    const row = (w, label, img, sub, on, fn) => { const b = B('sk2-w' + (on ? ' on' : ''), '', fn); const i = E_('img'); i.loading = 'lazy'; i.alt = ''; if (img) i.src = img; b.append(i, E_('span'), E_('small')); b.children[1].textContent = label; b.children[2].textContent = sub; list.append(b); };
    if (ST.cat === 'mine') {
      ['t', 'ct'].forEach(sd => { const L = slotsOf(LO[sd], sd), n = L.filter(x => x.img && x.name && !/^Стандарт/.test(x.name)).length, sum = total(L);
        const b = B('sk2-sidecard' + (ST.side === sd ? ' on' : ''), '', () => { ST.side = sd; ST.preview = null; redraw(); });
        b.append(E_('b', null, sd === 't' ? 'Атака (T)' : 'Защита (CT)'), E_('span', null, n + ' предметов со скином'), E_('small', 'sk2-price', sum ? '≈ ' + money(sum) : ST.prices ? 'цена —' : 'цены на сайте'));
        el.append(b); });
      return;
    }
    if (ST.cat === 'knife') {
      el.append(E_('p', 'g5-sub', 'Модель ножа'));
      d.knives.forEach(w => { const sk = cur().knife === w ? skinOf(w) : null; row(w, d.names[w].name.replace('★ ', ''), (sk || d.byW[w][0]).image, cur().knife === w ? (sk ? short(sk.paint_name) : 'выбран') : '', ST.weapon === w, () => { ST.weapon = w; redraw(); }); });
    } else if (ST.cat === 'glove' || ST.cat === 'agent') {
      const c = cur(); const g = ST.cat === 'glove' ? (c.glove && d.gloves.find(x => x.weapon_defindex === c.glove.defindex && +x.paint === c.glove.paint)) : (c.agent && d.agents.find(x => x.model === c.agent));
      el.append(E_('p', 'g5-sub', ST.cat === 'glove' ? 'Сейчас перчатки' : 'Сейчас агент'));
      row('', g ? (g.paint_name || g.agent_name) : 'Стандарт', g && g.image, ST.side === 't' ? 'атака' : 'защита', true, () => {});
    } else {
      el.append(E_('p', 'g5-sub', CATS.find(x => x[0] === ST.cat)[1]));
      weaponsOf(ST.cat).forEach(w => { const sk = skinOf(w); row(w, d.names[w] ? d.names[w].name : w, (sk || (d.byW[w] || [])[0] || {}).image, sk ? short(sk.paint_name) : 'стандарт', ST.weapon === w, () => { ST.weapon = w; ST.q = ''; redraw(); }); });
    }
    el.append(list);
  });

  // ---- сетка скинов + редактор износа ----
  dash.draw('skGrid', el => {
    el.replaceChildren();
    if (ST.err) { el.append(E_('p', 'g5-p', ST.err)); return; }
    const d = ST.data; if (!d) { el.append(E_('p', 'g5-note', 'Загружаю каталог скинов…')); return; }
    const q = ST.q.trim().toLowerCase(); const c = cur();
    if (ST.cat === 'mine') {
      const pv = ST.preview, L = slotsOf(pv ? pv.lo : c, ST.side), sum = total(L);
      const h = E_('div', 'sk2-mine-h');
      const ht = E_('div'); ht.append(E_('p', 'cp-eyebrow', pv ? 'Предпросмотр подборки' : 'Сейчас на тебе · ' + (ST.side === 't' ? 'атака' : 'защита')), E_('h3', null, pv ? 'Подборка «' + pv.pack.title + '»' : 'Мой набор'));
      h.append(ht, E_('div', 'sk2-total', sum ? '≈ ' + money(sum) : ST.prices ? '' : 'Цены появятся на сайте'));
      el.append(h);
      if (pv) { const r = E_('div', 'sk2-pv-b'); r.append(B('cp-btn primary', 'Надеть эту подборку', () => applyPack(pv.pack)), B('cp-btn ghost', 'Отмена', () => { ST.preview = null; redraw(); })); el.append(r); }
      el.append(slotCards(L, it => { if (pv) return; ST.cat = it.cat || 'mine'; if (it.w) ST.weapon = it.w; redraw(); }));
      if (!pv) el.append(E_('p', 'g5-note', 'Нажми на предмет, чтобы поменять скин. Или выбери готовую подборку выше — сначала покажем, что в неё входит.'));
      return;
    }
    let items = [], isSel, pick;
    if (ST.cat === 'glove') {
      items = d.gloves.map(x => ({img: x.image, name: x.paint_name, key: x.weapon_defindex + ':' + x.paint, x, p: PR(x.weapon_defindex, x.paint), ord: +x.paint}));
      isSel = it => c.glove && it.key === c.glove.defindex + ':' + c.glove.paint;
      pick = it => { c.glove = isSel(it) ? null : {defindex: it.x.weapon_defindex, paint: +it.x.paint}; if (c.glove) c.skins[c.glove.defindex] = Object.assign({wear: .01, seed: 0}, c.skins[c.glove.defindex] || {}, {paint: c.glove.paint}); changed(); };
    } else if (ST.cat === 'agent') {
      items = d.agents.filter(x => x.team === (ST.side === 't' ? 2 : 3)).map((x, i) => ({img: x.image, name: x.agent_name, key: x.model, x, p: PA(x.model), ord: i}));
      isSel = it => c.agent === it.key; pick = it => { c.agent = isSel(it) ? null : it.key; changed(); };
    } else {
      const w = ST.weapon; if (!w) { el.append(E_('p', 'g5-note', 'Выбери оружие слева.')); return; }
      const def = d.names[w].def;
      items = (d.byW[w] || []).map(x => ({img: x.image, name: x.paint_name, key: String(+x.paint), x, p: PR(def, x.paint), ord: +x.paint}));
      isSel = it => (c.skins[def] ? String(c.skins[def].paint) : '0') === it.key && (ST.cat !== 'knife' || c.knife === w);
      pick = it => {
        if (ST.cat === 'knife') c.knife = w;
        if (+it.x.paint === 0) delete c.skins[def]; else c.skins[def] = Object.assign({wear: .01, seed: 0}, c.skins[def] || {}, {paint: +it.x.paint});
        changed();
      };
      // редактор выбранного
      const sel = c.skins[def] && (d.byW[w] || []).find(x => +x.paint === +c.skins[def].paint);
      const ed = E_('div', 'sk2-ed');
      const im = E_('img'); im.alt = ''; im.src = (sel || d.byW[w][0]).image;
      const info = E_('div', 'sk2-ed-i');
      info.append(E_('p', 'cp-eyebrow', d.names[w].name + (ST.cat === 'knife' && c.knife !== w ? ' · не выбран' : '') + ' · ' + (ST.side === 't' ? 'атака' : 'защита')), E_('h3', null, sel ? short(sel.paint_name) : 'Стандартный'));
      if (sel) {
        const s = c.skins[def];
        const wl = E_('label', 'sk2-f'); const wr = E_('input'); wr.type = 'range'; wr.min = 0; wr.max = 1; wr.step = .001; wr.value = s.wear; wr.setAttribute('aria-label', 'Износ');
        const wv = E_('span', null, s.wear.toFixed(3) + ' · ' + wearName(s.wear));
        wr.addEventListener('input', () => { s.wear = +wr.value; wv.textContent = s.wear.toFixed(3) + ' · ' + wearName(s.wear); });
        wr.addEventListener('change', changed);
        wl.append(E_('small', null, 'Износ (float)'), wr, wv);
        const sl = E_('label', 'sk2-f sk2-seed'); const sd = E_('input', 'g5-in'); sd.type = 'number'; sd.min = 0; sd.max = 1000; sd.value = s.seed; sd.setAttribute('aria-label', 'Паттерн');
        sd.addEventListener('change', () => { s.seed = Math.max(0, Math.min(1000, parseInt(sd.value, 10) || 0)); changed(); });
        sl.append(E_('small', null, 'Паттерн (seed 0–1000)'), sd);
        const row = E_('div', 'sk2-fs'); row.append(wl, sl);
        info.append(row, B('cp-btn ghost', 'Сбросить на стандартный', () => { delete c.skins[def]; changed(); }));
      } else if (ST.cat === 'knife' && c.knife !== w) info.append(B('cp-btn primary', 'Взять этот нож', () => { c.knife = w; changed(); }));
      ed.append(im, info); el.append(ed);
    }
    if (q) items = items.filter(it => it.name.toLowerCase().includes(q));
    const lo = it => it.p && it.p[0] != null ? it.p[0] : null, ra = it => (it.p && it.p[2]) || 0;
    const so = {
      exp: (a, b) => (lo(b) ?? -1) - (lo(a) ?? -1), cheap: (a, b) => (lo(a) ?? 1e9) - (lo(b) ?? 1e9),
      'new': (a, b) => b.ord - a.ord, rare: (a, b) => ra(b) - ra(a) || (lo(b) ?? -1) - (lo(a) ?? -1)
    }[ST.sort];
    if (so) items = items.slice().sort(so);
    const sb = E_('div', 'sk2-sort'); sb.append(E_('span', 'g5-sub', items.length + ' шт.'));
    [['def', 'По умолчанию'], ['exp', 'Дороже'], ['cheap', 'Дешевле'], ['new', 'Новее'], ['rare', 'Редкие']].forEach(([k, l]) => sb.append(B('sk2-sb' + (ST.sort === k ? ' on' : ''), l, () => { ST.sort = k; dash.draw('skGrid'); })));
    el.append(sb);
    const grid = E_('div', 'sk2-grid');
    const LIM = 240; items.slice(0, LIM).forEach(it => {
      const b = B('sk2-card' + (isSel(it) ? ' on' : ''), '', () => pick(it));
      const i = E_('img'); i.loading = 'lazy'; i.alt = ''; if (it.img) i.src = it.img; else b.classList.add('noimg');
      b.append(i, E_('span', null, ST.cat === 'agent' ? it.name.split('|')[0].trim() : short(it.name)));
      if (it.p) { b.style.setProperty('--rc', RCOL[it.p[2]] || RCOL[0]); b.classList.add('rar'); b.title = (RNAME[it.p[2]] || '') + (it.p[0] != null ? ' · от ' + money(it.p[0]) + (it.p[1] > it.p[0] ? ' до ' + money(it.p[1]) : '') : ''); if (it.p[0] != null) b.append(E_('small', 'sk2-price', 'от ' + money(it.p[0]))); }
      if (isSel(it)) b.append(E_('em', null, '✓'));
      grid.append(b);
    });
    if (!items.length) grid.append(E_('p', 'g5-note', 'Ничего не нашлось.'));
    el.append(grid);
    if (items.length > LIM) el.append(E_('p', 'g5-note', 'Показаны первые ' + LIM + ' — уточни поиск.'));
    el.append(E_('p', 'sk2-foot', (ST.prices ? 'Цены — минимальные на Skinport, обновляются каждый понедельник (последний раз ' + new Date(ST.prices.updated).toLocaleDateString('ru-RU') + '). ' : '') + 'Каталог и изображения — открытый плагин WeaponPaints. Выбор сохраняется к твоему Steam ID и появится в игре, когда на нашем сервере будет установлен плагин.'));
  });
})();
