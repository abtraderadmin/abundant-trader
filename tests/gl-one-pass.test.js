// One Gains & Losses export, one pass.
//
// A single export can hold three different things: sessions the app has never
// seen, sessions it has but recorded wrongly, and positions that are not day
// trades at all. Each had its own button; each handled one third and
// re-rendered; the only sign the work was unfinished was that the staging box
// did not clear. So one file took three rounds and read, every time, as
// though the import had failed twice.
//
// All account names, dates and figures invented.
const fs=require('fs'),path=require('path'),assert=require('assert');
const {JSDOM,VirtualConsole}=require('jsdom');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,
  url:'https://localhost/',virtualConsole:new VirtualConsole()});
const w=dom.window;
w.HTMLElement.prototype.scrollIntoView=function(){};
w.alert=()=>{};

let fails=0;
const t=(name,fn)=>{ try{ fn(); console.log('  ok   '+name); }
  catch(e){ fails++; console.log('  FAIL '+name+'\n       '+(e.message||e)); } };
const ev=s=>w.eval(s);
const J=s=>JSON.parse(w.eval('JSON.stringify('+s+')'));

// cfg-gl-acct is a <select>: assigning a value it has no option for leaves it
// empty, which silently turns every later assertion into "nothing happened".
const pickAcct=(name)=>{
  const d=w.document;
  let sel=d.getElementById('cfg-gl-acct');
  if(!sel){sel=d.createElement('select');sel.id='cfg-gl-acct';d.body.appendChild(sel);}
  if(name&&!Array.from(sel.options).some(o=>o.value===name)){
    const o=d.createElement('option');o.value=name;o.textContent=name;sel.appendChild(o);
  }
  sel.value=name;
  if(name)assert.strictEqual(w.spyGLAcct(),name,'the account did not take');
};

// A file in mid-flight: one new session, one that disagrees, one stock sale.
const stage=()=>{
  ev('state.trades=[{id:"old1",module:"spy_day",date:"2026-12-02",'
    +'account:"CASH-1",netPL:100,grossPL:100,grade:"B",emotion:"calm",'
    +'lesson:"waited for the pullback",thesis:"original note"}]');
  ev('window._spyGLDays=[{date:"2026-12-01",netPL:150,qty:4,symbol:"SPY",'
    +'legs:[{sym:"SPY"}],_dup:false,_off:false,_have:0,_delta:0,_id:null},'
    +'{date:"2026-12-02",netPL:175,qty:6,symbol:"SPY",legs:[{sym:"SPY"}],'
    +'_dup:true,_off:true,_have:100,_delta:75,_id:"old1"}]');
  ev('window._spyGLOthers=[{date:"2026-12-03",symbol:"NVDA",module:"stock",'
    +'qty:10,entry:100,exitPrice:150,netPL:500,raw:"NVDA",held:true,_dup:false}]');
};

console.log('— reading what the file still has to do');

t('the plan separates new, wrong and not-a-day-trade',()=>{
  stage();
  const pl=J('spyGLPlan()');
  assert.strictEqual(pl.fresh.length,1);
  assert.strictEqual(pl.off.length,1);
  assert.strictEqual(pl.others.length,1);
  assert.strictEqual(pl.total,3);
});

t('the correction total is the money that will move, signed',()=>{
  stage();
  assert.strictEqual(J('spyGLPlan()').delta,75);
});

t('rows already in and agreeing are not work',()=>{
  ev('state.trades=[]');
  ev('window._spyGLDays=[{date:"2026-12-02",netPL:100,_dup:true,_off:false,_id:"x"}]');
  ev('window._spyGLOthers=[{date:"2026-12-03",_dup:true}]');
  assert.strictEqual(J('spyGLPlan()').total,0);
});

t('the plan is stated in words before anything is written',()=>{
  stage();
  const words=J('spyGLPlanWords(spyGLPlan())');
  assert.strictEqual(words.length,3);
  assert.match(words.join(' | '),/import 1 new SPY session/);
  assert.match(words.join(' | '),/correct 1 session/);
  assert.match(words.join(' | '),/file 1 stock \/ swing position/);
});

console.log('\u2014 applying the whole file at once');

t('one call does all three',()=>{
  stage();
  ev('window.confirm=function(){return true;}');
  pickAcct('CASH-1');
  ev('spyGLApplyAll()');
  const tr=J('state.trades');
  assert.strictEqual(tr.filter(x=>x.module==='spy_day'&&x.date==='2026-12-01').length,1,
    'the new session did not import');
  assert.strictEqual(tr.filter(x=>x.module==='stock'&&x.symbol==='NVDA').length,1,
    'the stock sale did not file');
  assert.strictEqual(tr.find(x=>x.id==='old1').netPL,175,
    'the wrong session was not corrected');
});

t('a correction keeps the trader\u2019s own record',()=>{
  // Grade, emotion and lesson are the trader's; an import never overwrites them.
  const t0=J('state.trades').find(x=>x.id==='old1');
  assert.strictEqual(t0.grade,'B');
  assert.strictEqual(t0.emotion,'calm');
  assert.strictEqual(t0.lesson,'waited for the pullback');
});

t('the box is cleared afterwards, because the file is finished with',()=>{
  assert.strictEqual(ev('window._spyGLDays'),null);
  assert.strictEqual(ev('window._spyGLOthers'),null);
});

t('declining the confirm writes nothing at all',()=>{
  stage();
  ev('window.confirm=function(){return false;}');
  pickAcct('CASH-1');
  ev('spyGLApplyAll()');
  assert.strictEqual(J('state.trades').length,1,'something was written anyway');
  assert.strictEqual(J('state.trades')[0].netPL,100,'a correction leaked through');
});

t('no account named means nothing is written',()=>{
  stage();
  ev('window.confirm=function(){return true;}');
  pickAcct('');
  ev('spyGLApplyAll()');
  assert.strictEqual(J('state.trades').length,1);
});

console.log('\u2014 the single-step buttons still work on their own');

t('the one-part-at-a-time paths share the same writers',()=>{
  const all=String(ev('spyGLApplyAll'));
  assert.match(all,/spyGLApplyRepairs/);
  assert.match(all,/spyGLApplyFresh/);
  assert.match(all,/spyGLApplyOthers/);
  assert.match(String(ev('spyGLConfirm')),/spyGLApplyFresh/);
  assert.match(String(ev('spyGLRepair')),/spyGLApplyRepairs/);
  assert.match(String(ev('spyGLConfirmOthers')),/spyGLApplyOthers/);
});

t('corrections run before additions, so the duplicate check stays valid',()=>{
  const src=String(ev('spyGLApplyAll'));
  assert.ok(src.indexOf('spyGLApplyRepairs')<src.indexOf('spyGLApplyFresh'),
    'additions run before corrections');
});

t('every handler the panel names is callable from global scope',()=>{
  stage();
  const h=['spyGLApplyAll','spyGLConfirm','spyGLRepair','spyGLConfirmOthers'];
  h.forEach(n=>assert.strictEqual(ev('typeof '+n),'function',n+' is not callable'));
});

console.log(fails?('\n'+fails+' failure(s)'):'\ngl-one-pass: all green');
process.exit(fails?1:0);
