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

// These fixtures are the room's REAL text, captured from the page on
// 22 Dec 2026. The room renders one row across several LINES, not as one
// tab-separated line — an earlier version of this parser was written against
// an assumed single-line shape, passed its own tests, and read zero rows off
// the actual page. So the fixtures below are kept verbatim.
const ALARM_REAL=[
  '4:02','WYY',
  "\u25bc Down 14.5% since the open \u00b7 normal day 4.3% \u00b7 still making new lows \u00b7 2 of Robyn's scanners agree",
  '\ud83d\udd25 Bigger than a normal day',
  '3:58','LSCC',
  "\u25b2 Up 3.5% since the open \u00b7 normal day 5.4% \u00b7 still making new highs \u00b7 2 of Robyn's scanners agree",
  'Running',
  '2:26','AXON',
  '\u25bc Down 2.5% since the open \u00b7 normal day 3.3% \u00b7 still making new lows',
  'Running'
].join('\n');

const TOP10_REAL=[
  '\u2606','#1','HIW','Other \u00b7 $30.00','+4.7%','last 15 min','+5.9%','today',
  'Still pushing','making new highs now',
  '\u2606','#2','CHPT','Other \u00b7 $12.77','+4.4%','last 15 min','\u22120.8%','today',
  'Still pushing \u00b7 1 scanner',
  'making new highs now \u00b7 Robyn alerted it \u00b7 first alert 10:00'
].join('\n');

t('the real multi-line Big Move Alarm block is read',()=>{
  const r=parse(ALARM_REAL);
  assert.strictEqual(r.length,3,'read '+r.length+' of 3 real alarm rows');
  assert.strictEqual(r[0].sym,'WYY');
  assert.strictEqual(r[0].dir,'PUT');
  assert.strictEqual(r[0].movedPct,14.5);
  assert.strictEqual(r[0].normalPct,4.3);
  assert.strictEqual(r[0].scanners,2);
  assert.strictEqual(r[0].stillGoing,true);
});

t('an up row is a call',()=>{
  const r=parse(ALARM_REAL);
  const l=r.filter(x=>x.sym==='LSCC')[0];
  assert.strictEqual(l.dir,'CALL');
  assert.strictEqual(l.normalPct,5.4);
});

t('"bigger than a normal day" is captured from the line that follows it',()=>{
  assert.strictEqual(parse(ALARM_REAL)[0].biggerThanNormal,true);
});

t('a row with no scanner line is not credited with agreement it never had',()=>{
  const a=parse(ALARM_REAL).filter(x=>x.sym==='AXON')[0];
  assert.strictEqual(a.scanners,1);
});

t('the real multi-line Top 10 block is read, with price',()=>{
  const r=parse(TOP10_REAL);
  assert.strictEqual(r.length,2,'read '+r.length+' of 2 real Top 10 rows');
  assert.strictEqual(r[0].sym,'HIW');
  assert.strictEqual(r[0].price,30);
  assert.strictEqual(r[0].rank,1);
});

t('a Top 10 row takes TODAY\'s move, not the 15-minute one',()=>{
  // CHPT is up 4.4% in the last 15 minutes but DOWN 0.8% on the day. The room
  // ranks it on momentum; how much of the day is spent is the other number,
  // and it is the one the strike and the room-left check are built from.
  const c=parse(TOP10_REAL).filter(x=>x.sym==='CHPT')[0];
  assert.strictEqual(c.movedPct,0.8,'took the 15-minute figure instead of today\'s');
  assert.strictEqual(c.dir,'PUT','a stock down on the day was read as a call');
  assert.strictEqual(c.last15Pct,4.4,'the 15-minute move is dropped rather than kept');
});

t('a Top 10 scanner count and Robyn alert are captured',()=>{
  const c=parse(TOP10_REAL).filter(x=>x.sym==='CHPT')[0];
  assert.strictEqual(c.scanners,1);
  assert.strictEqual(c.robynAlerted,true);
});

// All scanners, real text. Ticker and price share a line; the time comes
// AFTER the ticker here and BEFORE it in the alarm, which is why a bare time
// only starts a new row when the row being built already has one.
const SCAN_REAL=[
  '\u25b2 Opened Up, Hitting New Highs','last alert 3:58 PM','12',
  'KMPR $29.43','3:58','\u00d712',
  'MP $42.43','2:25','\u00d761','+14.5%',
  'FLO $5.44','11:35','\u00d721','+16.9%',
  'Show all 12',
  '\u25bc Opened Down, Hitting New Lows','last alert 3:53 PM','103',
  'CAMT $79.53','3:53','\u00d754','\u221210.2%',
  'RETO $5.00','3:51','\u00d713',
  'Show all 103',
  '\u25b2 Opened Down, Now Coming Back Up','last alert 3:58 PM','43',
  'BE $207.12','3:58','\u00d780',
  'LSCC $188.07','3:58','\u00d743','\u22120.8%',
  'Show all 43'
].join('\n');

t('the real multi-line All-scanners boxes are read',()=>{
  const r=parse(SCAN_REAL);
  assert.strictEqual(r.length,7,'read '+r.length+' of 7 rows: '
    +r.map(x=>x.sym).join(','));
});

t('a scanner row carries price and alert count',()=>{
  const mp=parse(SCAN_REAL).filter(x=>x.sym==='MP')[0];
  assert.strictEqual(mp.price,42.43);
  assert.strictEqual(mp.alerts,61);
  assert.strictEqual(mp.movedPct,14.5);
});

t('the time line does not split a scanner row in two',()=>{
  const r=parse(SCAN_REAL);
  assert.ok(!r.some(x=>/^\d/.test(x.sym)),'a time became a row: '
    +r.map(x=>x.sym).join(','));
  assert.strictEqual(parse(SCAN_REAL).filter(x=>x.sym==='MP').length,1);
});

t('the box heading becomes the setup name',()=>{
  const mp=parse(SCAN_REAL).filter(x=>x.sym==='MP')[0];
  assert.strictEqual(mp.setup,'Opened Up, Hitting New Highs');
});

t('the box count under the heading is not read as a row',()=>{
  const r=parse(SCAN_REAL);
  assert.ok(!r.some(x=>x.sym==='103'||x.sym==='12'),'a box count became a row');
});

t('a row with no percentage takes its direction from its box',()=>{
  const k=parse(SCAN_REAL).filter(x=>x.sym==='KMPR')[0];
  assert.strictEqual(k.dir,'CALL');
  assert.strictEqual(k.dirFrom,'box');
  assert.strictEqual(k.movedPct,null,'a move was invented for a row with none');
});

t('a recovering stock is a call even though its day figure is negative',()=>{
  // LSCC sits in "Opened Down, Now Coming Back Up" at −0.8%. The box states
  // the move being caught; the percentage is distance travelled, on its own
  // baseline. Reading the sign as direction would call a recovery a put.
  const l=parse(SCAN_REAL).filter(x=>x.sym==='LSCC')[0];
  assert.strictEqual(l.dir,'CALL','a recovery was read as a put');
  assert.strictEqual(l.movedPct,0.8,'the magnitude was dropped');
  assert.strictEqual(l.dirConflict,true,
    'the disagreement between box and sign is hidden rather than surfaced');
});

t('where box and sign agree, nothing is flagged',()=>{
  const c=parse(SCAN_REAL).filter(x=>x.sym==='CAMT')[0];
  assert.strictEqual(c.dir,'PUT');
  assert.strictEqual(c.dirConflict,false);
});

t('the same ticker in two boxes is kept once',()=>{
  const r=parse('MP $42.43 2:25 \u00d761 +14.5%\nMP $42.40 2:26 \u00d762 +14.4%');
  assert.strictEqual(r.length,1);
});

t('a section heading is never read as a ticker',()=>{
  // The alarm block is preceded on the real page by:
  //     \ud83d\udd14 BIG MOVE ALARM
  //     Catch the big runs as they happen
  // Those lines were being absorbed into the first row, and the ticker was
  // taken as the first all-caps token in it \u2014 so WYY, the one candidate the
  // gate blocks, was filed as "BIG". The ticker is the token next to the move.
  const r=parse(['\ud83d\udd14 BIG MOVE ALARM','Catch the big runs as they happen',
    '\ud83d\udd07 Turn sound on','4:02','WYY',
    "\u25bc Down 14.5% since the open \u00b7 normal day 4.3% \u00b7 still making new lows \u00b7 2 of Robyn's scanners agree"
    ].join('\n'));
  assert.strictEqual(r.length,1,'read '+r.length+' rows: '+r.map(x=>x.sym).join(','));
  assert.strictEqual(r[0].sym,'WYY','heading text became the ticker: '+r[0].sym);
  assert.strictEqual(r[0].movedPct,14.5);
  assert.strictEqual(r[0].normalPct,4.3);
});

t('the room\'s headings yield no rows of their own',()=>{
  assert.strictEqual(parse(['DAY TRADES','MARKET RIGHT NOW','THE CLASSIC WAY',
    'MOVING MOST RIGHT NOW','SAVED BY YOU','PICK WHERE TO GO',
    'ROOM READER'].join('\n')).length,0);
});

t('the room\'s own prose and headings yield nothing',()=>{
  assert.strictEqual(parse(['Good afternoon.','Buyers are in control.','',
    '71 stocks rising and 19 falling in the last 15 minutes. Weakest: Chips \u22128.3%.',
    'ROOM READER','Scout','20 points to Spotter',
    'Education only. Not advice to buy or sell.'].join('\n')).length,0);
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

console.log('\u2014 which side of the price the strike sits on');

// This was wrong in a shipped version: sgn came from a strict compare of the
// RAW direction against 'PUT'. The room says "down", which is not 'PUT', so
// every put got a +1 sign and its strike and reach target landed on the WRONG
// SIDE of the price \u2014 a put struck ABOVE a falling stock. Both spellings of
// each direction are asserted, and the side, not just the number.
const PX=79.53;
const sideOf=(d)=>plan({sym:'ZZZ',dir:d,price:PX,movedPct:3.0,normalPct:4.0,
  scanners:2,src:'alarm'},{positionDollars:500});

[['down','PUT'],['PUT','PUT'],['up','CALL'],['CALL','CALL']].forEach(function(pair){
  t('"'+pair[0]+'" is a '+pair[1]+', and its strike sits on the right side',()=>{
    const p=sideOf(pair[0]);
    assert.strictEqual(p.direction,pair[1],
      '"'+pair[0]+'" read as '+p.direction);
    if(pair[1]==='PUT'){
      assert.ok(p.strike<PX,'put struck at '+p.strike+' ABOVE a falling stock at '+PX);
      assert.ok(p.reachTarget<PX,'put reach target '+p.reachTarget+' is above entry');
    }else{
      assert.ok(p.strike>PX,'call struck at '+p.strike+' BELOW a rising stock at '+PX);
      assert.ok(p.reachTarget>PX,'call reach target '+p.reachTarget+' is below entry');
    }
  });
});

t('the two spellings of one direction give identical plans',()=>{
  assert.strictEqual(sideOf('down').strike,sideOf('PUT').strike);
  assert.strictEqual(sideOf('up').strike,sideOf('CALL').strike);
});

t('a direction that cannot be read is blocked, not defaulted to a call',()=>{
  const p=sideOf('sideways');
  assert.strictEqual(p.direction,null,'an unreadable direction became '+p.direction);
  assert.ok(p.blocks.some(b=>/Direction could not be read/.test(b)),
    'no block for an unreadable direction: '+JSON.stringify(p.blocks));
});

t('the room\'s own words are understood by mbgDirSign',()=>{
  const sg=s=>w.eval('mbgDirSign('+JSON.stringify(s)+')');
  assert.strictEqual(sg('up'),1);
  assert.strictEqual(sg('down'),-1);
  assert.strictEqual(sg('CALL'),1);
  assert.strictEqual(sg('PUT'),-1);
  assert.strictEqual(sg('sideways'),0,'an unknown word must stay 0');
});

console.log(fails?('\n'+fails+' failure(s)'):'\nmbg-options-day: all green');
process.exit(fails?1:0);
