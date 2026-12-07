// Option Routes: sorting, and the three states an idea can be in.
//
// Two bugs, the second created by fixing the first:
//
// 1. "Closest to trigger first" sorted on the SIGNED percentage. wlProx returns
//    a negative number when price sits below the entry, so the list opened on
//    the name 27% below and buried the one 6% away at the bottom. The fallback
//    branch in the same function already used Math.abs, so the two halves
//    disagreed with each other.
//
// 2. That fallback computed proximity from plan.price -- woPick(d.price,
//    sc.price), the price recorded AT IMPORT. On several ideas that value is
//    just the entry echoed back, so |entry-entry|/entry came out 0.00% and four
//    ideas with no quote at all sorted to the top reading "at entry". Once the
//    sort was fixed they led the panel. A manufactured zero is worse than a
//    blank: it is a buy signal made of missing data.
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
  w.eval('window._wlPrices={}');
  w.eval("woView='near'");
  return w.eval('state');
};
const idea=o=>Object.assign({status:'watch',direction:'LONG',source:'acorn_wealth',
  entry:100,stop:95,target:115,
  stockScenario:{direction:'LONG',entry:100,stop:95,target:115}},o);
const syms=rows=>Array.from(rows).map(o=>o.d.ticker);

t('closest to entry is first, whichever side price is on',()=>{
  seed([idea({id:1,ticker:'FARBELOW',livePrice:73}),    // -27%
        idea({id:2,ticker:'NEARBELOW',livePrice:94}),   //  -6%
        idea({id:3,ticker:'NEARABOVE',livePrice:102})]);//  +2%
  assert.strictEqual(syms(w.woOpps()).join(','),'NEARABOVE,NEARBELOW,FARBELOW',
    'the signed value is being sorted, not the distance');
});

t('the sign survives for display',()=>{
  seed([idea({id:1,ticker:'BELOW',livePrice:94})]);
  assert.ok(Array.from(w.woOpps())[0].prox<0,
    'a price below the entry must still read as negative');
});

t('an idea with no quote is never scored as being at entry',()=>{
  // d.price equals the entry, which is what produced the false 0.00%.
  seed([idea({id:1,ticker:'NOQUOTE',price:100,livePrice:undefined}),
        idea({id:2,ticker:'REAL',livePrice:104})]);
  const V=w.woVisible();
  assert.strictEqual(syms(V.priced).join(','),'REAL',
    'an unpriced idea leaked into the ranked list');
  assert.strictEqual(syms(V.noprice).join(','),'NOQUOTE');
  const bad=Array.from(w.woOpps()).find(o=>o.d.ticker==='NOQUOTE');
  assert.strictEqual(bad.prox,null,'proximity must be blank, not zero');
  assert.strictEqual(bad.lack,'noprice');
});

t('a real zero is still a zero',()=>{
  seed([idea({id:1,ticker:'ATENTRY',livePrice:100})]);
  const o=Array.from(w.woOpps())[0];
  assert.strictEqual(o.prox,0,'a genuine quote at the entry is 0%');
  assert.strictEqual(o.lack,null);
});

t('no entry and no price are told apart',()=>{
  seed([idea({id:1,ticker:'NOENTRY',entry:null,stockScenario:{direction:'LONG',
               stop:95,target:115},livePrice:100}),
        idea({id:2,ticker:'NOPRICE',livePrice:undefined})]);
  const V=w.woVisible();
  assert.strictEqual(syms(V.noentry).join(','),'NOENTRY');
  assert.strictEqual(syms(V.noprice).join(','),'NOPRICE');
});

t('the default view shows at most ten',()=>{
  const many=[];
  for(let i=0;i<14;i++)many.push(idea({id:i+1,ticker:'T'+i,livePrice:100+i*0.5}));
  seed(many);
  assert.strictEqual(w.woVisible().rows.length,10);
  assert.strictEqual(w.woVisible().priced.length,14);
});

t('switching view changes what is listed, and sticks',()=>{
  const many=[];
  for(let i=0;i<14;i++)many.push(idea({id:i+1,ticker:'T'+i,livePrice:100+i*0.5}));
  many.push(idea({id:90,ticker:'NOPX',livePrice:undefined}));
  const S=seed(many);
  w.woSetView('all');
  assert.strictEqual(w.woVisible().rows.length,14);
  w.woSetView('noprice');
  assert.strictEqual(syms(w.woVisible().rows).join(','),'NOPX');
  assert.strictEqual(S.settings.woView,'noprice','the choice must survive a reload');
});

t('the tab row carries a count for each state',()=>{
  seed([idea({id:1,ticker:'A',livePrice:101}),
        idea({id:2,ticker:'B',livePrice:undefined}),
        idea({id:3,ticker:'C',entry:null,stockScenario:{direction:'LONG'},livePrice:100})]);
  const tabs=w.woViewTabs(w.woVisible());
  ['Closest 10','All priced','Needs a price','No entry set'].forEach(l=>
    assert.ok(tabs.indexOf(l)>=0,'missing tab: '+l));
  assert.ok(tabs.indexOf('woSetView')>=0,'the tabs must be clickable');
});

t('a traded or rejected idea is in none of the views',()=>{
  seed([idea({id:1,ticker:'LIVE',livePrice:101}),
        idea({id:2,ticker:'DONE',status:'entered',livePrice:101}),
        idea({id:3,ticker:'NOPE',status:'rejected',livePrice:101})]);
  assert.strictEqual(syms(w.woVisible().all).join(','),'LIVE');
});

t('an empty view says why rather than showing a blank panel',()=>{
  seed([idea({id:1,ticker:'A',livePrice:101})]);
  w.woSetView('noentry');
  w.showScreen('watchlist');
  w.woRender();
  const host=doc.getElementById('wo-host');
  assert.ok((host.textContent||'').indexOf('Every idea has an entry level')>=0,
    'got: '+(host.textContent||'').slice(0,120));
  w.woSetView('near');
});

console.log(fails?('\n'+fails+' failure(s)'):'\noption-routes-view: all green');
process.exit(fails?1:0);
