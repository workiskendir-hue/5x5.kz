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
        X = np.array(X); y = np.array(y, float); Xb = np.hstack([X, np.ones((len(X), 1))])
        w = np.zeros(Xb.shape[1]); lam = 0.5
        for _ in range(30):
            p = 1 / (1 + np.exp(-Xb @ w)); g = Xb.T @ (p - y) + lam * w; H = (Xb * (p * (1 - p))[:, None]).T @ Xb + lam * np.eye(len(w))
            w -= np.linalg.solve(H, g)
        self.w = w; self.n = len(y)

    def p(self, aT, aCT, planted, eq):
        if aT == 0 and not planted: return 0.0
        if aCT == 0: return 1.0
        z = np.append(feat(aT, aCT, planted, eq), 1) @ self.w
        return float(1 / (1 + math.exp(-z)))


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



if __name__ == '__main__':
    import sys
    maps = json.load(open(sys.argv[1]))
    rule, sc = pick_ot_rule(maps); ok, bad = reg_check(maps)
    wm = WinModel(maps, rule)
    print('#', rule, sc, ok, bad, wm.n, ' '.join('%.3f' % wm.p(*a) for a in [(5,5,0,0),(4,5,0,0),(5,4,0,0),(1,1,1,0),(1,2,1,0),(2,1,0,0),(5,5,0,1),(5,5,0,-1)]))
    for m in maps:
        sw, ecw, kc, R = swing_map(m, rule, wm)
        print('%d %s %s %d %s' % (m['id'], m['mk'], m['map'], R, ' '.join('%s:%.3f:%.3f' % (sid[-9:], sw.get(i, 0.0) / R * 100, (ecw[i] / kc[i]) if kc.get(i) else 1.0) for i, sid in enumerate(m['pl']))))
