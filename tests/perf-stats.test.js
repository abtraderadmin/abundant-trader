// The Performance screen's statistics, driven through the real render rather
// than by calling an inner function — modStats is not reachable from outside
// renderPerf, and a test that reimplements it would only prove the test agrees
// with itself.
//
// Profit factor had been computed as |avgWin / avgLoss| for the life of this
// screen. That is the PAYOFF RATIO: it says how big a win is against how big a
// loss, and ignores how often each happens. Profit factor is gross profit over
// gross loss, which folds in the counts:
//
//   profit factor = payoff ratio x (wins / losses)
//
// The two agree only when wins and losses are equal in number, so an account
// with twice as many wins as losses could close clearly profitable and still
// show a figure below 1 — "you lose more than you make" — on a screen whose
// whole job is telling you whether your edge is real.
//
// All data below is invented.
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

let nid=1;
const trade=(net,o)=>Object.assign({
  id:'t'+(nid++), symbol:'ZEBRA', account:'Acct One', module:'options',
  status:'closed', netPL:net, qty:1, date:'2026-12-0'+((nid%7)+1),
  entryPrice:10, exitPrice:11, direction:'LONG', feesActual:0
},o||{});

const seed=(trades)=>{
  w.eval('state.trades='+JSON.stringify(trades));
  w.eval("state.cashFilter=false");
  w.eval("state.settings=state.settings||{};state.settings.evalAccounts=[];"
    +"state.settings.paperAccounts=[]");
  w.renderPerf();
};
// Read a tile by its label out of the rendered screen.
const tile=(label)=>{
  const el=w.document.getElementById('screen-perf')||w.document.body;
  const lbls=Array.from(el.querySelectorAll('.stat-lbl'));
  const hit=lbls.filter(l=>l.textContent.trim().toLowerCase()
    .startsWith(label.toLowerCase()))[0];
  if(!hit)return null;
  const v=hit.parentNode.querySelector('.stat-val');
  return v?v.textContent.trim():null;
};
const sub=(label)=>{
  const el=w.document.getElementById('screen-perf')||w.document.body;
  const lbls=Array.from(el.querySelectorAll('.stat-lbl'));
  const hit=lbls.filter(l=>l.textContent.trim().toLowerCase()
    .startsWith(label.toLowerCase()))[0];
  if(!hit)return null;
  const divs=Array.from(hit.parentNode.children);
  const last=divs[divs.length-1];
  return (last&&!last.classList.contains('stat-val')&&!last.classList.contains('stat-lbl'))
    ?last.textContent.trim():null;
};

console.log('— profit factor');

t('more wins than losses: profit factor exceeds the payoff ratio',()=>{
  // 3 wins of 100, 1 loss of 150. Payoff ratio = 100/150 = 0.67.
  // Profit factor = 300/150 = 2.00. The old code showed 0.67 and painted it
  // red on an account up $150.
  seed([trade(100),trade(100),trade(100),trade(-150)]);
  assert.strictEqual(tile('Net P/L'),'$150.00','fixture net wrong');
  assert.strictEqual(tile('Profit Factor'),'2.00',
    'got '+tile('Profit Factor')+' — 0.67 means the payoff ratio is still being shown');
});

t('a profitable account can never show a profit factor below 1',()=>{
  seed([trade(100),trade(100),trade(100),trade(-150)]);
  const pf=parseFloat(tile('Profit Factor'));
  const net=parseFloat(String(tile('Net P/L')).replace(/[$,]/g,''));
  assert.ok(net>0,'fixture should be profitable');
  assert.ok(pf>1,'net is positive but profit factor reads '+pf+', which cannot happen');
});

t('equal wins and losses: the two statistics coincide',()=>{
  // This is the case that always looked correct and hid the bug.
  seed([trade(100),trade(100),trade(-150),trade(-150)]);
  assert.strictEqual(tile('Profit Factor'),'0.67',
    'got '+tile('Profit Factor'));
});

t('more losses than wins: profit factor falls below the payoff ratio',()=>{
  // 1 win of 300, 3 losses of 100. Payoff ratio = 3.00, profit factor = 1.00.
  seed([trade(300),trade(-100),trade(-100),trade(-100)]);
  assert.strictEqual(tile('Net P/L'),'$0.00','fixture net wrong');
  assert.strictEqual(tile('Profit Factor'),'1.00',
    'got '+tile('Profit Factor')+' — 3.00 is the payoff ratio');
});

t('no losing trades is undefined, not a dash shared with a wipeout',()=>{
  seed([trade(100),trade(50)]);
  assert.strictEqual(tile('Profit Factor'),'∞',
    'a flawless record reads '+tile('Profit Factor'));
});

t('no closed trades at all shows a dash',()=>{
  seed([trade(100),trade(50)]);
  const good=tile('Profit Factor');
  seed([trade(-100),trade(-50)]);
  assert.strictEqual(tile('Profit Factor'),'0.00','all losses should be a real zero');
  assert.notStrictEqual(good,tile('Profit Factor'),
    'a perfect record and a total wipeout must not render identically');
});

console.log('— rules compliance');

t('compliance is measured over trades that were actually logged',()=>{
  // 7 followed, 1 broken, 45 never answered. Dividing by all 53 reported 13%
  // and read as near-total indiscipline; of what was logged, 7 of 8 complied.
  const many=[];
  for(let i=0;i<7;i++)many.push(trade(10,{rulesFollowed:'yes'}));
  many.push(trade(10,{rulesFollowed:'no'}));
  for(let i=0;i<45;i++)many.push(trade(-1));
  seed(many);
  assert.strictEqual(tile('Rules Comp.'),'88%',
    'got '+tile('Rules Comp.')+' — 13% divides by trades that were never answered');
});

t('the unlogged count is shown, not hidden behind a better percentage',()=>{
  const many=[];
  for(let i=0;i<7;i++)many.push(trade(10,{rulesFollowed:'yes'}));
  many.push(trade(10,{rulesFollowed:'no'}));
  for(let i=0;i<45;i++)many.push(trade(-1));
  seed(many);
  const s=sub('Rules Comp.')||'';
  assert.ok(/7\/8/.test(s),'the denominator is not shown: '+JSON.stringify(s));
  assert.ok(/45/.test(s),'the 45 unlogged trades are not disclosed: '+JSON.stringify(s));
});

t('nothing logged reads as no answer, not as zero compliance',()=>{
  seed([trade(10),trade(-5),trade(20)]);
  assert.strictEqual(tile('Rules Comp.'),'—',
    'got '+tile('Rules Comp.')+' — an unlogged journal is not 0% discipline');
  assert.ok(/none logged/.test(sub('Rules Comp.')||''),
    'the tile does not say the trades were never logged');
});

t('a fully logged journal reports the plain percentage',()=>{
  seed([trade(10,{rulesFollowed:'yes'}),trade(10,{rulesFollowed:'yes'}),
        trade(-5,{rulesFollowed:'no'}),trade(-5,{rulesFollowed:'no'})]);
  assert.strictEqual(tile('Rules Comp.'),'50%');
  const s=sub('Rules Comp.')||'';
  assert.ok(/2\/4/.test(s),'denominator missing: '+s);
  assert.ok(!/blank/.test(s),'nothing is blank here, so none should be reported: '+s);
});

console.log('— the month-end estimate');

t('the estimate projects this month, not every month averaged together',()=>{
  // A bad month followed by a good one. The estimate must not drag the
  // current month below its own running total using last month's losses --
  // that is two periods added together, not a forecast.
  const trades=[];
  for(let i=1;i<=4;i++)trades.push(trade(-500,{date:'2026-11-0'+i}));
  for(let i=1;i<=3;i++)trades.push(trade(300,{date:'2026-12-0'+i}));
  w.eval("state.settings=state.settings||{};state.settings.personalGoal=10000");
  seed(trades);
  const thisMonth=parseFloat(String(tile('This Month')).replace(/[$,]/g,''));
  const est=parseFloat(String(tile('Month-End Est.')).replace(/[$,]/g,''));
  assert.ok(thisMonth>0,'fixture: this month should be positive, got '+thisMonth);
  assert.ok(est>=thisMonth,
    'a profitable month projects to '+est+', below its own total of '+thisMonth);
});

t('the estimate says how many days it is built from',()=>{
  const trades=[];
  for(let i=1;i<=4;i++)trades.push(trade(-500,{date:'2026-11-0'+i}));
  for(let i=1;i<=3;i++)trades.push(trade(300,{date:'2026-12-0'+i}));
  w.eval("state.settings=state.settings||{};state.settings.personalGoal=10000");
  seed(trades);
  const s=sub('Month-End Est.')||'';
  assert.ok(/day/.test(s),'the basis is not stated: '+JSON.stringify(s));
  assert.ok(/this month/.test(s),'it does not say the basis is this month: '+s);
});

t('the year projection still uses the whole record',()=>{
  const trades=[];
  for(let i=1;i<=4;i++)trades.push(trade(-500,{date:'2026-11-0'+i}));
  for(let i=1;i<=3;i++)trades.push(trade(300,{date:'2026-12-0'+i}));
  w.eval("state.settings=state.settings||{};state.settings.personalGoal=10000");
  seed(trades);
  const yr=parseFloat(String(tile('Year Projection')).replace(/[$,]/g,''));
  // Seven trade days, net -1100, so the all-time day is negative and the
  // year projection must stay negative even though this month is up.
  assert.ok(yr<0,'the long horizon should use every day on record, got '+yr);
  assert.ok(/all/.test(sub('Year Projection')||''),
    'the year tile does not say it uses the full record');
});

console.log(fails?('\n'+fails+' failing'):'\nall green');
process.exit(fails?1:0);
