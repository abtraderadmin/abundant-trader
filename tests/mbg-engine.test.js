// The MBG engine: Robyn's levels, as arithmetic.
//
// The SPY offsets are not a model — they are constants measured from 108
// posted calls (doc 27 §A1): Checkpoint 1 at ±0.40, TP1 at ±0.70, stop at
// ∓0.40, strike at the nearest whole dollar. The point of these tests is that
// they stay constants: the moment one of them becomes a function of price or
// volatility, the engine stops matching the method it claims to follow.
//
// Swings are a different method. Entry and target are chart zones the trader
// reads; the engine must never invent them.
//
// All prices invented except the three strike cases named in the lessons.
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
const J=s=>JSON.parse(w.eval('JSON.stringify('+s+')'));
const plan=(p,d)=>J('mbgSpyPlan('+p+',"'+d+'")');

console.log('— SPY levels');

t('a call puts Checkpoint 1 at +0.40 and TP1 at +0.70',()=>{
  const r=plan(710.46,'CALL');
  assert.strictEqual(r.checkpoint1,710.86);
  assert.strictEqual(r.tp1,711.16);
});

t('a put puts them below, by the same distances',()=>{
  const r=plan(698.87,'PUT');
  assert.strictEqual(r.checkpoint1,698.47);
  assert.strictEqual(r.tp1,698.17);
});

t('the stop sits 0.40 the other side of entry',()=>{
  assert.strictEqual(plan(738.57,'CALL').stop,738.17);
  assert.strictEqual(plan(729.96,'PUT').stop,730.36);
});

t('the offsets are flat across the price range they were measured over',()=>{
  // Same $0.40 at 689 and at 773 — the thing that must never become a
  // function of price.
  const lo=plan(689.00,'PUT'), hi=plan(773.00,'PUT');
  assert.strictEqual(Math.round((lo.entry-lo.checkpoint1)*100)/100,0.40);
  assert.strictEqual(Math.round((hi.entry-hi.checkpoint1)*100)/100,0.40);
});

t('the stop ladder has three stages, ending at Checkpoint 1',()=>{
  const r=plan(710.46,'CALL');
  assert.strictEqual(r.stopLadder.length,3);
  assert.strictEqual(r.stopLadder[0].stop,710.06);   // initial, -0.40
  assert.strictEqual(r.stopLadder[1].stop,710.46);   // breakeven
  assert.strictEqual(r.stopLadder[2].stop,710.86);   // Checkpoint 1
});

t('TP2 is left empty, because it is always a named chart level',()=>{
  // 108 of 108 — never an offset. Computing one would be an invention.
  const r=plan(710.46,'CALL');
  assert.strictEqual(r.tp2,null);
  assert.ok(r.tp2Options.indexOf('the 200 SMA')>=0);
});

t('the strike is the nearest whole dollar, and the type follows direction',()=>{
  assert.strictEqual(plan(698.87,'PUT').strike,699);
  assert.strictEqual(plan(710.46,'CALL').strike,710);
  assert.strictEqual(plan(738.57,'CALL').strike,739);
  assert.strictEqual(plan(729.96,'PUT').strike,730);
  assert.strictEqual(plan(710.46,'CALL').optType,'C');
  assert.strictEqual(plan(698.87,'PUT').optType,'P');
});

t('LONG and SHORT are accepted as well as CALL and PUT',()=>{
  assert.strictEqual(plan(700,'LONG').direction,'CALL');
  assert.strictEqual(plan(700,'SHORT').direction,'PUT');
});

t('a missing or nonsense input returns nothing rather than a half plan',()=>{
  assert.strictEqual(w.eval('mbgSpyPlan(0,"CALL")'),null);
  assert.strictEqual(w.eval('mbgSpyPlan(700,"")'),null);
  assert.strictEqual(w.eval('mbgSpyPlan(null,null)'),null);
});

console.log('\u2014 the contract gate');

t('a sweet-spot price is called out as one',()=>{
  assert.match(J('mbgContractCheck(0.45,0.43)').notes.join(' '),/sweet spot/);
});

t('over a dollar is flagged, and ~$2 is flagged harder',()=>{
  assert.strictEqual(J('mbgContractCheck(1.40,1.35)').verdict,'over-the-line');
  assert.strictEqual(J('mbgContractCheck(2.10,2.05)').verdict,'pricey');
});

t('a zero bid is a skip, whatever the ask looks like',()=>{
  const r=J('mbgContractCheck(0.45,0)');
  assert.strictEqual(r.verdict,'no-bid');
  assert.match(r.notes.join(' '),/Skip it/);
});

t('a spread wider than 10% of mid is flagged with its number',()=>{
  const r=J('mbgContractCheck(0.60,0.40)');   // mid 0.50, spread 40%
  assert.strictEqual(r.verdict,'wide-spread');
  assert.strictEqual(r.spreadPct,40);
});

t('a tight spread passes clean',()=>{
  assert.strictEqual(J('mbgContractCheck(0.52,0.50)').verdict,'ok');
});

console.log('\u2014 sizing and the one-third scale');

t('contracts are what the position buys at the ask, rounded down',()=>{
  const r=J('mbgSize(1500,0.45)');     // $45 each
  assert.strictEqual(r.contracts,33);
  assert.strictEqual(r.spend,1485);
});

t('a third comes off at Checkpoint 1, the rest ride',()=>{
  const r=J('mbgSize(1500,0.45)');
  assert.strictEqual(r.atCheckpoint1,11);
  assert.strictEqual(r.runners,22);
});

t('a position too small for one contract says so instead of returning zero quietly',()=>{
  const r=J('mbgSize(100,2.50)');
  assert.strictEqual(r.contracts,0);
  assert.match(r.note,/more than the position allows/);
});

console.log('\u2014 grading, as the record actually assigns it');

t('a reversal in clean conditions is a B, never an A',()=>{
  // 16 B grades in the record, every one a reversal; no reversal was ever A.
  assert.strictEqual(w.eval('mbgGrade("Reversal",true)'),'B');
});

t('any other setup in clean conditions is an A',()=>{
  assert.strictEqual(w.eval('mbgGrade("Consolidation break",true)'),'A');
  assert.strictEqual(w.eval('mbgGrade("Momentum",true)'),'A');
});

t('chop downgrades anything to C',()=>{
  assert.strictEqual(w.eval('mbgGrade("Consolidation break",false)'),'C');
  assert.strictEqual(w.eval('mbgGrade("Reversal",false)'),'C');
});

console.log('\u2014 the regime caveat');

t('a trade with the trend raises nothing',()=>{
  assert.strictEqual(w.eval('mbgRegimeFlag("PUT","BEARISH")'),null);
  assert.strictEqual(w.eval('mbgRegimeFlag("CALL","BULLISH")'),null);
});

t('a call in a falling market is flagged, and says why',()=>{
  const m=String(w.eval('mbgRegimeFlag("CALL","BEARISH")'));
  assert.match(m,/call in a falling market/);
  assert.match(m,/92%/);
});

t('an unknown trend flags nothing rather than guessing',()=>{
  assert.strictEqual(w.eval('mbgRegimeFlag("CALL","")'),null);
});

console.log('\u2014 swings');

const candles=(ranges)=>JSON.stringify(ranges.map(r=>({high:100+r,low:100})));

t('move per day is the mean daily range',()=>{
  const r=J('mbgMovePerDay('+candles([23,20,25,17,17,25,15])+')');
  assert.strictEqual(r.movePerDay,20.29);
  assert.strictEqual(r.skipped,0);
});

t('an overextended candle is skipped and counted',()=>{
  // One candle far bigger than the rest must not drag the average.
  const r=J('mbgMovePerDay('+candles([20,20,20,20,90])+')');
  assert.strictEqual(r.skipped,1);
  assert.strictEqual(r.movePerDay,20);
});

t('no usable candles returns nothing rather than zero',()=>{
  assert.strictEqual(w.eval('mbgMovePerDay([])'),null);
});

t('the strike is half the move \u2014 the three cases from the lessons',()=>{
  assert.strictEqual(J('mbgSwingPlan(270,300,[])').strike,285);   // EXPE
  assert.strictEqual(J('mbgSwingPlan(70,60,[])').strike,65);      // URBN, a put
  assert.strictEqual(J('mbgSwingPlan(600,650,[])').strike,625);   // LMT
});

t('a target below entry is read as a put',()=>{
  assert.strictEqual(J('mbgSwingPlan(70,60,[])').direction,'PUT');
  assert.strictEqual(J('mbgSwingPlan(270,300,[])').direction,'CALL');
});

t('days to target is the distance over the daily move',()=>{
  const r=J('mbgSwingPlan(261,300,'+candles([23,20,25,17,17,25,15])+')');
  assert.strictEqual(r.movePerDay,20.29);
  assert.strictEqual(r.daysToTarget,2);        // 39 / 20.29
});

t('expiry is never under two weeks',()=>{
  const r=J('mbgSwingPlan(100,101,'+candles([5,5,5,5,5])+')');
  assert.ok(r.expiryWeeks>=2,'got '+r.expiryWeeks);
});

t('a slower move buys more time, with the extra week added',()=>{
  // 40 points at 2 a day = 20 days = 4 weeks, plus the stated extra week.
  const r=J('mbgSwingPlan(100,140,'+candles([2,2,2,2,2])+')');
  assert.strictEqual(r.daysToTarget,20);
  assert.ok(r.expiryWeeks>=5,'got '+r.expiryWeeks);
});

t('the stop rule is a close, not a touch',()=>{
  assert.match(J('mbgSwingPlan(270,300,[])').stopRule,/close beyond/);
  assert.ok(!/touch the/.test(J('mbgSwingPlan(270,300,[])').stopRule));
});

t('entry and target are required \u2014 nothing is invented',()=>{
  assert.strictEqual(w.eval('mbgSwingPlan(270,270,[])'),null);
  assert.strictEqual(w.eval('mbgSwingPlan(null,300,[])'),null);
  assert.strictEqual(w.eval('mbgSwingPlan(270,null,[])'),null);
});

console.log('\u2014 the ARCHER panel, without breaking what is there');

const archerBoxes=()=>{
  const d=w.document;
  ['archer-entry','archer-stop','archer-clear'].forEach(id=>{
    if(!d.getElementById(id)){const i=d.createElement('input');i.id=id;d.body.appendChild(i);}
  });
  if(!d.getElementById('mbg-spy-panel')){
    const p=d.createElement('div');p.id='mbg-spy-panel';d.body.appendChild(p);}
  return id=>d.getElementById(id);
};

t('an empty set of boxes is filled from the live price and direction',()=>{
  const g=archerBoxes();
  ['archer-entry','archer-stop','archer-clear'].forEach(i=>g(i).value='');
  w.eval('archerSt.currentPrice=710.46; archerSt.qualDir="LONG";');
  w.eval('mbgFillArcher(false)');
  assert.strictEqual(g('archer-entry').value,'710.46');
  assert.strictEqual(g('archer-stop').value,'710.06');
  assert.strictEqual(g('archer-clear').value,'710.86');
});

t('a level the trader already typed is NOT overwritten by a refresh',()=>{
  // The whole point of the non-destructive fill: a decision already made
  // must survive the next refresh.
  const g=archerBoxes();
  g('archer-entry').value='999.99';
  g('archer-stop').value='';
  g('archer-clear').value='';
  w.eval('archerSt.currentPrice=710.46; archerSt.qualDir="LONG";');
  w.eval('mbgFillArcher(false)');
  assert.strictEqual(g('archer-entry').value,'999.99','the typed entry was overwritten');
  assert.strictEqual(g('archer-stop').value,'710.06','the empty box was not filled');
});

t('the explicit button does overwrite, because that is what it is for',()=>{
  const g=archerBoxes();
  g('archer-entry').value='999.99';
  w.eval('archerSt.currentPrice=710.46; archerSt.qualDir="LONG";');
  w.eval('mbgFillArcher(true)');
  assert.strictEqual(g('archer-entry').value,'710.46');
});

t('with no price or direction it asks for a refresh instead of filling zeros',()=>{
  const g=archerBoxes();
  ['archer-entry','archer-stop','archer-clear'].forEach(i=>g(i).value='');
  w.eval('archerSt.currentPrice=null; archerSt.qualDir=null;');
  w.eval('mbgFillArcher(false)');
  assert.strictEqual(g('archer-entry').value,'');
});

t('the panel renders the levels and the stop ladder',()=>{
  w.eval('archerSt.currentPrice=710.46; archerSt.qualDir="LONG"; archerSt.ARCHER_STATE="BULLISH";');
  w.eval('archerSt.drawData={setupFamily:"Breakout"};');
  w.eval('mbgRenderSpy()');
  const h=w.document.getElementById('mbg-spy-panel').innerHTML;
  assert.match(h,/710\.86/);          // Checkpoint 1
  assert.match(h,/711\.16/);          // TP1
  assert.match(h,/710\.06/);          // initial stop
  assert.match(h,/SPY 710C/);
  assert.match(h,/breakeven/);
});

t('a reversal shows the B-bucket warning the record supports',()=>{
  w.eval('archerSt.currentPrice=710.46; archerSt.qualDir="LONG"; archerSt.ARCHER_STATE="BULLISH";');
  w.eval('archerSt.drawData={setupFamily:"Reversal"};');
  w.eval('mbgRenderSpy()');
  const h=w.document.getElementById('mbg-spy-panel').innerHTML;
  assert.match(h,/profit factor 1\.22/);
});

t('a call in a bearish regime carries the caveat',()=>{
  w.eval('archerSt.currentPrice=710.46; archerSt.qualDir="LONG"; archerSt.ARCHER_STATE="BEARISH";');
  w.eval('mbgRenderSpy()');
  assert.match(w.document.getElementById('mbg-spy-panel').innerHTML,/92%/);
});

t('with nothing to show the panel prompts rather than going blank',()=>{
  // Was asserted empty. A blank panel is indistinguishable from a broken one
  // — which is exactly how this shipped and why it looked missing.
  w.eval('archerSt.currentPrice=null; archerSt.qualDir=null; archerSt.mbgDirPick=null;');
  w.eval('mbgRenderSpy()');
  const h=w.document.getElementById('mbg-spy-panel').innerHTML;
  assert.ok(h.length>0,'the panel went blank');
  assert.match(h,/press Refresh/);
});

t('every handler the panel names is callable from global scope',()=>{
  w.eval('archerSt.currentPrice=710.46; archerSt.qualDir="LONG";');
  w.eval('mbgRenderSpy()');
  const h=w.document.getElementById('mbg-spy-panel').innerHTML;
  const names=(h.match(/on\w+="([a-zA-Z_$][\w$]*)\(/g)||[])
    .map(x=>x.replace(/^on\w+="/,'').replace(/\($/,''));
  assert.ok(names.length>0);
  names.forEach(n=>assert.strictEqual(w.eval('typeof '+n),'function',n+' is not callable'));
});

t('renderArcherPanel still runs, and now mounts the MBG panel',()=>{
  // The existing engine must keep working — this is the "without breaking" test.
  assert.match(String(w.eval('renderArcherPanel')),/mbgRenderSpy/);
  assert.doesNotThrow(()=>w.eval('renderArcherPanel()'));
});

console.log('\u2014 the panel shows up when ARCHER has not qualified anything');

t('a WAIT verdict with no direction still renders the levels',()=>{
  // The failure this fixes: ARCHER sat at WAIT with qualDir null, so the
  // panel returned empty and nothing appeared at all.
  archerBoxes();
  w.eval('archerSt.mbgDirPick=null; archerSt.qualDir=null;');
  w.eval('archerSt.ARCHER_STATE="BEARISH"; archerSt.currentPrice=727.62;');
  w.eval('mbgRenderSpy()');
  const h=w.document.getElementById('mbg-spy-panel').innerHTML;
  assert.ok(h.length>0,'the panel was empty with no direction from ARCHER');
  assert.match(h,/727\.22/);     // a put: Checkpoint 1 at -0.40
  assert.match(h,/728\.02/);     // stop at +0.40
});

t('a bearish 1H bias draws puts, a bullish one draws calls',()=>{
  w.eval('archerSt.mbgDirPick=null; archerSt.qualDir=null;');
  w.eval('archerSt.ARCHER_STATE="BEARISH";');
  assert.strictEqual(w.eval('mbgDir()'),'PUT');
  w.eval('archerSt.ARCHER_STATE="BULLISH";');
  assert.strictEqual(w.eval('mbgDir()'),'CALL');
});

t('ARCHER\u2019s own verdict outranks the bias',()=>{
  w.eval('archerSt.mbgDirPick=null; archerSt.qualDir="SHORT"; archerSt.ARCHER_STATE="BULLISH";');
  assert.strictEqual(w.eval('mbgDir()'),'PUT');
});

t('what the trader picks outranks everything',()=>{
  w.eval('archerSt.qualDir="LONG"; archerSt.ARCHER_STATE="BULLISH";');
  w.eval('mbgSetDir("PUT")');
  assert.strictEqual(w.eval('mbgDir()'),'PUT');
  w.eval('archerSt.mbgDirPick=null;');
});

t('with no signal at all it shows calls and says to tap PUT',()=>{
  w.eval('archerSt.mbgDirPick=null; archerSt.qualDir=null; archerSt.ARCHER_STATE="NEUTRAL";');
  w.eval('archerSt.currentPrice=727.62;');
  w.eval('mbgRenderSpy()');
  const h=w.document.getElementById('mbg-spy-panel').innerHTML;
  assert.match(h,/Tap PUT to flip/);
});

t('the panel says where the direction came from',()=>{
  w.eval('archerSt.mbgDirPick=null; archerSt.qualDir=null; archerSt.ARCHER_STATE="BEARISH";');
  w.eval('archerSt.currentPrice=727.62;');
  w.eval('mbgRenderSpy()');
  assert.match(w.document.getElementById('mbg-spy-panel').innerHTML,
    /1H bias .* has not qualified/);
});

t('with no price it says to press Refresh rather than rendering nothing',()=>{
  w.eval('archerSt.currentPrice=null;');
  w.eval('mbgRenderSpy()');
  assert.match(w.document.getElementById('mbg-spy-panel').innerHTML,/press Refresh/);
});

t('filling works without a qualified verdict',()=>{
  const g=archerBoxes();
  ['archer-entry','archer-stop','archer-clear'].forEach(i=>g(i).value='');
  w.eval('archerSt.mbgDirPick=null; archerSt.qualDir=null;');
  w.eval('archerSt.ARCHER_STATE="BEARISH"; archerSt.currentPrice=727.62;');
  w.eval('mbgFillArcher(false)');
  assert.strictEqual(g('archer-entry').value,'727.62');
  assert.strictEqual(g('archer-stop').value,'728.02');
  assert.strictEqual(g('archer-clear').value,'727.22');
});

t('the direction buttons are callable from global scope',()=>{
  w.eval('archerSt.currentPrice=727.62;');
  w.eval('mbgRenderSpy()');
  const h=w.document.getElementById('mbg-spy-panel').innerHTML;
  const names=(h.match(/on\w+="([a-zA-Z_$][\w$]*)\(/g)||[])
    .map(x=>x.replace(/^on\w+="/,'').replace(/\($/,''));
  assert.ok(names.indexOf('mbgSetDir')>=0,'no direction toggle rendered');
  names.forEach(n=>assert.strictEqual(w.eval('typeof '+n),'function',n+' is not callable'));
});

console.log(fails?('\n'+fails+' failure(s)'):'\nmbg-engine: all green');
process.exit(fails?1:0);
