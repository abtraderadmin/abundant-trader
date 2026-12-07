// Closing the loop on an idea, and narrowing the watchlist down to what can be
// acted on today.
//
// What this covers:
//   - a setup you actually traded gets status 'entered', so it leaves the
//     watchlist and stops being offered by the options router. There was no
//     such status, so a taken idea stayed on the list forever.
//   - what the service published is kept and shown. Opening an idea pushed its
//     stop into the analyzer's "support" box and its target into "resistance",
//     then recomputed an entry from the chart -- so the numbers on screen were
//     never the numbers the alert gave.
//   - the watchlist loses every price on reload, because _wlPrices is never
//     persisted. wlProx now falls back to the price stored at import.
//   - triage bands, so thirty ideas become the one or two worth opening.
//   - a rejected idea can be put back on watch.
//   - an open position is findable, with the sell one click away.
const fs=require('fs'),path=require('path'),assert=require('assert');
const {JSDOM,VirtualConsole}=require('jsdom');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,
  url:'https://localhost/',virtualConsole:new VirtualConsole()});
const w=dom.window,doc=w.document;
w.HTMLElement.prototype.scrollIntoView=function(){};
w.alert=()=>{};w.confirm=()=>true;

let fails=0;
const t=(name,fn)=>{ try{ fn(); console.log('  ok   '+name); }
  catch(e){ fails++; console.log('  FAIL '+name+'\n       '+(e.message||e)); } };
const seed=(disc,trades)=>{
  w.localStorage.setItem('at_v2',JSON.stringify({
    settings:{cashAccounts:['C1'],maxLossPerTrade:200,capitalCeiling:5000,
              stockOptionsAccountValue:40000,tradeRiskPct:2,minRR:1.5},
    trades:trades||[],discoveries:disc,importQueue:[]}));
  w.loadState();
  return w.eval('state');
};
const idea=o=>Object.assign({status:'watch',source:'acorn_wealth',
  direction:'LONG',ticker:'AAA',entry:100,stop:95,target:115},o);

// ── the loop closes ──────────────────────────────────────────────────
t('logging a trade marks the idea it came from as traded',()=>{
  const S=seed([idea({id:1,ticker:'AAA'})]);
  w.oreDiscoveryToStock(1);
  assert.strictEqual(S._fromDiscovery,1,'the origin must be remembered');
  w.eval("state.sDir='LONG'");
  [['s-ticker','AAA'],['s-entry',100],['s-stop',95],['s-target',115],
   ['s-shares',20],['s-date','2026-12-01']]
    .forEach(([k,v])=>{const e=doc.getElementById(k);if(e)e.value=v;});
  const a=doc.getElementById('s-account'); if(a)a.value='C1';
  const before=S.trades.length;
  w.saveSTrade();
  assert.strictEqual(S.trades.length,before+1,'the trade must be logged');
  assert.strictEqual(S.discoveries[0].status,'entered');
  assert.ok(S.discoveries[0].enteredOn,'and dated');
});

t('a traded idea leaves the watchlist and the options router',()=>{
  const S=seed([idea({id:1,ticker:'AAA',status:'entered'}),
                idea({id:2,ticker:'BBB'})]);
  const out=w.wlOppsHtml();
  assert.ok(/Watching \(1\)/.test(out),'traded ideas must not be counted as watching');
  const router=w.woOpps().map(o=>o.d.ticker);
  assert.ok(!router.includes('AAA'),'the router still offered a traded idea');
  assert.ok(router.includes('BBB'));
});

t('the origin cannot mark the wrong setup',()=>{
  const S=seed([idea({id:1,ticker:'AAA'})]);
  w.oreDiscoveryToStock(1);
  w.eval("state.sDir='LONG'");
  // the user changed the ticker before logging
  [['s-ticker','ZZZ'],['s-entry',100],['s-stop',95],['s-target',115],['s-shares',20]]
    .forEach(([k,v])=>{const e=doc.getElementById(k);if(e)e.value=v;});
  const a=doc.getElementById('s-account'); if(a)a.value='C1';
  w.saveSTrade();
  assert.strictEqual(S.discoveries[0].status,'watch',
    'a different ticker must not mark the loaded idea as traded');
});

// ── what the source published ────────────────────────────────────────
t('the published plan survives and is readable',()=>{
  const S=seed([idea({id:1,published:{source:'acorn_wealth',direction:'LONG',
    entry:5.67,stop:4.97,target:7.33,date:'2026-12-01'}})]);
  const p=w.orePublishedPlan(S.discoveries[0]);
  assert.strictEqual(p.entry,5.67);
  assert.strictEqual(p.stop,4.97);
  assert.strictEqual(p.target,7.33);
});

t('an older row without one falls back to the levels as saved',()=>{
  const S=seed([idea({id:1,entry:10,stop:9,target:13})]);
  const p=w.orePublishedPlan(S.discoveries[0]);
  assert.strictEqual(p.entry,10);
  assert.strictEqual(p.inferred,true,'must be marked as inferred, not claimed as published');
});

t('an idea with no levels has no published plan to show',()=>{
  const S=seed([{id:1,ticker:'AAA',status:'watch'}]);
  assert.strictEqual(w.orePublishedPlan(S.discoveries[0]),null);
});

// ── prices survive a reload ──────────────────────────────────────────
t('proximity works from the stored price with no quote run',()=>{
  const S=seed([idea({id:1,entry:100,livePrice:102,livePriceDay:'2026-11-30'})]);
  w.eval('window._wlPrices={}');
  const p=w.wlProx(S.discoveries[0]);
  assert.ok(p,'a stored price must still give a proximity');
  assert.ok(Math.abs(p.pct-2)<0.01);
  assert.strictEqual(p.stale,true,'and must be marked as not live');
});

t('a live quote beats the stored one',()=>{
  const S=seed([idea({id:1,entry:100,livePrice:102})]);
  w.eval('window._wlPrices={AAA:110}');
  const p=w.wlProx(S.discoveries[0]);
  assert.ok(Math.abs(p.pct-10)<0.01);
  assert.strictEqual(p.stale,false);
  w.eval('window._wlPrices={}');
});

// ── triage ───────────────────────────────────────────────────────────
const band=d=>w.wlTriage(d).band;
t('at entry is ready, nearby is close, far off is waiting',()=>{
  const S=seed([
    idea({id:1,ticker:'R',entry:100,stop:95,target:115,livePrice:100.4}),
    idea({id:2,ticker:'C',entry:100,stop:95,target:115,livePrice:102}),
    idea({id:3,ticker:'W',entry:100,stop:95,target:115,livePrice:120})
  ]);
  assert.strictEqual(band(S.discoveries[0]),'ready');
  assert.strictEqual(band(S.discoveries[1]),'close');
  assert.strictEqual(band(S.discoveries[2]),'waiting');
});

t('a plan that contradicts itself is blocked, with the reason',()=>{
  const S=seed([idea({id:1,entry:76.83,stop:80.63,target:83.93,livePrice:77})]);
  const r=w.wlTriage(S.discoveries[0]);
  assert.strictEqual(r.band,'blocked');
  assert.match(r.why,/stopped out/);
});

t('R:R below the floor is blocked, with the number',()=>{
  const S=seed([idea({id:1,entry:100,stop:95,target:101,livePrice:100})]);
  const r=w.wlTriage(S.discoveries[0]);
  assert.strictEqual(r.band,'blocked');
  assert.match(r.why,/below your 1:1\.5 floor/);
});

t('a risk-per-share over the whole cap is blocked',()=>{
  const S=seed([idea({id:1,entry:1000,stop:500,target:3000,livePrice:1000})]);
  const r=w.wlTriage(S.discoveries[0]);
  assert.strictEqual(r.band,'blocked');
  assert.match(r.why,/over your \$200 cap/);
});

t('no stop and no price land in "needs you", each saying which',()=>{
  const S=seed([
    idea({id:1,ticker:'NOSTOP',stop:null,livePrice:100}),
    idea({id:2,ticker:'NOPX',livePrice:null})
  ]);
  const a=w.wlTriage(S.discoveries[0]), b=w.wlTriage(S.discoveries[1]);
  // The engine now derives what it can, so a thin chart read says which half
  // it could not supply rather than a blanket "no stop published".
  assert.strictEqual(a.band,'needs');
  assert.match(a.why,/too thin|no level beyond the entry/);
  assert.strictEqual(b.band,'needs'); assert.match(b.why,/No price yet/);
});

t('the actionable bands are open and the rest are collapsed',()=>{
  const S=seed([
    idea({id:1,ticker:'R',livePrice:100}),
    idea({id:2,ticker:'W',livePrice:140}),
    idea({id:3,ticker:'X',stop:null,livePrice:100})
  ]);
  const out=w.wlOppsHtml();
  const open=(out.match(/<details open/g)||[]).length;
  const all=(out.match(/<details/g)||[]).length;
  assert.ok(all>=2,'expected several bands, got '+all);
  assert.ok(open>=1&&open<all,'expected some open and some collapsed, got '+open+'/'+all);
  assert.ok(out.indexOf('Ready now')<out.indexOf('Waiting for the level'),
    'the actionable band must come first');
});

t('a traded idea is listed separately, not as an opportunity',()=>{
  const S=seed([idea({id:1,ticker:'AAA',status:'entered',enteredOn:'2026-12-01'})]);
  const out=w.wlOppsHtml();
  assert.match(out,/Traded \(1\)/);
});

// ── un-rejecting ─────────────────────────────────────────────────────
t('a rejected idea can be put back on watch',()=>{
  const S=seed([idea({id:1,status:'rejected'})]);
  const out=w.wlOppsHtml();
  assert.match(out,/oreSetDiscoveryStatus\(1,'watch'\)/,
    'rejected rows must offer a way back');
  w.oreSetDiscoveryStatus(1,'watch');
  assert.strictEqual(S.discoveries[0].status,'watch');
});

// ── open positions ───────────────────────────────────────────────────
t('a logged trade with no exit shows as an open position',()=>{
  const S=seed([],[
    {id:'t1',module:'stock',ticker:'AAA',direction:'LONG',date:'2026-12-01',
     entry:100,stop:95,target:115,shares:20,netPL:null},
    {id:'t2',module:'stock',ticker:'BBB',date:'2026-11-20',entry:50,stop:48,
     shares:10,exit:55,netPL:50}
  ]);
  const open=w.stkOpenPositions().map(t=>t.ticker);
  assert.strictEqual(Array.from(open).join(','),'AAA',
    'only the trade without an exit is open');
  w.stkOpenPositionsRender();
  const el=doc.getElementById('stk-open-positions');
  assert.match(el.innerHTML,/OPEN POSITIONS \(1\)/);
  assert.match(el.innerHTML,/Record sell/,'the exit must be one click away');
  assert.match(el.innerHTML,/openEditTrade/);
});

t('the panel totals what is still at risk',()=>{
  const S=seed([],[{id:'t1',module:'stock',ticker:'AAA',direction:'LONG',
    date:'2026-12-01',entry:100,stop:95,target:115,shares:20,netPL:null}]);
  w.stkOpenPositionsRender();
  // 20 shares x $5 = $100
  assert.match(doc.getElementById('stk-open-positions').innerHTML,/\$100\.00/);
});

t('nothing open means nothing shown',()=>{
  seed([],[{id:'t2',module:'stock',ticker:'BBB',entry:50,exit:55,netPL:50}]);
  w.stkOpenPositionsRender();
  assert.strictEqual(doc.getElementById('stk-open-positions').innerHTML.trim(),'');
});

console.log(fails?('\n'+fails+' failure(s)'):'\ntriage-and-loop: all green');
process.exit(fails?1:0);
