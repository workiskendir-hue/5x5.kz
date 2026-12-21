import json, re, datetime as dt
from collections import defaultdict
import os
CFG=json.load(open('league.config.json')) if os.path.exists('league.config.json') else {}
ld=lambda p,d: json.load(open(p)) if os.path.exists(p) else d
c=ld('raw/cybershoke_full.json',{'matches':[]}); f=ld('raw/fastcup_full.json',{'steam':{},'users':{}})
steam=f['steam']  # fc uid -> steamid64
fcnick=f['users']
# second accounts: alias steam -> main steam
ALIAS=CFG.get('aliases',{})
canon=lambda s: ALIAS.get(s,s)
def hltv(k,d,R,k1,k2,k3,k4,k5):
    return (k/R/0.679+0.7*(R-d)/R/0.317+(k1+4*k2+9*k3+16*k4+25*k5)/R/1.277)/2.7
def hltv2(k,d,a,R,adr,kast):
    kpr,dpr,apr=k/R,d/R,a/R
    impact=2.13*kpr+0.42*apr-0.41
    return 0.0073*kast+0.3591*kpr-0.5329*dpr+0.2372*impact+0.0032*adr+0.1587
def mapname(m):
    m=(m or '').lower().replace('de_','').replace(' ','')
    return {'dust2':'Dust II','dustii':'Dust II','inferno':'Inferno','mirage':'Mirage','nuke':'Nuke','ancient':'Ancient','anubis':'Anubis','overpass':'Overpass','vertigo':'Vertigo','train':'Train','cache':'Cache','italy':'Italy','office':'Office'}.get(m,m.capitalize())
names=defaultdict(dict)  # canon -> {nick: last_ts}
faceit={}
pm=[]; matches=[]; duel=defaultdict(int); weap=defaultdict(int)
for m in c['matches']:
    ts=dt.datetime.fromtimestamp(m['t'],dt.timezone.utc); iso=ts.strftime('%Y-%m-%dT%H:%M:%SZ')
    sa,sb=m['score']['team_2'],m['score']['team_3']
    mid='cs%d_%s'%(m['id'],(m.get('map') or '').replace('de_',''))
    matches.append(dict(mid=mid,plat='CyberShoke',date=iso,map=mapname(m['map']),score_a=sa,score_b=sb,winner='A' if m['win']=='team_2' else 'B',rounds=m['R']))
    for p in m['players']:
        s=canon(p['sid']); names[s][p['name']]=max(names[s].get(p['name'],''),iso)
        if p.get('lvl') and p['sid'] not in ALIAS and (s not in faceit or faceit[s][1]<iso): faceit[s]=(p['lvl'],iso)
        R=p['rp'] or m['R']
        k1=p.get('k1') if p.get('k1') is not None else p['k']-2*p['k2']-3*p['k3']-4*p['k4']-5*p['k5']
        sd=p.get('side') or {}
        pm.append(dict(mid=mid,plat='CyberShoke',date=iso,map=mapname(m['map']),pid=s,team='A' if p['team']=='team_2' else 'B',
            won=int(m['win']==p['team']),R=R,k=p['k'],d=p['d'],a=p['a'],adr=p['adr'],hs=p['hs'],kast=p['kast'],fk=p['fk'],fd=p['fd'],
            k2=p['k2'],k3=p['k3'],k4=p['k4'],k5=p['k5'],clutch=sum((p.get('v%d'%i) or 0) for i in range(1,6)),
            rating=round(hltv(p['k'],p['d'],R,k1,p['k2'],p['k3'],p['k4'],p['k5']),3),
            t_k=(sd.get('T') or {}).get('k'),t_d=(sd.get('T') or {}).get('d'),ct_k=(sd.get('CT') or {}).get('k'),ct_d=(sd.get('CT') or {}).get('d')))
    for a,row in (m.get('duels') or {}).items():
        for b,n in row.items():
            if n: duel[(canon(a),canon(b))]+=n
    for sid,w in (m.get('weapons') or {}).items():
        for wn,n in w.items(): weap[(canon(sid),wn)]+=n
fm=ld('raw/fastcup_maps.json',{'maps':[],'errs':[]})
print('fc errs',fm['errs'])
for m in fm['maps']:
    iso=m['t'][:19]+'Z'
    A,B=m['teams'][0],m['teams'][1]; sc=dict(zip(m['teams'],m['score']))
    mid='fc%d_%d'%(m['id'],m['n'])
    matches.append(dict(mid=mid,plat='FastCup',date=iso,map=mapname(m['map']),score_a=sc[A],score_b=sc[B],winner='A' if m['winT']==A else 'B',rounds=m['R']))
    uidst={}
    for p in m['players']:
        st=steam.get(str(p['uid'])); s=canon(st) if st else 'fc'+str(p['uid']); uidst[str(p['uid'])]=s
        names[s][p['name']]=max(names[s].get(p['name'],''),iso)
        R=p['rp']
        if R==0: continue
        pm.append(dict(mid=mid,plat='FastCup',date=iso,map=mapname(m['map']),pid=s,team='A' if p['team']==A else 'B',
            won=p['won'],R=R,k=p['k'],d=p['d'],a=p['a'],adr=round(p['dmg']/R,1),hs=round(p['hs']/p['k']*100) if p['k'] else 0,
            kast=round(p['kast']/R*100),fk=p['fk'],fd=p['fd'],k2=p['k2'],k3=p['k3'],k4=p['k4'],k5=p['k5'],clutch=p['cw'],
            rating=round(hltv(p['k'],p['d'],R,p['k1'],p['k2'],p['k3'],p['k4'],p['k5']),3),
            t_k=p['side']['T']['k'],t_d=p['side']['T']['d'],ct_k=p['side']['CT']['k'],ct_d=p['side']['CT']['d']))
    for a,row in (m.get('duels') or {}).items():
        for b,n in row.items(): duel[(uidst.get(a,'fc'+a),uidst.get(b,'fc'+b))]+=n
    for u,w in (m.get('weapons') or {}).items():
        for wn,n in w.items(): weap[(uidst.get(u,'fc'+u),wn)]+=n
# FACEIT (scripts/faceit_fetch.py): без раундов — нет KAST, сторон, дуэлей; рейтинг HLTV 1.0
for m in ld('raw/faceit_maps.json',{'maps':[]})['maps']:
    mid='fi%s_%d'%(m['id'].split('-')[0],m['n'])
    matches.append(dict(mid=mid,plat='FACEIT',date=m['t'],map=mapname(m['map']),score_a=m['score'][0],score_b=m['score'][1],winner='A' if m['winner']==0 else 'B',rounds=m['R']))
    for p in m['players']:
        s=canon(p['sid']) if p.get('sid') else 'fi'+str(p['fid'])
        names[s][p['name']]=max(names[s].get(p['name'],''),m['t'])
        R=m['R']; k1=max(0,p['k']-2*p['k2']-3*p['k3']-4*p['k4']-5*p['k5'])
        pm.append(dict(mid=mid,plat='FACEIT',date=m['t'],map=mapname(m['map']),pid=s,team='A' if p['team']==0 else 'B',
            won=p['won'],R=R,k=p['k'],d=p['d'],a=p['a'],adr=p['adr'],hs=p['hs'],kast=None,fk=p['fk'],fd=p.get('fd',0),
            k2=p['k2'],k3=p['k3'],k4=p['k4'],k5=p['k5'],clutch=p['clutch'],
            rating=round(hltv(p['k'],p['d'],R,k1,p['k2'],p['k3'],p['k4'],p['k5']),3),t_k=None,t_d=None,ct_k=None,ct_d=None))
for r in pm:
    r['rating1']=r['rating']
    if r['kast'] is None: continue
    r['rating']=round(hltv2(r['k'],r['d'],r['a'],r['R'],r['adr'],min(r['kast'],100)),3)
import os
if os.path.exists('raw/r3_swing_out.txt'):
    import r3
    R3INFO=r3.apply(pm, r3.load_swing('raw/r3_swing_out.txt', c['matches'], canon))
# players: name = latest nick seen (prefer CyberShoke-era)
games=defaultdict(int)
for r in pm: games[r['pid']]+=1
pid_short={}; players=[]
for i,(s,nk) in enumerate(sorted(names.items(),key=lambda x:-games[x[0]])):
    if games[s]==0: continue
    short='p%02d'%i; pid_short[s]=short
    order=sorted(nk.items(),key=lambda x:x[1],reverse=True)
    main=order[0][0]
    players.append(dict(pid=short,name=main,aliases=', '.join(n for n,_ in order[1:]) or None,faceit=faceit.get(s,(None,))[0],games=games[s]))
# fixed display names for merged people
fix=CFG.get('display_names',{})
for s,nm in fix.items():
    if s in pid_short:
        p=next(p for p in players if p['pid']==pid_short[s]); allnames=sorted(names[s].keys(),key=lambda n:names[s][n],reverse=True)
        p['name']=nm; p['aliases']=', '.join(n for n in allnames if n!=nm) or None
for r in pm: r['pid']=pid_short[r['pid']]
pm.sort(key=lambda r:(r['date'],r['mid']))
matches.sort(key=lambda r:r['date'])
du=[dict(killer=pid_short[a],victim=pid_short[b],kills=n) for (a,b),n in duel.items() if a in pid_short and b in pid_short]
def wnorm(w):
    if w in ('unknown',) or w.startswith('w'): return None
    if 'Knife' in w or w in ('Karambit','Bayonet','Shadow Daggers'): return 'Knife'
    return {'M4A1':'M4A1-S','CZ75 Auto':'CZ75-Auto'}.get(w,w)
WA=defaultdict(lambda:{'k':0,'hs':0,'dmg':0,'fk':0,'shots':0,'hits':0,'ck':0,'caccw':0.0,'cw':0.0})
for sid,ws in ld('raw/weapons_cybershoke.json',{}).items():
    c=canon(sid)
    for w,(k,hs,dmg,aw,wt) in ws.items():
        n=wnorm(w)
        if not n: continue
        e=WA[(c,n)]; e['k']+=k; e['hs']+=hs; e['dmg']+=dmg; e['ck']+=k; e['caccw']+=aw; e['cw']+=wt
for uid,ws in ld('raw/weapons_fastcup.json',{}).items():
    st=steam.get(str(uid)); c=canon(st) if st else 'fc'+str(uid)
    for w,(k,hs,dmg,shots,hits) in ws.items():
        n=wnorm(w)
        if not n: continue
        e=WA[(c,n)]; e['k']+=k; e['hs']+=hs; e['dmg']+=dmg; e['fk']+=k; e['shots']+=shots; e['hits']+=hits
we=[]
for (c,w),e in WA.items():
    if c not in pid_short or (e['k']==0 and e['dmg']==0): continue
    parts=[]
    if e['shots']>0: parts.append((e['hits']/e['shots']*100, max(e['fk'],1)))
    if e['cw']>0 and e['ck']>0: parts.append((e['caccw']/e['cw'], e['ck']))
    acc=round(sum(a*w for a,w in parts)/sum(w for a,w in parts),1) if parts else None
    we.append(dict(pid=pid_short[c],weapon=w,kills=e['k'],hs=e['hs'],damage=e['dmg'],acc=acc))
for nm,obj in [('pm',pm),('players',players),('matches',matches),('duels',du),('weapons',we)]:
    json.dump(obj,open(f'{nm}.json','w'),ensure_ascii=False,separators=(',',':'))
import os
for nm in ['pm','players','matches','duels','weapons']: print(nm, os.path.getsize(nm+'.json'))
print(len(pm),len(matches),len(players))
for p in players[:40]: print(p)
# steamid64 (incl. second accounts) -> short pid, for Steam login
_cs=json.load(open('raw/cybershoke_full.json'))
allsid=set(p['sid'] for m in _cs['matches'] for p in m['players'])|set(steam.values())
smap={s:pid_short[canon(s)] for s in allsid if s and canon(s) in pid_short}
json.dump(smap,open('steam.json','w'),separators=(',',':'))
print('steam map',len(smap))
