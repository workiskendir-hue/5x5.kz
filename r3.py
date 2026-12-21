"""League Rating 3.0 (in the spirit of HLTV Rating 3.0).

Rating 3.0 = 0.25*Kills + 0.33*Swing + 0.14*Damage + 0.14*Survival + 0.08*KAST + 0.06*MultiKill
Each sub-rating is the player's per-round number divided by the league average (so 1.00 = average).
Swing = how much a player's kills, deaths and plants moved his team's chance to win the round,
from a win-probability model fitted on our own CyberShoke rounds (alive players, bomb, economy).
Maps without round data (FastCup, early CyberShoke) get swing estimated from map stats.
"""
import json, math
import numpy as np
from collections import defaultdict
from sklearn.linear_model import LogisticRegression, Ridge

W = dict(kills=0.25, swing=0.33, damage=0.14, survival=0.14, kast=0.08, mk=0.06)
OPP = {'T': 'CT', 'CT': 'T'}


def side2(r, s2, ot_flip_first):
    if r <= 12:
        return s2
    if r <= 24:
        return OPP[s2]
    blk = (r - 25) // 3
    first = OPP[s2] if not ot_flip_first else s2
    return first if blk % 2 == 0 else OPP[first]


def pick_ot_rule(maps):
    score = {False: 0, True: 0}
    for m in maps:
        for rd in m['rounds']:
            r, planter = rd[0], rd[6]
            if r < 25 or planter < 0:
                continue
            team2 = planter < 5
            for rule in (False, True):
                t2 = side2(r, m['s2'], rule) == 'T'
                score[rule] += int(t2 == team2)
    return max(score, key=score.get), score


def reg_check(maps):
    ok = bad = 0
    for m in maps:
        for rd in m['rounds']:
            r, planter = rd[0], rd[6]
            if r > 24 or planter < 0:
                continue
            t2 = side2(r, m['s2'], False) == 'T'
            if t2 == (planter < 5): ok += 1
            else: bad += 1
    return ok, bad


def states(m, rule):
    """Yield per-round event lists with T-perspective states."""
    out = []
    for rd in m['rounds']:
        r, win, e2, e3, reason, ptick, planter, kills = rd
        s2 = side2(r, m['s2'], rule)
        t_is_2 = s2 == 'T'
        eT, eCT = (e2, e3) if t_is_2 else (e3, e2)
        teamT = set(range(5)) if t_is_2 else set(range(5, 10))
        tWin = int((win == 2) == t_is_2)
        out.append(dict(r=r, teamT=teamT, eq=math.log(max(eT, 500) / max(eCT, 500)), tWin=tWin, ptick=ptick, planter=planter,
                        kills=sorted(kills, key=lambda k: k[0]), pistol=r in (1, 13), e2=e2, e3=e3))
    return out


def feat(aT, aCT, planted, eq):
    f = np.zeros(36 + 4)
    f[aT * 6 + aCT] = 1
    f[36] = planted
    f[37] = planted * (aT - aCT)
    f[38] = max(-2.5, min(2.5, eq))
    f[39] = f[38] * (aT + aCT) / 10
    return f


class WinModel:
    def __init__(self, maps, rule):
        X, y = [], []
        for m in maps:
            for st in states(m, rule):
                aT = aCT = 5; planted = 0
                events = [(k[0], 'k', k) for k in st['kills']] + ([(st['ptick'], 'p', None)] if st['ptick'] else [])
                X.append(feat(aT, aCT, 0, st['eq'])); y.append(st['tWin'])
                for tick, kind, k in sorted(events, key=lambda e: e[0]):
                    if kind == 'p': planted = 1
                    else:
                        v = k[2]
                        if v < 0: continue
                        if v in st['teamT']: aT = max(0, aT - 1)
                        else: aCT = max(0, aCT - 1)
                    X.append(feat(aT, aCT, planted, st['eq'])); y.append(st['tWin'])
        self.m = LogisticRegression(C=2.0, max_iter=2000).fit(np.array(X), np.array(y))
        self.n = len(y)

    def p(self, aT, aCT, planted, eq):
        if aT == 0 and not planted: return 0.0
        if aCT == 0: return 1.0
        return float(self.m.predict_proba(feat(aT, aCT, planted, eq).reshape(1, -1))[0, 1])


def swing_map(m, rule, wm):
    """Returns {player_index: (swing_sum, eco_kill_weight_sum, kills_counted)} and rounds."""
    sw = defaultdict(float); ecw = defaultdict(float); kc = defaultdict(int)
    for st in states(m, rule):
        T = st['teamT']; aliveT = set(T); aliveCT = set(range(10)) - T
        planted = 0; eq = st['eq']
        P = wm.p(5, 5, 0, eq)
        events = [(k[0], 'k', k) for k in st['kills']] + ([(st['ptick'], 'p', None)] if st['ptick'] else [])
        for tick, kind, k in sorted(events, key=lambda e: e[0]):
            if kind == 'p':
                planted = 1
                P2 = wm.p(len(aliveT), len(aliveCT), 1, eq); d = P2 - P
                if st['planter'] >= 0: sw[st['planter']] += d
                for c in aliveCT: sw[c] -= d / max(1, len(aliveCT))
                P = P2; continue
            killer, victim = k[1], k[2]
            if victim < 0: continue
            vT = victim in T
            (aliveT if vT else aliveCT).discard(victim)
            P2 = wm.p(len(aliveT), len(aliveCT), planted, eq)
            dT = P2 - P  # change for T
            dV = dT if vT else -dT  # change for victim's team (negative)
            sw[victim] += dV
            if killer >= 0 and (killer in T) != vT:
                sw[killer] -= dV
                # eco weight: killing a better-equipped team is worth more
                eK = st['e2'] if killer < 5 else st['e3']; eV = st['e3'] if killer < 5 else st['e2']
                w = (max(eV, 500) / max(eK, 500)) ** 0.3
                ecw[killer] += min(1.6, max(0.6, w)); kc[killer] += 1
            P = P2
        # round end: remainder to alive players
        resT = st['tWin'] - P
        if aliveT:
            for t in aliveT: sw[t] += resT / len(aliveT)
        if aliveCT:
            for c in aliveCT: sw[c] -= resT / len(aliveCT)
    return sw, ecw, kc, len(m['rounds'])


def load_swing(path, cs_matches, canon):
    """Parse precomputed swing (id mk R sid9:swing:eco ...) and map to (mid, canon sid)."""
    by_id = defaultdict(list)
    for m in cs_matches: by_id[m['id']].append(m)
    S = {}; head = None
    for line in open(path):
        if line.startswith('#'): head = line.strip(); continue
        parts = line.split(); mid_id, mk, R = int(parts[0]), parts[1], int(parts[2])
        cands = by_id.get(mid_id, [])
        m = next((c for c in cands if c['R'] == R), cands[0] if cands else None)
        if m is None: continue
        mid = 'cs%d_%s' % (m['id'], (m.get('map') or '').replace('de_', ''))
        full = {p['sid'][-9:]: p['sid'] for p in m['players']}
        for tok in parts[3:]:
            s9, sw, eco = tok.split(':')
            if s9 in full: S[(mid, canon(full[s9]))] = dict(swing=float(sw), eco=float(eco))
    print('r3: model', head)
    return S


def apply(pm, S):
    have = [r for r in pm if (r['mid'], r['pid']) in S]
    print('r3: rows with round data', len(have), 'of', len(pm))
    # regression for maps without rounds
    def x(r):
        R = r['R']
        return [r['won'], r['k'] / R, r['d'] / R, r['fk'] / R, r['fd'] / R, r['clutch'] / R, (r['k3'] + r['k4'] + r['k5']) / R, r['adr'] / 100, min(r['kast'] if r['kast'] is not None else 72, 100) / 100, r['a'] / R]
    X = np.array([x(r) for r in have]); y = np.array([S[(r['mid'], r['pid'])]['swing'] for r in have])
    rg = Ridge(alpha=0.5).fit(X, y)
    pred = rg.predict(X); r2 = 1 - ((y - pred) ** 2).sum() / ((y - y.mean()) ** 2).sum()
    print('r3: swing estimator R2 = %.2f' % r2)
    for r in pm:
        s = S.get((r['mid'], r['pid']))
        if s: r['swing'] = round(s['swing'], 2); r['swing_est'] = 0; r['_eco'] = s['eco']
        else: r['swing'] = round(float(rg.predict(np.array([x(r)]))[0]), 2); r['swing_est'] = 1; r['_eco'] = 1.0
    # league averages
    def per(r):
        R = r['R']
        mk = (r.get('k2', 0) or 0) * 1 + r['k3'] * 2 + r['k4'] * 3 + r['k5'] * 4
        return dict(kills=r['k'] * r['_eco'] / R, damage=r['adr'] * r['_eco'], survival=max(0.0, 1 - r['d'] / R), kast=min(r['kast'] if r['kast'] is not None else 72, 100), mk=mk / R)
    P = [per(r) for r in pm]
    avg = {k: np.mean([p[k] for p in P]) for k in P[0]}
    ks = np.std([p['kills'] / avg['kills'] for p in P]); ss = np.std([r['swing'] for r in pm])
    scale = ss / ks  # swing% that equals one std of kill rating
    print('r3: averages', {k: round(v, 3) for k, v in avg.items()}, 'swing scale %.2f%%' % scale)
    for r, p in zip(pm, P):
        sub = {k: p[k] / avg[k] for k in p}
        sub['swing'] = 1 + r['swing'] / scale
        r['rating2'] = r['rating']
        r['rating'] = round(sum(W[k] * sub[k] for k in W), 3)
        r.pop('_eco', None)
    return dict(scale=scale, r2=r2)
