// Commissions and deferred losses in the Gains & Losses export.
//
// The summary block above the details carries two figures the detail rows
// cannot yield: what the broker charged over the range, and the loss it
// deferred under the wash-sale rule. Both were read past. Realized P/L was
// still right — which is why every total reconciled — but a deferred loss is
// a real tax position that moves into the replacement lot's cost basis, and
// commissions are a real cost. Neither existed anywhere in the app.
//
// A wash sale is the case that hides: the position shows Gain .00 with the
// loss moved to its own column, so it reads as a flat trade.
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

const FILE=[
'Account Summary',
'Account,Net Account Value,Total Gain $',
'"Test -0001",1000.00,10.00',
'',
'SEARCH CRITERIA',
'Account,Start Date,End  Date,Symbol,Security Type,Covered,Term',
'"Test -0001",12/01/2026,12/20/2026,All,Stocks  Options,All,All,',
'',
'TAXABLE G&L SUMMARY',
'Total Gain Realized,Short-Term Gain Realized,Long-Term Gain Realized,Deferred Loss,Total Commissions & Fees',
'100.00,100.00,.00,-50.00,12.34,',
'TAXABLE G&L DETAILS',
"Symbol,Quantity,Date,Cost/Share $,Total Cost $,Date,Price/Share $,Proceeds $,Gain $,Deferred Loss $,Term,Lot Selection",
// a wash sale: zero gain, loss deferred, same-day, not an index underlying
"ZZZZ Dec 04 '26 $50 Call,3,--,--,300.00,--,--,250.00,.00,-50.00,Short,--",
'    Sell To Close,3,12/02/2026,1.00,300.00,12/02/2026,.83,250.00,.00,-50.00,Short,FIFO,',
// an ordinary same-session SPY day trade
"SPY Dec 07 '26 $700 Call,2,--,--,200.00,--,--,300.00,100.00,--,Short,--",
'    Sell To Close,2,12/07/2026,1.00,200.00,12/07/2026,1.50,300.00,100.00,.00,Short,FIFO,',
'Total,,,,500.00,,,550.00,100.00,-50.00,',
'Generated at Dec 20 2026 02:30 PM ET'
].join('\n');

console.log('— reading the summary block');

t('commissions and the deferred loss are read from the summary',()=>{
  const sm=J('spyGLSummary('+JSON.stringify(FILE)+')');
  assert.strictEqual(sm.fees,12.34);
  assert.strictEqual(sm.deferred,-50);
  assert.strictEqual(sm.realized,100);
});

t('the range the figures cover is read too',()=>{
  // Without it, two exports of different periods overwrite each other.
  const sm=J('spyGLSummary('+JSON.stringify(FILE)+')');
  assert.strictEqual(sm.from,'2026-12-01');
  assert.strictEqual(sm.to,'2026-12-20');
  assert.match(sm.generatedAt,/Dec 20 2026/);
});

t('a file with no summary block returns nothing, rather than guessing',()=>{
  assert.strictEqual(ev("spyGLSummary('Symbol,Quantity\\nAAA,1')"),null);
});

console.log('\u2014 the wash sale that reads as a flat trade');

t('a position with zero gain still carries its deferred loss',()=>{
  const r=J('spyParseGL('+JSON.stringify(FILE)+')');
  const z=r.others.filter(o=>o.symbol==='ZZZZ')[0];
  assert.ok(z,'the wash-sale position was dropped');
  assert.strictEqual(z.netPL,0);
  assert.strictEqual(z.deferred,-50);
});

t('the deferred loss is not added into realized P/L',()=>{
  // The broker excludes it; adding it would understate the account by 50.
  const r=J('spyParseGL('+JSON.stringify(FILE)+')');
  let net=0; r.days.forEach(d=>net+=d.netPL); r.others.forEach(o=>net+=o.netPL);
  assert.strictEqual(Number(net.toFixed(2)),100);
  assert.strictEqual(r.summary.realized,100);
});

t('the deferred on the rows sums to what the summary states',()=>{
  const r=J('spyParseGL('+JSON.stringify(FILE)+')');
  let d=0; r.days.forEach(x=>d+=(x.deferred||0)); r.others.forEach(x=>d+=(x.deferred||0));
  assert.strictEqual(Number(d.toFixed(2)),r.summary.deferred);
});

t('a session with no wash sale reports zero, not undefined',()=>{
  const r=J('spyParseGL('+JSON.stringify(FILE)+')');
  const day=r.days.filter(d=>d.date==='2026-12-07')[0];
  assert.strictEqual(day.deferred,0);
});

console.log('\u2014 keeping it');

t('the summary is stored per account and per range',()=>{
  ev('state.settings.glSummary=undefined');
  ev("spyGLSaveSummary('ACCT-1',{from:'2026-12-01',to:'2026-12-20',"
    +'realized:100,deferred:-50,fees:12.34})');
  const g=J('state.settings.glSummary');
  assert.strictEqual(g['ACCT-1']['2026-12-01|2026-12-20'].fees,12.34);
  assert.strictEqual(g['ACCT-1']['2026-12-01|2026-12-20'].deferred,-50);
});

t('a different range is kept alongside, not over, the first',()=>{
  ev("spyGLSaveSummary('ACCT-1',{from:'2026-11-01',to:'2026-11-30',"
    +'realized:5,deferred:0,fees:9.99})');
  const g=J("state.settings.glSummary['ACCT-1']");
  assert.strictEqual(Object.keys(g).length,2);
  assert.strictEqual(g['2026-12-01|2026-12-20'].fees,12.34);
});

t('a summary with neither figure is not stored at all',()=>{
  ev('state.settings.glSummary={}');
  const k=ev("spyGLSaveSummary('ACCT-2',{from:'a',to:'b',realized:1})");
  assert.strictEqual(k,null);
  assert.strictEqual(Object.keys(J('state.settings.glSummary')).length,0);
});

t('a rename carries the summary, like every other account-keyed map',()=>{
  // An orphaned map loses that account's commissions and deferred losses.
  const names=J('atNameKeyedMaps().map(function(p){return p[0];})');
  assert.ok(names.indexOf('glSummary')>=0,'glSummary is not in the rename map');
});

t('the deferred loss reaches the trade record, not just the parse',()=>{
  assert.match(String(ev('spyGLApplyFresh')),/deferredLoss/);
  assert.match(String(ev('spyGLApplyOthers')),/deferredLoss/);
});

t('every commit path saves the summary',()=>{
  ['spyGLApplyAll','spyGLConfirm','spyGLConfirmOthers'].forEach(n=>
    assert.match(String(ev(n)),/spyGLSaveSummary/,n+' does not save it'));
});

console.log(fails?('\n'+fails+' failure(s)'):'\ngl-fees-deferred: all green');
process.exit(fails?1:0);
