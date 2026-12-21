import base64 as _b64
import json, re, os
import urllib.parse as _up
CS=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))+'/'
FAVSVG='data:image/svg+xml,'+_up.quote(open(CS+'brand/favicon.svg').read().strip())
V=CS+'v2/'
_MM={'Inferno':'de_inferno','Dust II':'de_dust2','Mirage':'de_mirage','Nuke':'de_nuke','Ancient':'de_ancient','Anubis':'de_anubis','Overpass':'de_overpass','Train':'de_train','Vertigo':'de_vertigo'}
MAPIMG=json.dumps({k:'data:image/webp;base64,'+_b64.b64encode(open(V+'maps/'+f+'.webp','rb').read()).decode() for k,f in _MM.items() if os.path.exists(V+'maps/'+f+'.webp')},separators=(',',':'))
CFG=json.load(open(CS+'league.config.json')) if os.path.exists(CS+'league.config.json') else {}
CFGJS=json.dumps({k:CFG.get(k) for k in ('name','league','club_tab','guests')},ensure_ascii=False)
BANNERJS=(open(CS+'standalone/banner.js').read().replace('__BEKS__',open(CS+'standalone/beks.b64').read()).replace('__KANTIN__',open(CS+'standalone/kantin.b64').read())) if os.path.exists(CS+'standalone/beks.b64') else ''
def compact(rows):
    if not rows: return {'cols':[],'rows':[]}
    cols=list(rows[0].keys())
    return {'cols':cols,'rows':[[r.get(c) for c in cols] for r in rows]}
data={'pm':compact(json.load(open(V+'pm.json'))),'players':json.load(open(V+'players.json')),
      'matches':compact(json.load(open(V+'matches.json'))),'duels':compact(json.load(open(V+'duels.json'))),'weapons':compact(json.load(open(V+'weapons.json')))}
html=open(V+'index.html').read()
html=re.sub(r'<meta name="dash-[^>]*>\n?','',html)
html=html.replace('<link rel="stylesheet" href="style.css">\n','')
html=re.sub(r'<script src="[^"]+"></script>\n?','',html)
html=html.replace('<h1 class="cp-title">','<p class="cp-eyebrow" data-scr>CS2 · 5x5.kz</p>\n      <h1 class="cp-title">')
html=html.replace('<nav class="cp-tabs" role="tablist">','<nav class="cp-tabs" role="tablist">\n      <div class="cp-brand">CS2 · 5x5.kz<b>Лига друзей</b></div>')
html=html.replace('<h1 class="cp-title">Лига друзей · CS2</h1>','<h1 class="cp-title">Лига друзей. Здесь решает скилл</h1>')
html=html.replace('очков).</p>\n    </div>','очков).</p>\n      <div class="cp-cta"><button type="button" class="go" data-go="balance">Поделить команды</button><button type="button" class="ghost" data-go="ladder">Рейтинг лиги →</button></div>\n    </div>')
BANNER='<div class="cp-adwrap"><div class="cp-ad" id="cpAd" aria-roledescription="carousel"><div class="cp-ad-track"></div><div class="cp-ad-shine"></div><div class="cp-ad-dots"></div></div></div>'
# replace hero with banner
if not BANNERJS: BANNER=''
html=re.sub(r'(<header class="cp-head" id="top">\s*)<div>.*?</div>(\s*<nav class="cp-tabs")', lambda m: m.group(1)+'<div class="cp-topbar" data-draw="topBar" data-source="league"></div>'+BANNER+m.group(2), html, count=1, flags=re.S)
css=open(V+'style.css').read()
layout=open(CS+'standalone/layout.css').read()
theme_css=r'''
/* ===== Dark esports theme ===== */
:root{--color-fg:#ffffff;--color-fg-muted:#8b8b95;--color-bg:#000000;--color-panel:#0a0a0c;--color-border-line:#1c1c21;--color-ok:#e8ff8a;--color-bad:#ff4d6d;
--font-anthropic-sans:"General Sans","Manrope",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;--font-anthropic-serif:"General Sans","Manrope",sans-serif;--mono:"Departure Mono","JetBrains Mono",ui-monospace,monospace;
--cds-chart-muted:#1a1a20;--cds-chart-grid:#15151a;--cds-chart-reference:#3a3a44;--cds-text-secondary:#7c7c88;--cds-surface-popover:#0f0f13;--cds-border:#26262d;--cds-shadow-popover:0 8px 30px rgba(0,0,0,.7);
--c1:#d4ff00;--c2:#f2f2f5;--c3:#e8ff8a;--c4:#ff4d6d;--cds-radius:14px;--cds-font-size-title:30px;--glow:0 0 24px rgba(212,255,0,.35)}
html,body{background:#000}
body{background:radial-gradient(900px 500px at 85% -10%,rgba(212,255,0,.06),transparent 60%),radial-gradient(700px 400px at -10% 10%,rgba(212,255,0,.08),transparent 60%),#000;background-attachment:fixed}
.cp-head{padding-top:6px}
.cp-eyebrow{font-family:var(--mono);color:#d4ff00;font-size:14px;letter-spacing:.02em;margin:0 0 10px;text-transform:none}
.cp-title{font-family:var(--font-anthropic-sans)!important;font-weight:600!important;font-size:clamp(34px,7vw,64px)!important;line-height:1.02;letter-spacing:-.02em}
.cp-sub{color:var(--color-fg-muted);font-size:15px;max-width:640px;margin-top:14px!important}
.cp-sub b{color:#fff}
.cp-cta{display:flex;flex-wrap:wrap;gap:10px;margin-top:20px}
.cp-cta button{font:inherit;font-weight:500;border-radius:10px;padding:13px 22px;cursor:pointer;border:1px solid transparent}
.cp-cta .go{background:#d4ff00;color:#000;box-shadow:var(--glow);border-color:#d4ff00}
.cp-cta .go:hover{box-shadow:0 0 34px rgba(212,255,0,.55)}
.cp-cta .ghost{background:#111114;color:#d4ff00;border-color:#1f1f25}
.cp-tabs{border-bottom:1px solid var(--color-border-line)!important;background:rgba(0,0,0,.85)!important;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);margin-top:8px}
.cp-tab{font-family:var(--mono)!important;font-size:13px!important;color:#7c7c88!important;padding:14px 12px!important;letter-spacing:.02em}
.cp-tab.on{color:#d4ff00!important;border-bottom-color:#d4ff00!important;text-shadow:0 0 12px rgba(212,255,0,.6);font-weight:400!important}
.cp-card{background:linear-gradient(180deg,#0c0c0f,#08080a)!important;border:1px solid #1c1c21!important;border-radius:16px!important}
.cp-h{font-family:var(--mono);font-weight:400!important;font-size:17px!important;letter-spacing:.01em;color:#fff}
.cp-cap{color:#6f6f7a!important}
.cp-list li::marker{color:#d4ff00;font-family:var(--mono)}
.cp-up{color:#e8ff8a!important}.cp-down{color:#ff4d6d!important}
.cp-kpi{background:#000!important;border:1px solid #1c1c21!important;border-radius:12px!important}
.cp-kpi .v{font-family:var(--font-anthropic-sans)!important;font-weight:600;font-size:28px!important;letter-spacing:-.01em}
.cp-kpi .k,.cp-badge .k{font-family:var(--mono);font-size:11px!important;color:#7c7c88!important;letter-spacing:.02em}
.cp-badge{background:#000!important;border:1px solid #1c1c21!important;border-radius:12px!important;transition:border-color .2s,box-shadow .2s}
.cp-badge:hover{border-color:rgba(212,255,0,.5);box-shadow:0 0 18px rgba(212,255,0,.12)}
.cp-badge .v{font-weight:600!important;font-size:16px}
.cp-table th{font-family:var(--mono);font-weight:400!important;font-size:11px!important;color:#6f6f7a!important;letter-spacing:.03em;border-bottom-color:#1c1c21!important}
.cp-table td{border-bottom-color:#141418!important}
.cp-table tbody tr:hover td{background:rgba(212,255,0,.04)}
.cp-table a{color:#fff;text-decoration:none;border-bottom:1px dashed #33333b}
.cp-tag{font-family:var(--mono);border-color:rgba(212,255,0,.35)!important;color:#d4ff00;background:rgba(212,255,0,.06)}
.cp-feed .cp-date{font-family:var(--mono)}\n.cp-day,.cp-explain{background:#000!important;border-color:#1c1c21!important}.cp-explain summary{font-family:var(--mono);color:#d4ff00;font-weight:400}.cp-day-d{font-family:var(--mono);color:#d4ff00;font-weight:400!important}.cp-day-l li b{color:#fff}
.cp-chip{background:#0d0d10!important;border-color:#24242b!important;color:#d5d5dc}
.cp-chip.on{border-color:#d4ff00!important;color:#fff;box-shadow:0 0 14px rgba(212,255,0,.25);font-weight:500!important}
.cp-chip input{accent-color:#d4ff00}
.cp-chip small{font-family:var(--mono)}
.cp-btn{background:#111114!important;border-color:#24242b!important;color:#d4ff00!important;border-radius:10px!important}
.cp-btn.primary,.cp-wsort.on{background:#d4ff00!important;color:#000!important;border-color:#d4ff00!important;box-shadow:var(--glow);font-weight:600}
.cp-team{background:#000!important;border-color:#1c1c21!important;border-radius:12px!important}
.cp-team h4 span:last-child{font-family:var(--mono);color:#d4ff00;font-weight:400}
.cp-prob{border-radius:10px!important;height:32px!important}
.cp-prob div{font-family:var(--mono);color:#000!important;font-weight:400!important}
.cp-prob div:last-child{color:#fff!important}
.cp-bar .t{background:#16161b!important}
.cp-bar .f{box-shadow:0 0 10px rgba(212,255,0,.4)}
.dash-select{background-color:#0d0d10!important;border-color:#24242b!important;color:#fff!important;border-radius:10px!important}
.cp-check{color:#8b8b95!important}.cp-check input{accent-color:#d4ff00}
.cp-h2h .win{color:#d4ff00!important;text-shadow:0 0 10px rgba(212,255,0,.4)}
.cp-how summary{font-family:var(--mono);color:#6f6f7a}
.cp-chart path{filter:drop-shadow(0 0 6px rgba(212,255,0,.45))}
.cp-tip{font-family:var(--mono)}
::selection{background:#d4ff00;color:#000}
@media (max-width:600px){.cp-cta button{flex:1 1 auto;text-align:center}.cp-kpi .v{font-size:22px!important}}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
'''
fonts_html='''<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Manrope:wght@400;500;600;700&display=swap" rel="stylesheet">
<link href="https://api.fontshare.com/v2/css?f[]=general-sans@400,500,600&display=swap" rel="stylesheet">
<link href="https://cdn.jsdelivr.net/npm/@fontsource/departure-mono@5/index.css" rel="stylesheet">'''
tokens='''
:root{--color-fg:#16181d;--color-fg-muted:#6b7280;--color-bg:#ffffff;--color-panel:#f7f7f8;--color-border-line:#e4e4e7;--color-ok:#15803d;--color-warn:#b45309;--color-bad:#b91c1c;
--font-anthropic-sans:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;--font-anthropic-serif:Georgia,"Times New Roman",serif;
--cds-font-size-caption:12px;--cds-font-size-body:14px;--cds-font-size-heading:16px;--cds-font-size-title:26px;--cds-font-weight-medium:600;
--cds-gap-xs:4px;--cds-gap-sm:8px;--cds-gap-md:12px;--cds-gap-lg:18px;--cds-gap-xl:24px;--cds-pad-sm:8px;--cds-pad-md:12px;--cds-pad-lg:16px;--cds-radius:10px;
--cds-chart-muted:#e5e7eb;--cds-chart-grid:#eceef1;--cds-chart-axis:#d1d5db;--cds-chart-reference:#9ca3af;--cds-text-secondary:#6b7280;
--cds-surface-popover:#ffffff;--cds-border:#e4e4e7;--cds-shadow-popover:0 6px 20px rgba(0,0,0,.12);--c1:#2563eb;--c2:#f97316;--c3:#16a34a;--c4:#a855f7}
@media (prefers-color-scheme:dark){:root{--color-fg:#ececf1;--color-fg-muted:#9ca3af;--color-bg:#121316;--color-panel:#1b1c20;--color-border-line:#2c2e35;--color-ok:#4ade80;--color-bad:#f87171;
--cds-chart-muted:#2c2e35;--cds-chart-grid:#25272d;--cds-chart-reference:#6b7280;--cds-text-secondary:#9ca3af;--cds-surface-popover:#1f2026;--cds-border:#34363d;--cds-shadow-popover:0 6px 20px rgba(0,0,0,.5);--c1:#60a5fa;--c2:#fb923c}}
*{box-sizing:border-box}
[hidden]{display:none!important}
html,body{margin:0;background:var(--color-bg);color:var(--color-fg);-webkit-text-size-adjust:100%}
body{padding:16px 14px 40px;max-width:1200px;margin:0 auto;font-family:var(--font-anthropic-sans);font-size:var(--cds-font-size-body);line-height:1.45}
a{color:inherit}
.dash-select{appearance:none;-webkit-appearance:none;font:inherit;color:var(--color-fg);background-color:var(--color-bg);border:1px solid var(--color-border-line);border-radius:8px;padding:7px 30px 7px 10px;max-width:100%;
background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M0 0l5 6 5-6z' fill='%23888'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 10px center}
.cp-tabs{flex-wrap:nowrap!important;overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none;position:sticky;top:0;background:var(--color-bg);z-index:5;margin:0 -14px;padding:0 14px}
.cp-tabs::-webkit-scrollbar{display:none}
.cp-tab{white-space:nowrap;flex:0 0 auto}
.cp-chip{padding:7px 12px!important}
.cp-btn{padding:9px 16px!important}
@media (max-width:600px){:root{--cds-font-size-title:22px}.cp-card{padding:12px}.cp-grid2,.cp-grid3{grid-template-columns:1fr}.cp-bar{grid-template-columns:86px 1fr 84px}
.cp-feed li{flex-direction:column;gap:2px}.cp-awards,.cp-badges{grid-template-columns:repeat(2,minmax(0,1fr))!important}.cp-kpis{grid-template-columns:repeat(2,1fr)}.cp-table{font-size:13px}.cp-table th,.cp-table td{padding:6px 6px}}
'''
scramble='''
<script>
(function(){
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const CH = '01ABCDEFGHJKLMNPQRSTUVWXYZ#%&*+<>/';
  function scr(el){ if(reduce||el.__s) return; const t=el.textContent; el.__s=1; let f=0; const n=Math.min(18, t.length+6);
    const id=setInterval(()=>{ f++; el.textContent=t.split('').map((c,i)=> c===' '||i < (f/n)*t.length ? c : CH[Math.random()*CH.length|0]).join(''); if(f>=n){clearInterval(id); el.textContent=t; el.__s=0;} }, 35); }
  window.__scr = scr;
  document.querySelectorAll('[data-scr]').forEach(scr);
  document.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>window.cpOpen(b.getAttribute('data-go'))));
  const o=window.cpOpen; window.cpOpen=function(id){ o(id); document.querySelectorAll('#'+id+' .cp-h').forEach((h,i)=>setTimeout(()=>scr(h),i*60)); };
  document.querySelectorAll('.cp-tab').forEach(t=>{ const n=t.cloneNode(true); t.replaceWith(n); n.addEventListener('click',()=>window.cpOpen(n.getAttribute('data-tab'))); });
})();
</script>'''
boot='''
<script>
(function(){
  const orig = window.cpOpen;
  window.cpOpen = function(id){ orig(id); document.body.setAttribute('data-tab', window.cpS.tab); const on=document.querySelector('.cp-tab.on'); if(on&&innerWidth<1000) try{on.scrollIntoView({inline:'center',block:'nearest'})}catch(e){} window.__csRunAll(); window.scrollTo({top:0}); };
  document.querySelectorAll('.cp-tab').forEach(b => { const n = b.cloneNode(true); b.replaceWith(n); n.addEventListener('click', () => window.cpOpen(n.getAttribute('data-tab'))); });
  document.body.setAttribute('data-tab', window.cpS.tab);
  try { history.scrollRestoration = 'manual'; } catch (e) {}
  window.__csRunAll();
  const top0 = () => window.scrollTo(0, 0); top0(); requestAnimationFrame(top0); window.addEventListener('load', () => setTimeout(top0, 0));
  let w = window.innerWidth, t;
  window.addEventListener('resize', () => { if (Math.abs(window.innerWidth - w) < 40) return; w = window.innerWidth; clearTimeout(t); t = setTimeout(() => dash.draw('eloChart'), 200); });
})();
</script>'''
SA=CS+'standalone/'
srcs=lambda f: open(SA+f[3:] if f.startswith('SA:') else V+f).read()
js=''.join('<script>\n'+srcs(f).replace('</script','<\\/script')+'\n</script>\n' for f in ['core.js','SA:i18n.js','SA:steam.js','views1.js','views2.js','views3.js','views4.js','views5.js','names.js','views6.js','views7.js','views8.js','views9.js','views10.js'])
THEME=theme_css+layout+open(CS+'standalone/banner.css').read()+open(CS+'standalone/play.css').read()+open(CS+'standalone/skins2.css').read()+open(CS+'standalone/gather.css').read()+open(CS+'standalone/me.css').read()
FONTS=fonts_html
out=f'''<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#101115">
<title>5x5.kz — лига для своих в CS2</title>
<meta property="og:title" content="Лига друзей · CS2">
<meta property="og:description" content="Рейтинг, форма, химия, баланс команд и сезоны по всем нашим кастомкам на FastCup и CyberShoke.">
<link rel="icon" type="image/svg+xml" href="{FAVSVG}">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png">
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta property="og:image" content="/icon-512.png">
{FONTS}
<style>{tokens}
{css}
{THEME}</style>
<script src="https://cdnjs.cloudflare.com/ajax/libs/d3/7.9.0/d3.min.js"></script>
</head>
<body>
{html}
<script>window.__H0 = location.hash;</script>
<script>window.CP_STEAM = {json.dumps(json.load(open(V+'steam.json')),separators=(',',':'))};</script>
<script>window.CP_MAPIMG = {MAPIMG};</script>
<script>window.CP_CFG = {CFGJS};</script>
<script>window.__CS_DATA = {json.dumps(data,ensure_ascii=False,separators=(',',':'))};</script>
<script>
{open(CS+'standalone/shim.js').read()}
</script>
{js}{boot}{scramble}<script>{BANNERJS}</script>
</body>
</html>'''
import urllib.parse as _up
_LOGO=re.sub(r'\s(width|height)="\d+"','',open(CS+'brand/5x5-kz.svg').read().strip()).replace('<svg ','<svg class="b5-logo" ',1)
_MARK='<svg class="b5-mark" viewBox="0 0 100 100" aria-hidden="true">'+re.search(r'<g transform="translate\(107 0\)">(.*?</g>)</g>',open(CS+'brand/5x5.svg').read()).group(1)+'</svg>'
out=out.replace('<span class="ld-mark">◆</span><span>5x5<b>.kz</b></span>',_LOGO)
out=out.replace('data-club="ktl">Свои<','data-club="ktl">'+(CFG.get('club_tab') or 'Свои')+'<')
out=out.replace('<div class="cp-brand">CS2 · 5x5.kz<b>Лига друзей</b></div>','<div class="cp-brand">'+_LOGO+'<b>Лига друзей</b></div>')
out=out.replace('<div class="cp-foot-l"><b>5x5.kz</b>','<div class="cp-foot-l">'+_LOGO)
out=out.replace('<span class="cp-tb-dot"></span>',_MARK.replace('"','\\"') if False else _MARK)
fonts_=None
open(CS+'standalone/cs2-league.html','w').write(out)
os.makedirs(CS+'site',exist_ok=True); open(CS+'site/index.html','w').write(out)
print(len(out.encode())/1e6,'MB')
# список уже загруженных матчей CyberShoke (для закладки импорта)
json.dump(sorted({m['id'] for m in json.load(open(CS+'raw/cybershoke_full.json'))['matches']}), open(CS+'site/cs_ids.json','w'), separators=(',',':'))
# данные для Telegram-бота: игроки, топ, последний вечер
def _bot_json():
    import datetime as _dt
    pmr=json.load(open(V+'pm.json')); mts=json.load(open(V+'matches.json')); pls=json.load(open(V+'players.json')); stm=json.load(open(V+'steam.json'))
    nick={p['pid']:p['name'] for p in pls}
    key=lambda iso:(_dt.datetime.fromisoformat(iso.replace('Z','+00:00'))+_dt.timedelta(hours=5-6)).date().isoformat()
    last=max(key(m['date']) for m in mts) if mts else None
    nm=[m for m in mts if key(m['date'])==last]; nm.sort(key=lambda m:m['date'])
    ids={m['mid'] for m in nm}; agg={}
    for r in pmr:
        if r['mid'] in ids: a=agg.setdefault(r['pid'],[0,0,0]); a[0]+=r['rating']; a[1]+=1; a[2]+=r['won']
    mvp=sorted([(v[0]/v[1],p,v[1],v[2]) for p,v in agg.items() if v[1]>=max(1,len(nm)//2)],reverse=True)[:3]
    since=(_dt.date.fromisoformat(last)-_dt.timedelta(days=90)).isoformat() if last else ''
    t={}
    for r in pmr:
        if key(r['date'])>=since: a=t.setdefault(r['pid'],[0,0]); a[0]+=r['rating']; a[1]+=1
    top=sorted([(v[0]/v[1],p,v[1]) for p,v in t.items() if v[1]>=10],reverse=True)[:10]
    return {'sid2pid':stm,'nick':nick,'top':[{'pid':p,'name':nick.get(p,p),'rating':round(x,2),'maps':n} for x,p,n in top],
            'night':{'key':last,'maps':[{'map':m['map'],'a':m['score_a'],'b':m['score_b']} for m in nm],
                     'mvp':[{'name':nick.get(p,p),'rating':round(x,2),'maps':n,'wins':w} for x,p,n,w in mvp]}}
json.dump(_bot_json(),open(CS+'site/bot.json','w'),ensure_ascii=False,separators=(',',':'))
