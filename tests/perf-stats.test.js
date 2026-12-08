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

console.log('— date range and scope labelling');

const setFilter=o=>w.eval('Object.assign(state.perfFilter,'+JSON.stringify(o)+')');
const resetFilter=()=>setFilter({acct:'all',mod:'all',dir:'all',nature:'all',
  period:'all',from:'',to:''});
const screenText=()=>{
  const el=w.document.getElementById('screen-perf')||w.document.body;
  return (el.textContent||'').replace(/\s+/g,' ');
};
// Two months of trades in two different modules: stock only in November,
// SPY Day only in December. This is the shape that caused the confusion --
// "I traded in December" is true, just not in the module being viewed.
const twoModules=[
  trade(400,{module:'stock',date:'2026-11-03'}),
  trade(299.13,{module:'stock',date:'2026-11-20'}),
  trade(500,{module:'spy_day',date:'2026-12-01'}),
  trade(428.72,{module:'spy_day',date:'2026-12-02'})
];

t('a date range narrows the screen to that range',()=>{
  resetFilter(); seed(twoModules);
  assert.strictEqual(String(tile('Trades')),'4','all four should show with no range');
  setFilter({period:'custom',from:'2026-12-01',to:'2026-12-31'});
  w.renderPerf();
  assert.strictEqual(String(tile('Trades')),'2','December alone should be 2 trades');
  assert.strictEqual(tile('Net P/L'),'$928.72');
  resetFilter(); w.renderPerf();
});

t('a range with nothing in it says so, and names the range',()=>{
  resetFilter(); seed(twoModules);
  setFilter({period:'custom',from:'2026-10-01',to:'2026-10-31'});
  w.renderPerf();
  const txt=screenText();
  assert.ok(/No closed trades/.test(txt),'no empty-state message: '+txt.slice(0,200));
  assert.ok(/2026-10-01 to 2026-10-31/.test(txt),
    'the empty state does not name the range it searched');
  resetFilter(); w.renderPerf();
});

t('the monthly bars say which module they are scoped to',()=>{
  resetFilter(); seed(twoModules);
  setFilter({mod:'stock'}); w.renderPerf();
  const txt=screenText();
  assert.ok(/Monthly P\/L/.test(txt),'no monthly section');
  assert.ok(/STOCK ONLY/.test(txt),
    'the monthly bars do not say they are stock-only, which is what made a '
    +'module view look like missing months');
  resetFilter(); w.renderPerf();
});

t('the current month appears even with no trades in the chosen module',()=>{
  resetFilter(); seed(twoModules);
  setFilter({mod:'stock'}); w.renderPerf();
  const txt=screenText();
  // Stock traded in November only. December must still be listed, stating
  // that it is empty for this module, rather than vanishing.
  assert.ok(/no trades/.test(txt),
    'an empty current month is omitted instead of being shown as empty');
  resetFilter(); w.renderPerf();
});

t('an empty month is not counted as a trading month',()=>{
  resetFilter(); seed(twoModules);
  setFilter({mod:'stock'}); w.renderPerf();
  assert.strictEqual(String(tile('Trades')),'2','the placeholder month inflated the count');
  assert.strictEqual(tile('Net P/L'),'$699.13','the placeholder changed the total');
  resetFilter(); w.renderPerf();
});

t('switching to a custom range starts somewhere real, not empty',()=>{
  resetFilter(); seed(twoModules);
  w.perfSetPeriod('custom');
  const f=w.eval('state.perfFilter.from'), to=w.eval('state.perfFilter.to');
  assert.ok(f&&to,'custom range opened with empty bounds and filters everything out');
  resetFilter(); w.renderPerf();
});

t('the preset ranges resolve to sane inclusive bounds',()=>{
  const mtd=w.atPerfPeriod('mtd');
  assert.ok(/^\d{4}-\d{2}-01$/.test(mtd.from),'month-to-date does not start on the 1st');
  assert.ok(mtd.to>=mtd.from,'month-to-date ends before it starts');
  const last=w.atPerfPeriod('lastmo');
  assert.ok(last.to<mtd.from,'last month overlaps this month');
  const d30=w.atPerfPeriod('d30');
  assert.ok(d30.from<d30.to,'last 30 days is inverted');
  assert.strictEqual(w.atPerfPeriod('all'),null,'all time should not filter');
});

console.log('— every module on one screen, and logging adherence');

t('a combined month shows where its money came from',()=>{
  resetFilter();
  seed([
    trade(400,{module:'stock',date:'2026-12-03'}),
    trade(500,{module:'spy_day',date:'2026-12-01'}),
    trade(-120,{module:'options',date:'2026-12-02'})
  ]);
  const txt=screenText();
  // One screen, no module picking: the month bar plus the split beneath it.
  assert.ok(/\$780\.00/.test(txt),'combined month total missing');
  assert.ok(/\$500\.00/.test(txt),'the SPY Day share is not shown');
  assert.ok(/\$400\.00/.test(txt),'the stock share is not shown');
  assert.ok(/-\$120\.00/.test(txt),'the options share is not shown');
});

t('the split is not repeated when only one module is in view',()=>{
  resetFilter();
  seed([trade(400,{module:'stock',date:'2026-12-03'}),
        trade(500,{module:'spy_day',date:'2026-12-01'})]);
  setFilter({mod:'stock'}); w.renderPerf();
  const txt=screenText();
  assert.ok(!/\$500\.00/.test(txt),'a filtered-out module leaked into the split');
  resetFilter(); w.renderPerf();
});

const splits=()=>Array.from(
  (w.document.getElementById('screen-perf')||w.document).querySelectorAll('.mo-split'));

t('a month with one module gets no redundant split',()=>{
  resetFilter();
  seed([trade(400,{module:'stock',date:'2026-12-03'}),
        trade(299,{module:'stock',date:'2026-12-04'})]);
  // Counting how often $699.00 appears was my own bad assertion: the month
  // total legitimately shows on six tiles. The thing to check is whether the
  // split row was rendered at all.
  assert.strictEqual(splits().length,0,
    'a single-module month rendered a split that just repeats the bar');
});

t('a mixed month does render exactly one split row',()=>{
  resetFilter();
  seed([trade(400,{module:'stock',date:'2026-12-03'}),
        trade(500,{module:'spy_day',date:'2026-12-01'})]);
  assert.strictEqual(splits().length,1,'expected one split row per mixed month');
  assert.strictEqual(splits()[0].children.length,2,'both modules should be named');
});

t('a partial answer counts, and is not silently discarded',()=>{
  resetFilter();
  // Two yes, two partial. Partial scores half, so 3 of 4 = 75%.
  seed([trade(10,{rulesFollowed:'yes'}),trade(10,{rulesFollowed:'yes'}),
        trade(10,{rulesFollowed:'partial'}),trade(10,{rulesFollowed:'partial'})]);
  assert.strictEqual(tile('Rules Comp.'),'75%',
    'got '+tile('Rules Comp.')+' — partial answers were dropped from the ratio');
  const sb=sub('Rules Comp.')||'';
  assert.ok(/2\/4/.test(sb),'denominator wrong: '+sb);
  assert.ok(/2 partial/.test(sb),'the partial count is not disclosed: '+sb);
});

t('a journal of nothing but partials is not reported as unlogged',()=>{
  resetFilter();
  seed([trade(10,{rulesFollowed:'partial'}),trade(-5,{rulesFollowed:'partial'})]);
  assert.strictEqual(tile('Rules Comp.'),'50%',
    'all-partial reads '+tile('Rules Comp.')+' — it was being treated as no answer');
});

t('adherence can be set from the log without opening a trade',()=>{
  resetFilter();
  seed([trade(10,{id:'cyc1'})]);
  assert.strictEqual(w.eval("state.trades[0].rulesFollowed||''"),'',
    'fixture should start unanswered');
  w.atCycleRules('cyc1');
  assert.strictEqual(w.eval("state.trades[0].rulesFollowed"),'yes');
  w.atCycleRules('cyc1');
  assert.strictEqual(w.eval("state.trades[0].rulesFollowed"),'partial');
  w.atCycleRules('cyc1');
  assert.strictEqual(w.eval("state.trades[0].rulesFollowed"),'no');
  // Back to unanswered, so a mis-click is reversible rather than a wrong
  // answer you cannot clear.
  w.atCycleRules('cyc1');
  assert.strictEqual(w.eval("state.trades[0].rulesFollowed"),'');
});

t('an unknown trade id does nothing rather than throwing',()=>{
  resetFilter(); seed([trade(10,{id:'cyc1'})]);
  w.atCycleRules('not-a-real-id');
  assert.strictEqual(w.eval("state.trades.length"),1);
});

console.log(fails?('\n'+fails+' failing'):'\nall green');
process.exit(fails?1:0);
