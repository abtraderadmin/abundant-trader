// A plan must agree with its own direction before the Governor lets it through.
//
// What this caught: every engine computed risk as |entry - stop|, which is
// positive whichever side the stop sits on. So a LONG with the stop ABOVE entry
// passed the Governor reading "✓ PASS: Risk $190.00" -- a trade stopped out the
// instant it is entered. A target on the losing side passed too, showing a
// healthy R:R built from a reward that is actually a loss. Acorn rewrites stops
// once an idea has run, so these level sets arrive in the import for real:
// NWE, SIG, BKH and RWM all came in with the stop on the wrong side.
const fs=require('fs'),path=require('path'),assert=require('assert');
const {JSDOM,VirtualConsole}=require('jsdom');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,
  url:'https://localhost/',virtualConsole:new VirtualConsole()});
const w=dom.window;
w.HTMLElement.prototype.scrollIntoView=function(){};
w.localStorage.setItem('at_v2',JSON.stringify({
  settings:{cashAccounts:['C1'],stockOptionsAccountValue:40000,tradeRiskPct:2,
            maxLossPerTrade:200,capitalCeiling:1500,minRR:1.5},
  trades:[],discoveries:[],importQueue:[]}));
w.loadState();

let fails=0;
const t=(name,fn)=>{ try{ fn(); console.log('  ok   '+name); }
  catch(e){ fails++; console.log('  FAIL '+name+'\n       '+(e.message||e)); } };

// ── the check itself ──────────────────────────────────────────────────
t('a coherent long is clean',()=>
  assert.strictEqual(w.atPlanFault('LONG',100,95,110),null));
t('a coherent short is clean',()=>
  assert.strictEqual(w.atPlanFault('SHORT',100,105,90),null));
t('a long with the stop above entry is faulted',()=>
  assert.match(w.atPlanFault('LONG',76.83,80.63,83.93),/stopped out/));
t('a short with the stop below entry is faulted',()=>
  assert.match(w.atPlanFault('SHORT',60.83,55.57,50),/stopped out/));
t('a stop equal to entry is faulted',()=>
  assert.match(w.atPlanFault('LONG',100,100,110),/no risk to size/));
t('a long target below entry is faulted',()=>
  assert.match(w.atPlanFault('LONG',100,95,90),/reward is a loss/));
t('a short target above entry is faulted',()=>
  assert.match(w.atPlanFault('SHORT',100,105,110),/reward is a loss/));
t('a half-filled form is not faulted yet',()=>{
  assert.strictEqual(w.atPlanFault('LONG',0,0,0),null);
  assert.strictEqual(w.atPlanFault('LONG',100,0,0),null,'entry alone is not a fault');
});
t('a missing direction is read as long',()=>
  assert.match(w.atPlanFault(null,100,105,110),/stopped out/));

// ── the stock Governor ────────────────────────────────────────────────
const gov=()=>{const e=w.document.getElementById('sGovMsg');return e?e.textContent:'';};
const plan=(dir,e,s,tg,sh)=>{
  w.eval("state.sDir='"+dir+"'");
  [['s-ticker','X'],['s-entry',e],['s-stop',s],['s-target',tg],['s-shares',sh]]
    .forEach(([k,v])=>{const el=w.document.getElementById(k);if(el)el.value=v;});
  w.recalcS();
};
t('the stock Governor blocks a wrong-side stop',()=>{
  plan('LONG',76.83,80.63,83.93,50);
  assert.match(gov(),/BLOCK/,'governor said: '+gov());
});
t('the stock Governor blocks a losing target',()=>{
  plan('LONG',100,95,90,10);
  assert.match(gov(),/BLOCK/,'governor said: '+gov());
});
t('the stock Governor still passes a sane plan inside the cap',()=>{
  plan('LONG',76.83,72.63,83.93,40);
  assert.match(gov(),/PASS/,'governor said: '+gov());
});
t('the stock Governor still blocks on the risk cap alone',()=>{
  plan('LONG',100,95,110,100);   // 100 x $5 = $500 against a $200 cap
  assert.match(gov(),/BLOCK/);
  assert.match(gov(),/exceeds max/,'must still name the cap: '+gov());
});

// ── the save paths ────────────────────────────────────────────────────
t('an incoherent stock plan is refused by the journal',()=>{
  const S=w.eval('state');
  const before=S.trades.length;
  plan('LONG',76.83,80.63,83.93,50);
  const a=w.document.getElementById('s-account'); if(a)a.value='C1';
  w.saveSTrade();
  assert.strictEqual(S.trades.length,before,
    'an incoherent plan reached the journal');
});
t('both engines guard their save',()=>{
  const n=(html.match(/atPlanFault\(state\.[sf]Dir/g)||[]).length;
  assert.ok(n>=4,'expected the check in both recalcs and both saves, found '+n);
});

console.log(fails?('\n'+fails+' failure(s)'):'\nplan-coherence: all green');
process.exit(fails?1:0);
