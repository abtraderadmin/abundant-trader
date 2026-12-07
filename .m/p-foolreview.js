const {w,S,$,T,as,done}=require('./pass.js');
const fs=require('fs');
// Import the real Fool table the way a paste would arrive.
const txt=fs.readFileSync('/tmp/at/fool-recs.txt','utf8').split('\n').filter(Boolean)
  .map(l=>'expand current row\n'+l.split('|').join('\n')).join('\n');
const rows=w.oreParseFoolTable(txt,'motley_fool');
// Accept them all into discoveries, as the queue would.
S.discoveries=S.discoveries.concat(rows.map(r=>Object.assign({},r,{
  id:'fool_'+r.ticker+'_'+r.action, status:(r.action==='BUY'?'watch':'rejected')})));
// Real holdings and the tax-deferred flags come from /tmp/at, which is never
// committed. This file lives in a public repo and must carry no account names
// and no position values of its own.
const fx=JSON.parse(fs.readFileSync('/tmp/at/holdings-fixture.json','utf8'));
S.stockHoldings=fx.stockHoldings;
S.settings.accountTaxDeferred=fx.accountTaxDeferred;
const R=w.atFoolReview();
console.log('Fool calls loaded: '+R.total+'\n');
console.log('SELL CALLS ON WHAT YOU HOLD ('+R.sell.length+')');
R.sell.forEach(x=>console.log('  '+x.symbol.padEnd(6)+String(x.qty).padEnd(4)+'sh  '
  +('$'+x.value.toFixed(2)).padEnd(10)
  +((x.gain>=0?'+':'')+'$'+x.gain.toFixed(2)).padEnd(11)
  +x.positions.map(p=>p.acctName).join(',').padEnd(20)
  +(x.rec.services||[]).join('+')+' '+x.rec.alertDate
  +(x.harvest.length?('   HARVESTABLE in '+x.harvest.map(p=>p.acctName).join(',')):'')));
console.log('\nSTILL A BUY, AND YOU OWN IT ('+R.holdAdd.length+')');
R.holdAdd.forEach(x=>console.log('  '+x.symbol.padEnd(6)+String(x.qty).padEnd(4)+'sh  '
  +('$'+x.value.toFixed(2)).padEnd(10)+('+$'+x.gain.toFixed(2)).padEnd(12)
  +'5Y '+x.rec.fool5y));
console.log('\nBUY CALLS YOU DO NOT OWN ('+R.buyNew.length+'): '
  +R.buyNew.map(x=>x.symbol+(x.rec.fool5y!=null?('/'+x.rec.fool5y):'')).join(' '));

T('a sell call on a holding is surfaced',()=>as(R.sell.length>=2,'got '+R.sell.length));
T('a loss in a taxable account is flagged harvestable',()=>{
  const team=R.sell.find(x=>x.symbol==='TEAM');
  as(team&&team.harvest.length===1,'TEAM loss must be harvestable');
});
T('a loss in a tax-deferred account is NOT flagged',()=>{
  // Named from the fixture, not written in here.
  const deferred=Object.keys(fx.accountTaxDeferred)[0];
  S.stockHoldings[deferred].positions.push(
    {symbol:'ZM',qty:5,totalCost:500,value:400,totalGain:-100,totalGainPct:-20});
  const R2=w.atFoolReview();
  const zm=R2.sell.find(x=>x.symbol==='ZM');
  as(zm&&zm.harvest.length===0,'a loss in an IRA is not harvestable');
  S.stockHoldings[deferred].positions.pop();
});
T('a buy call on a holding is a hold, not a new buy',()=>{
  as(R.holdAdd.some(x=>x.symbol==='AXON'),'AXON must be in hold/add');
  as(!R.buyNew.some(x=>x.symbol==='AXON'),'and not in new buys');
});
T('the panel renders without NaN',()=>{
  const h=w.atFoolHtml();
  as(h.length>200,'panel too short');
  as(!/NaN|undefined/.test(h),'NaN or undefined in the panel');
});
done();
