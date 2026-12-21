// ---------- Real names ↔ league nicks, and parsing Telegram pastes ----------
// Baked dictionary: league nick → how friends call him in Telegram. Extend as names come in.
window.CP_NAMES = window.CP_NAMES || {
  // ник в лиге: ['как зовут в чате', 'сокращения']
  'Nomad': ['Нурлан', 'Нур'],
  'Kestrel': ['Кирилл', 'Киря'],
};
const CPN_STOP = new Set(['я', 'го', 'гоу', 'ок', 'окей', 'тоже', 'буду', 'иду', 'в', 'деле', 'плюс', 'кто', 'сегодня', 'мы', 'ты', 'он', 'и', 'с', 'на', 'не', 'да', 'нет', 'все', 'всё', 'катка', 'катаем', 'кс', 'cs', 'вечер', 'го?', 'можно', 'если', 'чуть', 'опоздаю', 'позже', 'минус', 'пас', 'сбор', 'матч', 'лиги', 'команда', 'тут', 'здесь', 'буду?', 'еще', 'ещё', 'тогда', 'давай', 'давайте', 'пацаны', 'ребята', 'ребят', 'кто-то', 'может', 'наверное', 'точно', 'короче']);
const CPN_TR = {а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya', қ: 'k', ғ: 'g', ү: 'u', ұ: 'u', ә: 'a', ө: 'o', һ: 'h', і: 'i', ң: 'n'};
const cpnNorm = s => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}#._-]+/gu, ' ').trim();
const cpnLat = s => [...cpnNorm(s)].map(c => CPN_TR[c] != null ? CPN_TR[c] : c).join('').replace(/kh/g, 'h').replace(/x/g, 'ks');
const cpnLocal = () => { try { return JSON.parse(localStorage.getItem('cpNamesLocal') || '{}'); } catch (e) { return {}; } };
const cpnSaveLocal = o => { try { localStorage.setItem('cpNamesLocal', JSON.stringify(o)); } catch (e) {} };
window.cpNamesLearn = function (token, pid) { const o = cpnLocal(); o[cpnNorm(token)] = pid; cpnSaveLocal(o); };

// Diminutives for a Cyrillic name: Данияр → дан + чик/чо/ик/я/ка…
function cpnForms(name) {
  const n = cpnNorm(name); const out = new Set([n]);
  if (!/[а-я]/.test(n) || n.length < 4) return out;
  const stems = new Set([n.slice(0, 3), n.slice(0, 4), n.replace(/[аеиоуыэюяь]+$/, '')]);
  stems.forEach(st => { if (st.length < 3) return; ['чик', 'чо', 'ик', 'ка', 'ке', 'ек', 'ч', 'ша', 'я', 'а', 'жан', 'ым', 'чи'].forEach(suf => out.add(st + suf)); out.add(st); });
  return out;
}
function cpnIndex() {
  const Ld = dash.data('league'); if (Ld.status !== 'ok') return null;
  const byName = {}; Ld.data.forEach(r => byName[r.name] = r);
  const exact = new Map(), fuzzy = new Map();
  const add = (m, k, pid, how) => { if (!k || k.length < 2) return; const a = m.get(k) || []; if (!a.find(x => x.pid === pid)) a.push({pid, how}); m.set(k, a); };
  Ld.data.forEach(r => {
    [r.name, ...String(r.aliases || '').split(/[,;]\s*/)].filter(Boolean).forEach(nk => { add(exact, cpnNorm(nk), r.pid, 'ник'); add(exact, cpnLat(nk), r.pid, 'ник'); });
    (window.CP_NAMES[r.name] || []).forEach(nm => {
      add(exact, cpnNorm(nm), r.pid, 'имя'); add(exact, cpnLat(nm), r.pid, 'имя');
      cpnForms(nm).forEach(f => { add(fuzzy, f, r.pid, 'похоже на ' + nm); add(fuzzy, cpnLat(f), r.pid, 'похоже на ' + nm); });
    });
  });
  Object.entries(cpnLocal()).forEach(([k, pid]) => { exact.set(k, [{pid, how: 'запомнено'}]); exact.set(cpnLat(k), [{pid, how: 'запомнено'}]); });
  return {exact, fuzzy, byPid: Object.fromEntries(Ld.data.map(r => [r.pid, r]))};
}
// Parse a Telegram paste. Returns found players, ambiguous tokens and unknown names.
const CPN_NEG = /(^|[\s,.!])(пас|минус|не\s*(смогу|буду|иду|могу|получится|успею|приду)|без\s+меня|сегодня\s+не|не\s+сегодня|отбой|сливаюсь)([\s,.!?]|$)|^\s*[-–—]\s*$|^\s*[-–—]\s+\S/i;
window.cpParseTG = function (text) {
  const I = cpnIndex(); if (!I) return {hits: [], amb: [], unknown: [], neg: []};
  const look = t => { const k = cpnNorm(t); if (!k || CPN_STOP.has(k)) return null; let r = I.exact.get(k) || I.exact.get(cpnLat(t)); if (!r && k.length >= 3) r = I.fuzzy.get(k) || I.fuzzy.get(cpnLat(t)); return r || null; };
  // 1) split into messages: Telegram headers "Имя, [дата]" / "[дата] Имя:" start a new message
  const msgs = []; let cur = null;
  String(text || '').split(/\n/).forEach(line => {
    let m = line.match(/^\s*([^\[\]\n]{2,40}?),\s*\[\d[^\]]*\]\s*(.*)$/);
    if (m) { cur = {author: m[1].trim(), text: m[2] || ''}; msgs.push(cur); return; }
    m = line.match(/^\s*\[\d[^\]]*\]\s*([^:\]\n]{2,40}?):\s*(.*)$/);
    if (m) { cur = {author: m[1].trim(), text: m[2] || ''}; msgs.push(cur); return; }
    if (cur && cur.author && !line.trim()) { cur = null; return; }
    if (cur && cur.author) { const fw = (line.trim().split(/\s+/)[0] || '').replace(/^[+\-—–.]+|[+\-—–.]+$/g, ''); if (cur.text.trim() && (/\+/.test(line) || look(fw))) { cur = null; msgs.push({author: null, text: line}); return; } cur.text += '\n' + line; return; }
    if (line.trim()) msgs.push({author: null, text: line});
  });
  const hits = new Map(), neg = new Map(), amb = new Map(), unknown = new Set();
  const take = (t, isNeg, strong) => {
    const r = look(t);
    if (r && r.length === 1) { const pid = r[0].pid; if (isNeg) { neg.set(pid, {pid, token: t}); hits.delete(pid); } else if (!neg.has(pid) && !hits.has(pid)) hits.set(pid, {pid, token: t, how: r[0].how}); return true; }
    if (r && r.length > 1) { if (!isNeg) amb.set(cpnNorm(t), {token: t, pids: r.map(x => x.pid)}); return true; }
    if (strong && /\p{L}{3,}/u.test(t) && !/\s/.test(t) && !CPN_STOP.has(cpnNorm(t))) unknown.add(t);
    return false;
  };
  msgs.forEach(msg => {
    const isNeg = CPN_NEG.test(msg.text);
    if (msg.author) { const parts = msg.author.split(/\s+/); if (!take(msg.author, isNeg, false)) { let ok = false; parts.forEach(p => { if (!ok && take(p, isNeg, false)) ok = true; }); if (!ok) unknown.add(parts[0]); } }
    msg.text.replace(/\[[^\]]*\]/g, ' ').split(/[\s,;:!?()«»"'\n]+/).forEach(w => {
      const t = w.replace(/^[+\-—–.]+|[+\-—–.]+$/g, ''); if (t.length < 2) return;
      take(t, isNeg, /^[A-ZА-ЯЁ]/.test(t) && msg.text.length < 60);
    });
  });
  [...amb.keys()].forEach(k => { const a = amb.get(k); if (a.pids.some(p => hits.has(p) || neg.has(p))) amb.delete(k); });
  return {hits: [...hits.values()], neg: [...neg.values()], amb: [...amb.values()], unknown: [...unknown].slice(0, 12), byPid: I.byPid};
};

// Shared UI: paste box + results. onApply(pids:Array) gets the matched set.
window.cpTGPaste = function (el, st, onApply, limit) {
  const cp = window.cp; el.replaceChildren();
  const ta = document.createElement('textarea'); ta.className = 'ev-ta'; ta.rows = 4; ta.value = st.text || '';
  ta.placeholder = 'Вставь сюда сообщения из Telegram: «Данияр Иванов, [09.12 20:01] +», «+ Данчо», «Бекс иду». Найдём ники по именам, кличкам и никам.';
  const row = cp.el('div', 'cp-row cp-gap');
  const go = cp.el('button', 'cp-btn primary', 'Найти игроков'); go.type = 'button';
  go.addEventListener('click', () => { st.text = ta.value; st.res = window.cpParseTG(ta.value); onApply(st.res.hits.map(h => h.pid)); });
  row.append(go, cp.el('span', 'cp-cap', 'Имя, кличка, ник или второй аккаунт — всё подойдёт'));
  el.append(ta, row);
  const R = st.res; if (!R) return;
  const box = cp.el('div', 'tg-res');
  if (R.hits.length) {
    const ul = cp.el('div', 'tg-hits');
    R.hits.forEach(h => { const c = cp.el('span', 'tg-hit' + (h.how.startsWith('похоже') ? ' soft' : '')); c.append(cp.el('i', null, h.token), document.createTextNode(' → '), cp.el('b', null, R.byPid[h.pid].name)); c.title = h.how; ul.append(c); });
    box.append(cp.el('div', 'tg-h', '✓ Нашёл ' + R.hits.length + (limit && R.hits.length > limit ? ' (больше ' + limit + ' — лишних сними вручную)' : '')), ul);
  }
  if (R.neg && R.neg.length) { const ul = cp.el('div', 'tg-hits'); R.neg.forEach(h => { const c = cp.el('span', 'tg-hit neg'); c.append(cp.el('i', null, h.token), document.createTextNode(' → '), cp.el('b', null, R.byPid[h.pid].name)); ul.append(c); }); box.append(cp.el('div', 'tg-h neg', '✕ Отказались: ' + R.neg.length), ul); }
  const pickRow = (token, pids, label) => {
    const r = cp.el('div', 'tg-ask'); r.append(cp.el('span', null, label + ' «' + token + '»'));
    const s = document.createElement('select'); s.className = 'dash-select'; s.append(new Option('кто это?', ''));
    const Ld = dash.data('league');
    (pids ? pids.map(p => R.byPid[p]) : Ld.data.filter(x => x.games >= 5).slice().sort((a, b) => a.name.localeCompare(b.name))).forEach(x => s.append(new Option(x.name, x.pid)));
    const keep = cp.el('label', 'tg-keep'); const kc = document.createElement('input'); kc.type = 'checkbox'; kc.checked = true; keep.append(kc, document.createTextNode(' запомнить'));
    s.onchange = () => { if (!s.value) return; if (kc.checked) window.cpNamesLearn(token, s.value); st.res = window.cpParseTG(st.text); const add = st.res.hits.map(h => h.pid); if (!add.includes(s.value)) add.push(s.value); onApply(add); };
    r.append(s, keep); return r;
  };
  R.amb.forEach(a => box.append(pickRow(a.token, a.pids, 'Неоднозначно:')));
  R.unknown.forEach(u => box.append(pickRow(u, null, 'Не узнал')));
  if (!R.hits.length && !R.amb.length && !R.unknown.length && !(R.neg || []).length) box.append(cp.el('div', 'tg-h', 'Никого не нашёл — проверь, что вставлены сообщения'));
  el.append(box);
};

// Names editor (local) + export to bake into the site
window.cpNamesEditor = function (el) {
  const cp = window.cp, Ld = dash.data('league'); el.replaceChildren(); if (Ld.status !== 'ok') return;
  const loc = cpnLocal(); const byPidLoc = {}; Object.entries(loc).forEach(([k, p]) => (byPidLoc[p] = byPidLoc[p] || []).push(k));
  const tbl = cp.el('div', 'tg-ed');
  Ld.data.filter(r => r.games >= 30).slice().sort((a, b) => b.games - a.games).forEach(r => {
    const row = cp.el('div', 'tg-edr'); row.append(cp.el('b', null, r.name));
    const inp = document.createElement('input'); inp.type = 'text'; inp.placeholder = 'имя, клички через запятую';
    inp.value = [...(window.CP_NAMES[r.name] || []), ...(byPidLoc[r.pid] || [])].filter((v, i, a) => a.findIndex(x => cpnNorm(x) === cpnNorm(v)) === i).join(', ');
    inp.onchange = () => { const o = cpnLocal(); Object.keys(o).forEach(k => { if (o[k] === r.pid) delete o[k]; }); const base = new Set((window.CP_NAMES[r.name] || []).map(cpnNorm)); inp.value.split(',').map(x => x.trim()).filter(Boolean).forEach(x => { if (!base.has(cpnNorm(x))) o[cpnNorm(x)] = r.pid; }); cpnSaveLocal(o); window.cpToast('Сохранено для ' + r.name); };
    row.append(inp); tbl.append(row);
  });
  const ex = cp.el('button', 'cp-btn', 'Скопировать словарь, чтобы вшить в сайт'); ex.type = 'button';
  ex.addEventListener('click', () => {
    const o = cpnLocal(), out = JSON.parse(JSON.stringify(window.CP_NAMES)); const nm = {}; Ld.data.forEach(r => nm[r.pid] = r.name);
    Object.entries(o).forEach(([k, p]) => { const n = nm[p]; (out[n] = out[n] || []); if (!out[n].some(x => cpnNorm(x) === k)) out[n].push(k.charAt(0).toUpperCase() + k.slice(1)); });
    try { navigator.clipboard.writeText(JSON.stringify(out, null, 1)).then(() => window.cpToast('Скопировано — пришли мне, вшью для всех')); } catch (e) { window.cpToast('Не получилось скопировать'); }
  });
  el.append(tbl, ex, cp.el('p', 'cp-cap', 'Правки сохраняются в этом браузере. Чтобы они работали у всех — нажми кнопку и пришли мне.'));
};

window.cpBalTG = window.cpBalTG || {};
dash.draw('balTG', el => window.cpTGPaste(el, window.cpBalTG, pids => {
  const s = window.cpS; s.sel = new Set(pids.slice(0, 16)); s.variants = []; s.vi = 0; s.split = false;
  ['roster', 'selCount', 'teams', 'balTG'].forEach(n => dash.draw(n));
}));
dash.draw('namesEd', el => window.cpNamesEditor(el));
