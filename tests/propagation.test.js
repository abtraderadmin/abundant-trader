// When the data changes, every figure built on it has to change too.
//
// A wrong number is obvious. A number that is right once and then quietly
// stops moving is not, and it is the failure that matters here: the whole
// point of importing nightly is that tomorrow's screen reflects tonight's
// import. So this changes the book by a known amount and insists every
// figure moves by exactly that amount.
//
// All figures invented.
//
//   node tests/propagation.test.js

const fs=require('fs'),assert=require('assert'),{JSDOM}=require('jsdom');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
let fail=0;
const t=(m,fn)=>{try{fn();console.log('  ok   '+m);}catch(e){fail++;console.log('  FAIL '+m+'\n       '+e.message);}};

const SET={
  evalAccounts:['EV-LIVE','EV-DEAD','','','','','','','',''],
  paAccounts:['PA-LIVE','','','',''],
  cashAccounts:['CASH-1'],
  apexAccounts:{'EV-LIVE':{size:50000,dd:2500,firm:'Apex'},
                'EV-DEAD':{size:50000,dd:2500,firm:'Apex',status:'closed'},
                'PA-LIVE':{size:50000,dd:2500,firm:'Apex'}},
  accountGoals:{'EV-LIVE':3000},personalGoal:10000};
const tr=(acct,mod,net,i)=>({id:acct+mod+i,account:acct,module:mod,
  date:'2026-11-1'+(i%9),netPL:net,symbol:'X',status:'closed',exitPrice:1});
const BASE=[tr('EV-LIVE','futures',250,1),tr('EV-DEAD','futures',4000,2),
            tr('PA-LIVE','futures',100,3),tr('CASH-1','stock',300,4)];
const pos=(sym,val)=>({symbol:sym,qty:10,price:val/10,value:val,totalCost:val*0.8,
  totalGain:val*0.2,totalGainPct:25,daysGain:1,changePct:.5});

function read(trades,positions,settings){
  const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/'});
  const w=dom.window; w.addEventListener('error',()=>{});
  w.localStorage.setItem('at_v2',JSON.stringify({
    settings:settings||SET,trades,
    stockHoldings:{'CASH-1':{acctName:'CASH-1',accountType:'cash',cash:0,
      ts:'Nov 6 2026 06:58 PM ET',positions,summary:{netValue:0}}}}));
  w.loadState(); w.renderAll();
  const money=s=>{const m=String(s).match(/-?\$[\d,]+\.\d\d/);return m?parseFloat(m[0].replace(/[$,]/g,'')):null;};
  const card=(r,l)=>{const c=[...w.document.querySelectorAll('#'+r+' .goal-card')]
    .filter(x=>x.textContent.indexOf(l)>=0)[0];return c?money(c.querySelector('.goal-amt').textContent):null;};
  const tile=(s,l)=>{const x=[...w.document.querySelectorAll(s+' .stat-tile')]
    .filter(y=>y.querySelector('.stat-lbl').textContent.trim()===l)[0];
    return x?money(x.querySelector('.stat-val').textContent):null;};
  w.showScreen('futures');
  const o={evalRing:card('goalsRibbon','Evaluations'),futRing:card('goalsRibbon','Futures')};
  w.showScreen('stock');
  o.cashRow=tile('#statsRow2','Stock / Options / SPY');
  const p=w.document.getElementById('stockPortfolioPanel');
  o.portfolio=money((p.textContent.match(/\$[\d,]+\.\d\d/)||[])[0]);
  w.showScreen('perf');
  o.perf=tile('#screen-perf','Net P/L');
  w.close(); return o;
}

console.log('\na new trade moves every figure built on it');
const A=read(BASE,[pos('AAA',1000)]);
const B=read(BASE.concat([tr('EV-LIVE','futures',500,5),tr('CASH-1','stock',-200,6)]),[pos('AAA',1000)]);
const moved=(k)=>Math.round((B[k]-A[k])*100)/100;
t('the evaluations ring',()=>assert.strictEqual(moved('evalRing'),500));
t('the stock / options / SPY row',()=>assert.strictEqual(moved('cashRow'),-200));
t('the Performance headline (both at once)',()=>
  // Was 300, when the eval's +500 still counted. EV-LIVE is an unfunded eval,
  // so only CASH-1's -200 is money that moved.
  assert.strictEqual(moved('perf'),-200));
t('and the funded ring, untouched by either, does not drift',()=>
  assert.strictEqual(moved('futRing'),0));

console.log('\nclosing an account removes its contribution');
const SHUT=JSON.parse(JSON.stringify(SET));
SHUT.apexAccounts['PA-LIVE'].status='blown';
const C=read(BASE,[pos('AAA',1000)],SHUT);
t('the funded ring drops what that account held',()=>{
  assert.strictEqual(A.futRing,100);
  assert.strictEqual(C.futRing,0,'its $100 should leave the ring');
});
t('and Performance drops it too',()=>
  assert.strictEqual(Math.round((C.perf-A.perf)*100)/100,-100));
t('while an untouched ring stays put',()=>
  assert.strictEqual(C.evalRing,A.evalRing));

console.log('\na position leaving the portfolio moves the total');
const D=read(BASE,[pos('AAA',1000),pos('BBB',2500)]);
t('two positions total more than one',()=>{
  assert.strictEqual(A.portfolio,1000);
  assert.strictEqual(D.portfolio,3500);
});
t('and removing one takes its value back off',()=>{
  const E=read(BASE,[pos('BBB',2500)]);
  assert.strictEqual(E.portfolio,2500);
});

console.log(fail?'\n'+fail+' failure(s)':'\nall checks passed');
process.exit(fail?1:0);
