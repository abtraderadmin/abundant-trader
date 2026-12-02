const {w,S,$,T,as,done}=require('./pass.js');
w.oreMergeDuplicates();
console.log('ticker  source        band     why');
S.discoveries.filter(d=>d.status==='watch').forEach(d=>{
  const t=w.wlTriage(d);
  if(t.band!=='needs')return;
  console.log((d.ticker||'').padEnd(8)+String(d.source||'').padEnd(14)
    +t.band.padEnd(9)+(t.why||'').slice(0,46)
    +'  | entry '+(w.wlEntryOf(d)??'-')+' sup '+(d.support??'-')+' res '+(d.resistance??'-'));
});
process.exit(0);
