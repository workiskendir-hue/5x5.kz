"""Демо-лига: 16 вымышленных игроков, ~60 карт за 3 месяца, с раундами (для Swing / Рейтинга 3.0).
Steam ID демо-игроков ниже допустимого диапазона Steam (< 76561197960265728) — с реальными аккаунтами не пересекаются.
Запуск: python3 scripts/demo_league.py  ->  raw/cybershoke_full.json, raw/r3_swing_out.txt
"""
import json, math, os, random, sys, time
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(ROOT)
sys.path.insert(0, os.path.join(ROOT, 'scripts'))
from parse_t import parse

rnd = random.Random(55)
NICKS = ['Nomad', 'Kestrel', 'Ferrum', 'Zenit', 'Atlas', 'Pixel', 'Raven', 'Tundra', 'Comet', 'Viper', 'Lynx', 'Bolt', 'Echo', 'Drift', 'Orbit', 'Mango']
PL = [dict(sid='7656119000000%04d' % (i + 1), name=n, skill=rnd.gauss(0, 0.22), hs=rnd.uniform(25, 65), lvl=rnd.randint(2, 10)) for i, n in enumerate(NICKS)]
MAPS = ['de_inferno', 'de_dust2', 'de_mirage', 'de_nuke', 'de_ancient', 'de_anubis']
sig = lambda x: 1 / (1 + math.exp(-x))


def sim_match(mid, t, ten):
    rnd.shuffle(ten); A, B = ten[:5], ten[5:]
    pl = A + B                                  # индексы 0-4 = team_2, 5-9 = team_3
    start = rnd.choice(['T', 'CT'])
    st = {i: dict(k=0, d=0, a=0, dmg=0, hs=0, kast=0, fk=0, fd=0, mk=[0] * 6, v=[0] * 6, T=[0, 0], CT=[0, 0]) for i in range(10)}
    duel = {}; rounds = []; sc = [0, 0]; r = 0
    def side2(r):
        if r <= 12: return start
        if r <= 24: return 'CT' if start == 'T' else 'T'
        return ('CT' if start == 'T' else 'T') if ((r - 25) // 3) % 2 == 0 else start
    while True:
        r += 1
        s2 = side2(r); sideof = lambda i: s2 if i < 5 else ('CT' if s2 == 'T' else 'T')
        pistol = r in (1, 13) or (r > 24 and (r - 25) % 3 == 0 and False)
        e = [20 if pistol else rnd.randint(60, 600), 20 if pistol else rnd.randint(60, 600)]
        alive = [set(range(5)), set(range(5, 10))]; seq = ''; kills_r = {i: 0 for i in range(10)}; involved = set(); plant = None
        ecoA = (e[0] - e[1]) / 400
        while alive[0] and alive[1]:
            if plant is None and rnd.random() < 0.18:
                Tteam = 0 if s2 == 'T' else 1
                if alive[Tteam]: plant = rnd.choice(sorted(alive[Tteam])); seq += 'P%d' % plant
            a = rnd.choice(sorted(alive[0])); b = rnd.choice(sorted(alive[1]))
            pA = sig(1.2 * (pl[a]['skill'] - pl[b]['skill']) + 0.35 * (len(alive[0]) - len(alive[1])) + ecoA)
            k, v = (a, b) if rnd.random() < pA else (b, a)
            alive[0 if v < 5 else 1].discard(v); seq += '%d%d' % (k, v)
            st[k]['k'] += 1; st[v]['d'] += 1; kills_r[k] += 1; involved |= {k}
            st[k]['dmg'] += rnd.randint(70, 100)
            if rnd.random() * 100 < pl[k]['hs']: st[k]['hs'] += 1
            mates = [m for m in (alive[0] if k < 5 else alive[1]) if m != k]
            if mates and rnd.random() < 0.3: m = rnd.choice(mates); st[m]['a'] += 1; st[m]['dmg'] += rnd.randint(20, 60); involved.add(m)
            st[k][sideof(k)][0] += 1; st[v][sideof(v)][1] += 1
            if len(seq.replace('P', '')) == 2 or (seq.startswith('P') and len(seq) == 4): st[k]['fk'] += 1; st[v]['fd'] += 1
            a_, b_ = pl[k]['sid'], pl[v]['sid']; duel.setdefault(a_, {}); duel[a_][b_] = duel[a_].get(b_, 0) + 1
        w = 0 if alive[0] else 1
        for i in range(10):
            if kills_r[i]: st[i]['mk'][min(5, kills_r[i])] += 1
            if i in involved or i in alive[0] or i in alive[1]: st[i]['kast'] += 1
            st[i]['dmg'] += rnd.randint(0, 22)
        if len(alive[w]) == 1 and rnd.random() < 0.25: st[next(iter(alive[w]))]['v'][rnd.randint(1, 2)] += 1
        sc[w] += 1; rounds.append('R %d %d %d %d %s' % (r, 2 if w == 0 else 3, e[0], e[1], seq))
        if (r <= 24 and max(sc) == 13) or (r > 24 and max(sc) >= 16 and abs(sc[0] - sc[1]) >= 2) or r >= 30: break
    R = r; win = 'team_2' if sc[0] > sc[1] else 'team_3'
    lines = ['M %d,%d,%s,%d,%s,%d,%d,%s' % (mid, t, rnd.choice(MAPS), R, win, sc[0], sc[1], start), 'L ' + ','.join(str(PL.index(p)) for p in pl)]
    for i, p in enumerate(pl):
        s = st[i]; k1 = s['mk'][1]
        lines.append('P ' + ','.join(str(x) for x in [PL.index(p), 2 if i < 5 else 3, p['lvl'], s['k'], s['d'], s['a'], round(s['dmg'] / R), round(s['hs'] / s['k'] * 100) if s['k'] else 0,
                     round(s['kast'] / R * 100), s['fk'], s['fd'], k1, s['mk'][2], s['mk'][3], s['mk'][4], s['mk'][5], s['v'][1], s['v'][2], 0, 0, 0, s['T'][0], s['T'][1], s['CT'][0], s['CT'][1]]))
    sid2i = {p['sid']: PL.index(p) for p in PL}
    lines.append('D ' + ' '.join('%d:%s' % (sid2i[a], '.'.join('%d=%d' % (sid2i[b], n) for b, n in row.items())) for a, row in duel.items()))
    return lines + rounds


txt = ['S ' + ','.join(p['sid'] for p in PL), 'N ' + '|'.join(p['name'] for p in PL)]
now = int(time.time()); mid = 1000001
day = now - 90 * 86400
while day < now - 86400:
    day += rnd.choice([3, 4, 5]) * 86400
    t = day - day % 86400 + 15 * 3600            # ~20:00 по Алматы
    pool = rnd.sample(PL, rnd.randint(10, 13))
    for j in range(rnd.choice([2, 3, 4])):
        ten = rnd.sample(pool, 10)
        txt += sim_match(mid, t + j * 2700, ten); mid += 1
ms, swl, errs = parse('\n'.join(txt))
os.makedirs('raw', exist_ok=True)
json.dump({'matches': ms, 'errs': []}, open('raw/cybershoke_full.json', 'w'))
open('raw/r3_swing_out.txt', 'w').write('# demo\n' + '\n'.join(swl) + '\n')
for f in ['raw/fastcup_full.json', 'raw/fastcup_maps.json', 'raw/weapons_fastcup.json']:
    if os.path.exists(f): os.remove(f)
WEAP = [('AK-47', .34, 30), ('M4A1', .16, 28), ('M4A4', .08, 28), ('AWP', .1, 8), ('Desert Eagle', .07, 22), ('USP-S', .07, 24), ('Glock-18', .06, 18), ('Galil AR', .04, 20), ('FAMAS', .03, 20), ('MP9', .03, 22), ('MAC-10', .02, 20)]
kills = {}
for m in ms:
    for p in m['players']: kills[p['sid']] = kills.get(p['sid'], 0) + p['k']
wj = {}
for sid, K in kills.items():
    pref = {w: share * rnd.uniform(.5, 1.6) for w, share, _ in WEAP}; tot = sum(pref.values())
    hsr = next(p['hs'] for p in PL if p['sid'] == sid) / 100
    wj[sid] = {}
    for w, _, acc in WEAP:
        k = round(K * pref[w] / tot)
        if not k: continue
        dmg = k * rnd.randint(95, 135); wt = dmg
        wj[sid][w] = [k, round(k * hsr * rnd.uniform(.8, 1.2)), dmg, round(wt * acc * rnd.uniform(.8, 1.2)), wt]
json.dump(wj, open('raw/weapons_cybershoke.json', 'w'))
print('demo matches', len(ms), 'errors', errs)
