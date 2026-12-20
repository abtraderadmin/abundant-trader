// Which futures importer reads which file.
//
// Two exist. One reads a fills export (order_date / qty_done) and pairs the
// fills itself. The other reads the paired open/close export (mov_type /
// created_on), where the broker states direction, profit already net of
// commission, and the session. The second parser was only reachable from its
// own button, so every file of that kind dropped on the main importer was
// refused for "missing required columns" — and a whole month of sessions
// looked like sessions that were never traded.
//
// All account ids, prices and figures below are invented.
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

const HD='name,order_id,symbol,mov_time,mov_type,exec_qty,price_done,points,profit,created_on';
// One LONG: mov_type 1 opens, 2 closes, sharing a created_on. Evening fills,
// which belong to the NEXT session day.
const PAIRED=HD+'\n'
 +'EVAL-9,AAA1,CM.ESH7,Thu Dec 17 2026 18:16:43 GMT-0600 (Central Standard Time),2,-1,7235.50,4.5,218.80,2026-12-18T00:16:02.000Z\n'
 +'EVAL-9,AAA2,CM.ESH7,Thu Dec 17 2026 18:16:03 GMT-0600 (Central Standard Time),1,1,7231.00,,,2026-12-18T00:16:02.000Z\n';
const FILLS='order_date,qty_done,price_done,symbol,last_time\n'
 +'2026-12-14,1,7060.00,ESZ6,2026-12-14T16:45:00.000Z\n'
 +'2026-12-14,-1,7065.00,ESZ6,2026-12-14T16:46:00.000Z\n';

console.log('— telling the two exports apart');

t('the paired open/close export is recognised',()=>{
  assert.strictEqual(w.paOrdLooks(PAIRED),true);
});

t('the fills export is not mistaken for it',()=>{
  assert.strictEqual(w.paOrdLooks(FILLS),false);
});

t('a header alone, with no rows, still identifies the format',()=>{
  // Routing must not depend on the file having content.
  assert.strictEqual(w.paOrdLooks(HD+'\n'),true);
});

console.log('\u2014 reading the paired export');

t('an open and close sharing a created_on become one trade',()=>{
  const p=w.paOrdParse(PAIRED);
  assert.strictEqual(p.trades.length,1);
  assert.strictEqual(p.trades[0].direction,'LONG');
});

t('profit is taken from the file, not recomputed',()=>{
  const p=w.paOrdParse(PAIRED);
  assert.strictEqual(p.trades[0].netPL,218.80);
});

t('the commission is derived, not assumed from the configured rate',()=>{
  // points x multiplier gives gross; the gap to the file's profit is the fee.
  const p=w.paOrdParse(PAIRED);
  assert.strictEqual(p.trades[0].grossPL,225);      // 4.5 x 50
  assert.strictEqual(p.trades[0].feesActual,6.20);  // 225 - 218.80
});

t('an evening fill is counted in the next session, not its calendar day',()=>{
  // The broker calls this the 18th; the clock on the fill says the 17th.
  const p=w.paOrdParse(PAIRED);
  const tr=p.trades[0];
  assert.strictEqual(tr.date,'2026-12-17');
  assert.strictEqual(w.atTradeDay({module:'futures',date:tr.date,
    entryTime:tr.entryTime}),'2026-12-18');
});

t('an unpaired group is reported rather than dropped',()=>{
  const half=HD+'\n'
   +'EVAL-9,BBB1,CM.ESH7,Thu Dec 17 2026 18:16:03 GMT-0600 (Central Standard Time),1,1,7231.00,,,2026-12-18T00:16:02.000Z\n';
  const p=w.paOrdParse(half);
  assert.strictEqual(p.trades.length,0);
  assert.ok(p.warn.length>0,'an unpaired group said nothing');
});

console.log('\u2014 what the main importer does with each');

t('the routing branch exists in the main importer, not just in the other panel',()=>{
  const src=String(w.parseOrdersCSV);
  assert.match(src,/paOrdLooks/);
  assert.match(src,/_paOrdPending/);
});

t('a file neither importer knows names the columns it actually found',()=>{
  // The old message guessed at a brand and named only one of the two formats.
  const src=String(w.parseOrdersCSV);
  assert.match(src,/mov_type, price_done and created_on/);
  assert.ok(!/Is this an APEX order export/.test(src),
    'still guessing at the export it is not');
});

console.log(fails?('\n'+fails+' failure(s)'):'\nfutures-import-routing: all green');
process.exit(fails?1:0);
