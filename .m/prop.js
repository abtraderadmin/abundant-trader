// Change the data by a known amount; every figure must move by exactly that.
const fs=require('fs'),{JSDOM}=require('jsdom');
const settings=JSON.parse(fs.readFileSync('/tmp/at/settings.json','utf8'));
const base=JSON.parse(fs.readFileSync('/tmp/at/trades.json','utf8'));
function read(trades,holdings){
  const d=new JSDOM(fs.readFileSync('index.html','utf8'),
    {runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/'});
  const w=d.window; w.addEventListener('error',e=>console.log('ERR',e.message));
  w.localStorage.setItem('at_v2',JSON.stringify({settings,trades,stockHoldings:holdings||{}}));
  w.loadState(); w.renderAll();
  const money=s=>{const m=String(s).match(/-?\$[\d,]+\.\d\d/);return m?parseFloat(m[0].replace(/[$,]/g,'')):null;};
  const card=(r,l)=>{const c=[...w.document.querySelectorAll('#'+r+' .goal-card')]
    .filter(x=>x.textContent.indexOf(l)>=0)[0];return c?money(c.querySelector('.goal-amt').textContent):null;};
  const tile=(s,l)=>{const x=[...w.document.querySelectorAll(s+' .stat-tile')]
    .filter(t=>t.querySelector('.stat-lbl').textContent.trim()===l)[0];
    return x?money(x.querySelector('.stat-val').textContent):null;};
  w.showScreen('futures');
  const o={evalRing:card('goalsRibbon','Evaluations'),futStats:tile('#statsRow','Futures Net P/L')};
  w.showScreen('stock'); o.cashRow=tile('#statsRow2','Stock / Options / SPY');
  o.portfolio=(()=>{const p=w.document.getElementById('stockPortfolioPanel');
    const m=p&&p.textContent.match(/\$[\d,]+\.\d\d/);return m?parseFloat(m[0].replace(/[$,]/g,'')):null;})();
  w.showScreen('perf');
  o.perf=money([...w.document.querySelectorAll('#screen-perf .stat-tile')]
    .filter(t=>t.querySelector('.stat-lbl').textContent.trim()==='Net P/L')[0].querySelector('.stat-val').textContent);
  o.perfTrades=parseInt(([...w.document.querySelectorAll('#screen-perf .stat-tile')]
    .filter(t=>t.querySelector('.stat-lbl').textContent.trim()==='Trades')[0]||{textContent:'0'})
    .textContent.replace(/\D/g,''),10);
  w.close(); return o;
}
// Account names come from the local fixture in /tmp/at, which is never
// committed. This repo is public and these scripts must carry no account
// name, id or balance of their own.
const _st=JSON.parse(require('fs').readFileSync('/tmp/at/settings.json','utf8'));
const cashAcct=((_st.cashAccounts||[]).filter(Boolean)[0])||'Cash';
const evalAcct=((_st.evalAccounts||[]).filter(Boolean)[0])
              ||((_st.paAccounts||[]).filter(Boolean)[0])||'Eval';
const hold=sym=>({[cashAcct]:{acctName:cashAcct,accountType:'cash',cash:0,ts:'Nov 6 2026 06:58 PM ET',
  positions:[{symbol:sym,qty:10,price:100,value:1000,totalCost:800,totalGain:200,totalGainPct:25,daysGain:1,changePct:.5}],
  summary:{netValue:1000}}});
const A=read(base,hold('AAA'));
// One live eval trade, +500. One cash stock trade, -200. One extra position.
const liveEval=evalAcct, cash=cashAcct;
const B=read(base.concat([
  {id:'new1',account:liveEval,module:'futures',date:'2026-11-30',netPL:500,symbol:'MES',status:'closed'},
  {id:'new2',account:cash,module:'stock',date:'2026-11-30',netPL:-200,symbol:'ZZZ',status:'closed'}]),hold('AAA'));
const rows=[
  ['Evaluations ring',     A.evalRing,  B.evalRing,  500],
  ['Futures stats row',    A.futStats,  B.futStats,  500],
  ['Stock/Options/SPY row',A.cashRow,   B.cashRow,  -200],
  ['Performance headline', A.perf,      B.perf,      300],
  ['Performance trades',   A.perfTrades,B.perfTrades,  2],
];
let bad=0;
console.log('figure'.padEnd(24)+'before'.padStart(11)+'after'.padStart(11)+'moved'.padStart(10)+'expected'.padStart(10));
rows.forEach(([l,a,b,exp])=>{
  const moved=(b==null||a==null)?null:Math.round((b-a)*100)/100;
  const ok=moved!==null&&Math.abs(moved-exp)<0.005; if(!ok)bad++;
  console.log(l.padEnd(24)+String(a).padStart(11)+String(b).padStart(11)
    +String(moved).padStart(10)+String(exp).padStart(10)+(ok?'  ok':'  <-- STUCK'));
});
console.log('\n'+(bad?bad+' figure(s) did not update':'every figure moved by exactly the change'));
process.exit(0);
