// Click everything and see what throws.
//
// Unit tests check the functions someone thought to test. This clicks every
// non-destructive control on every screen with a realistic book loaded, and
// fails on any uncaught error. It found a crash that unit tests could not:
// the CASH chip threw a ReferenceError and blanked Performance, but only with
// the chip ON -- with it off a `||` short-circuited past the bad reference.
//
// Destructive handlers are skipped by name rather than relied on to behave,
// and confirm() returns false so anything that slips through bails out.
//
//   node tests/click-sweep.test.js

const fs=require('fs'),assert=require('assert'),{JSDOM,VirtualConsole}=require('jsdom');
const thrown=[];
const vc=new VirtualConsole();
vc.on('jsdomError',e=>{
  const m=String(e.message||e);
  // jsdom implements no layout, so these are environment gaps, not app bugs.
  if(/Not implemented|scrollIntoView|getContext/.test(m))return;
  thrown.push(m.slice(0,150));
});
const dom=new JSDOM(fs.readFileSync(__dirname+'/../index.html','utf8'),
  {runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/',virtualConsole:vc});
const w=dom.window,d=w.document;
w.alert=()=>{}; w.confirm=()=>false; w.prompt=()=>null; w.open=()=>null;
w.print=()=>{}; w.scrollTo=()=>{};
if(!w.Element.prototype.scrollIntoView)w.Element.prototype.scrollIntoView=function(){};
w.addEventListener('error',e=>thrown.push('onerror: '+(e.message||e.error)));

const pos=(sym)=>({symbol:sym,qty:10,price:100,value:1000,totalCost:800,
  totalGain:200,totalGainPct:25,daysGain:1,changePct:.5});
const tr=(acct,mod,net,i)=>({id:acct+mod+i,account:acct,module:mod,date:'2026-11-1'+(i%9),
  netPL:net,symbol:mod==='futures'?'MES':'AAA',status:'closed',exitPrice:1,qty:1});
w.localStorage.setItem('at_v2',JSON.stringify({
  settings:{
    evalAccounts:['EV-LIVE','EV-DEAD','','','','','','','',''],
    paAccounts:['PA-LIVE','PA-BLOWN','','',''],
    cashAccounts:['CASH-1','CASH-2'],
    paperAccounts:['PAPER-1'],
    apexAccounts:{'EV-LIVE':{size:50000,dd:2500,firm:'Apex'},
                  'EV-DEAD':{size:50000,dd:2500,firm:'Apex',status:'closed'},
                  'PA-LIVE':{size:50000,dd:2500,firm:'Black Vault'},
                  'PA-BLOWN':{size:50000,dd:2500,firm:'Apex',status:'blown'}},
    accountGoals:{'EV-LIVE':3000},accountDayGoals:{'CASH-1':500},
    personalGoal:10000,stockOptionsAccountValue:40000,tradeRiskPct:2,
    maxLossPerTrade:600,capitalCeiling:1500},
  trades:[tr('EV-LIVE','futures',250,1),tr('EV-DEAD','futures',4000,2),
          tr('PA-LIVE','futures',-120,3),tr('PA-BLOWN','futures',-80,4),
          tr('CASH-1','stock',300,5),tr('CASH-1','spy_day',-150,6),
          tr('CASH-2','options',75,7),tr('PAPER-1','futures',900,8)],
  discoveries:[{ticker:'AAA',entry:10,stop:9,target:13,source:'acorn_wealth',status:'watch'}],
  importQueue:[{ticker:'BBB'}],
  stockHoldings:{'CASH-1':{acctName:'CASH-1',accountType:'cash',cash:1000,
    ts:'Nov 6 2026 06:58 PM ET',positions:[pos('AAA'),pos('BBB')],summary:{netValue:3000}}},
  stockClosed:{'CASH-1':[Object.assign(pos('SOLD'),{closedOn:'2026-11-28'})]}}));
w.loadState(); w.renderAll();

const screens=[...d.querySelectorAll('section.screen')].map(s=>s.id.replace('screen-',''));
const DANGER=/delete|clear|reset|wipe|remove|purge|restore|signOut|logout|retire|archive/i;
const fails=[]; let clicked=0,skipped=0;
for(const scr of screens){
  w.showScreen(scr);
  for(const el of [...d.querySelectorAll('#screen-'+scr+' [onclick]')]){
    const h=el.getAttribute('onclick')||'';
    if(DANGER.test(h)){skipped++;continue;}
    // A click that re-renders detaches the rest of the snapshot; a detached
    // button is not something a person can press.
    if(!el.isConnected){skipped++;continue;}
    const before=thrown.length;
    try{ el.dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true})); }
    catch(e){ fails.push(scr+' :: '+h.slice(0,64)+' -> '+e.message); }
    if(thrown.length>before)fails.push(scr+' :: '+h.slice(0,64)+' -> '+thrown[thrown.length-1]);
    clicked++;
  }
}
console.log('\n  clicked '+clicked+' controls across '+screens.length+' screens ('+skipped+' skipped)');
let fail=0;
const t=(m,fn)=>{try{fn();console.log('  ok   '+m);}catch(e){fail++;console.log('  FAIL '+m+'\n       '+e.message);}};
t('nothing throws',()=>{
  assert.deepStrictEqual([...new Set(fails)],[],'\n       '+[...new Set(fails)].join('\n       '));
});
t('the sweep actually found controls to press',()=>{
  // A floor, not a target. If a render breaks and the screens come up empty,
  // this sweep would pass by clicking nothing at all -- which is the one way
  // a test like this lies.
  assert(clicked>120,'only '+clicked+' controls clicked; screens are probably not rendering');
});

console.log('\n  the CASH chip, both ways');
['futures','perf'].forEach(scr=>{
  t(scr+' survives toggling CASH on and off',()=>{
    w.showScreen(scr);
    for(const on of [true,false,true]){
      w.eval('state.cashFilter='+on);
      // Threw with the chip ON only: priorPLMapP was read 36 lines above its
      // own const, and with the chip off a || short-circuited past it.
      w.renderGoals(); w.renderGoals('goalsRibbon2','statsRow2'); w.renderPerf();
      const el=d.getElementById('screen-'+scr);
      assert(el.innerHTML.length>500,scr+' blanked with cashFilter='+on);
    }
  });
});

console.log(fail?'\n'+fail+' failure(s)':'\nall checks passed');
process.exit(fail?1:0);
