# A copy of the data grown by N blocks of 8 weeks, to see how the app ages: python3 test/grow_data.py DATA OUT N (then play it N*56 days ahead). Never commit data.
import json,glob,os,re,sys,datetime as D,shutil
src,out,N=sys.argv[1],sys.argv[2],int(sys.argv[3]); shutil.rmtree(out,ignore_errors=True)
def sh(s,k):
    def f(m):
        try: return (D.date.fromisoformat(m.group(0))+D.timedelta(days=56*k)).isoformat()
        except: return m.group(0)
    return re.sub(r'20\d\d-\d\d-\d\d',f,s)
def w(c,i,d): os.makedirs(f'{out}/{c}',exist_ok=True); json.dump(d,open(f'{out}/{c}/{i}.json','w'))
for d in glob.glob(src+'/*'):
    c=os.path.basename(d)
    for p in glob.glob(d+'/*.json'):
        i=os.path.basename(p)[:-5]; x=json.load(open(p)); w(c,i,x)
        if c in('spending','checks','weeks','cardlog','moves','changelog','wise'):
            s=json.dumps(x); dt=x.get('date') or i
            if not re.match(r'20\d\d',dt) or dt<'2026-10-24' : continue
            for k in range(1,N+1):
                w(c, sh(i,k) if c=='weeks' else f'{i}x{k}', json.loads(sh(s,k)))
        if c=='bills' and x.get('history'):
            x['history']=x['history']+[json.loads(sh(json.dumps(h),k)) for h in x['history'] for k in range(1,N+1)]; w(c,i,x)
