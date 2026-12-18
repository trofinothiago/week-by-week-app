# Speed of every screen (CPU slowed 4x): python3 test/perf.py PAGE DATA_FOLDER NOW [tab/sub,tab/sub to profile]. Needs the kit folder in $KIT.
import sys,json,glob,os
from playwright.sync_api import sync_playwright
page,data,now=sys.argv[1:4]; seed={}
for d in glob.glob(data+'/*'): seed[os.path.basename(d)]={os.path.basename(f)[:-5]:json.load(open(f)) for f in glob.glob(d+'/*.json')}
html=open(page,encoding='utf-8').read(); mock=open(''+os.environ.get('KIT','/tmp/wbw/kit')+'/mock.js',encoding='utf-8').read(); T='/tmp/wbw/_p2_%d.html'%os.getpid()
open(T,'w',encoding='utf-8').write(html.replace('<body>','<body><script>window.__SEED__='+json.dumps(seed)+';\n'+mock+'</script>',1))
TABS=[('today',None),('week',None),('pay',None)]+[('money',x) for x in ['','balance','bills','energy','debts','spending','transfers','year']]+[('plan',x) for x in ['','plan','advisor','budget','compare','ready']]+[('settings',x) for x in ['','setup','rules','health','history']]
with sync_playwright() as p:
    br=p.chromium.launch(); ctx=br.new_context(viewport={'width':390,'height':844},timezone_id='Europe/Dublin'); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.route('**/*',lambda r:r.abort() if r.request.url.startswith('http') else r.continue_()); pg.clock.set_fixed_time(now)
    cdp=ctx.new_cdp_session(pg); cdp.send('Emulation.setCPUThrottlingRate',{'rate':4}); cdp.send('Performance.enable')
    met=lambda:{m['name']:m['value'] for m in cdp.send('Performance.getMetrics')['metrics']}
    pg.goto('file://'+T); pg.wait_for_timeout(9000); m=met(); print('OPEN','script',round(m['ScriptDuration'],2),'layout',round(m['LayoutDuration']+m['RecalcStyleDuration'],2),errs[:2])
    o=[]
    for t,s in TABS:
        pg.evaluate(f"()=>{{S.tab='{t}';{f'S.sub.{t}={json.dumps(s)};' if s is not None else ''}}}"); a=met(); pg.evaluate('()=>{render();render()}'); b=met(); o.append((round((b['TaskDuration']-a['TaskDuration'])*500),f'{t}/{s}'))
    print('sum',sum(x[0] for x in o),'worst',sorted(o,reverse=True)[:7],'today',o[0][0])
    if len(sys.argv)>4:
        for tab in sys.argv[4].split(','):
            cdp.send('Profiler.enable'); cdp.send('Profiler.start'); t,_,u=tab.partition('/'); pg.evaluate(f"()=>{{S.tab='{t}';S.sub.{t}='{u}';render()}}"); r=cdp.send('Profiler.stop')['profile']
            N={n['id']:n for n in r['nodes']}; par={c:n['id'] for n in r['nodes'] for c in n.get('children',[])}; Se={};To={}
            for i,d in zip(r['samples'],r['timeDeltas']):
                f=N[i]['callFrame']['functionName'] or '(anon)'; Se[f]=Se.get(f,0)+d; j=i; seen=set()
                while j is not None:
                    g=N[j]['callFrame']['functionName'] or '(anon)'
                    if g not in seen: To[g]=To.get(g,0)+d; seen.add(g)
                    j=par.get(j)
            top=lambda X:[(k,round(v/1000)) for k,v in sorted(X.items(),key=lambda z:-z[1])[:22]]
            print(tab,'SELF',top(Se)[:12]); print('   TOTAL',top(To))
    pg.evaluate("()=>{S.tab='today';render();window.__n=0;new MutationObserver(()=>window.__n++).observe(document.getElementById('view'),{childList:true})}"); a=met(); pg.evaluate("()=>S.db.collection('spending').add({date:iso(today()),at:new Date().toISOString(),what:'x',amount:1,who:'thiago',cat:'Groceries',kind:'need',told:'before',paidFrom:'joint'})"); pg.wait_for_timeout(15000); b=met(); print('one purchase: renders',pg.evaluate('()=>window.__n'),'ms',round((b['TaskDuration']-a['TaskDuration'])*1000))
    br.close()
os.remove(T)
