// Simulated capital is not money.
//
// An eval or prop account that has not been funded, and anything paper, pays
// out nothing and costs nothing: a run there is not income and a drawdown
// there is not a loss. Mixed into a total it moves the figure the business is
// judged by, and moves it precisely when the judgement matters.
//
// It used to be in every default total on the Performance screen and under
// the goal rings, removable only by a CASH chip that nothing explained. A
// funded prop account is a different thing — it pays out, so it is real.
//
// All account names and figures invented.
const fs=require('fs'),path=require('path'),assert=require('assert');
const {JSDOM,VirtualConsole}=require('jsdom');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,
  url:'https://localhost/',virtualConsole:new VirtualConsole()});
const w=dom.window;
w.HTMLElement.prototype.scrollIntoView=function(){};
w.alert=()=>{};

let fails=0;
const t=(name,fn)=>{ try{ fn(); console.log('  ok   '+name); }
  catch(e){ fails++; console.log('  FAIL '+name+'\n       '+(e.message||e)); } };
const ev=s=>w.eval(s);
const J=s=>JSON.parse(w.eval('JSON.stringify('+s+')'));

const setup=()=>{
  ev("state.settings.evalAccounts=['EVAL-SIM']");
  ev("state.settings.paAccounts=['PA-FUNDED']");
  ev("state.settings.cashAccounts=['CASH-1']");
  ev("state.settings.paperAccounts=['PAPER-1']");
  ev('state.trades='+JSON.stringify([
    {id:'r1',module:'futures',account:'PA-FUNDED',date:'2026-12-01',netPL:100,
     entryTime:'10:00:00',qty:1,direction:'LONG'},
    {id:'r2',module:'stock',account:'CASH-1',date:'2026-12-02',netPL:50,
     qty:10,direction:'LONG'},
    {id:'s1',module:'futures',account:'EVAL-SIM',date:'2026-12-03',netPL:9999,
     entryTime:'10:00:00',qty:1,direction:'LONG'},
    {id:'s2',module:'stock',account:'PAPER-1',date:'2026-12-04',netPL:-500,
     qty:5,direction:'LONG'}]));
};

console.log('— which accounts are sim');

t('an unfunded eval account is sim',()=>{
  setup(); assert.strictEqual(ev("atIsSimAccount('EVAL-SIM')"),true);
});

t('a paper account is sim',()=>{
  assert.strictEqual(ev("atIsSimAccount('PAPER-1')"),true);
  assert.strictEqual(ev("atIsSimAccount('Paper Trade')"),true);
});

t('a FUNDED prop account is real \u2014 it pays out',()=>{
  // The distinction the whole rule turns on.
  assert.strictEqual(ev("atIsSimAccount('PA-FUNDED')"),false);
});

t('a cash brokerage account is real',()=>{
  assert.strictEqual(ev("atIsSimAccount('CASH-1')"),false);
});

t('the match ignores case and surrounding space',()=>{
  assert.strictEqual(ev("atIsSimAccount('  eval-sim ')"),true);
});

t('an unknown account is not assumed to be sim',()=>{
  assert.strictEqual(ev("atIsSimAccount('SOMETHING-ELSE')"),false);
});

t('nothing at all does not throw',()=>{
  assert.strictEqual(ev('atIsSimAccount(null)'),false);
  assert.strictEqual(ev("atIsSimAccount('')"),false);
});

console.log('\u2014 the Performance screen by default');

const perf=()=>{
  ev("document.getElementById('perfContent')||(function(){var d=document.createElement('div');d.id='perfContent';document.body.appendChild(d);})()");
  ev('renderPerf()');
  return ev("document.getElementById('perfContent').innerHTML");
};

t('sim money is out of the default view',()=>{
  // Two real trades (100 + 50); the sim 9,999 and paper -500 are not money.
  setup();
  ev("state.perfFilter={acct:'all',mod:'all',dir:'all',nature:'all'}");
  const h=perf();
  assert.match(h,/2 closed trades/);
  assert.ok(!/9,999/.test(h),'the sim win reached the screen');
  assert.ok(/\$150\.00|150\.00/.test(h),
    'the real total is not 150 \u2014 something else is being counted');
});

t('what was left out is stated, with the amount',()=>{
  // Dropping money without a word is what makes a total untrustworthy.
  setup();
  ev("state.perfFilter={acct:'all',mod:'all',dir:'all',nature:'all'}");
  const h=perf();
  assert.match(h,/Sim capital is not counted here/);
  assert.match(h,/EVAL-SIM/);
  assert.match(h,/PAPER-1/);
});

t('picking a sim account deliberately shows it',()=>{
  setup();
  ev("state.perfFilter={acct:'EVAL-SIM',mod:'all',dir:'all',nature:'all'}");
  const h=perf();
  assert.match(h,/9,999/);
  assert.ok(!/Sim capital is not counted here/.test(h),
    'still claiming sim is excluded while showing it');
});

t('picking the sim capital type shows it',()=>{
  setup();
  ev("state.perfFilter={acct:'all',mod:'all',dir:'all',nature:'eval'}");
  assert.match(perf(),/9,999/);
});

t('a funded prop account is counted without being asked for',()=>{
  setup();
  ev("state.perfFilter={acct:'all',mod:'all',dir:'all',nature:'all'}");
  const h=perf();
  assert.ok(/150|100/.test(h),'the funded account is missing from the totals');
});

t('sim accounts are marked in the account picker',()=>{
  setup();
  ev("state.perfFilter={acct:'all',mod:'all',dir:'all',nature:'all'}");
  const h=perf();
  assert.match(h,/EVAL-SIM \u2014 sim/);
  assert.ok(!/PA-FUNDED \u2014 sim/.test(h),'a funded account was marked sim');
});

t('"All Accounts" says what it means',()=>{
  setup();
  ev("state.perfFilter={acct:'all',mod:'all',dir:'all',nature:'all'}");
  assert.match(perf(),/All Accounts \u2014 real money/);
});

console.log('\u2014 the goal rings answer the same question the same way');

t('the stat row under the rings drops sim without needing the CASH chip',()=>{
  const src=String(ev('renderGoals'));
  assert.match(src,/atTradeIsSim/);
  assert.ok(src.indexOf('atTradeIsSim')<src.indexOf('const statBase'),
    'sim is filtered after the base is taken, not before');
});

console.log('\u2014 the module tiles agree with the total above them');

t('the by-module breakdown honours the same rules as the overall total',()=>{
  // These read the raw base, so they ignored closed accounts, sim capital and
  // the chosen period, and could disagree with the figure directly above.
  const src=String(ev('renderPerf'));
  const m=src.match(/const futC=([a-zA-Z]+)\.filter/);
  assert.ok(m,'the futures module tile was not found');
  assert.strictEqual(m[1],'filtered',
    'the module tiles are taken from '+m[1]+', not the filtered set');
});

t('a sim trade does not reach the module tiles',()=>{
  setup();
  ev("state.perfFilter={acct:'all',mod:'all',dir:'all',nature:'all'}");
  const h=perf();
  assert.ok(!/9,999/.test(h),'the sim win reached a module tile');
});

console.log(fails?('\n'+fails+' failure(s)'):'\nsim-capital-excluded: all green');
process.exit(fails?1:0);
