// Selling a position has to stick, and the record has to survive it.
//
// Two separate failures, and the first fix caused the second:
//
//   1. The push only ever sent positions that still exist. A sold one was
//      simply absent, so its cloud row kept deleted:false -- sell, re-import
//      on the desktop, open the phone, and the pull handed it straight back.
//   2. Marking it deleted fixed that and threw away the cost basis, the
//      quantity and the fact it was ever held: precisely what a year-end
//      write-off is built from.
//
// So a sold position is marked closed_on. It leaves every portfolio total and
// stays on the books.
//
//   node tests/closed-positions.test.js

const fs=require('fs'),assert=require('assert'),vm=require('vm'),{JSDOM}=require('jsdom');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
let fail=0;
const t=(m,fn)=>{try{fn();console.log('  ok   '+m);}catch(e){fail++;console.log('  FAIL '+m+'\n       '+e.message);}};

// ── which rows get closed: pure, because the alternative is testing an
//    UPDATE against a live database ──
const src=(html.match(/function atClosedPositionPlan\([\s\S]*?\n\}/)||[])[0];
if(!src){console.error('atClosedPositionPlan not found');process.exit(1);}
const box={};vm.createContext(box);vm.runInContext(src,box);
const plan=r=>JSON.parse(JSON.stringify(box.atClosedPositionPlan(r)));
const row=(a,s)=>({account_name:a,symbol:s});

console.log('\nwhat a push implies was sold');
t('an account keeps exactly the symbols it sent',()=>{
  assert.deepStrictEqual(plan([row('C1','AAA'),row('C1','BBB')]),
    [{name:'C1',held:['AAA','BBB']}]);
});
t('each account is planned separately, never one broad sweep',()=>{
  assert.deepStrictEqual(plan([row('C1','AAA'),row('C2','ZZZ')]).map(x=>x.name),['C1','C2']);
});
t('case differences are not read as a sale',()=>{
  assert.deepStrictEqual(plan([row('C1','aaa')])[0].held,['AAA']);
});

console.log('\nguards, because this writes rows the push did not send');
t('an import that parsed nothing closes nothing',()=>{
  assert.deepStrictEqual(plan([]),[],'a failed parse is not "everything was sold"');
  assert.deepStrictEqual(plan(null),[]);
});
t('a row with no symbol cannot close out its whole account',()=>{
  assert.deepStrictEqual(plan([{account_name:'C1'}]),[],
    'C1 with an empty held-list would mark every position in it sold');
});
t('a junk row does not stop a good one',()=>{
  assert.deepStrictEqual(plan([{symbol:'AAA'},row('C1','BBB')]),[{name:'C1',held:['BBB']}]);
});

console.log('\nnothing is deleted');
t('the writer sets closed_on and never deleted',()=>{
  const fn=(html.match(/async function atMarkSoldHoldings\([\s\S]*?\n\}/)||[])[0];
  assert.ok(fn,'atMarkSoldHoldings not found');
  assert.match(fn,/closed_on:\s*day/);
  assert(!/deleted:\s*true/.test(fn),'a sold position is the tax record; it is not deleted');
  assert.match(fn,/\.is\('closed_on',null\)/,'an already-closed row keeps its original date');
});

// ── the split, end to end ──
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/'});
const w=dom.window; w.addEventListener('error',()=>{});
const d=w.document;
const pos=(sym,o)=>Object.assign({symbol:sym,qty:10,price:100,value:1000,totalCost:800,
  totalGain:200,totalGainPct:25,daysGain:1,changePct:.5},o||{});
function seed(){
  w.localStorage.setItem('at_v2',JSON.stringify({
    settings:{cashAccounts:['C1']},trades:[],
    stockHoldings:{C1:{acctName:'C1',accountType:'cash',cash:0,ts:'2026-11-06T23:58:00Z',
      positions:[pos('HELD')],summary:{netValue:1000}}},
    stockClosed:{C1:[Object.assign(pos('SOLD',{totalCost:1500,value:900}),{closedOn:'2026-11-28'})]}}));
  w.loadState(); w.renderAll();
  return d.getElementById('stockPortfolioPanel').innerHTML;
}

console.log('\na sold position is out of the totals and still on the books');
t('it is not in the live holdings',()=>{
  seed();
  const live=w.eval('(state.stockHoldings.C1.positions||[]).map(p=>p.symbol).join(",")');
  assert.strictEqual(live,'HELD','SOLD must not inflate what is held now');
});
t('but it is listed, with its cost basis',()=>{
  const h=seed();
  assert.match(h,/Closed positions/);
  assert.match(h,/SOLD/);
  assert.match(h,/\$1,500\.00/,'cost basis is the write-off figure');
  assert.match(h,/2026-11-28/,'when it went');
});
t('the list says what it cannot tell you',()=>{
  const h=seed();
  assert.match(h,/Gains &amp; Losses/,
    'a snapshot never records a sale price, so it must not imply a realised figure');
});
t('no section at all when nothing has been sold',()=>{
  w.localStorage.setItem('at_v2',JSON.stringify({
    settings:{cashAccounts:['C1']},trades:[],
    stockHoldings:{C1:{acctName:'C1',accountType:'cash',cash:0,ts:'x',
      positions:[pos('HELD')],summary:{netValue:1000}}}}));
  w.loadState(); w.renderAll();
  assert(!/Closed positions/.test(d.getElementById('stockPortfolioPanel').innerHTML));
});

console.log('\nthe importer that records a sale is where the sales are');
t('Gains & Losses sits on the Portfolio tab',()=>{
  seed();
  const b=d.getElementById('cfg-gl-block');
  assert.ok(b,'importer never mounted');
  assert.ok(b.closest('#stockPortfolioPanel'),
    'it used to mount above the SPY orders journal -- three levels into a tab '
    +'nobody opens to do stock work, so importing stock sales had no visible home');
  assert.match(b.textContent,/GAINS & LOSSES/i);
});
t('it survives the portfolio re-rendering over it',()=>{
  seed();
  w.renderAll();
  const b=d.getElementById('cfg-gl-block');
  assert.ok(b&&b.closest('#stockPortfolioPanel'),'lost on the next render');
});
t('it offers the real accounts, not just "a different account"',()=>{
  seed();
  const sel=d.getElementById('cfg-gl-acct');
  assert.ok(sel,'no account picker');
  const vals=[...sel.options].map(o=>o.value);
  assert.ok(vals.length>1,'only the fallback option: '+vals.join(','));
  assert.ok(vals.indexOf('C1')>=0,'the held account is missing');
});

console.log(fail?'\n'+fail+' failure(s)':'\nall checks passed');
process.exit(fail?1:0);
