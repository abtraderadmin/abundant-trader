const {w,S,$,T,as,done}=require('./pass.js');
w.oreMergeDuplicates();
const watching=S.discoveries.filter(d=>d.status==='watch');
console.log('on watch: '+watching.length+'\n');
const bands={};
watching.forEach(d=>{const t=w.wlTriage(d);(bands[t.band]=bands[t.band]||[]).push({d,t});});
w.eval('WL_BANDS').forEach(b=>{
  const set=bands[b.k]||[];
  console.log(b.label.toUpperCase()+'  ('+set.length+')  — '+b.note);
  set.sort((a,b2)=>((a.t.prox?a.t.prox.abs:1e9)-(b2.t.prox?b2.t.prox.abs:1e9)))
     .forEach(x=>console.log('    '+(x.d.ticker||'').padEnd(6)
       +(x.t.prox?((x.t.prox.pct>=0?'+':'')+x.t.prox.pct.toFixed(1)+'%').padStart(8):'   no px')
       +(x.t.rr!=null?('  R:R 1:'+x.t.rr.toFixed(2)):'          ')
       +(x.t.fit?('  '+x.t.fit+' sh'):'')
       +(x.t.why?('   '+x.t.why.slice(0,62)):'')));
  console.log('');
});
process.exit(0);
