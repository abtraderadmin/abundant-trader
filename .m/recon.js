const fs=require('fs'),{JSDOM}=require('jsdom');
const settings=JSON.parse(fs.readFileSync('/tmp/at/settings.json','utf8'));
const trades=JSON.parse(fs.readFileSync('/tmp/at/trades.json','utf8'));
const closedAcct={}; Object.entries(settings.apexAccounts||{}).forEach(([k,v])=>closedAcct[k]=!!(v.status&&v.status!=='active'));
const ev=(settings.evalAccounts||[]).filter(x=>x.trim());
const pa=(settings.paAccounts||[]).filter(x=>x.trim());
const sum=f=>trades.filter(f).reduce((s,t)=>s+(t.netPL||0),0);
const r2=n=>Math.round(n*100)/100;
// Truth, computed straight from the trade rows.
const T={
  futLive : r2(sum(t=>t.module==='futures'&&pa.includes(t.account)&&!closedAcct[t.account])),
  evalLive: r2(sum(t=>t.module==='futures'&&ev.includes(t.account)&&!closedAcct[t.account])),
  cash    : r2(sum(t=>t.module!=='futures')),
  perfLive: r2(sum(t=>!closedAcct[t.account])),
  futAll  : r2(sum(t=>t.module==='futures')),
};
const d=new JSDOM(fs.readFileSync('index.html','utf8'),{runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/'});
const w=d.window; w.addEventListener('error',e=>console.log('ERR',e.message));
w.localStorage.setItem('at_v2',JSON.stringify({settings,trades,stockHoldings:{}}));
w.loadState(); w.renderAll();
const money=s=>{const m=String(s).match(/-?\$[\d,]+\.\d\d/);return m?parseFloat(m[0].replace(/[$,]/g,'')):null;};
const cardAmt=(rib,label)=>{const c=[...w.document.querySelectorAll('#'+rib+' .goal-card')]
  .filter(x=>x.textContent.indexOf(label)>=0)[0]; return c?money(c.querySelector('.goal-amt').textContent):null;};
const tileIn=(sel,label)=>{const x=[...w.document.querySelectorAll(sel+' .stat-tile')]
  .filter(t=>t.querySelector('.stat-lbl').textContent.trim()===label)[0];
  return x?money(x.querySelector('.stat-val').textContent):null;};
w.showScreen('futures');
const got={
  futLive : cardAmt('goalsRibbon','Futures'),
  evalLive: cardAmt('goalsRibbon','Evaluations'),
  futStats: tileIn('#statsRow','Futures Net P/L'),
};
w.showScreen('stock');
got.cash=tileIn('#statsRow2','Stock / Options / SPY');
w.showScreen('perf');
got.perf=money([...w.document.querySelectorAll('#screen-perf .stat-tile')]
  .filter(t=>t.querySelector('.stat-lbl').textContent.trim()==='Net P/L')[0]
  .querySelector('.stat-val').textContent);
const rows=[
  ['Futures ring (live funded)', T.futLive, got.futLive],
  ['Evaluations ring (live)',    T.evalLive,got.evalLive],
  ['Futures stats row',          T.evalLive+T.futLive, got.futStats],
  ['Stock/Options/SPY row',      T.cash,    got.cash],
  ['Performance headline',       T.perfLive,got.perf],
];
let bad=0;
console.log('figure'.padEnd(30)+'expected'.padStart(12)+'on screen'.padStart(12)+'   ');
rows.forEach(([l,e,g])=>{
  const ok=(g!==null)&&Math.abs(e-g)<0.005;
  if(!ok)bad++;
  console.log(l.padEnd(30)+e.toFixed(2).padStart(12)+String(g===null?'(not found)':g.toFixed(2)).padStart(12)+'   '+(ok?'ok':'<-- MISMATCH'));
});
console.log('\n'+(bad?bad+' mismatch(es)':'every figure ties to the trade rows'));
process.exit(0);
