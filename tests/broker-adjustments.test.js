// Sessions repaired from the broker's own figures.
//
// When an orders export never carried a session, the app has a hole and the
// journal cannot tell a hole from a day that was not traded. The session can
// be filled in from the figure the broker's dashboard states — real money,
// but one row standing in for several trades, with no entry, exit, direction
// or fill detail.
//
// Two things follow. It must not be measured as a trade: a single row booked
// as one win would put a fabricated win rate on the screen. And the moment
// the real trades for that session do arrive, it becomes a second copy of the
// same money and has to go.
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

const real=(o)=>Object.assign({module:'futures',account:'EVAL-1',date:'2026-12-14',
  entryTime:'10:45:32',symbol:'ES',instrument:'ES',direction:'SHORT',qty:2,
  entry:7064.75,exitPrice:7062.25,grossPL:250,feesActual:6.20,netPL:243.80},o||{});
const adj=(o)=>Object.assign({module:'futures',account:'EVAL-1',date:'2026-12-10',
  entryTime:'12:00:00',symbol:null,direction:null,qty:null,entry:null,exitPrice:null,
  grossPL:250.87,feesActual:0,netPL:250.87,status:'adjustment',
  brokerAdjustment:true},o||{});

console.log('— telling an adjustment from a trade');

t('a row flagged brokerAdjustment is recognised',()=>{
  assert.strictEqual(ev('atIsBrokerAdj('+JSON.stringify(adj())+')'),true);
});

t('a row with status adjustment is recognised without the flag',()=>{
  // The database writes status; the flag travels in the data blob. Either
  // alone has to be enough, or a round-trip through the cloud loses it.
  const o=adj(); delete o.brokerAdjustment;
  assert.strictEqual(ev('atIsBrokerAdj('+JSON.stringify(o)+')'),true);
});

t('an ordinary imported trade is not',()=>{
  assert.strictEqual(ev('atIsBrokerAdj('+JSON.stringify(real())+')'),false);
});

t('nothing at all does not throw',()=>{
  assert.strictEqual(ev('atIsBrokerAdj(null)'),false);
});

console.log('\u2014 retiring one when the real trades arrive');

t('an adjustment is removed once its session imports for real',()=>{
  ev('state.trades='+JSON.stringify([adj(),real()]));
  const gone=J("atRetireAdjustments('EVAL-1',"
    +JSON.stringify([{date:'2026-12-10',entryTime:'11:00:00'}])+")");
  assert.deepStrictEqual(Array.from(gone),['2026-12-10']);
  assert.strictEqual(J('state.trades').length,1);
  assert.strictEqual(J('state.trades')[0].netPL,243.80);
});

t('an adjustment for another session is left alone',()=>{
  ev('state.trades='+JSON.stringify([adj()]));
  const gone=J("atRetireAdjustments('EVAL-1',"
    +JSON.stringify([{date:'2026-12-11',entryTime:'11:00:00'}])+")");
  assert.strictEqual(gone.length,0);
  assert.strictEqual(J('state.trades').length,1);
});

t('an adjustment on another account is left alone',()=>{
  ev('state.trades='+JSON.stringify([adj({account:'EVAL-2'})]));
  const gone=J("atRetireAdjustments('EVAL-1',"
    +JSON.stringify([{date:'2026-12-10',entryTime:'11:00:00'}])+")");
  assert.strictEqual(gone.length,0);
  assert.strictEqual(J('state.trades').length,1);
});

t('a real trade is never removed by this, whatever its date',()=>{
  ev('state.trades='+JSON.stringify([real({date:'2026-12-10'})]));
  J("atRetireAdjustments('EVAL-1',"
    +JSON.stringify([{date:'2026-12-10',entryTime:'11:00:00'}])+")");
  assert.strictEqual(J('state.trades').length,1);
});

t('an evening import retires the adjustment on the session it belongs to',()=>{
  // Incoming fills at 18:09 on the 17th are the 18th's session.
  ev('state.trades='+JSON.stringify([adj({date:'2026-12-18'})]));
  const gone=J("atRetireAdjustments('EVAL-1',"
    +JSON.stringify([{date:'2026-12-17',entryTime:'18:09:17'}])+")");
  assert.deepStrictEqual(Array.from(gone),['2026-12-18']);
});

console.log('\u2014 keeping it out of the measurements');

t('the import path retires adjustments, not just the helper',()=>{
  assert.match(String(ev('paOrdConfirm')),/atRetireAdjustments/);
});

t('per-trade statistics exclude adjustments',()=>{
  // One real loss and one adjustment that happens to be positive. Counting
  // the adjustment would report a 50% win rate on a single losing trade.
  const src=String(ev('renderPerf'));
  assert.match(src,/rated\.filter\(t=>t\.netPL>0\)/);
  assert.match(src,/rated\.length\?wins\.length\/rated\.length/);
});

t('net P/L still includes adjustments — the money is real',()=>{
  const src=String(ev('renderPerf'));
  assert.match(src,/totalNet=trades\.reduce/);
});

t('rules compliance counts only rows that could have followed a rule',()=>{
  const src=String(ev('renderPerf'));
  assert.match(src,/rulesBlank=rated\.length-rulesAnswered/);
});

console.log(fails?('\n'+fails+' failure(s)'):'\nbroker-adjustments: all green');
process.exit(fails?1:0);
