const {w,S,$,T,as,done}=require('./pass.js');
const doc=w.document;
w.oreMergeDuplicates();
w.showScreen('watchlist'); w.watchlistRender();
const need=S.discoveries.filter(d=>d.status==='watch'&&w.wlTriage(d).needStop);
console.log('rows offering a stop field: '+need.length+'\n');
console.log('ticker  dir     entry    suggested  -> after setting');
need.forEach(d=>{
  const t0=w.wlTriage(d);
  const sug=t0.suggestStop;
  const el=doc.getElementById('wl-stop-'+d.id);
  if(!el){console.log((d.ticker||'').padEnd(8)+'NO FIELD RENDERED');return;}
  if(sug==null){console.log((d.ticker||'').padEnd(8)+'no suggestion offered');return;}
  el.value=sug;
  w.wlSetStop(d.id);
  const t1=w.wlTriage(d);
  const sc=d.stockScenario||{};
  console.log((d.ticker||'').padEnd(8)
    +String((sc.direction||d.direction||'LONG')).padEnd(8)
    +String(sc.entry).padEnd(9)+String(sug).padEnd(11)
    +'band '+t1.band
    +(t1.rr!=null?('  R:R 1:'+t1.rr.toFixed(2)):'')
    +(t1.fit?('  '+t1.fit+' sh'):'')
    +(t1.why?('  '+t1.why.slice(0,44)):''));
});
console.log('');
T('the suggested stop is always on the right side of entry',()=>{
  const bad=[];
  S.discoveries.filter(d=>d.status==='watch').forEach(d=>{
    const t=w.wlTriage(d);
    if(t.suggestStop==null)return;
    const sc=(d.stockScenario&&d.stockScenario.entry)?d.stockScenario:d;
    const f=w.atPlanFault(sc.direction||d.direction,sc.entry,t.suggestStop,sc.target);
    if(f)bad.push(d.ticker+': '+f);
  });
  as(!bad.length,bad.join(' | '));
});
T('no row offering a field is left ungradeable after using it',()=>{
  const stuck=S.discoveries.filter(d=>d.status==='watch'&&w.wlTriage(d).needStop)
    .map(d=>d.ticker);
  as(!stuck.length,'still asking for a stop: '+stuck.join(', '));
});
done();
