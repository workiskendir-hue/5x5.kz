"""Импорт матчей FACEIT через официальный Data API (нужен серверный ключ FACEIT_API_KEY).

Берём всех игроков лиги (SteamID из pm/steam.json и raw/*), находим их FACEIT-аккаунты,
смотрим последние матчи CS2 и забираем те, где играли в основном свои
(не меньше `faceit.min_league` из 10, по умолчанию 8). Статистика — по картам.
Раундов FACEIT не отдаёт, поэтому у этих карт нет Swing, KAST и сторон; рейтинг считается
по формуле HLTV 1.0 (как в unify.py для строк без KAST).

Кэш: raw/faceit_ids.json (steamid -> player_id или null), raw/faceit_maps.json (карты).
"""
import json, os, sys, time, urllib.request, urllib.error, datetime as dt

API = 'https://open.faceit.com/data/v4'


def _get(path, key):
    req = urllib.request.Request(API + path, headers={'Authorization': 'Bearer ' + key, 'Accept': 'application/json', 'User-Agent': '5x5-import'})
    for attempt in range(3):
        try:
            return json.load(urllib.request.urlopen(req, timeout=30))
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
            if e.code == 429: time.sleep(5 * (attempt + 1)); continue
            raise
    return None


def _num(v, d=0):
    try: return float(str(v).replace(',', '.'))
    except (TypeError, ValueError): return d


def _int(v, d=0): return int(round(_num(v, d)))


def league_sids():
    """Все SteamID, которые уже есть в лиге (CyberShoke + FastCup)."""
    s = set()
    if os.path.exists('raw/cybershoke_full.json'):
        for m in json.load(open('raw/cybershoke_full.json'))['matches']:
            for p in m['players']: s.add(p['sid'])
    if os.path.exists('raw/fastcup_full.json'):
        s |= set(json.load(open('raw/fastcup_full.json')).get('steam', {}).values())
    alias = (json.load(open('league.config.json')).get('aliases') or {}) if os.path.exists('league.config.json') else {}
    return sorted(x for x in s if x and x.isdigit()), alias


def parse_stats(mid, finished, stats, roster_sid):
    """Ответ /matches/{id}/stats -> список карт в нашем формате."""
    out = []
    for n, rd in enumerate((stats or {}).get('rounds') or []):
        rs = rd.get('round_stats') or {}
        teams = rd.get('teams') or []
        if len(teams) != 2: continue
        R = _int(rs.get('Rounds'))
        if not R:
            sc = [_int((t.get('team_stats') or {}).get('Final Score')) for t in teams]; R = sum(sc)
        players, score = [], []
        for ti, t in enumerate(teams):
            ts = t.get('team_stats') or {}
            score.append(_int(ts.get('Final Score')))
            won = _int(ts.get('Team Win')) == 1 or (rs.get('Winner') and rs.get('Winner') == t.get('team_id'))
            for p in t.get('players') or []:
                st = p.get('player_stats') or {}
                k, d = _int(st.get('Kills')), _int(st.get('Deaths'))
                dmg = _num(st.get('Damage'), None)
                adr = _num(st.get('ADR'), None)
                if adr is None: adr = round(dmg / R, 1) if dmg is not None and R else 0
                k3, k4, k5 = _int(st.get('Triple Kills')), _int(st.get('Quadro Kills')), _int(st.get('Penta Kills'))
                k2 = _int(st.get('Double Kills'))
                cw = sum(_int(st.get('1v%dWins' % i)) for i in range(1, 6))
                players.append(dict(fid=p.get('player_id'), sid=roster_sid.get(p.get('player_id')), name=p.get('nickname') or '?', team=ti, won=int(bool(won)),
                                    k=k, d=d, a=_int(st.get('Assists')), adr=round(adr, 1), hs=_int(st.get('Headshots %')),
                                    fk=_int(st.get('Entry Wins', st.get('First Kills'))), fd=max(0, _int(st.get('Entry Count')) - _int(st.get('Entry Wins'))), k2=k2, k3=k3, k4=k4, k5=k5, clutch=cw))
        if not R or not players: continue
        winner = 0 if score[0] > score[1] else 1
        out.append(dict(id=mid, n=n, t=finished, map=rs.get('Map') or '', score=score, winner=winner, R=R, players=players))
    return out


def fetch(key, min_league=8, per_player=20, log=print):
    """Возвращает список новых карт (и дописывает их в raw/faceit_maps.json)."""
    sids, alias = league_sids()
    canon = lambda s: alias.get(s, s)
    ids = json.load(open('raw/faceit_ids.json')) if os.path.exists('raw/faceit_ids.json') else {}
    store = json.load(open('raw/faceit_maps.json')) if os.path.exists('raw/faceit_maps.json') else {'maps': [], 'seen': []}
    seen = set(store.get('seen', [])); have = {m['id'] for m in store['maps']}
    # 1) SteamID -> FACEIT player_id (кэшируем, в том числе «нет аккаунта»)
    for s in sids:
        if s in ids: continue
        j = _get('/players?game=cs2&game_player_id=' + s, key)
        ids[s] = (j or {}).get('player_id')
    json.dump(ids, open('raw/faceit_ids.json', 'w'), indent=0)
    fid2sid = {f: canon(s) for s, f in ids.items() if f}
    league = set(fid2sid)
    log('faceit: аккаунтов в лиге', len(league))
    # 2) свежие матчи каждого игрока
    cand = {}
    for f in sorted(league):
        j = _get('/players/%s/history?game=cs2&offset=0&limit=%d' % (f, per_player), key) or {}
        for it in j.get('items') or []:
            mid = it.get('match_id')
            if not mid or mid in seen or mid in have or it.get('status', 'finished') not in ('finished', 'FINISHED'): continue
            ppl = [p.get('player_id') for fac in (it.get('teams') or {}).values() for p in (fac.get('players') or [])]
            cand[mid] = (it.get('finished_at') or it.get('started_at'), ppl)
    # 3) только матчи «своих»
    added = []
    for mid, (fin, ppl) in sorted(cand.items(), key=lambda x: x[1][0] or 0):
        mine = sum(1 for p in ppl if p in league)
        if ppl and mine < min_league: seen.add(mid); continue
        st = _get('/matches/%s/stats' % mid, key)
        if not st: continue
        iso = dt.datetime.fromtimestamp(int(fin or 0), dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
        maps = parse_stats(mid, iso, st, fid2sid)
        if not maps: seen.add(mid); continue
        if not ppl and sum(1 for p in maps[0]['players'] if p['sid']) < min_league: seen.add(mid); continue
        added += maps; seen.add(mid)
    store['maps'] += added; store['maps'].sort(key=lambda m: (m['t'], m['n'])); store['seen'] = sorted(seen)
    json.dump(store, open('raw/faceit_maps.json', 'w'))
    log('faceit: новых карт', len(added))
    return added


if __name__ == '__main__':
    os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    k = os.environ.get('FACEIT_API_KEY')
    if not k: sys.exit('нет FACEIT_API_KEY')
    fetch(k)
