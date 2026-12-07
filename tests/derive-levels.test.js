// Reading entry, stop and target off the chart, so an idea that did not come
// from an alert service still has a plan.
//
// 13_Opportunity_Review_Engine.md: "the trader reviews and selects -- they do
// not calculate". The engine pulls EMAs, ATR, swings and fibs the moment an
// analysis lands, then made the stop wait for a support level to be typed in
// and the target wait for a resistance. So any idea not imported from Acorn
// sat with no levels, could not be sized, graded or ranked, and showed up in
// "needs something from you" asking for a number the engine could already
// propose.
//
// Rules applied are the written ones:
//   14 §5 rule 4 — the stop sits under a STRUCTURAL level and the level is named
//   14 §5 rule 5 — the target is structural: resistance, prior high, measured
//                  move, or a fib extension at highs
//   14 §5 rule 6 — risk between roughly 1% and 10% of entry
//   13          — at highs there is nothing overhead, so the extension is the
//                 target source
const fs=require('fs'),path=require('path'),assert=require('assert');
const {JSDOM,VirtualConsole}=require('jsdom');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,
  url:'https://localhost/',virtualConsole:new VirtualConsole()});
const w=dom.window;
w.HTMLElement.prototype.scrollIntoView=function(){};
w.localStorage.setItem('at_v2',JSON.stringify({
  settings:{cashAccounts:['C1'],maxLossPerTrade:200,capitalCeiling:50000,
    stockOptionsAccountValue:40000,tradeRiskPct:2,minRR:1.5},
  trades:[],discoveries:[],importQueue:[]}));
w.loadState();

let fails=0;
const t=(name,fn)=>{ try{ fn(); console.log('  ok   '+name); }
  catch(e){ fails++; console.log('  FAIL '+name+'\n       '+(e.message||e)); } };

// price 100, a clean uptrend with levels above and below
const chart=o=>Object.assign({
  price:100, atr14:2.5,
  e20:96, e50:92, e200:84,
  swingL:90, swingH:104, w52H:104,
  fibs:{swingL:90,swingH:104,fib382:94.65,fib500:97,fib618:99.35,
        extUp127:107.8,extUp162:112.6,extDn127:86.2,extDn162:81.4}
},o||{});

t('a stop is produced with no support typed in',()=>{
  const L=w.atDeriveLevels(chart(),'LONG');
  assert.ok(L,'nothing derived');
  assert.ok(L.stop>0&&L.stop<100,'stop '+L.stop);
  assert.ok(L.stopSrc,'the stop must name the level it sits under');
});

t('the stop sits under a named structural level',()=>{
  const L=w.atDeriveLevels(chart(),'LONG');
  assert.match(L.stopSrc,/EMA|swing low|retracement|support/,
    'got: '+L.stopSrc);
});

t('risk lands inside the 1 to 10 percent band',()=>{
  const L=w.atDeriveLevels(chart(),'LONG');
  const pct=Math.abs(L.entry-L.stop)/L.entry*100;
  assert.ok(pct>=1&&pct<=10,'risk is '+pct.toFixed(2)+'% of entry');
});

t('a level that leaves under 1% of risk is skipped as a noise stop',()=>{
  // The test is the BUFFERED stop, not the raw level: 99.35 with a quarter-ATR
  // of air beneath it lands at 98.72, which is 1.28% away and legitimate.
  // Shrink the ATR so the buffer is tiny and the level really is too close.
  const L=w.atDeriveLevels(chart({atr14:0.08}),'LONG');
  const pct=Math.abs(L.entry-L.stop)/L.entry*100;
  assert.ok(pct>=1,'took a noise stop '+pct.toFixed(2)+'% away at '+L.stop);
  assert.ok(L.stop<99.3,'should have stepped down past the 61.8% level, got '+L.stop);
});

t('with nothing structural in range it falls back to ATR and says so',()=>{
  const L=w.atDeriveLevels({price:100,atr14:3},'LONG');
  assert.ok(L.stop!=null,'no stop at all');
  assert.match(L.stopSrc,/ATR/);
  assert.ok(L.warnings.some(x=>/unearned|structural/.test(x)),
    'an ATR stop must be flagged as unearned');
});

t('the target reaches far enough to clear the floor',()=>{
  // The property that matters is the ratio, not which level was picked. With a
  // tight stop the nearest level overhead can legitimately clear the floor; the
  // engine must keep stepping out until something does, and say which it took.
  const L=w.atDeriveLevels(chart(),'LONG');
  assert.ok(L.rr>=1.5,'R:R '+L.rr+' — the target under-reaches');
  assert.ok(L.targetSrc,'the target must name its source');
});

t('a near level that does NOT pay is stepped past',()=>{
  // Wide stop, so the swing high at 104 pays under 1:1 and must be skipped in
  // favour of the extension further out.
  const L=w.atDeriveLevels(chart({e20:94,fibs:{swingL:90,swingH:104,
    fib382:94.65,extUp127:107.8,extUp162:112.6}}),'LONG');
  const nearRR=(104-L.entry)/Math.abs(L.entry-L.stop);
  if(nearRR<1.5){
    assert.ok(L.target>104,'stopped at a level paying 1:'+nearRR.toFixed(2));
    assert.ok(L.rr>=1.5,'R:R '+L.rr);
  }
});

t('T1 is the nearest level price actually turned at',()=>{
  const L=w.atDeriveLevels(chart(),'LONG');
  assert.ok(L.t1Src,'T1 must name its source');
  if(/swing high|52-week/.test(L.t1Src))assert.ok(Math.abs(L.t1-104)<0.01);
});

t('at the high it projects the extension instead',()=>{
  const L=w.atDeriveLevels(chart({price:104,w52H:104}),'LONG');
  assert.match(L.targetSrc,/extension/,'got: '+L.targetSrc);
  assert.ok(L.target>104);
});

t('a short mirrors it — stop above, target below',()=>{
  const L=w.atDeriveLevels(chart({price:100,e20:104,e50:108,swingH:106,swingL:88,
    fibs:{swingH:106,swingL:88,fib382:94.9,fib500:97,fib618:99.1,extDn162:77.9}}),'SHORT');
  assert.strictEqual(L.direction,'SHORT');
  assert.ok(L.stop>100,'a short stops out above entry, got '+L.stop);
  assert.ok(L.target<100,'a short targets below entry, got '+L.target);
  assert.ok(L.stopSrc&&L.targetSrc);
});

t('every derived plan agrees with its own direction',()=>{
  ['LONG','SHORT'].forEach(d=>{
    const L=w.atDeriveLevels(chart(),d);
    const f=w.atPlanFault(L.direction,L.entry,L.stop,L.target);
    assert.strictEqual(f,null,d+': '+f);
  });
});

t('size follows from the risk and the cap',()=>{
  const L=w.atDeriveLevels(chart(),'LONG');
  const risk=Math.abs(L.entry-L.stop);
  assert.strictEqual(L.shares,Math.floor(200/risk));
});

t('an R:R under the floor is stated, not hidden',()=>{
  // nothing above but one near level, so the ratio has to come out poor
  const L=w.atDeriveLevels({price:100,atr14:0.5,e20:97,swingH:100.4,
    fibs:{swingH:100.4,swingL:97}},'LONG');
  if(L.rr!=null&&L.rr<1.5)
    assert.ok(L.warnings.some(x=>/floor/.test(x)),'a sub-floor ratio must be flagged');
});

t('no price means no plan, rather than a made-up one',()=>{
  assert.strictEqual(w.atDeriveLevels({atr14:2},'LONG'),null);
  assert.strictEqual(w.atDeriveLevels(null,'LONG'),null);
});

t('a level you marked beats anything derived',()=>{
  const src=html.slice(html.indexOf('function oreUpdateScenario'),
                       html.indexOf('function oreUpdateScenario')+2600);
  assert.ok(/if\(support\)\{[\s\S]{0,200}else if\(derived/.test(src),
    'a marked support must take precedence over the derived stop');
  assert.ok(/if\(resistance\)\{[\s\S]{0,400}else if\(derived/.test(src),
    'a marked resistance must take precedence over the derived target');
});

console.log(fails?('\n'+fails+' failure(s)'):'\nderive-levels: all green');
process.exit(fails?1:0);
