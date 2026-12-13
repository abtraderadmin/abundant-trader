// Adding an import that already carries a plan.
//
// The analyse queue steps through one row at a time, which is right for a
// source that publishes no levels: there is nothing to act on until the chart
// has been read. Acorn and MBG publish entry, stop and target themselves, so
// that pass buys nothing and costs a click per row — and an import of a dozen
// setups that nobody clicks through twelve times simply never reaches the
// watchlist. From the watchlist, a row that was never added and a row that
// was rejected look identical, which is how a whole import can go missing
// without anything appearing to be broken.
//
// The bulk path still applies the coherence gate. A bulk route that skips the
// checks is how bad plans get in at scale.
//
// All data invented.
const fs=require('fs'),path=require('path'),assert=require('assert');
const {JSDOM,VirtualConsole}=require('jsdom');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,
  url:'https://localhost/',virtualConsole:new VirtualConsole()});
const w=dom.window;
w.HTMLElement.prototype.scrollIntoView=function(){};

let fails=0;
const t=(name,fn)=>{ try{ fn(); console.log('  ok   '+name); }
  catch(e){ fails++; console.log('  FAIL '+name+'\n       '+(e.message||e)); } };

const q=(o)=>Object.assign({ticker:'AAA',direction:'LONG',entry:50,stop:47,target1:62,
  source:'acorn_setups',pattern:'Flag',status:'queued'},o||{});
const seed=(rows)=>{
  w.eval('state.discoveries=[]');
  w.eval('state.oreQueue='+JSON.stringify(rows));
};
const discoveries=()=>JSON.parse(w.eval('JSON.stringify(state.discoveries||[])'));
const byTicker=(tk)=>discoveries().filter(d=>d.ticker===tk)[0];

console.log('— which rows qualify');

t('a row with entry, stop and target qualifies; one without does not',()=>{
  seed([q({ticker:'AAA'}),
        q({ticker:'NOLEV',entry:null,stop:null,target1:null,source:'motley_fool'}),
        q({ticker:'NOSTOP',stop:null}),
        q({ticker:'NOTGT',target1:null,target2:null})]);
  const rows=w.atQueueRowsWithLevels();
  assert.strictEqual(rows.length,1,'got '+rows.map(r=>r.ticker));
  assert.strictEqual(rows[0].ticker,'AAA');
});

t('a second target alone is enough',()=>{
  seed([q({ticker:'T2ONLY',target1:null,target2:70})]);
  assert.strictEqual(w.atQueueRowsWithLevels().length,1);
});

console.log('— committing');

t('every qualifying row lands on the watchlist in one go',()=>{
  seed([q({ticker:'AAA'}),q({ticker:'BBB',entry:20,stop:18,target1:26})]);
  const r=w.atQueueCommitLevels();
  assert.strictEqual(r.added,2,'added '+r.added);
  assert.strictEqual(discoveries().length,2);
  assert.ok(discoveries().every(d=>d.status==='watch'),
    'a committed row is not on the watchlist: '+discoveries().map(d=>d.status));
});

t('the published levels are kept, not recomputed from a chart',()=>{
  seed([q({ticker:'AAA',entry:50,stop:47,target1:62})]);
  w.atQueueCommitLevels();
  const d=byTicker('AAA');
  assert.strictEqual(d.entry,50); assert.strictEqual(d.stop,47);
  assert.strictEqual(d.target,62);
  // 12 of reward against 3 of risk.
  assert.strictEqual(d.rr,4,'R:R '+d.rr);
});

t('size comes from the risk budget, not from a guess',()=>{
  w.eval("state.settings=state.settings||{};state.settings.riskPerTrade=200;"
    +"state.settings.riskMode='fixed'");
  seed([q({ticker:'AAA',entry:50,stop:47,target1:62})]);
  w.atQueueCommitLevels();
  const d=byTicker('AAA');
  const budget=w.eval('atRiskBudget().budget||200');
  assert.strictEqual(d.shares,Math.floor(budget/3),
    'shares '+d.shares+' against a budget of '+budget+' and 3 of risk');
  assert.strictEqual(d.totalRisk,d.shares*3);
});

t('a self-contradicting plan is refused here exactly as in the analyser',()=>{
  // Stop above entry on a long: stopped out the moment it is entered.
  seed([q({ticker:'GOOD'}),q({ticker:'BAD',entry:30,stop:34,target1:40})]);
  const r=w.atQueueCommitLevels();
  assert.strictEqual(r.added,1,'added '+r.added);
  assert.strictEqual(r.refused.length,1);
  assert.ok(/BAD/.test(r.refused[0])&&/stopped out/.test(r.refused[0]),
    'the reason is not reported: '+r.refused[0]);
  assert.ok(!byTicker('BAD'),'a contradictory plan reached the watchlist');
  assert.ok(byTicker('GOOD'),'one bad row stopped the good ones');
});

t('a target on the wrong side of entry is refused too',()=>{
  seed([q({ticker:'BACKWARD',entry:50,stop:47,target1:45})]);
  const r=w.atQueueCommitLevels();
  assert.strictEqual(r.added,0);
  assert.ok(/reward is a loss/.test(r.refused[0]),'got: '+r.refused[0]);
});

console.log('— re-importing');

t('a re-import updates the row rather than duplicating it',()=>{
  seed([q({ticker:'AAA',entry:50,stop:47,target1:62})]);
  w.atQueueCommitLevels();
  seed([q({ticker:'AAA',entry:51,stop:48,target1:65})]);
  // seed() clears discoveries, so re-seed the prior row the way a second
  // import would meet it.
  w.eval('state.discoveries=[{id:1,ticker:"AAA",source:"acorn_setups",status:"watch",'
    +'entry:50,stop:47,target:62,firstSeen:"2026-12-01"}]');
  const r=w.atQueueCommitLevels();
  assert.strictEqual(r.updated,1,'updated '+r.updated+', added '+r.added);
  assert.strictEqual(discoveries().length,1,'duplicated the row');
  const d=byTicker('AAA');
  assert.strictEqual(d.entry,51,'the newer plan did not take');
  assert.strictEqual(d.firstSeen,'2026-12-01','when it was first seen was lost');
});

t('a rejected idea stays rejected when the service re-lists it',()=>{
  w.eval('state.discoveries=[{id:1,ticker:"AAA",source:"acorn_setups",'
    +'status:"rejected",entry:50,stop:47,target:62}]');
  w.eval('state.oreQueue='+JSON.stringify([q({ticker:'AAA'})]));
  w.atQueueCommitLevels();
  assert.strictEqual(byTicker('AAA').status,'rejected',
    'a service re-listing something is not the user changing their mind');
});

t('committed rows are marked so a second press does not re-add them',()=>{
  seed([q({ticker:'AAA'})]);
  w.atQueueCommitLevels();
  assert.strictEqual(w.atQueueRowsWithLevels().length,0,
    'the row is still offered after being added');
});

t('an empty queue says so instead of throwing',()=>{
  seed([]);
  assert.doesNotThrow(()=>w.atQueueCommitLevels());
  assert.strictEqual(discoveries().length,0);
});

console.log('— the panel that kept reopening');

t('a closed board stays closed across re-renders',()=>{
  // It sits above the watchlist and was hardcoded open, so every render put
  // it back in front of the list being read — and almost every click here
  // triggers a render.
  w.eval('state.discoveries=[{id:9,ticker:"ZZ",source:"motley_fool",status:"watch",'
    +'action:"BUY",services:["SA","RB"],foolSvcRecs:{SA:1,RB:1}}]');
  w.renderFoolConviction();
  const panel=()=>w.document.querySelector('#wl-fool-conv details');
  assert.ok(panel().hasAttribute('open'),'should open the first time');
  w.atRollupToggle('wl-fool-board',{open:false});
  w.renderFoolConviction();
  assert.ok(!panel().hasAttribute('open'),'reopened itself after a re-render');
  w.renderDiscoveries();
  assert.ok(!panel().hasAttribute('open'),'reopened on a watchlist render');
  w.atRollupToggle('wl-fool-board',{open:true});
  w.renderFoolConviction();
  assert.ok(panel().hasAttribute('open'),'could not be reopened');
});

t('the toggle is reachable from an inline handler',()=>{
  // Inline on* attributes run in global scope, where `state` and `saveState`
  // — both lexical inside the page's script block — do not exist. The handler
  // has to go through a function declaration, which does reach window.
  const h=w.document.querySelector('#wl-fool-conv details').getAttribute('ontoggle');
  assert.ok(/^atRollupToggle\(/.test(h||''),'handler is '+h);
  assert.strictEqual(typeof w.atRollupToggle,'function',
    'the handler names something the page cannot call');
});

console.log(fails?('\n'+fails+' failing'):'\nall green');
process.exit(fails?1:0);
