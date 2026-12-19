// What the page's code is made of (sizes, unused names, duplicates): python3 tools/build.py --page /tmp/page.html && node test/code_report.js /tmp/page.html (needs acorn and acorn-walk)
const fs=require('fs'),ac=require('acorn'),wk=require('acorn-walk');
const h=fs.readFileSync(''+process.argv[2]+'','utf8');
const js=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).sort((a,b)=>b.length-a.length)[0], css=[...h.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m=>m[1]).join('');
const t=ac.parse(js,{ecmaVersion:'latest',sourceType:'script',locations:true}); const L=js.split('\n');
console.log('js',js.length,L.length,'css',css.length,css.split('\n').length);
let F=[]; wk.full(t,n=>{ if(n.type==='FunctionDeclaration') F.push({n:n.id.name,len:n.end-n.start,lines:n.loc.end.line-n.loc.start.line+1,node:n}); });
console.log('named functions',F.length); F.sort((a,b)=>b.len-a.len); console.log(F.slice(0,22).map(f=>`${f.n} ${f.len}/${f.lines}`).join(', '));
console.log('over 5000 chars:',F.filter(f=>f.len>5000).length, 'share', Math.round(F.filter(f=>f.len>5000).reduce((a,f)=>a+f.len,0)/js.length*100)+'%');
const ids={}; wk.full(t,n=>{ if(n.type==='Identifier') ids[n.name]=(ids[n.name]||0)+1; }); // decl ids not counted
const un=F.filter(f=>!ids[f.n]); console.log('functions with no reference:',un.map(f=>f.n));
let top=[]; for(const n of t.body) if(n.type==='VariableDeclaration') for(const d of n.declarations) if(d.id.name) top.push(d.id.name);
console.log('top consts',top.length,'unused',top.filter(x=>!ids[x]));
console.log('lines >300 chars',L.filter(x=>x.length>300).length,'>800',L.filter(x=>x.length>800).length,'max',Math.max(...L.map(x=>x.length)));
// empty catches
let ec=0,ca=0; wk.full(t,n=>{ if(n.type==='CatchClause'){ca++; if(!n.body.body.length) ec++;} }); console.log('catch',ca,'empty',ec);
// S keys
const K={}; wk.full(t,n=>{ if(n.type==='MemberExpression'&&n.object.name==='S'&&!n.computed) K[n.property.name]=(K[n.property.name]||0)+1; }); console.log('S state keys',Object.keys(K).length, 'used once', Object.keys(K).filter(k=>K[k]===1));
console.log('render() calls',(js.match(/\brender\(\)/g)||[]).length,'innerHTML',(js.match(/innerHTML/g)||[]).length,'case',(js.match(/\n\s*case '/g)||[]).length);
// duplicate function bodies / similar
const norm=f=>js.slice(f.node.body.start,f.node.body.end).replace(/\s+/g,''); const M={}; for(const f of F){const k=norm(f); (M[k]??=[]).push(f.n);} console.log('identical bodies',Object.values(M).filter(x=>x.length>1));
// unused params / locals
const ul=[]; for(const f of F){ const decl=new Map(); wk.full(f.node.body,n=>{ if(n.type==='VariableDeclarator'&&n.id.type==='Identifier') decl.set(n.id.name,(decl.get(n.id.name)||0)); }); const use={}; wk.full(f.node,n=>{ if(n.type==='Identifier') use[n.name]=(use[n.name]||0)+1; if(n.type==='Property'&&n.shorthand&&n.value.type==='Identifier') use[n.value.name]=(use[n.value.name]||0)+1;}); for(const k of decl.keys()) if(!use[k]) ul.push(f.n+'.'+k); } console.log('unused locals',ul.length,ul.slice(0,40));
const cls=new Set([...css.matchAll(/\.([a-zA-Z][\w-]*)/g)].map(m=>m[1])); const body=h.replace(/<style>[\s\S]*?<\/style>/g,''); console.log('css classes',cls.size,'not seen in page', [...cls].filter(c=>!new RegExp('(?<![\\w-])'+c+'(?![\\w-])').test(body)));
console.log('imp',(css.match(/!important/g)||[]).length,'style= with literal',(js.match(/style="[^"$]*"/g)||[]).length);
