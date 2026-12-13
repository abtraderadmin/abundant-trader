// The Acorn import, driven the way a person drives it.
//
// The parsers have unit tests. This is the path around them: paste into the
// box, press the button, and check that what comes out is reviewable, tagged
// with where it came from, counted on the tab, and not duplicated when the
// same report is pasted twice. A parser that returns a correct array into a
// flow that drops it is still a broken importer.
//
// All tickers and prices invented.
//
//   node tests/import-flow.test.js

const fs=require('fs'),assert=require('assert'),{JSDOM}=require('jsdom');
const dom=new JSDOM(fs.readFileSync(__dirname+'/../index.html','utf8'),
  {runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/'});
const w=dom.window,d=w.document;
w.alert=()=>{}; w.confirm=()=>true;
const boom=[]; w.addEventListener('error',e=>boom.push(e.message||e.error));
let fail=0;
const t=(m,fn)=>{try{fn();console.log('  ok   '+m);}catch(e){fail++;console.log('  FAIL '+m+'\n       '+e.message);}};

const DAILY_NOTE=`Stock Setups for March 4th, 2027

Market Overview:

The index declined on heavy volume with negative money flow.

Stock Setups:

1. AAA (Alpha Corp): Bearish head-and-shoulders with negative money flow. Breakdown below 189.43 on above-average volume, stop at or above 196.03, target 174.67.

2. BBB (Beta Inc): Bullish base. Breakout above 50.00 on above-average volume, stop at or below 46.00, target 62.00.
`;
// The real export shape, as the page writes it.
const MEMBERS_JSON=JSON.stringify({source:'acorn_alerts',alerts:[
  {symbol:'CCC',status:'Active',found:'Mar-02-2027',direction:'long',
   strategy:'Cup and handle',entry:'20.00',target1:'26.00',target2:'',
   stop:'18.00',rr1:'3.00',rr2:'n/a',insider:'',dateHit:'No date',notes:''},
  {symbol:'DDD',status:'Active',found:'Mar-03-2027',direction:'short',
   strategy:'Flag',entry:'80.00',target1:'70.00',target2:'',
   stop:'84.00',rr1:'2.50',rr2:'n/a',insider:'',dateHit:'No date',notes:''}]});

function reset(){
  w.localStorage.setItem('at_v2',JSON.stringify({
    settings:{cashAccounts:['CASH-1'],stockOptionsAccountValue:40000,
      tradeRiskPct:2,maxLossPerTrade:600,capitalCeiling:1500},
    trades:[],discoveries:[],importQueue:[],stockHoldings:{}}));
  w.loadState(); w.renderAll(); w.showScreen('ore');
}
function paste(text,service){
  d.getElementById('imp-text').value=text;
  d.getElementById('imp-service').value=service;
  w.oreParseAlerts();
}
const queue=()=>w.eval('JSON.stringify(state.importQueue||[])')&&JSON.parse(w.eval('JSON.stringify(state.importQueue||[])'));
const status=()=>d.getElementById('imp-status').textContent;

console.log('\nthe daily setups note');
t('parses into the queue',()=>{
  reset(); paste(DAILY_NOTE,'acorn_setups');
  const q=queue();
  assert.strictEqual(q.length,2,'status said: '+status());
  assert.deepStrictEqual(q.map(x=>x.ticker).sort(),['AAA','BBB']);
});
t('levels come through, both directions',()=>{
  reset(); paste(DAILY_NOTE,'acorn_setups');
  const a=queue().filter(x=>x.ticker==='AAA')[0];
  assert.strictEqual(Number(a.entry),189.43);
  assert.strictEqual(Number(a.stop),196.03);
  assert.strictEqual(Number(a.target||a.target1),174.67);
  assert.strictEqual(String(a.direction).toUpperCase(),'SHORT','stop above entry is a short');
  const b=queue().filter(x=>x.ticker==='BBB')[0];
  assert.strictEqual(String(b.direction).toUpperCase(),'LONG');
});
t('tagged with where it came from',()=>{
  reset(); paste(DAILY_NOTE,'acorn_setups');
  queue().forEach(x=>assert.ok(/acorn/i.test(x.source||''),
    'untagged: '+JSON.stringify(x.source)+' — rules are applied by source'));
});
t('the same note pasted twice does not double',()=>{
  reset(); paste(DAILY_NOTE,'acorn_setups');
  const first=queue().length;
  paste(DAILY_NOTE,'acorn_setups');
  assert.strictEqual(queue().length,first,'re-pasting a report duplicated it');
});

console.log('\nthe members alerts table');
t('JSON parses into the queue with its levels',()=>{
  reset(); paste(MEMBERS_JSON,'acorn_alerts');
  const q=queue();
  assert.strictEqual(q.length,2,'status said: '+status());
  const c=q.filter(x=>x.ticker==='CCC')[0];
  assert.strictEqual(Number(c.entry),20);
  assert.strictEqual(Number(c.target1||c.target),26);
});
t('and takes a snapshot, which is what the scorecard reads',()=>{
  reset(); paste(MEMBERS_JSON,'acorn_alerts');
  const snaps=JSON.parse(w.eval('JSON.stringify(state.alertSnapshots||[])'));
  assert.strictEqual(snaps.length,1,'no snapshot: nothing accumulates to score');
  assert.strictEqual(snaps[0].alerts.length,2);
  assert.strictEqual(snaps[0].source,'acorn');
});
t('two pulls on one day stay one snapshot',()=>{
  reset(); paste(MEMBERS_JSON,'acorn_alerts'); paste(MEMBERS_JSON,'acorn_alerts');
  const snaps=JSON.parse(w.eval('JSON.stringify(state.alertSnapshots||[])'));
  assert.strictEqual(snaps.length,1,
    'reviewing twice in an evening would look like two weeks of evidence');
});

console.log('\nnothing in, nothing broken');
t('empty paste says so instead of throwing',()=>{
  reset();
  d.getElementById('imp-text').value='';
  assert.doesNotThrow(()=>w.oreParseAlerts());
  assert.match(status(),/paste/i);
  assert.strictEqual(queue().length,0);
});
t('text that is not a report is reported, not silently swallowed',()=>{
  reset(); paste('the quick brown fox','acorn_setups');
  assert.strictEqual(queue().length,0);
  assert.ok(status().trim().length>0,'no feedback at all');
});

console.log('\nthe tag follows the text, not the picker');
t('an Acorn table pasted with Motley Fool selected is still Acorn',()=>{
  reset();
  paste(MEMBERS_JSON,'motley_fool');
  const srcs=[...new Set(queue().map(x=>x.source))];
  assert.deepStrictEqual(srcs,['acorn_alerts'],
    'tagging from the picker filed Acorn tickers under whichever service '
    +'happened to be selected, which is the one thing the tag exists to prevent');
});
t('and it says so rather than overriding silently',()=>{
  reset(); paste(MEMBERS_JSON,'motley_fool');
  assert.match(status(),/read as acorn alerts/i);
  assert.match(status(),/motley fool/i,'the choice that was overridden is named');
});
t('a picker choice the text cannot contradict is respected',()=>{
  reset();
  paste('EEE\nFFF\nGGG','motley_fool');
  const srcs=[...new Set(queue().map(x=>x.source))];
  assert.deepStrictEqual(srcs,['motley_fool'],
    'a bare symbol list says nothing about its origin, so the picker stands');
});
t('the picker offers all three Acorn formats',()=>{
  reset();
  const vals=[...d.getElementById('imp-service').options].map(o=>o.value);
  ['acorn_wealth','acorn_setups','acorn_alerts','motley_fool'].forEach(v=>
    assert.ok(vals.indexOf(v)>=0,v+' is not selectable'));
});

t('every source the picker offers has a ruleset',()=>{
  reset();
  const vals=[...d.getElementById('imp-service').options].map(o=>o.value)
    .filter(Boolean);
  vals.forEach(v=>{
    const r=w.atRulesetOf({source:v});
    const known=w.eval('!!AT_SOURCES['+JSON.stringify(v)+']');
    assert.ok(known,v+' is selectable but not in AT_SOURCES, so it silently '
      +'falls back to the stock ruleset whatever it actually is');
    assert.ok(r,v+' resolves to no ruleset');
  });
});
t('and the three Acorn formats share one ruleset',()=>{
  ['acorn_wealth','acorn_setups','acorn_alerts'].forEach(v=>
    assert.strictEqual(w.atRulesetOf({source:v}),'stock',v));
});
t('Motley Fool gets its own ruleset, not Acorn\u2019s',()=>{
  assert.strictEqual(w.atRulesetOf({source:'motley_fool'}),'fool',
    'Fool publishes a thesis with no entry, stop or target; under the stock '
    +'rules every rec fails on a missing R:R and none of them can be sized');
  assert.notStrictEqual(w.atRulesetOf({source:'motley_fool'}),
                        w.atRulesetOf({source:'acorn_wealth'}));
});
t('and that ruleset says it has no levels and no R:R gate',()=>{
  const r=JSON.parse(w.eval('JSON.stringify(AT_RULESETS.fool)'));
  assert.strictEqual(r.noLevels,true);
  assert.strictEqual(r.rrGate,false);
  assert.strictEqual(r.sizeBy,'capital');
});
t('the options services get the options ruleset, not stock',()=>{
  ['trading_indicators','mbg'].forEach(v=>
    assert.strictEqual(w.atRulesetOf({source:v}),'options',
      v+' is an options service; stock rules would size and grade it wrongly'));
});

console.log('\nthe queue says what to act on');
function banded(){
  reset();
  paste(MEMBERS_JSON,'acorn_alerts');
  // Two more with levels that cannot be traded, and one already past entry.
  w.eval(`state.importQueue.push(
    {ticker:'EEE',direction:'LONG',entry:10,stop:11,target1:13,source:'acorn_alerts'},
    {ticker:'FFF',direction:'SHORT',entry:50,stop:45,target1:45,source:'acorn_alerts'});
   state.importQueue.forEach(function(it){
     var e=parseFloat(it.entry); if(!isFinite(e))return;
     var lg=String(it.direction).toUpperCase()==='LONG';
     // Just short of the trigger: below entry for a long, above for a short.
     // DDD is pushed through its entry so one lands in the "moved past" band.
     var p = it.ticker==='DDD' ? e*0.9 : (lg ? e*0.995 : e*1.005);
     it.gap={price:p,entry:e,distance:Math.abs(p-e),pct:Math.abs(p-e)/e*100,
             crossed: lg? p>=e : p<=e, armed:true};
   });`);
  w.oreRenderQueue();
  const wrap=d.getElementById('imp-queue-table');
  return [...wrap.querySelectorAll('details.rollup')].map(r=>({
    title:r.querySelector('summary').textContent.replace(/\s+/g,' ').trim(),
    open:r.open, rows:r.querySelectorAll('button[onclick^="oreQueueBuy"]').length}));
}
t('three bands, in the order you work them',()=>{
  const b=banded();
  assert.strictEqual(b.length,3,'got: '+b.map(x=>x.title).join(' | '));
  assert.match(b[0].title,/Needs a decision/);
  assert.match(b[1].title,/Moved past the entry/);
  assert.match(b[2].title,/Not tradeable/);
});
t('only the actionable band is open',()=>{
  const b=banded();
  assert.strictEqual(b[0].open,true,'what you act on should not need a click');
  assert.strictEqual(b[1].open,false);
  assert.strictEqual(b[2].open,false);
});
t('nothing is hidden — every idea is still reachable',()=>{
  const b=banded();
  const shown=b.reduce((n,x)=>n+x.rows,0);
  const q=queue().length;
  assert.strictEqual(shown,q,'banding dropped '+(q-shown)+' of '+q+' ideas');
});
t('each band says how many are in it, while shut',()=>{
  banded().forEach(x=>assert.match(x.title,/\d+ idea/,x.title));
});
t('broken levels land in the last band, not among the ready',()=>{
  const b=banded();
  assert.ok(b[2].rows>=2,'a stop past the entry and a stop equal to the target '
    +'cannot be sized, so they are not candidates');
});

console.log('\nwhat reaches the screen');
t('the queue shows on Add & Import and the tab counts it',()=>{
  reset(); paste(DAILY_NOTE,'acorn_setups');
  w.renderAll();
  const badge=d.querySelector('.navgroup[data-group="ore"] [data-nav="add"] .st-count');
  assert.strictEqual(badge.textContent,'· 2','items waiting must be visible from the tab');
});
t('and no error was thrown anywhere in all of that',()=>{
  assert.deepStrictEqual(boom,[]);
});

console.log(fail?'\n'+fail+' failure(s)':'\nall checks passed');
process.exit(fail?1:0);
