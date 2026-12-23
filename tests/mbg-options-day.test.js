// MBG-Options: Day Trades Room candidates, run through this account's gates.
//
// The room already ranks — its Top 10 weights cross-scanner agreement, and the
// Big Move Alarm carries "normal day", which is how far the stock usually
// travels. What the room cannot know is anything about this account. That is
// what these tests cover.
//
// The SPY ±0.40 offsets deliberately do NOT appear here. They are flat for SPY
// and meaningless on a $5 stock. For everything else the class gives the ATR
// rule — as many points out as the stock still has room to travel — and the
// hard consequence that a move already past a normal day is not tradeable.
//
// All tickers and figures invented except the row shapes, which are the room's.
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
const J=s=>JSON.parse(w.eval('JSON.stringify('+s+')'));
const parse=s=>J('mbgParseRoom('+JSON.stringify(s)+')');
const plan=(c,o)=>J('mbgDayPlan('+JSON.stringify(c)+','+JSON.stringify(o||{})+')');

console.log('— reading the room');

t('a Big Move Alarm row yields direction, move, normal day and agreement',()=>{
  const r=parse("4:02\tWYY\t▼ Down 14.5% since the open · normal day 4.3% · "
    +"still making new lows · 2 of Robyn's scanners agree");
  assert.strictEqual(r.length,1);
  assert.strictEqual(r[0].sym,'WYY');
  assert.strictEqual(r[0].dir,'PUT');
  assert.strictEqual(r[0].movedPct,14.5);
  assert.strictEqual(r[0].normalPct,4.3);
  assert.strictEqual(r[0].scanners,2);
  assert.strictEqual(r[0].stillGoing,true);
});

t('an up row is a call',()=>{
  const r=parse("3:58 LSCC ▲ Up 3.5% since the open · normal day 5.4% · "
    +"still making new highs · 2 of Robyn's scanners agree");
  assert.strictEqual(r[0].dir,'CALL');
  assert.strictEqual(r[0].normalPct,5.4);
});

t('"bigger than a normal day" is captured',()=>{
  const r=parse("4:02 WYY ▼ Down 14.5% since the open · normal day 4.3% · "
    +"2 of Robyn's scanners agree · 🔥 Bigger than a normal day");
  assert.strictEqual(r[0].biggerThanNormal,true);
});

t('an All-scanners row yields price and alert count',()=>{
  const r=parse('MP $42.43 2:25 ×61 +14.5%');
  assert.strictEqual(r[0].sym,'MP');
  assert.strictEqual(r[0].price,42.43);
  assert.strictEqual(r[0].alerts,61);
  assert.strictEqual(r[0].dir,'CALL');
});

t('a Top 10 row yields price and direction',()=>{
  const r=parse('#1 HIW Other · $30.00 +4.7% last 15 min');
  assert.strictEqual(r[0].sym,'HIW');
  assert.strictEqual(r[0].price,30);
  assert.strictEqual(r[0].dir,'CALL');
});

t('the same ticker pasted twice is kept once',()=>{
  const r=parse('MP $42.43 2:25 ×61 +14.5%\nMP $42.40 2:26 ×62 +14.4%');
  assert.strictEqual(r.length,1);
});

t('prose and blank lines yield nothing',()=>{
  assert.strictEqual(parse('Good afternoon.\nBuyers are in control.\n\n').length,0);
});

console.log('— what the stock can still reach');

t('room left is a normal day less what has already moved',()=>{
  const r=J('mbgRoomLeft(2,5)');
  assert.strictEqual(r.leftPct,3);
  assert.strictEqual(r.usedPct,40);
  assert.strictEqual(r.spent,false);
});

t('a move past a normal day has no room left',()=>{
  const r=J('mbgRoomLeft(14.5,4.3)');
  assert.strictEqual(r.leftPct,0);
  assert.strictEqual(r.spent,true);
});

t('the strike sits as far out as the room left, in points',()=>{
  // The class's own example: moves ~5 a day, already moved 2, look ~3 out.
  const p=plan({sym:'AAA',dir:'CALL',price:100,movedPct:2,normalPct:5});
  assert.strictEqual(p.roomLeftPts,3);
  assert.strictEqual(p.strike,103);
});

t('a put reaches downward',()=>{
  const p=plan({sym:'BBB',dir:'PUT',price:100,movedPct:2,normalPct:5});
  assert.strictEqual(p.strike,97);
  assert.strictEqual(p.reachTarget,97);
});

console.log('— the gate that matters most');

t('a spent move is BLOCKED, with the class\u2019s reason',()=>{
  // WYY: down 14.5% on a 4.3% normal day. Nothing left to reach.
  const p=plan({sym:'WYY',dir:'PUT',price:10.39,movedPct:14.5,normalPct:4.3});
  assert.strictEqual(p.blocks.length,1);
  assert.match(p.blocks[0],/cannot reach today/);
});

t('a mostly-spent move is flagged but not blocked',()=>{
  const p=plan({sym:'CCC',dir:'CALL',price:100,movedPct:4,normalPct:5});
  assert.strictEqual(p.blocks.length,0);
  assert.match(p.flags.join(' '),/80% of a normal day is already gone/);
});

t('a single scanner is flagged, because the room weights agreement',()=>{
  const p=plan({sym:'DDD',dir:'CALL',price:100,movedPct:1,normalPct:5,scanners:1});
  assert.match(p.flags.join(' '),/only 1 scanner/);
});

t('a stock that stopped making new highs is flagged',()=>{
  const p=plan({sym:'EEE',dir:'CALL',price:100,movedPct:1,normalPct:5,
    scanners:3,stillGoing:false});
  assert.match(p.flags.join(' '),/no longer making new highs/);
});

console.log('— the contract, on the class\u2019s own percentages');

t('stop and target are percentages of the premium, not the stock',()=>{
  // "20-30% on a trade" and "max loss ... twenty percent of the position".
  const p=plan({sym:'AAA',dir:'CALL',price:100,movedPct:1,normalPct:5},
    {ask:0.50,bid:0.48,positionDollars:500});
  assert.strictEqual(p.contract.stopPrice,0.40);
  assert.strictEqual(p.contract.targetLo,0.60);
  assert.strictEqual(p.contract.targetHi,0.65);
});

t('contracts and dollar risk come from the position',()=>{
  const p=plan({sym:'AAA',dir:'CALL',price:100,movedPct:1,normalPct:5},
    {ask:0.50,bid:0.48,positionDollars:500});
  assert.strictEqual(p.size.contracts,10);
  assert.strictEqual(p.size.spend,500);
  assert.strictEqual(p.riskDollars,100);     // 20% of 500
  assert.strictEqual(p.rewardDollars,100);
});

t('a zero bid blocks the trade outright',()=>{
  const p=plan({sym:'AAA',dir:'CALL',price:100,movedPct:1,normalPct:5},
    {ask:0.50,bid:0,positionDollars:500});
  assert.match(p.blocks.join(' '),/\$0 bid/);
});

t('a wide spread is carried through from the contract gate',()=>{
  const p=plan({sym:'AAA',dir:'CALL',price:100,movedPct:1,normalPct:5},
    {ask:0.60,bid:0.40,positionDollars:500});
  assert.strictEqual(p.contract.verdict,'wide-spread');
  assert.strictEqual(p.contract.spreadPct,40);
});

t('with no contract priced yet the stock plan still stands',()=>{
  const p=plan({sym:'AAA',dir:'CALL',price:100,movedPct:1,normalPct:5});
  assert.strictEqual(p.strike,104);
  assert.strictEqual(p.contract,undefined);
});

console.log('— ranking');

t('more room and more agreement rank higher',()=>{
  const a={sym:'AAA',dir:'CALL',price:100,movedPct:1,normalPct:5,scanners:3};
  const b={sym:'BBB',dir:'CALL',price:100,movedPct:4,normalPct:5,scanners:1};
  const r=J('mbgDayRank(['+JSON.stringify(plan(a))+','+JSON.stringify(plan(b))+'])');
  assert.strictEqual(r[0].sym,'AAA');
});

t('a blocked candidate sorts last but is still shown',()=>{
  // A spent move is worth seeing — silently dropping it hides the reason.
  const good=plan({sym:'AAA',dir:'CALL',price:100,movedPct:1,normalPct:5,scanners:3});
  const spent=plan({sym:'WYY',dir:'PUT',price:10,movedPct:14.5,normalPct:4.3,scanners:9});
  const r=J('mbgDayRank(['+JSON.stringify(spent)+','+JSON.stringify(good)+'])');
  assert.strictEqual(r.length,2,'the blocked one was dropped');
  assert.strictEqual(r[1].sym,'WYY');
  assert.strictEqual(r[1].score,-1);
});

t('nine scanners do not rescue a move with nothing left',()=>{
  // The thing box-count ranking gets wrong, stated as a test.
  const spent=plan({sym:'WYY',dir:'PUT',price:10,movedPct:14.5,normalPct:4.3,scanners:9});
  assert.ok(spent.blocks.length>0);
});

t('an empty list ranks to an empty list',()=>{
  assert.strictEqual(J('mbgDayRank([])').length,0);
  assert.strictEqual(J('mbgDayRank(null)').length,0);
});

console.log(fails?('\n'+fails+' failure(s)'):'\nmbg-options-day: all green');
process.exit(fails?1:0);
