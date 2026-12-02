// Setting a stop from the watchlist row.
//
// The analyzer and the Fool ruleset publish no stop, so those ideas cannot be
// sized or graded and sat in "needs something from you". Fixing one meant a
// trip through Analyze to type a single number onto an idea whose entry and
// target were already on the row. This is that one field, pre-filled with the
// level the analyzer already found, showing what it would give before it is
// committed.
//
// It also splits three problems that were reading as one message: an idea with
// NO levels does not need a stop typed into it, it needs analysing.
const fs=require('fs'),path=require('path'),assert=require('assert');
const {JSDOM,VirtualConsole}=require('jsdom');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,
  url:'https://localhost/',virtualConsole:new VirtualConsole()});
const w=dom.window,doc=w.document;
w.HTMLElement.prototype.scrollIntoView=function(){};

let fails=0;
const t=(name,fn)=>{ try{ fn(); console.log('  ok   '+name); }
  catch(e){ fails++; console.log('  FAIL '+name+'\n       '+(e.message||e)); } };
const seed=disc=>{
  w.localStorage.setItem('at_v2',JSON.stringify({
    settings:{cashAccounts:['C1'],maxLossPerTrade:200,capitalCeiling:5000,
      stockOptionsAccountValue:40000,tradeRiskPct:2,minRR:1.5},
    trades:[],discoveries:disc,importQueue:[]}));
  w.loadState();
  return w.eval('state');
};
const paint=()=>{ w.showScreen('watchlist'); w.watchlistRender(); };

t('a long with an entry and a support is offered its support as the stop',()=>{
  const S=seed([{id:1,ticker:'KMB',status:'watch',direction:'LONG',source:'analyzer',
    livePrice:114,support:106.79,
    stockScenario:{direction:'LONG',entry:114.54,target:117.27}}]);
  const r=w.wlTriage(S.discoveries[0]);
  assert.strictEqual(r.needStop,true);
  assert.strictEqual(r.suggestStop,106.79);
  assert.strictEqual(r.isShort,false);
});

t('a short is offered its resistance, not its support',()=>{
  const S=seed([{id:1,ticker:'T',status:'watch',direction:'SHORT',source:'analyzer',
    livePrice:21,support:21.23,resistance:22.19,
    stockScenario:{direction:'SHORT',entry:21.23,target:19.61}}]);
  const r=w.wlTriage(S.discoveries[0]);
  assert.strictEqual(r.suggestStop,22.19,'a short stops out above, not below');
  assert.strictEqual(r.isShort,true);
});

t('a level on the wrong side is not suggested',()=>{
  const S=seed([{id:1,ticker:'X',status:'watch',direction:'LONG',source:'analyzer',
    livePrice:100,support:120,   // above the entry: not a stop for a long
    stockScenario:{direction:'LONG',entry:100,target:130}}]);
  const r=w.wlTriage(S.discoveries[0]);
  assert.strictEqual(r.needStop,true);
  assert.strictEqual(r.suggestStop,null,'must not offer a stop above a long entry');
});

t('what the suggestion would give is shown before it is committed',()=>{
  const S=seed([{id:1,ticker:'KMB',status:'watch',direction:'LONG',source:'analyzer',
    livePrice:114,support:106.79,
    stockScenario:{direction:'LONG',entry:114.54,target:117.27}}]);
  const r=w.wlTriage(S.discoveries[0]);
  // risk 7.75, reward 2.73 -> 0.35, under the 1.5 floor
  assert.ok(Math.abs(r.suggestRR-0.3523)<0.01,'got '+r.suggestRR);
  const out=w.wlOppsHtml();
  assert.match(out,/R:R 1:0\.35/,'the row must show what the suggestion gives');
  assert.match(out,/under your floor/,'and flag that it fails');
});

t('the field is on the row, pre-filled',()=>{
  const S=seed([{id:1,ticker:'KMB',status:'watch',direction:'LONG',source:'analyzer',
    livePrice:114,support:106.79,
    stockScenario:{direction:'LONG',entry:114.54,target:117.27}}]);
  paint();
  const el=doc.getElementById('wl-stop-1');
  assert.ok(el,'no stop field rendered on the row');
  assert.strictEqual(parseFloat(el.value),106.79,'must arrive pre-filled');
});

t('setting a stop grades the idea and moves it out of "needs"',()=>{
  const S=seed([{id:1,ticker:'GOOD',status:'watch',direction:'LONG',source:'analyzer',
    livePrice:100.5,support:95,
    stockScenario:{direction:'LONG',entry:100,target:115}}]);
  paint();
  doc.getElementById('wl-stop-1').value=95;
  w.wlSetStop(1);
  assert.strictEqual(S.discoveries[0].stockScenario.stop,95);
  assert.strictEqual(S.discoveries[0].stopSetByUser,true,
    'a stop you typed must not be recorded as published');
  const r=w.wlTriage(S.discoveries[0]);
  assert.strictEqual(r.needStop,undefined);
  assert.strictEqual(r.band,'ready','price is at entry and every rule passes');
  assert.ok(Math.abs(r.rr-3)<0.01,'R:R 1:3 from 5 risk and 15 reward');
  assert.strictEqual(r.fit,40,'$200 cap / $5 risk');
});

t('a stop on the wrong side is refused, not saved',()=>{
  const S=seed([{id:1,ticker:'X',status:'watch',direction:'LONG',source:'analyzer',
    livePrice:100,support:95,
    stockScenario:{direction:'LONG',entry:100,target:115}}]);
  paint();
  let said=''; const real=w.toast; w.toast=m=>{said=String(m);};
  doc.getElementById('wl-stop-1').value=105;   // above a long entry
  w.wlSetStop(1);
  w.toast=real;
  assert.match(said,/Not set/,'said: '+said);
  assert.ok(!(S.discoveries[0].stockScenario.stop>0),'a bad stop must not be stored');
});

t('a blank or zero stop is refused',()=>{
  const S=seed([{id:1,ticker:'X',status:'watch',direction:'LONG',source:'analyzer',
    livePrice:100,support:95,stockScenario:{direction:'LONG',entry:100,target:115}}]);
  paint();
  let said=''; const real=w.toast; w.toast=m=>{said=String(m);};
  doc.getElementById('wl-stop-1').value='';
  w.wlSetStop(1);
  w.toast=real;
  assert.match(said,/price you would get out at/,'said: '+said);
  assert.ok(!(S.discoveries[0].stockScenario.stop>0));
});

t('an idea with no levels is told to analyze, not to type a stop',()=>{
  const S=seed([{id:1,ticker:'MED',status:'watch',source:'analyzer'}]);
  const r=w.wlTriage(S.discoveries[0]);
  assert.strictEqual(r.band,'needs');
  assert.strictEqual(r.noLevels,true);
  assert.ok(!r.needStop,'must not ask for a stop on an idea with no entry');
  assert.match(r.why,/No levels saved/);
  paint();
  assert.ok(!doc.getElementById('wl-stop-1'),
    'no stop field belongs on a row with nothing to measure it against');
});

t('an idea that already has a stop is not asked for one',()=>{
  const S=seed([{id:1,ticker:'OK',status:'watch',direction:'LONG',livePrice:100,
    stockScenario:{direction:'LONG',entry:100,stop:95,target:115}}]);
  assert.ok(!w.wlTriage(S.discoveries[0]).needStop);
  paint();
  assert.ok(!doc.getElementById('wl-stop-1'));
});

console.log(fails?('\n'+fails+' failure(s)'):'\nwatchlist-set-stop: all green');
process.exit(fails?1:0);
