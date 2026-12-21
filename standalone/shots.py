import asyncio,sys
from playwright.async_api import async_playwright
D3=open('node_modules/d3/dist/d3.min.js').read()
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for name,vp,mob in [('m',{'width':390,'height':844},True),('d',{'width':1440,'height':900},False)]:
      pg=await b.new_page(viewport=vp,device_scale_factor=1,is_mobile=mob,has_touch=mob)
      errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
      await pg.route('**/d3.min.js',lambda r:r.fulfill(body=D3,content_type='application/javascript'))
      await pg.goto('file:///home/claude/cs/standalone/cs2-league.html'); await pg.wait_for_timeout(1200)
      await pg.evaluate("cpOpen('home')"); await pg.wait_for_timeout(500)
      await pg.evaluate("cpSetMe('p00')"); await pg.wait_for_timeout(300)
      for tab in ['home','nights','ladder','player','weapons','chem','balance','season']:
        await pg.click(f'.cp-tab[data-tab="{tab}"]'); await pg.wait_for_timeout(700)
        # overflow check: elements wider than viewport
        ov=await pg.evaluate('''()=>{const W=document.documentElement.clientWidth;const o=[];document.querySelectorAll('button,select,.cp-card').forEach(e=>{const r=e.getBoundingClientRect();if(r.width&&(r.right>W+1)&&!e.closest('.cp-tablewrap,.cp-tabs'))o.push(e.className+':'+(e.textContent||'').slice(0,20)+':'+Math.round(r.right))});return o.slice(0,8)}''')
        # overlap check of buttons
        ol=await pg.evaluate('''()=>{const bs=[...document.querySelectorAll('button,select')].filter(e=>e.offsetParent&&!e.closest('.cp-tabs'));const o=[];for(let i=0;i<bs.length;i++)for(let j=i+1;j<bs.length;j++){const a=bs[i].getBoundingClientRect(),c=bs[j].getBoundingClientRect();if(a.left<c.right-1&&c.left<a.right-1&&a.top<c.bottom-1&&c.top<a.bottom-1)o.push(bs[i].textContent.slice(0,15)+'|'+bs[j].textContent.slice(0,15))}return o.slice(0,6)}''')
        if ov or ol: print(name,tab,'OV',ov,'OL',ol)
        await pg.screenshot(path=f'v_{name}_{tab}.png',full_page=True)
      print(name,'errs',errs[:3])
    await b.close()
asyncio.run(main())
