const {w,S,$,T,as,done}=require('./pass.js');
const txt=require('fs').readFileSync('/tmp/at/fool-recs.txt','utf8')
  .split('\n').filter(Boolean)
  .map(l=>'expand current row\n'+l.split('|').join('\n')).join('\n');
const rows=w.oreParseFoolTable(txt,'motley_fool');
console.log('rows parsed: '+rows.length);
const by={}; rows.forEach(r=>by[r.action]=(by[r.action]||0)+1);
console.log('by action: '+JSON.stringify(by)+'\n');
rows.slice(0,6).forEach(r=>console.log('  '+r.ticker.padEnd(7)+r.action.padEnd(7)
  +(r.services.join('+')||'-').padEnd(9)+(r.alertDate||'-').padEnd(10)
  +(r.riskType||'-').padEnd(12)+'5Y '+String(r.fool5y??'-').padEnd(5)+r.special));
T('no levels are invented',()=>as(rows.every(r=>r.entry===null&&r.stop===null),'levels appeared'));
T('every row has an action',()=>as(rows.every(r=>/^(BUY|SELL|HOLD|REDUCE)$/.test(r.action)),'missing action'));
T('a sell is marked short-side, a buy long',()=>{
  as(rows.filter(r=>r.action==='SELL').every(r=>r.direction==='SHORT'),'sell not short');
  as(rows.filter(r=>r.action==='BUY').every(r=>r.direction==='LONG'),'buy not long');
});
T('two services calling the same name collapse to one row',()=>{
  const payc=rows.filter(r=>r.ticker==='PAYC'&&r.action==='SELL');
  as(payc.length===1,'got '+payc.length+' PAYC sell rows');
  as(payc[0].services.length===2,'both services must be kept: '+payc[0].services);
});
done();
