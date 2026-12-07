const {w,S,$,T,as,done}=require('./pass.js');
w.oreMergeDuplicates();
const analyzed=S.discoveries.filter(d=>d.atr14||d.fibs);
console.log('ideas carrying chart data: '+analyzed.length+'\n');
analyzed.slice(0,8).forEach(d=>{
  const dir=(d.stockScenario&&d.stockScenario.direction)||d.direction||null;
  const L=w.atDeriveLevels(d,dir);
  if(!L){console.log((d.ticker||'').padEnd(6)+'  no price, cannot derive');return;}
  console.log((d.ticker||'').padEnd(6)+L.direction.padEnd(6)
    +'entry '+String(L.entry).padEnd(9)
    +'stop '+String(L.stop).padEnd(9)
    +'target '+String(L.target).padEnd(10)
    +(L.rr!=null?('R:R 1:'+L.rr):'R:R —'));
  console.log('        stop: '+(L.stopSrc||'—'));
  console.log('        target: '+(L.targetSrc||'—'));
  L.warnings.forEach(x=>console.log('        ! '+x));
});
T('every derived stop names the level it sits under',()=>{
  const bad=analyzed.map(d=>({d,L:w.atDeriveLevels(d,(d.stockScenario||{}).direction||d.direction)}))
    .filter(x=>x.L&&x.L.stop!=null&&!x.L.stopSrc).map(x=>x.d.ticker);
  as(!bad.length,bad.join(', '));
});
T('every derived plan agrees with its own direction',()=>{
  const bad=[];
  analyzed.forEach(d=>{
    const dir=(d.stockScenario||{}).direction||d.direction;
    const L=w.atDeriveLevels(d,dir); if(!L)return;
    const f=w.atPlanFault(L.direction,L.entry,L.stop,L.target);
    if(f)bad.push(d.ticker+': '+f);
  });
  as(!bad.length,bad.join(' | '));
});
T('risk stays inside the 1-10% band, or says why not',()=>{
  const bad=[];
  analyzed.forEach(d=>{
    const dir=(d.stockScenario||{}).direction||d.direction;
    const L=w.atDeriveLevels(d,dir); if(!L||L.stop==null)return;
    const pct=Math.abs(L.entry-L.stop)/L.entry*100;
    if(pct>10&&!L.warnings.some(x=>/10%|ATR-based/.test(x)))
      bad.push(d.ticker+' '+pct.toFixed(1)+'% with no warning');
  });
  as(!bad.length,bad.join(', '));
});
done();
