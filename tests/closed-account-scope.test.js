// A closed account is finished.
//
// Its P&L is history, not part of how the business is doing now, so it is out
// of every active total. It is not offered anywhere you would act -- no trade,
// no withdrawal, no goal row -- because there is nothing left to do with it.
// The one way to see it is to pick it, deliberately, from the Closed group in
// the Performance filter, and then that screen shows that account alone.
//
// This was wrong in both directions at once: Performance's headline folded
// closed accounts into the module total while the goal rings dropped them, so
// no figure on one screen agreed with any figure on the other.
//
// Figures invented.
//
//   node tests/closed-account-scope.test.js

const fs=require('fs'),assert=require('assert'),{JSDOM}=require('jsdom');
const dom=new JSDOM(fs.readFileSync(__dirname+'/../index.html','utf8'),
  {runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/'});
const w=dom.window; w.addEventListener('error',()=>{});
const d=w.document;
let fail=0;
const t=(m,fn)=>{try{fn();console.log('  ok   '+m);}catch(e){fail++;console.log('  FAIL '+m+'\n       '+e.message);}};

const tr=(acct,net,i)=>({id:acct+'-'+i,account:acct,module:'futures',date:'2026-11-1'+(i%9),
  netPL:net,symbol:'MES',status:'closed',exitPrice:1});
function seed(acct){
  w.localStorage.setItem('at_v2',JSON.stringify({
    settings:{
      // LIVE-1 is a FUNDED account here. It used to be an eval, which made
      // this file test two rules at once: once sim capital stopped counting,
      // every live trade in the fixture vanished and the screen fell to its
      // empty state. This file is about closed accounts, so the live account
      // has to be one whose money counts.
      evalAccounts:['DEAD-1','','','','','','','',''],
      paAccounts:['LIVE-1','PA-BLOWN','','',''],
      cashAccounts:['CASH-1'],
      apexAccounts:{'LIVE-1':{size:50000,dd:2500,firm:'Apex'},
                    'DEAD-1':{size:50000,dd:2500,firm:'Apex',status:'closed'},
                    'PA-BLOWN':{size:50000,dd:2500,firm:'Apex',status:'blown'}},
      accountGoals:{'LIVE-1':3000,'DEAD-1':3000},personalGoal:10000},
    trades:[tr('LIVE-1',100,1),tr('LIVE-1',150,2),
            tr('DEAD-1',4000,3),tr('DEAD-1',1000,4),
            tr('PA-BLOWN',-80,5)],
    perfFilter:{acct:acct||'all',mod:'all',dir:'all',nature:'all'},
    stockHoldings:{}}));
  w.loadState();
  // state is block-scoped inside the page, so reach it the way the page does.
  if(acct)w.eval('state.perfFilter={acct:'+JSON.stringify(acct)
    +',mod:"all",dir:"all",nature:"all"}');
  w.renderAll(); w.showScreen('perf');
  return d.getElementById('screen-perf');
}
const tile=(el,l)=>{const x=[...el.querySelectorAll('.stat-tile')]
  .filter(t=>t.querySelector('.stat-lbl').textContent.trim()===l)[0];
  return x?x.querySelector('.stat-val').textContent.trim():null;};
const ddItems=()=>{const m=d.getElementById('ddm-pf-acct');
  return m?[...m.children].map(c=>c.textContent.trim()):[];};

console.log('\nPerformance counts live accounts only');
t('the headline excludes closed and blown accounts',()=>{
  const el=seed();
  assert.strictEqual(tile(el,'Net P/L'),'$250.00',
    'DEAD-1 holds $5,000 and PA-BLOWN -$80; neither is current business');
  assert.strictEqual(tile(el,'Trades'),'2');
});
t('By Account lists no closed account',()=>{
  const el=seed();
  const heads=[...el.querySelectorAll('.section-title')].map(s=>s.textContent);
  assert(heads.some(h=>/LIVE-1/.test(h)),'the live account should be listed');
  ['DEAD-1','PA-BLOWN'].forEach(n=>
    assert(!heads.some(h=>new RegExp(n).test(h)),n+' still has a row'));
});

console.log('\nbut one can be pulled up deliberately');
t('the filter offers them, under a Closed heading',()=>{
  seed();
  const items=ddItems();
  assert(items.some(x=>/closed/i.test(x)&&/^—/.test(x)),'no Closed separator');
  assert(items.some(x=>/DEAD-1 \(closed\)/.test(x)),'DEAD-1 not offered');
  assert(items.some(x=>/PA-BLOWN \(closed\)/.test(x)),'PA-BLOWN not offered');
  assert(items.indexOf('LIVE-1')<items.findIndex(x=>/closed/i.test(x)),
    'live accounts come first');
});
t('picking one shows that account and nothing else',()=>{
  const el=seed('DEAD-1');
  assert.strictEqual(tile(el,'Net P/L'),'$5,000.00');
  assert.strictEqual(tile(el,'Trades'),'2');
});
t('the separator is not selectable',()=>{
  seed();
  const m=d.getElementById('ddm-pf-acct');
  const sep=[...m.children].filter(c=>/— closed —/.test(c.textContent))[0];
  assert.ok(sep,'no separator');
  assert.strictEqual(sep.tagName.toLowerCase(),'div','a button would be clickable');
  assert(!/onclick/i.test(sep.outerHTML));
});

console.log('\nnothing else offers a closed account');
t('not the goal rings',()=>{
  seed();
  const cards=[...d.querySelectorAll('#goalsRibbon .goal-card')].map(c=>c.textContent);
  ['DEAD-1','PA-BLOWN'].forEach(n=>
    assert(!cards.some(c=>new RegExp(n).test(c)),n+' still carded'));
});
t('not the withdrawal account list',()=>{
  seed();
  const sel=d.getElementById('wd-acct');
  if(!sel)return;                       // panel not on this screen
  const opts=[...sel.options].map(o=>o.value);
  ['DEAD-1','PA-BLOWN'].forEach(n=>
    assert(opts.indexOf(n)<0,n+' can still be withdrawn from'));
  assert(opts.indexOf('LIVE-1')>=0,'live account missing');
});
t('the blown funded account leaves only the live one in the ring',()=>{
  // PA-BLOWN is blown and DEAD-1 is closed, so neither counts. LIVE-1 is the
  // funded account still running, and its $250 is the real money there is.
  seed();
  const fut=[...d.querySelectorAll('#goalsRibbon .goal-card')]
    .filter(c=>/Futures/.test(c.textContent))[0];
  assert.ok(fut,'no Futures ring');
  assert.match(fut.textContent,/\$250\.00/,
    'LIVE-1 is funded and live; PA-BLOWN\u2019s -$80 must not be in here');
  assert.ok(!/-\$80/.test(fut.textContent),'the blown account reached the ring');
});

console.log(fail?'\n'+fail+' failure(s)':'\nall checks passed');
process.exit(fail?1:0);
