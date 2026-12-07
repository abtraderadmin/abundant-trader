// The five Motley Fool service scorecards, and the only ordering that makes a
// 300-name list usable: where the services AGREE.
//
// Fool's own "Times Rec'd" column cannot answer that. It is one Fool-wide
// number stamped on every service's row, so the same name reads the same
// figure on each scorecard and the column says nothing about which services
// hold it. The two counts that matter are built from the rows:
//
//   services     which of the five scorecards carry the name at all
//   foolSvcRecs  how many times each one has re-called it
//
// Those are different kinds of conviction and the tiers keep them apart:
// several teams arriving independently at one name outranks one team
// repeating itself, however many times it repeats.
//
// Everything below is invented. No real holding, account or balance appears.
const fs=require('fs'),path=require('path'),assert=require('assert');
const {JSDOM,VirtualConsole}=require('jsdom');
// Arrays that come back from the page live in jsdom's realm, so
// deepStrictEqual rejects them as "same structure, not reference-equal" even
// when every element matches. Compare them by value instead.
const eqList=(got,want,msg)=>assert.strictEqual(
  Array.from(got||[]).join(','),want.join(','),(msg||'')+' got ['+Array.from(got||[])+']');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,
  url:'https://localhost/',virtualConsole:new VirtualConsole()});
const w=dom.window;
w.HTMLElement.prototype.scrollIntoView=function(){};

let fails=0;
const t=(name,fn)=>{ try{ fn(); console.log('  ok   '+name); }
  catch(e){ fails++; console.log('  FAIL '+name+'\n       '+(e.message||e)); } };

const HEAD='"Symbol","Action","Rec Date","price","Fool 5Y","Market Cap",'
  +'"Adj. Rec. Price","totalReturns","Return vs. S&P 500","cmaTagLabel",'
  +'"Times Rec\'d","Sector","1Y Rev. Growth","Beta","P/E Ratio","1Y FCF Growth",'
  +'"Div Yield","Div Rate","Gross Margin","Change %"';
// One scorecard row. `tr` is Fool's global Times Rec'd, deliberately set to a
// number that has nothing to do with how many of these five hold the name.
const row=(sym,act,date,f5y,tr,sector)=>
  ['"'+sym+'"','"'+act+'"','"'+date+'T18:00:00Z"','"100.00"','"'+f5y+'"','"1000"',
   '"80.00"','"25.0"','"10.0"','"Moderate"','"'+tr+'"','"'+sector+'"',
   '"5.0"','"1.0"','"20.0"','"5.0"','"0"','"0"','"50.0"','"0.5"'].join(',');
const csv=(...rows)=>[HEAD].concat(rows).join('\n');

const reset=()=>{ w.eval('state.discoveries=[]'); };
const file=(code,text)=>w.atFoolScorecardCommit(w.oreParseFoolScorecard(text,code));
const board=f=>w.atFoolConviction(f||'');
const find=(C,sym)=>C.t1.concat(C.t2,C.t3).filter(r=>r.symbol===sym)[0];

console.log('— parsing a scorecard export');

t('a scorecard yields one entry per symbol, not one per dated row',()=>{
  const rows=w.oreParseFoolScorecard(csv(
    row('ZEBRA','Buy','2026-01-05',80,14,'Industrials'),
    row('ZEBRA','Buy','2024-03-02',80,14,'Industrials'),
    row('ZEBRA','Buy','2022-06-11',80,14,'Industrials'),
    row('QUILL','Buy','2026-02-02',70,3,'Health Care')),'SA');
  assert.strictEqual(rows.length,2,'got '+rows.length+' entries');
  const z=rows.filter(r=>r.ticker==='ZEBRA')[0];
  assert.strictEqual(z.foolSvcRecs.SA,3,'re-call count: '+z.foolSvcRecs.SA);
  eqList(z.services,['SA'],'services');
});

t('no entry, stop or target is invented from a thesis',()=>{
  const rows=w.oreParseFoolScorecard(csv(
    row('ZEBRA','Buy','2026-01-05',80,14,'Industrials')),'SA');
  const z=rows[0];
  assert.strictEqual(z.entry,null); assert.strictEqual(z.stop,null);
  assert.strictEqual(z.target1,null);
  assert.strictEqual(z.ruleset,'fool','a Fool call must carry the no-levels ruleset');
});

t('the newest row decides the action, not the first one read',()=>{
  const rows=w.oreParseFoolScorecard(csv(
    row('ZEBRA','Buy','2022-06-11',80,14,'Industrials'),
    row('ZEBRA','Reduce','2026-01-05',80,14,'Industrials')),'SA');
  assert.strictEqual(rows[0].action,'REDUCE','a stale Buy overwrote a current Reduce');
  // A Reduce is trimming a long, not shorting it, so the direction stays LONG
  // and the action is what carries the instruction. Asserting SHORT here was
  // my own error about what the word means.
  assert.strictEqual(rows[0].direction,'LONG');
});

t('a dual-class cell files both tickers',()=>{
  const rows=w.oreParseFoolScorecard(csv(
    row('ZEBRA, ZEBRB','Buy','2026-01-05',80,14,'Industrials')),'SA');
  eqList(rows.map(r=>r.ticker).sort(),['ZEBRA','ZEBRB'],'tickers');
});

t('a CSV that is not a scorecard is refused, not mangled',()=>{
  assert.strictEqual(w.oreParseFoolScorecard('Date,Qty,Price\n2026-01-01,5,10','SA').length,0);
  assert.strictEqual(w.oreParseFoolScorecard(csv(
    row('ZEBRA','Buy','2026-01-05',80,14,'Industrials')),'NOPE').length,0,
    'an unknown service code must parse nothing');
});

t('a filename names its service, and an ambiguous one names none',()=>{
  assert.strictEqual(w.atFoolSvcFromFilename('hidden_Gems_table-scorecard.csv'),'HG');
  assert.strictEqual(w.atFoolSvcFromFilename('x-stock_Advisor_table.csv'),'SA');
  assert.strictEqual(w.atFoolSvcFromFilename('epic_table-scorecard.csv'),'EV');
  assert.strictEqual(w.atFoolSvcFromFilename('Orders_11-20.csv'),'',
    'a broker export must not be read as a scorecard');
});

console.log('— merging five services into one list');

t('importing a second service ADDS to a shared name, never replaces it',()=>{
  reset();
  file('SA',csv(row('ZEBRA','Buy','2026-01-05',80,14,'Industrials')));
  file('RB',csv(row('ZEBRA','Buy','2025-04-04',80,14,'Industrials'),
                row('ZEBRA','Buy','2023-04-04',80,14,'Industrials')));
  const z=find(board(),'ZEBRA');
  assert.strictEqual(z.svcCount,2,'services lost on merge: '+z.svcs);
  eqList(Array.from(z.svcs).sort(),['RB','SA'],'services');
  assert.strictEqual(z.repMax,2,'repMax '+z.repMax);
  assert.strictEqual(z.repTotal,3,'repTotal '+z.repTotal);
});

t('re-importing the same service refreshes its count, not doubles it',()=>{
  reset();
  const sa=csv(row('ZEBRA','Buy','2026-01-05',80,14,'Industrials'),
               row('ZEBRA','Buy','2024-01-05',80,14,'Industrials'));
  file('SA',sa); file('SA',sa); file('SA',sa);
  const z=find(board(),'ZEBRA');
  assert.strictEqual(z.repMax,2,'count grew on re-import: '+z.repMax);
  assert.strictEqual(z.svcCount,1,'services duplicated: '+z.svcs);
});

t('one name is one row however many services and directions it carries',()=>{
  reset();
  file('SA',csv(row('ZEBRA','Reduce','2026-01-05',80,14,'Industrials')));
  file('RB',csv(row('ZEBRA','Buy','2026-02-05',80,14,'Industrials')));
  const C=board();
  assert.strictEqual(C.total,1,'a Reduce and a Buy split into '+C.total+' rows');
  assert.strictEqual(find(C,'ZEBRA').svcCount,2);
});

t('a thesis that was passed on stays passed on through a refresh',()=>{
  reset();
  const sa=csv(row('ZEBRA','Buy','2026-01-05',80,14,'Industrials'));
  file('SA',sa);
  // 'rejected' is the app's status. Setting 'reject' here is what let the
  // mismatched comparison in the commit path pass unnoticed.
  w.oreSetDiscoveryStatus(w.eval("state.discoveries.filter(function(d){return d.ticker==='ZEBRA';})[0].id"),'rejected');
  file('SA',sa);
  assert.ok(find(board(),'ZEBRA').rejected,'a refresh put a rejected name back');
});

console.log('— the ordering that decides what gets looked at first');

t('two services agreeing outranks one service repeating itself',()=>{
  reset();
  // AGREED: two services, one call each. LOUD: one service, five calls.
  file('SA',csv(row('AGREED','Buy','2026-01-05',60,2,'Industrials')));
  file('RB',csv(row('AGREED','Buy','2026-01-06',60,2,'Industrials')));
  file('HG',csv(row('LOUD','Buy','2026-01-05',95,9,'Information Technology'),
                row('LOUD','Buy','2025-01-05',95,9,'Information Technology'),
                row('LOUD','Buy','2024-01-05',95,9,'Information Technology'),
                row('LOUD','Buy','2023-01-05',95,9,'Information Technology'),
                row('LOUD','Buy','2022-01-05',95,9,'Information Technology')));
  const C=board();
  eqList(C.t1.map(r=>r.symbol),['AGREED'],'tier 1');
  eqList(C.t2.map(r=>r.symbol),['LOUD'],'tier 2');
  // A higher Fool score must not promote a name out of its tier.
  assert.ok(find(C,'LOUD').fool5y>find(C,'AGREED').fool5y,'fixture is wrong');
});

t('a single call by a single service is the bottom tier',()=>{
  reset();
  file('SA',csv(row('ONCE','Buy','2026-01-05',99,20,'Industrials')));
  const C=board();
  assert.strictEqual(C.t1.length,0); assert.strictEqual(C.t2.length,0);
  eqList(C.t3.map(r=>r.symbol),['ONCE'],
    'a 99-rated single call must not jump the queue:');
});

t("Fool's Times Rec'd is carried but never used as the service count",()=>{
  reset();
  // Times Rec'd says 20 on both rows; only one of the five services holds it.
  file('SA',csv(row('ONCE','Buy','2026-01-05',70,20,'Industrials')));
  const z=find(board(),'ONCE');
  assert.strictEqual(z.d.timesRecd,20,"Times Rec'd was dropped");
  assert.strictEqual(z.svcCount,1,'Times Rec\'d leaked into the service count');
  assert.strictEqual(z.repMax,1,"Times Rec'd leaked into the re-call count");
});

t('tier 1 is ordered by services first, then total calls, then Fool score',()=>{
  reset();
  file('SA',csv(row('THREE','Buy','2026-01-05',10,1,'Industrials'),
                row('TWOHI','Buy','2026-01-05',90,1,'Industrials'),
                row('TWOLO','Buy','2026-01-05',20,1,'Industrials')));
  file('RB',csv(row('THREE','Buy','2026-01-05',10,1,'Industrials'),
                row('TWOHI','Buy','2026-01-05',90,1,'Industrials'),
                row('TWOLO','Buy','2026-01-05',20,1,'Industrials')));
  file('HG',csv(row('THREE','Buy','2026-01-05',10,1,'Industrials')));
  const C=board();
  eqList(C.t1.map(r=>r.symbol),['THREE','TWOHI','TWOLO'],'order');
});

t('every name lands in exactly one tier',()=>{
  reset();
  file('SA',csv(row('AAA','Buy','2026-01-05',80,1,'Industrials'),
                row('BBB','Buy','2026-01-05',80,1,'Industrials'),
                row('BBB','Buy','2024-01-05',80,1,'Industrials'),
                row('CCC','Buy','2026-01-05',80,1,'Industrials')));
  file('RB',csv(row('CCC','Buy','2026-01-05',80,1,'Industrials')));
  const C=board();
  assert.strictEqual(C.t1.length+C.t2.length+C.t3.length,C.total);
  assert.strictEqual(C.total,3);
  eqList(C.t1.map(r=>r.symbol),['CCC'],'tier 1');
  eqList(C.t2.map(r=>r.symbol),['BBB'],'tier 2');
  eqList(C.t3.map(r=>r.symbol),['AAA'],'tier 3');
});

console.log('— the per-service view');

t('filtering to one service narrows the list but keeps the true counts',()=>{
  reset();
  file('SA',csv(row('BOTH','Buy','2026-01-05',80,1,'Industrials'),
                row('SAONLY','Buy','2026-01-05',80,1,'Industrials')));
  file('DI',csv(row('BOTH','Buy','2026-01-05',80,1,'Industrials')));
  const di=board('DI');
  assert.strictEqual(di.total,1,'DI view shows '+di.total+' names');
  eqList(di.t1.map(r=>r.symbol),['BOTH'],'DI tier 1');
  assert.strictEqual(di.t1[0].svcCount,2,
    'under a DI filter the name must still read both services it is on');
  assert.strictEqual(board('').total,2,'the unfiltered view lost a name');
});

t('the chips count every service, not just the filtered one',()=>{
  reset();
  file('SA',csv(row('BOTH','Buy','2026-01-05',80,1,'Industrials'),
                row('SAONLY','Buy','2026-01-05',80,1,'Industrials')));
  file('DI',csv(row('BOTH','Buy','2026-01-05',80,1,'Industrials')));
  const C=board('DI');
  assert.strictEqual(C.svcCounts.SA,2,'SA chip reads '+C.svcCounts.SA+', expected 2');
  assert.strictEqual(C.svcCounts.DI,1);
});

console.log('— the board on screen');

t('the board names both tiers and is empty before anything is imported',()=>{
  reset();
  assert.strictEqual(w.atFoolConvictionHtml(),'','an empty board must render nothing');
  file('SA',csv(row('AGREED','Buy','2026-01-05',80,1,'Industrials')));
  file('RB',csv(row('AGREED','Buy','2026-01-05',80,1,'Industrials')));
  const h=w.atFoolConvictionHtml();
  assert.ok(h.indexOf('ON TWO OR MORE SERVICES')>=0,'tier 1 heading missing');
  assert.ok(h.indexOf('RE-CALLED 2+')>=0,'tier 2 heading missing');
  assert.ok(h.indexOf('AGREED')>=0,'the name is not on the board');
  assert.ok(h.indexOf('2\u00d7svc')>=0,'the service count is not shown');
});

t('a name you own appears once, in the owned block, and not in the tiers',()=>{
  reset();
  w.eval("state.stockHoldings={a1:{acctName:'Test Brokerage',positions:["
    +"{symbol:'AGREED',qty:4,totalCost:100,value:120,totalGain:20,totalGainPct:20}]}}");
  file('SA',csv(row('AGREED','Buy','2026-01-05',80,1,'Industrials')));
  file('RB',csv(row('AGREED','Buy','2026-01-05',80,1,'Industrials')));
  const h=w.atFoolConvictionHtml();
  assert.ok(h.indexOf('FOOL NAMES YOU OWN')>=0,'no owned block');
  assert.ok(h.indexOf('Test Brokerage')>=0,'the account holding it is not named');
  // The whole point of folding the two panels together: one name, one place.
  const hits=(h.match(/>AGREED</g)||[]).length;
  assert.strictEqual(hits,1,'AGREED appears '+hits+' times on the board');
  // It is on two services, but it is owned, so the tier that would have shown
  // it reports nothing left to look at.
  assert.ok(h.indexOf('ON TWO OR MORE SERVICES</span><span style="font-size:10px;'
    +'font-family:var(--mono);color:var(--gold)">0<')>=0
    ||/ON TWO OR MORE SERVICES<\/span><span[^>]*>0</.test(h),
    'the tier count still includes the name you own');
  w.eval('state.stockHoldings={}');
});

t('the owned block totals value and gain across every account',()=>{
  reset();
  w.eval("state.stockHoldings={"
    +"a1:{acctName:'Brokerage A',positions:["
    +"{symbol:'AGREED',qty:4,totalCost:100,value:120,totalGain:20,totalGainPct:20}]},"
    +"a2:{acctName:'Brokerage B',positions:["
    +"{symbol:'AGREED',qty:2,totalCost:50,value:80,totalGain:30,totalGainPct:60},"
    +"{symbol:'OTHER',qty:1,totalCost:200,value:150,totalGain:-50,totalGainPct:-25}]}}");
  file('SA',csv(row('AGREED','Buy','2026-01-05',80,1,'Industrials'),
                row('OTHER','Buy','2026-01-05',70,1,'Industrials')));
  const h=w.atFoolConvictionHtml();
  // 120 + 80 + 150 held; gain 20 + 30 - 50 = 0 on cost 350.
  assert.ok(h.indexOf('$350.00')>=0,'value total wrong or missing');
  assert.ok(h.indexOf('+$0.00')>=0,'gain total wrong or missing');
  assert.ok(h.indexOf('Brokerage A')>=0&&h.indexOf('Brokerage B')>=0,
    'a name held in two accounts must name both');
  w.eval('state.stockHoldings={}');
});

t('a sell call on something held is stated before anything unowned',()=>{
  reset();
  w.eval("state.stockHoldings={a1:{acctName:'Brokerage A',positions:["
    +"{symbol:'DROPME',qty:3,totalCost:300,value:200,totalGain:-100,totalGainPct:-33}]}}");
  // Declared with const further down the file, so it is not in scope yet --
  // the New Recs row is built inline here instead.
  w.eval('state.discoveries.unshift('+JSON.stringify({
    id:98,ticker:'DROPME',source:'motley_fool',ruleset:'fool',status:'watch',
    action:'SELL',actionSrc:'newrecs',actionDate:'2026-11-10',
    alertDate:'2026-11-10',services:['SA']})+')');
  file('SA',csv(row('DROPME','Buy','2022-01-05',70,1,'Industrials')));
  file('RB',csv(row('KEEPME','Buy','2026-01-05',90,1,'Industrials')));
  file('HG',csv(row('KEEPME','Buy','2026-01-05',90,1,'Industrials')));
  const h=w.atFoolConvictionHtml();
  const iSell=h.indexOf('Fool has called');
  const iTiers=h.indexOf('ON TWO OR MORE SERVICES');
  assert.ok(iSell>0,'the sell call is not stated');
  assert.ok(iSell<iTiers,'a sell on a position you hold must come before new ideas');
  w.eval('state.stockHoldings={}');
});

t('the board survives a record with no services recorded',()=>{
  reset();
  w.eval("state.discoveries=[{id:1,ticker:'OLDREC',source:'motley_fool',"
    +"status:'watch',action:'BUY'}]");
  const C=board();
  assert.strictEqual(C.total,1,'a pre-scorecard Fool row vanished');
  eqList(C.t3.map(r=>r.symbol),['OLDREC'],
    'a row with no service list belongs in the bottom tier, not crashing the board:');
  assert.ok(w.atFoolConvictionHtml().indexOf('OLDREC')>=0);
});

console.log('— when the two Fool feeds disagree');

// The New Recs page carries the current call. A scorecard row carries the
// action of that recommendation, which can be years old: a name Fool told you
// to sell last month can still read "Buy" on a scorecard dated 2022. The newer
// call has to win, or the board presents a sell as a multi-service buy.
const newRec=(sym,act,date,svc)=>{
  w.eval('state.discoveries.unshift('+JSON.stringify({
    id:99,ticker:sym,source:'motley_fool',ruleset:'fool',status:'watch',
    action:act,actionSrc:'newrecs',actionDate:date,alertDate:date,
    services:[svc]})+')');
};

t('a New Recs sell is not overwritten by an older scorecard buy',()=>{
  reset();
  newRec('ZEBRA','SELL','2026-11-10','SA');
  file('HG',csv(row('ZEBRA','Buy','2022-09-01',69,15,'Information Technology')));
  const z=find(board(),'ZEBRA');
  assert.strictEqual(z.action,'SELL','the stale scorecard buy won: '+z.action);
  assert.strictEqual(z.d.actionSrc,'newrecs');
  assert.strictEqual(z.d.scorecardAction,'BUY','the scorecard view was discarded');
});

t('the disagreement is stated on the row, not quietly resolved',()=>{
  reset();
  newRec('ZEBRA','SELL','2026-11-10','SA');
  file('HG',csv(row('ZEBRA','Buy','2022-09-01',69,15,'Information Technology')));
  const z=find(board(),'ZEBRA');
  assert.ok(z.conflict,'no conflict recorded');
  assert.ok(z.conflict.indexOf('BUY')>=0&&z.conflict.indexOf('SELL')>=0,
    'the conflict text must name both calls: '+z.conflict);
  const h=w.atFoolConvictionHtml();
  assert.ok(h.indexOf('New Recs called SELL')>=0,'the board does not show the conflict');
});

t('a scorecard row that is genuinely newer does win',()=>{
  reset();
  newRec('ZEBRA','SELL','2024-01-01','SA');
  file('HG',csv(row('ZEBRA','Buy','2026-06-01',69,15,'Information Technology')));
  const z=find(board(),'ZEBRA');
  assert.strictEqual(z.action,'BUY','a newer scorecard rec must take over: '+z.action);
  assert.strictEqual(z.conflict,'','a superseded call is not a conflict');
});

t('agreement between the feeds raises no warning',()=>{
  reset();
  newRec('ZEBRA','BUY','2026-11-10','SA');
  file('HG',csv(row('ZEBRA','Buy','2022-09-01',69,15,'Information Technology')));
  assert.strictEqual(find(board(),'ZEBRA').conflict,'');
});

t('a sell call still carries the short-side direction after merging',()=>{
  reset();
  newRec('ZEBRA','SELL','2026-11-10','SA');
  file('HG',csv(row('ZEBRA','Buy','2022-09-01',69,15,'Information Technology')));
  const d=w.eval("JSON.stringify(state.discoveries.filter(function(x){return x.ticker==='ZEBRA';})[0])");
  assert.strictEqual(JSON.parse(d).direction,'SHORT');
});

console.log('— the Ranker export, and being able to act on a row');

const RHEAD='"Rank","Symbol","Hidden Gems Superscore","Rulebreakers Superscore",'
  +'"Price","Change %","Fool 5Y","Market Cap","cmaTagLabel","1Y Rev. Growth","Beta",'
  +'"P/E Ratio","1Y FCF Growth","Rec Date","1Y Return","5Y Return","Sector",'
  +'"Div Yield","Gross Margin","Times Rec\'d"';
const rrow=(rank,sym,hg,rb,f5y)=>
  ['"'+rank+'"','"'+sym+'"','"'+hg+'"','"'+rb+'"','"100.00"','"0.5"','"'+f5y+'"',
   '"1000"','"Moderate"','"5.0"','"1.0"','"20.0"','"5.0"','"2026-01-05T18:00:00Z"',
   '"10.0"','"50.0"','"Industrials"','""','"50.0"','"3"'].join(',');
const rcsv=(...rows)=>[RHEAD].concat(rows).join('\n');

t('the Ranker export needs its superscores to be recognised',()=>{
  assert.strictEqual(w.oreParseFoolRanker(rcsv(rrow(1,'ZEBRA',90,85,80))).length,1);
  // A scorecard export also has Rank-ish and Symbol columns; only the Ranker
  // carries the superscores, and mistaking one for the other would wipe the
  // service membership that the whole board is built on.
  assert.strictEqual(w.oreParseFoolRanker(csv(
    row('ZEBRA','Buy','2026-01-05',80,14,'Industrials'))).length,0,
    'a scorecard was parsed as the Ranker');
});

t('the Ranker adds rank and leaves service membership untouched',()=>{
  reset();
  file('SA',csv(row('ZEBRA','Buy','2026-01-05',80,14,'Industrials'),
                row('ZEBRA','Buy','2024-01-05',80,14,'Industrials')));
  file('RB',csv(row('ZEBRA','Buy','2025-01-05',80,14,'Industrials')));
  const before=find(board(),'ZEBRA');
  w.atFoolRankerCommit(w.oreParseFoolRanker(rcsv(rrow(7,'ZEBRA',91,88,80))));
  const after=find(board(),'ZEBRA');
  assert.strictEqual(after.rank,7,'rank not applied: '+after.rank);
  assert.strictEqual(after.svcCount,before.svcCount,'services changed');
  assert.strictEqual(after.repMax,before.repMax,'re-call count changed');
  assert.strictEqual(after.d.hgScore,91); assert.strictEqual(after.d.rbScore,88);
});

t('a name only the Ranker lists is bottom tier, however well ranked',()=>{
  reset();
  file('SA',csv(row('TWOSVC','Buy','2026-01-05',50,1,'Industrials')));
  file('RB',csv(row('TWOSVC','Buy','2026-01-05',50,1,'Industrials')));
  w.atFoolRankerCommit(w.oreParseFoolRanker(rcsv(rrow(1,'RNKONE',99,99,99))));
  const C=board();
  eqList(C.t1.map(r=>r.symbol),['TWOSVC'],'tier 1');
  eqList(C.t3.map(r=>r.symbol),['RNKONE'],
    'a rank-1 name no service of yours holds must not outrank one two services hold:');
});

t('rank breaks a tie that the service counts leave level',()=>{
  reset();
  ['AAA','BBB'].forEach(sym=>{
    file('SA',csv(row(sym,'Buy','2026-01-05',80,1,'Industrials')));
    file('RB',csv(row(sym,'Buy','2026-01-05',80,1,'Industrials')));
  });
  w.atFoolRankerCommit(w.oreParseFoolRanker(
    rcsv(rrow(50,'AAA',80,80,80),rrow(5,'BBB',80,80,80))));
  eqList(board().t1.map(r=>r.symbol),['BBB','AAA'],'better rank must come first');
});

t('an unranked name sorts after a ranked one, not before it',()=>{
  reset();
  ['RANKED','NORANK'].forEach(sym=>{
    file('SA',csv(row(sym,'Buy','2026-01-05',80,1,'Industrials')));
    file('RB',csv(row(sym,'Buy','2026-01-05',80,1,'Industrials')));
  });
  w.atFoolRankerCommit(w.oreParseFoolRanker(rcsv(rrow(100,'RANKED',80,80,80))));
  eqList(board().t1.map(r=>r.symbol),['RANKED','NORANK'],
    'a missing rank must not sort as rank zero:');
});

t('every row can be acted on -- analysed, or passed and undone',()=>{
  reset();
  file('SA',csv(row('ZEBRA','Buy','2026-01-05',80,1,'Industrials')));
  file('RB',csv(row('ZEBRA','Buy','2026-01-05',80,1,'Industrials')));
  const id=find(board(),'ZEBRA').d.id;
  const h=w.atFoolConvictionHtml();
  // A Fool thesis carries no entry, stop or target, so without this the row
  // was a dead end: nothing to click, no way to get levels, no way to buy it.
  assert.ok(h.indexOf('oreAnalyzeDiscovery('+id+')')>=0,'no Analyze action');
  assert.ok(h.indexOf("oreSetDiscoveryStatus("+id+",'rejected')")>=0,'no Pass action');
  w.oreSetDiscoveryStatus(id,'rejected');
  const h2=w.atFoolConvictionHtml();
  assert.ok(h2.indexOf("oreSetDiscoveryStatus("+id+",'watch')")>=0,
    'a passed row offers no way back');
});

console.log('— where a manually typed idea came from');

t('the analyzer offers every registered source and no others',()=>{
  w.oreSourceOptions();
  const sel=w.document.getElementById('ore-src');
  assert.ok(sel,'no source picker on the analyzer');
  const vals=Array.from(sel.options).map(o=>o.value);
  const known=JSON.parse(w.eval('JSON.stringify(Object.keys(AT_SOURCES))'));
  assert.strictEqual(vals.join(','),known.join(','),
    'the picker has drifted from the source registry');
  vals.forEach(v=>assert.ok(w.atRulesetOf({source:v}),v+' resolves to no ruleset'));
});

t('a typed ticker takes the picker, an imported one keeps its service',()=>{
  w.oreSourceOptions();
  w.eval("state.oreAlert=null");
  w.document.getElementById('ore-src').value='mbg';
  assert.strictEqual(w.oreRunSource('ZEBRA').source,'mbg',
    'a hand-typed idea must take the source the user chose');
  w.eval("state.oreAlert={ticker:'ZEBRA',source:'acorn_wealth',ruleset:null}");
  assert.strictEqual(w.oreRunSource('ZEBRA').source,'acorn_wealth',
    "an imported ticker must keep the service it arrived from, not the picker's value");
  // A stale alert for a different ticker must not leak onto this one.
  assert.strictEqual(w.oreRunSource('OTHER').source,'mbg',
    'a leftover alert for another ticker bled into this run');
  w.eval("state.oreAlert=null");
});

t('an unknown source falls back to the analyzer rather than being stored',()=>{
  w.oreSourceOptions();
  w.eval("state.oreManualSource='not_a_real_source'");
  w.document.getElementById('ore-src').value='';
  assert.strictEqual(w.oreRunSource('ZEBRA').source,'analyzer');
  w.eval("state.oreManualSource=null");
});

console.log(fails?('\n'+fails+' failing'):'\nall green');
process.exit(fails?1:0);
