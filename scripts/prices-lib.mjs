// Цены и редкость скинов: Skinport (цены, USD) + ByMykel/CSGO-API (редкость) + каталог WeaponPaints.
// Результат: {updated, usdKzt, items: {"<defindex>:<paint>": [minUSD, maxUSD, rarity 1..7, qty]}, agents: {"<model>": [...]} }
const WP = 'https://raw.githubusercontent.com/Nereziel/cs2-WeaponPaints/main/website/data/';
const MY = 'https://raw.githubusercontent.com/ByMykel/CSGO-API/main/public/api/en/';
const RAR = {common: 1, uncommon: 2, rare: 3, mythical: 4, legendary: 5, ancient: 6, immortal: 7, contraband: 7};
const rar = id => { const m = /^rarity_([a-z]+)/.exec(id || ''); return m ? (RAR[m[1]] || 0) : 0; };
const norm = s => String(s || '').replace(/\s+/g, ' ').replace(/\s*\|\s*Default$/i, '').trim().toLowerCase();
const base = n => n.replace(/ \((Factory New|Minimal Wear|Field-Tested|Well-Worn|Battle-Scarred)\)$/, '');

export async function buildPrices(fetchImpl = fetch) {
  const j = async (u, h) => { const r = await fetchImpl(u, {headers: h || {}}); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
  const [wp, gl, ag, my, myAg, sp, fx] = await Promise.all([
    j(WP + 'skins_en.json'), j(WP + 'gloves_en.json'), j(WP + 'agents_en.json'),
    j(MY + 'skins.json'), j(MY + 'agents.json'),
    j('https://api.skinport.com/v1/items?app_id=730&currency=USD&tradable=0', {'Accept-Encoding': 'br'}),
    j('https://open.er-api.com/v6/latest/USD').catch(() => null)
  ]);
  // цены по базовому имени (без износа; StatTrak/Souvenir не учитываем)
  const P = {};
  for (const it of sp) {
    const n = it.market_hash_name || ''; if (/^(StatTrak™|Souvenir) /.test(n)) continue;
    const lo = it.min_price != null ? it.min_price : it.suggested_price; if (lo == null) continue;
    const hi = Math.max(it.suggested_price || 0, it.max_price || 0, lo);
    const k = norm(base(n)); const p = P[k] || (P[k] = [Infinity, 0, 0]);
    p[0] = Math.min(p[0], lo); p[1] = Math.max(p[1], hi); p[2] += it.quantity || 0;
  }
  const R = {};
  for (const x of my) R[(x.weapon && x.weapon.weapon_id) + ':' + (+x.paint_index || 0)] = rar(x.rarity && x.rarity.id);
  const RA = {}; for (const a of myAg) RA[norm(a.name)] = rar(a.rarity && a.rarity.id);
  const items = {};
  const put = (key, name, r) => { const p = P[norm(name)]; items[key] = [p ? Math.round(p[0] * 100) / 100 : null, p ? Math.round(p[1] * 100) / 100 : null, r || 0, p ? p[2] : 0]; };
  for (const s of wp) { const def = s.weapon_defindex, paint = +s.paint || 0; put(def + ':' + paint, s.paint_name, R[def + ':' + paint]); }
  for (const g of gl) { if (!g.weapon_defindex) continue; put(g.weapon_defindex + ':' + (+g.paint), g.paint_name, R[g.weapon_defindex + ':' + (+g.paint)] || 6); }
  const agents = {};
  for (const a of ag) { if (!a.model || a.model === 'null') continue; const p = P[norm(a.agent_name)]; agents[a.model] = [p ? p[0] : null, p ? p[1] : null, RA[norm(a.agent_name)] || 0, p ? p[2] : 0]; }
  const usdKzt = fx && fx.rates && fx.rates.KZT ? Math.round(fx.rates.KZT * 100) / 100 : null;
  const priced = Object.values(items).filter(v => v[0] != null).length;
  return {updated: Date.now(), usdKzt, priced, total: Object.keys(items).length, items, agents};
}
