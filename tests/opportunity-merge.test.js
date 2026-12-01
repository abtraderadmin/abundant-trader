// Collapsing the duplicate opportunity rows that were already saved.
//
// Before the import learned to update in place, every re-import of an unchanged
// Acorn idea added a row. Four tickers reached three copies each and the copies
// disagreed -- URGN read 'watch' on one and 'rejected' on another at the same
// time. New duplicates can no longer form; this folds the existing ones.
//
// The rule: newest read wins the levels and the decision, anything an older
// copy knew is carried over, a blank direction joins a directional set only
// when there is exactly one, and first-seen keeps the earliest date.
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
const seed=disc=>{
  w.localStorage.setItem('at_v2',JSON.stringify({
    settings:{cashAccounts:['C1'],maxLossPerTrade:200,capitalCeiling:1500,
              stockOptionsAccountValue:40000,tradeRiskPct:2},
    trades:[],discoveries:disc,importQueue:[]}));
  w.loadState();
  return w.eval('state');
};
const row=o=>Object.assign({status:'watch',source:'acorn_wealth'},o);

t('three copies of one setup become one',()=>{
  const S=seed([
    row({id:1,ticker:'RWM',direction:'LONG',analysisDate:'2026-11-15',entry:13.9,stop:13,target:15}),
    row({id:2,ticker:'RWM',direction:'LONG',analysisDate:'2026-12-01',entry:14.1,stop:13.2,target:15.4}),
    row({id:3,ticker:'RWM',direction:'LONG',analysisDate:'2026-11-23',entry:14.0,stop:13.1,target:15.2})
  ]);
  const plan=w.oreMergeDuplicates();
  assert.strictEqual(S.discoveries.length,1);
  assert.strictEqual(plan.drop.length,2);
  assert.strictEqual(S.discoveries[0].id,2,'the newest read must survive');
  assert.strictEqual(S.discoveries[0].entry,14.1,'and bring its levels');
  assert.strictEqual(S.discoveries[0].firstSeen,'2026-11-15',
    'first seen must be the earliest in the group');
});

t('the newest decision wins a conflict, and is reported',()=>{
  const S=seed([
    row({id:1,ticker:'URGN',direction:'SHORT',status:'watch',   analysisDate:'2026-11-23'}),
    row({id:2,ticker:'URGN',direction:'SHORT',status:'rejected',analysisDate:'2026-12-01'})
  ]);
  const plan=w.oreMergeDuplicates();
  assert.strictEqual(S.discoveries.length,1);
  assert.strictEqual(S.discoveries[0].status,'rejected');
  assert.strictEqual(plan.conflicts.length,1,'a conflict must be reported, not silent');
  assert.strictEqual(plan.conflicts[0].ticker,'URGN');
  // Arrays cross the jsdom realm boundary, so deepStrictEqual on them fails on
  // the prototype rather than the contents. Compare by value.
  assert.strictEqual(Array.from(plan.conflicts[0].others).join(','),'watch');
});

t('nothing an older copy knew is thrown away',()=>{
  const S=seed([
    row({id:1,ticker:'ACCO',direction:'LONG',analysisDate:'2026-11-12',
         optionPlan:{type:'CALL',strike:5.79},atr14:0.28,setup:'Flag'}),
    row({id:2,ticker:'ACCO',direction:'LONG',analysisDate:'2026-12-01',
         entry:5.67,stop:4.97,target:7.33})
  ]);
  w.oreMergeDuplicates();
  const d=S.discoveries[0];
  assert.strictEqual(d.id,2,'newest survives');
  assert.strictEqual(d.entry,5.67,'its own levels stand');
  assert.ok(d.optionPlan&&d.optionPlan.strike===5.79,'the option plan must carry over');
  assert.strictEqual(d.atr14,0.28,'so must the ATR');
  assert.strictEqual(d.setup,'Flag','and the setup name the newer row lacked');
});

t('a newer value is never overwritten by an older one',()=>{
  const S=seed([
    row({id:1,ticker:'MA',direction:'SHORT',analysisDate:'2026-11-23',entry:600,setup:'old'}),
    row({id:2,ticker:'MA',direction:'SHORT',analysisDate:'2026-12-01',entry:636,setup:'new'})
  ]);
  w.oreMergeDuplicates();
  assert.strictEqual(S.discoveries[0].entry,636);
  assert.strictEqual(S.discoveries[0].setup,'new');
});

t('a blank direction joins the only directional set there is',()=>{
  const S=seed([
    row({id:1,ticker:'SDS',direction:'LONG',analysisDate:'2026-12-01',entry:55.3}),
    row({id:2,ticker:'SDS',analysisDate:'2026-11-09',support:53.8,resistance:60.8})
  ]);
  w.oreMergeDuplicates();
  assert.strictEqual(S.discoveries.length,1);
  assert.strictEqual(S.discoveries[0].support,53.8,'the blank row\'s detail carries over');
});

t('a blank direction is left alone when both sides exist',()=>{
  const S=seed([
    row({id:1,ticker:'XYZ',direction:'LONG', analysisDate:'2026-12-01'}),
    row({id:2,ticker:'XYZ',direction:'SHORT',analysisDate:'2026-12-01'}),
    row({id:3,ticker:'XYZ',analysisDate:'2026-11-09'})
  ]);
  w.oreMergeDuplicates();
  assert.strictEqual(S.discoveries.length,3,
    'a blank must not guess between a long and a short');
});

t('long and short on one ticker stay two setups',()=>{
  const S=seed([
    row({id:1,ticker:'MA',direction:'LONG', analysisDate:'2026-12-01'}),
    row({id:2,ticker:'MA',direction:'SHORT',analysisDate:'2026-12-01'})
  ]);
  w.oreMergeDuplicates();
  assert.strictEqual(S.discoveries.length,2);
});

t('a deleted row is not resurrected and does not win',()=>{
  const S=seed([
    row({id:1,ticker:'PM',direction:'SHORT',analysisDate:'2026-12-01',deleted:true}),
    row({id:2,ticker:'PM',direction:'SHORT',analysisDate:'2026-11-23',entry:191})
  ]);
  w.oreMergeDuplicates();
  const live=S.discoveries.filter(d=>!d.deleted);
  assert.strictEqual(live.length,1);
  assert.strictEqual(live[0].id,2,'a tombstoned row must not become the survivor');
});

t('running it twice changes nothing the second time',()=>{
  const S=seed([
    row({id:1,ticker:'GFL',direction:'SHORT',analysisDate:'2026-11-23'}),
    row({id:2,ticker:'GFL',direction:'SHORT',analysisDate:'2026-12-01'})
  ]);
  w.oreMergeDuplicates();
  const n=S.discoveries.length;
  const again=w.oreMergeDuplicates();
  assert.strictEqual(S.discoveries.length,n);
  assert.strictEqual(again.drop.length,0,'idempotent');
});

t('a clean list is left completely alone',()=>{
  const S=seed([
    row({id:1,ticker:'AAA',direction:'LONG'}),
    row({id:2,ticker:'BBB',direction:'SHORT'}),
    row({id:3,ticker:'CCC'})
  ]);
  const plan=w.oreMergeDuplicates();
  assert.strictEqual(plan.drop.length,0);
  assert.strictEqual(S.discoveries.length,3);
});

t('it is gated on work to do, not on a flag',()=>{
  assert.ok(!/oppsMerged|_oreMergedV/.test(html),
    'a flag would skip a backup restored with duplicates still inside it');
});

console.log(fails?('\n'+fails+' failure(s)'):'\nopportunity-merge: all green');
process.exit(fails?1:0);
