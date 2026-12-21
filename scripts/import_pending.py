"""GitHub Actions: забрать очередь импорта с сайта, добавить новые матчи, пересчитать, собрать сайт.
Выход 0 и файл .import_summary если что-то добавлено; 'nothing' если нечего."""
import json, os, sys, shutil, subprocess, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(ROOT)
sys.path.insert(0, os.path.join(ROOT, 'scripts'))
from parse_t import parse
SITE = os.environ.get('SITE_URL') or json.load(open('league.config.json')).get('site_url')
if not SITE or 'YOUR-' in SITE:
    print('site_url не настроен в league.config.json — пропускаю'); open('.import_summary', 'w').write(''); sys.exit(0)
req = urllib.request.Request(SITE + '/api/import/pending', headers={'User-Agent': '5x5-import'})
items = json.load(urllib.request.urlopen(req, timeout=30)).get('items', [])
full = json.load(open('raw/cybershoke_full.json')); have = {m['id'] for m in full['matches']}
swtxt = open('raw/r3_swing_out.txt').read(); swids = {l.split()[0] for l in swtxt.splitlines() if l and not l.startswith('#')}
added, swadd, errs = [], [], []
for it in items:
    ms, swl, e = parse(it['txt']); errs += e
    for m in ms:
        if m['id'] in have: continue
        have.add(m['id']); added.append(m)
    swadd += [l for l in swl if l.split()[0] not in swids and int(l.split()[0]) in {m['id'] for m in added}]
fadded = []
if os.environ.get('FACEIT_API_KEY'):
    import faceit_fetch
    try: fadded = faceit_fetch.fetch(os.environ['FACEIT_API_KEY'], (json.load(open('league.config.json')).get('faceit') or {}).get('min_league', 8))
    except Exception as e: print('faceit error', e)
if not added and not fadded:
    print('nothing', errs); open('.import_summary', 'w').write(''); sys.exit(0)
full['matches'] += added; full['matches'].sort(key=lambda m: m['t'])
json.dump(full, open('raw/cybershoke_full.json', 'w'))
open('raw/r3_swing_out.txt', 'a').write(('' if swtxt.endswith('\n') else '\n') + '\n'.join(swadd) + '\n')
subprocess.run([sys.executable, 'unify.py'], check=True)
for f in ['pm.json', 'players.json', 'matches.json', 'duels.json', 'weapons.json', 'steam.json']: shutil.copy(f, 'v2/' + f)
subprocess.run([sys.executable, 'standalone/build.py'], check=True)
summ = ', '.join('%s %d:%d' % (m['map'].replace('de_', ''), m['score']['team_2'], m['score']['team_3']) for m in added)
fsumm = ', '.join('%s %d:%d' % (m['map'].replace('de_', ''), m['score'][0], m['score'][1]) for m in fadded)
open('.import_summary', 'w').write('; '.join(x for x in [('Матчи CyberShoke: ' + summ) if added else '', ('FACEIT: ' + fsumm) if fadded else ''] if x)); print('added', len(added), summ, errs)
