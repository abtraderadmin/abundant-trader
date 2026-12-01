// One discovery row per ticker+direction. Deciding on a setup you already have
// updates that row; it never adds a second.
//
// What this caught: the per-row Watch/Reject buttons unshifted a brand-new
// discovery with a fresh id and never consulted the duplicate flag the bulk-add
// path already honoured. Acorn republishes unchanged ideas week after week, so
// the list grew a copy per import: RWM, BAC, URGN and SDS reached three rows
// each, and the copies disagreed -- URGN read 'watch' on one and 'rejected' on
// another at the same time.
const fs=require('fs'),path=require('path'),assert=require('assert');
const {JSDOM,VirtualConsole}=require('jsdom');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const vc=new VirtualConsole();
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,
  url:'https://localhost/',virtualConsole:vc});
const w=dom.window;
w.HTMLElement.prototype.scrollIntoView=function(){};

let fails=0;
const t=(name,fn)=>{ try{ fn(); console.log('  ok   '+name); }
  catch(e){ fails++; console.log('  FAIL '+name+'\n       '+(e.message||e)); } };

const seed=disc=>{
  w.localStorage.setItem('at_v2',JSON.stringify({
    settings:{cashAccounts:['C1'],stockOptionsAccountValue:40000,
              tradeRiskPct:2,maxLossPerTrade:600,capitalCeiling:1500},
    trades:[], discoveries:disc, importQueue:[]}));
  w.loadState();
  return w.eval('state');
};
const queueItem=(over)=>Object.assign({
  ticker:'SDS',direction:'LONG',entry:55.33,stop:53.83,target:60.83,
  shares:10,pattern:'Flag',source:'acorn_wealth',
  status:'queued',isDuplicate:false,existingDiscovery:null,addAnyway:false
},over||{});

t('a setup already on watch is updated, not duplicated',()=>{
  const S=seed([{id:111,ticker:'SDS',direction:'LONG',status:'watch',
                 entry:50,stop:48,target:55,analysisDate:'2026-11-15'}]);
  S.importQueue=[queueItem()];
  w.oreQueueDecision(0,'watch');
  assert.strictEqual(S.discoveries.length,1,
    'got '+S.discoveries.length+' rows for one setup');
  assert.strictEqual(S.discoveries[0].id,111,'the existing row must keep its id');
  assert.strictEqual(S.discoveries[0].entry,55.33,'the new levels must land');
  assert.strictEqual(S.discoveries[0].firstSeen,'2026-11-15',
    'first seen must survive the refresh');
});

t('a setup previously rejected comes back as the same row',()=>{
  const S=seed([{id:222,ticker:'BAC',direction:'SHORT',status:'rejected',
                 entry:60,stop:63,target:55,analysisDate:'2026-11-15'}]);
  S.importQueue=[queueItem({ticker:'BAC',direction:'SHORT',
                            entry:60.83,stop:63.5,target:55.57})];
  w.oreQueueDecision(0,'watch');
  assert.strictEqual(S.discoveries.length,1,
    'a rejected setup re-imported must reactivate, not add a third copy');
  assert.strictEqual(S.discoveries[0].id,222);
  assert.strictEqual(S.discoveries[0].status,'watch');
});

t('the same direction on the other side is a different setup',()=>{
  const S=seed([{id:333,ticker:'MA',direction:'SHORT',status:'watch',
                 entry:636,stop:670,target:570}]);
  S.importQueue=[queueItem({ticker:'MA',direction:'LONG',
                            entry:650,stop:630,target:700})];
  w.oreQueueDecision(0,'watch');
  assert.strictEqual(S.discoveries.length,2,
    'long and short on one ticker are two setups');
});

t('a genuinely new ticker still gets a row',()=>{
  const S=seed([{id:444,ticker:'MA',direction:'SHORT',status:'watch'}]);
  S.importQueue=[queueItem({ticker:'NVDA'})];
  w.oreQueueDecision(0,'watch');
  assert.strictEqual(S.discoveries.length,2);
  assert.strictEqual(S.discoveries[0].ticker,'NVDA');
});

t('rejecting twice does not pile up rows',()=>{
  const S=seed([]);
  S.importQueue=[queueItem({ticker:'RWM'})];
  w.oreQueueDecision(0,'rejected');
  S.importQueue=[queueItem({ticker:'RWM'})];
  w.oreQueueDecision(0,'rejected');
  S.importQueue=[queueItem({ticker:'RWM'})];
  w.oreQueueDecision(0,'rejected');
  assert.strictEqual(S.discoveries.length,1,
    'three imports of one rejected setup gave '+S.discoveries.length+' rows');
});

t('the dup check sees a setup under any status',()=>{
  const S=seed([{id:555,ticker:'PM',direction:'SHORT',status:'rejected'}]);
  assert.ok(w.oreDupCheck('PM','SHORT'),'a rejected setup must be recognised');
  S.discoveries[0].status='skipped';
  assert.ok(w.oreDupCheck('PM','SHORT'),'a skipped setup must be recognised');
  S.discoveries[0].deleted=true;
  assert.ok(!w.oreDupCheck('PM','SHORT'),'a deleted row must not match');
});

console.log(fails?('\n'+fails+' failure(s)'):'\ndiscovery-dedupe: all green');
process.exit(fails?1:0);
