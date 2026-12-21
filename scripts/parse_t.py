"""Разбор выгрузки CyberShoke (формат t.txt из site/cs-import.js) -> матчи + строки Swing."""
import os, sys, importlib.util
import numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_spec = importlib.util.spec_from_file_location('sw', os.path.join(ROOT, 'r3_swing_np.py')); sw = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(sw)
F = ['k','d','a','adr','hs','kast','fk','fd','k1','k2','k3','k4','k5','v1','v2','v3','v4','v5']

def parse(text):
    L = [l for l in text.strip().split('\n') if l.strip()]
    sids = names = None
    for l in L:
        t, rest = l.split(' ', 1)
        if t == 'S': sids = rest.split(',')
        elif t == 'N': names = rest.split('|')
    ms, rmaps = [], []; cur = rm = None
    for l in L:
        t, rest = (l.split(' ', 1) + [''])[:2]
        if t == 'M':
            a = rest.split(','); cur = dict(id=int(a[0]), t=int(a[1]), map=a[2], R=int(a[3]), win=a[4], score={'team_2': int(a[5]), 'team_3': int(a[6])}, players=[], duels={}, weapons={})
            ms.append(cur); rm = dict(id=cur['id'], mk='1', map=a[2], s2=a[7], rounds=[]); rmaps.append(rm)
        elif t == 'L': rm['pl'] = [sids[int(i)] for i in rest.split(',')]
        elif t == 'P':
            v = [int(x) for x in rest.split(',')]; i = v[0]
            p = dict(sid=sids[i], name=names[i], team='team_' + str(v[1]), lvl=v[2] or None)
            for f, x in zip(F, v[3:21]): p[f] = x
            p['rp'] = cur['R']; p['side'] = {'T': {'k': v[21], 'd': v[22]}, 'CT': {'k': v[23], 'd': v[24]}}
            cur['players'].append(p)
        elif t == 'D' and rest:
            for part in rest.split(' '):
                a, b = part.split(':'); cur['duels'][sids[int(a)]] = {sids[int(x.split('=')[0])]: int(x.split('=')[1]) for x in b.split('.')}
        elif t == 'R':
            parts = rest.split(' '); r, w, e2, e3 = map(int, parts[:4]); seq = parts[4] if len(parts) > 4 else ''
            kills = []; pt = 0; pp = -1; i = 0; tick = 0
            while i < len(seq):
                tick += 1
                if seq[i] == 'P': pt = tick; pp = -1 if seq[i+1] == 'x' else int(seq[i+1]); i += 2
                else: kills.append([tick, -1 if seq[i] == 'x' else int(seq[i]), -1 if seq[i+1] == 'x' else int(seq[i+1])]); i += 2
            rm['rounds'].append([r, w, e2 * 50, e3 * 50, 0, pt, pp, kills])
    ok, okr, errs = [], [], []
    for m, r in zip(ms, rmaps):
        if len(m['players']) != 10 or len(r['rounds']) != m['R']: errs.append((m['id'], 'players/rounds')); continue
        ok.append(m); okr.append(r)
    wv = open(os.path.join(ROOT, 'raw/r3_weights.txt')).read().split()
    rule = wv[0] == 'True'; W = np.array([float(x) for x in wv[1:]])
    class WM: pass
    wm = WM(); wm.w = W; wm.p = lambda aT, aCT, planted, eq: sw.WinModel.p(wm, aT, aCT, planted, eq)
    swl = []
    for r in okr:
        s, ecw, kc, R = sw.swing_map(r, rule, wm)
        swl.append('%d %s %d %s' % (r['id'], r['mk'], R, ' '.join('%s:%.2f:%.2f' % (sid[-9:], s.get(i, 0.0) / R * 100, (ecw[i] / kc[i]) if kc.get(i) else 1.0) for i, sid in enumerate(r['pl']))))
    return ok, swl, errs

if __name__ == '__main__':
    m, s, e = parse(open(sys.argv[1]).read()); print(len(m), 'matches', e); print('\n'.join(s))
