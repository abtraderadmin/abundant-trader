const {w,S,$,T,as,done}=require('./pass.js');
w.oreMergeDuplicates();
const rows=S.discoveries.filter(d=>{
  if(d.status!=='watch')return false;
  const sc=(d.stockScenario&&d.stockScenario.entry)?d.stockScenario:d;
  return sc.entry>0&&!(sc.stop>0);
});
console.log('watched ideas with no stop: '+rows.length+'\n');
console.log('ticker  source        entry    target   support  price');
rows.forEach(d=>{
  const sc=(d.stockScenario&&d.stockScenario.entry)?d.stockScenario:d;
  console.log((d.ticker||'').padEnd(8)+String(d.source||'').padEnd(14)
    +String(sc.entry??'-').padEnd(9)+String(sc.target??'-').padEnd(9)
    +String(d.support??'-').padEnd(9)+String(d.livePrice??'-'));
});
process.exit(0);
