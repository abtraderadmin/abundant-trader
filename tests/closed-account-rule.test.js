// What a closed account does to a total.
//
// It was decided in four places and they disagreed. The Evaluations ring and
// the per-account cards dropped closed accounts; the Futures ring and the
// stats row kept them. So a blown funded account still showed a running total
// while a closed evaluation had already vanished, and nothing on the screen
// added up to anything else on the screen. Two variables, futNet and cashNet,
// were computed WITH the filter and then never used -- the intent was right
// and the wiring was not.
//
// One rule: a closed account stops counting toward a goal, because there is no
// goal left to work toward. Its trades stay in the log and in Performance, and
// what it realised is named under the ribbon rather than quietly dropped.
//
// Figures invented; the shape mirrors a real book.
//
//   node tests/closed-account-rule.test.js

const fs=require('fs'),assert=require('assert'),{JSDOM}=require('jsdom');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/'});
const w=dom.window; w.addEventListener('error',()=>{});
const d=w.document;
let fail=0;
const t=(m,fn)=>{try{fn();console.log('  ok   '+m);}catch(e){fail++;console.log('  FAIL '+m+'\n       '+e.message);}};

const tr=(acct,net,mod)=>({id:acct+net+Math.random(),account:acct,module:mod||'futures',
  date:'2026-11-10',netPL:net,symbol:'MES',status:'closed'});
function seed(){
  w.localStorage.setItem('at_v2',JSON.stringify({
    settings:{
      evalAccounts:['LIVE-1','DEAD-1','DEAD-2','','','','','','',''],
      paAccounts:['PA-LIVE','PA-BLOWN','','',''],
      cashAccounts:['CASH-1'],
      apexAccounts:{
        'LIVE-1'  :{size:50000,dd:2500,firm:'Apex'},
        'DEAD-1'  :{size:50000,dd:2500,firm:'Apex',status:'closed'},
        'DEAD-2'  :{size:50000,dd:2500,firm:'Apex',status:'closed'},
        'PA-LIVE' :{size:50000,dd:2500,firm:'Apex'},
        'PA-BLOWN':{size:50000,dd:2500,firm:'Apex',status:'blown'}},
      accountGoals:{'LIVE-1':3000,'DEAD-1':3000,'DEAD-2':3000},
      personalGoal:10000},
    trades:[
      tr('LIVE-1',500), tr('DEAD-1',3000), tr('DEAD-2',2000),
      tr('PA-LIVE',250), tr('PA-BLOWN',-80),
      tr('CASH-1',120,'spy_day')],
    stockHoldings:{}}));
  w.loadState(); w.renderGoals('goalsRibbon','statsRow');
}
const cards=()=>[...d.querySelectorAll('#goalsRibbon .goal-card')].map(c=>c.textContent);
const card=n=>cards().filter(c=>c.indexOf(n)>=0)[0]||'';
const note=()=>{const e=d.querySelector('#goalsRibbon .goal-closed-note');return e?e.textContent:'';};
const tile=l=>{const e=[...d.querySelectorAll('#statsRow .stat-tile')]
  .filter(x=>x.querySelector('.stat-lbl').textContent.trim()===l)[0];
  return e?e.querySelector('.stat-val').textContent.trim():null;};

console.log('\nevery ring obeys the same rule');
t('live accounts are carded',()=>{
  seed();
  assert.ok(card('LIVE-1'),'LIVE-1 missing');
  assert.ok(card('PA-LIVE'),'PA-LIVE missing');
});
t('closed and blown accounts are not',()=>{
  seed();
  ['DEAD-1','DEAD-2','PA-BLOWN'].forEach(n=>
    assert.strictEqual(card(n),'',n+' still carded'));
});
t('the funded ring drops a blown account instead of carrying its loss',()=>{
  seed();
  const fut=card('Futures');
  assert.ok(fut,'no Futures ring');
  assert(!/-\$80/.test(fut),'PA-BLOWN was the only real futures money; '
    +'the ring used to read -$80.00 because of it');
  assert.match(fut,/\$250\.00/,'PA-LIVE is what is left');
});
t('the evaluations ring counts only the live eval',()=>{
  seed();
  assert.match(card('Evaluations'),/\$500\.00/,
    'DEAD-1 and DEAD-2 hold $5,000 between them and must not be in here');
});

console.log('\nthe stats row agrees with the rings above it');
t('it counts live accounts only, and only funded ones',()=>{
  // Updated: the stats row used to carry LIVE-1 as well, which is an
  // unfunded eval. Sim capital pays out nothing, so counting it moved the
  // figure the business is judged by. Only PA-LIVE is money.
  seed();
  assert.strictEqual(tile('Trades'),'1','PA-LIVE is the only funded account');
  assert.strictEqual(tile('Futures Net P/L'),'$250.00',
    'LIVE-1 is an eval \u2014 its $500 is not income');
});

console.log('\nexcluded is not the same as hidden');
t('the closed total is stated, per account',()=>{
  seed();
  const n=note();
  assert.match(n,/\$4,920\.00/,'3000 + 2000 - 80');
  ['DEAD-1','DEAD-2','PA-BLOWN'].forEach(x=>
    assert.ok(n.indexOf(x)>=0,x+' not named'));
  assert.match(n,/3 closed accounts/);
});
t('and it points at where the money still counts',()=>{
  seed(); assert.match(note(),/Performance/);
});
t('no note at all when nothing is closed',()=>{
  w.localStorage.setItem('at_v2',JSON.stringify({
    settings:{evalAccounts:['LIVE-1'],paAccounts:[],cashAccounts:[],
      apexAccounts:{'LIVE-1':{size:50000,dd:2500,firm:'Apex'}},personalGoal:10000},
    trades:[tr('LIVE-1',500)],stockHoldings:{}}));
  w.loadState(); w.renderGoals('goalsRibbon','statsRow');
  assert.strictEqual(note(),'','nothing excluded, nothing to explain');
});

console.log('\nthe two cuts of the same money are labelled');
t('By area and By account separate the groups',()=>{
  seed();
  const seps=[...d.querySelectorAll('#goalsRibbon .goal-sep')].map(s=>s.textContent);
  assert.strictEqual(seps.length,2,'the rings are module totals AND account '
    +'totals; unlabelled they look like one list that should sum');
  assert.match(seps[0],/By area/);
  assert.match(seps[1],/By account/);
});

console.log(fail?'\n'+fail+' failure(s)':'\nall checks passed');
process.exit(fail?1:0);
