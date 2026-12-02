// The Option Routes list has to let you act on what it worked out.
//
// What this covers: the list picked the strike, priced the chain, worked the
// breakeven and graded the R:R -- and then offered no action at all. Every
// decision meant leaving for another screen and finding the row again, and
// logging the trade meant retyping nine fields that were already on screen.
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

const EXP='2027-01-15';
// A long idea at 100 targeting 120: halfway strike is 110.
const chain=[
  {e:EXP,k:105,t:'call',a:7.00,m:6.80,l:6.60,d:0.62,iv:0.31,oi:900,s:3.0},
  {e:EXP,k:110,t:'call',a:4.50,m:4.30,l:4.10,d:0.48,iv:0.29,oi:1500,s:2.2},
  {e:EXP,k:115,t:'call',a:2.10,m:2.00,l:1.90,d:0.33,iv:0.28,oi:700,s:4.0}
];
const seed=()=>{
  w.localStorage.setItem('at_v2',JSON.stringify({
    settings:{cashAccounts:['C1'],maxLossPerTrade:200,capitalCeiling:5000,
      stockOptionsAccountValue:40000,tradeRiskPct:2,minRR:1.5,
      woChains:{AAA:{asOf:'2026-12-01',exps:[EXP],rows:chain}}},
    trades:[],importQueue:[],
    discoveries:[{id:7,ticker:'AAA',status:'watch',direction:'LONG',
      source:'acorn_wealth',setup:'Flag',entry:100,stop:95,target:120,
      livePrice:99.5,
      stockScenario:{direction:'LONG',entry:100,stop:95,target:120,shares:40}}]}));
  w.loadState();
  return w.eval('state');
};

t('the plan carries the idea it belongs to',()=>{
  const S=seed();
  const p=w.woPlan(S.discoveries[0]);
  assert.strictEqual(p.did,7,'a route row cannot act without knowing its idea');
});

t('the routes list renders an action per contract',()=>{
  const S=seed();
  w.showScreen('options'); w.woRender();
  const out=(doc.getElementById('wo-host')||{}).innerHTML||'';
  assert.match(out,/Trade this contract/,'no per-contract action rendered');
  assert.match(out,/woTradeRoute\(/);
});

t('the list offers the decisions, not just the pricing',()=>{
  const S=seed();
  w.showScreen('options'); w.woRender();
  const out=(doc.getElementById('wo-host')||{}).innerHTML||'';
  assert.match(out,/oreAnalyzeDiscovery\(/,'cannot re-analyze from here');
  assert.match(out,/oreDiscoveryToStock\(/,'cannot take the shares instead');
  assert.match(out,/woSetStatus\(7,'rejected'\)/,'cannot reject from here');
  assert.match(out,/woSetStatus\(7,'skipped'\)/,'cannot skip from here');
});

t('rejecting from the routes list records it and drops the row',()=>{
  const S=seed();
  w.showScreen('options'); w.woRender();
  w.woSetStatus(7,'rejected');
  assert.strictEqual(S.discoveries[0].status,'rejected');
  const after=w.woOpps().map(o=>o.d.ticker);
  assert.ok(!Array.from(after).includes('AAA'),
    'a rejected idea must leave the router');
});

t('trading a route fills the planner with that exact contract',()=>{
  const S=seed();
  w.showScreen('options'); w.woRender();
  w.woTradeRoute(7,EXP,110);
  const clock=w.setTimeout; // flush the 120ms fill
  return new Promise(r=>{
    w.setTimeout(()=>{
      const v=id=>{const e=doc.getElementById(id);return e?e.value:null;};
      assert.strictEqual(v('o-ticker'),'AAA');
      assert.strictEqual(parseFloat(v('o-strike')),110);
      assert.strictEqual(v('o-expiry'),EXP);
      // the ask, not the mid: you lift the offer
      assert.strictEqual(parseFloat(v('o-cost')),4.50);
      assert.strictEqual(parseFloat(v('o-price-now')),100);
      assert.strictEqual(parseFloat(v('o-price-target')),120);
      assert.strictEqual(parseFloat(v('o-stop')),95);
      assert.strictEqual(parseFloat(v('o-delta')),0.48);
      assert.strictEqual(parseFloat(v('o-oi')),1500);
      r();
    },200);
  });
});

t('it remembers the idea so logging closes the loop',()=>{
  const S=seed();
  w.showScreen('options'); w.woRender();
  w.woTradeRoute(7,EXP,110);
  return new Promise(r=>{
    w.setTimeout(()=>{
      assert.strictEqual(w.eval('state')._fromDiscovery,7,
        'without this, a traded option leaves the idea on the watchlist');
      r();
    },200);
  });
});

t('a route that is no longer priced says so instead of filling blanks',()=>{
  const S=seed();
  let said='';
  const realToast=w.toast; w.toast=m=>{said=String(m);};
  w.woTradeRoute(7,'2099-01-01',110);
  w.toast=realToast;
  assert.match(said,/no longer priced|pull the chain/i,'said: '+said);
});

t('an unknown idea is reported, not silently ignored',()=>{
  seed();
  let said='';
  const realToast=w.toast; w.toast=m=>{said=String(m);};
  w.woTradeRoute(999,EXP,110);
  w.toast=realToast;
  assert.match(said,/Could not find/i,'said: '+said);
});


t('one contract with no bid does not take the whole panel down',()=>{
  // An illiquid strike often has no bid at all. fmt() threw on it, so a list
  // of perfectly good contracts vanished because one of them was thin.
  const S=seed();
  S.settings.woChains.AAA.rows=chain.map(r=>Object.assign({},r,{b:undefined}));
  w.showScreen('options');
  w.woRender();   // must not throw
  const out=(doc.getElementById('wo-host')||{}).innerHTML||'';
  assert.match(out,/Trade this contract/,'the panel went blank over a missing bid');
});

t('fmt shows a gap for a missing number instead of throwing',()=>{
  // fmt is a top-level const, so it is a lexical binding rather than a window
  // property -- reach it the way the app does.
  const f=(v)=>w.eval('fmt('+JSON.stringify(v)+',2)');
  assert.strictEqual(w.eval('fmt(undefined,2)'),'\u2014');
  assert.strictEqual(w.eval('fmt(null,2)'),'\u2014');
  assert.strictEqual(w.eval('fmt(NaN,2)'),'\u2014');
  assert.strictEqual(f(0),'0.00','a real zero is still a zero');
  assert.strictEqual(f(1234.5),'1,234.50');
  assert.strictEqual(f('2.5'),'2.50','a numeric string still formats');
});

setTimeout(()=>{
  console.log(fails?('\n'+fails+' failure(s)'):'\noptions-route-actions: all green');
  process.exit(fails?1:0);
},900);
