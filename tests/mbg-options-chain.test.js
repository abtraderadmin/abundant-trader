// MBG-Options chain pricing: turning a plan into a contract on the real board.
//
// mbgDayPlan sizes from an ask it is handed. These functions get that ask from
// the actual chain — the right expiry, the nearest listed strike, the real
// bid/ask — and then re-run the contract plan on it.
//
// Two things it must never do: invent a contract when the board came back
// empty, and present a prior-session premium as a live quote.
//
// All tickers, strikes and premiums invented.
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
const V=s=>w.eval(s);

const EXPS=['2026-12-22','2026-12-24','2026-12-26','2027-01-16'];
const ROWS=[
  {expiration:'2026-12-24',strike:'100',  type:'call',bid:'1.90',ask:'2.00',open_interest:'4200'},
  {expiration:'2026-12-24',strike:'102.5',type:'call',bid:'0.95',ask:'1.05',open_interest:'800'},
  {expiration:'2026-12-24',strike:'105',  type:'call',bid:'0.45',ask:'0.50',open_interest:'120'},
  {expiration:'2026-12-24',strike:'105',  type:'put', bid:'5.00',ask:'5.20',open_interest:'90'},
  {expiration:'2027-01-16',strike:'105',  type:'call',bid:'1.80',ask:'1.95',open_interest:'5000'}
];
const R=JSON.stringify(ROWS), E=JSON.stringify(EXPS);

console.log('— picking the expiry');

t('same-day takes today when today is on the board',()=>{
  assert.strictEqual(V(`mbgPickExpiry(${E},0,'2026-12-22')`),'2026-12-22');
});

t('with nothing expiring today it goes out, never to a date already past',()=>{
  assert.strictEqual(V(`mbgPickExpiry(${E},0,'2026-12-23')`),'2026-12-24');
});

t('a week out takes the first expiry at or beyond that day',()=>{
  assert.strictEqual(V(`mbgPickExpiry(${E},7,'2026-12-22')`),'2026-12-26');
});

t('a month out reaches the monthly',()=>{
  assert.strictEqual(V(`mbgPickExpiry(${E},30,'2026-12-22')`),'2027-01-16');
});

t('no expiries at all yields null',()=>{
  assert.strictEqual(V(`mbgPickExpiry([],0,'2026-12-22')`),null);
});

console.log('— picking the strike');

t('takes the nearest LISTED strike, not the rounded one',()=>{
  const p=J(`mbgPickStrike(${R},'2026-12-24','call',103)`);
  assert.strictEqual(p.strike,102.5);
});

t('reports how far that strike sits from the one the move justifies',()=>{
  assert.strictEqual(J(`mbgPickStrike(${R},'2026-12-24','call',103)`).offBy,0.5);
});

t('puts and calls are picked separately',()=>{
  assert.strictEqual(J(`mbgPickStrike(${R},'2026-12-24','put',104)`).strike,105);
});

t('an expiry with no rows yields null, not a wrong-date contract',()=>{
  assert.strictEqual(V(`mbgPickStrike(${R},'2026-12-30','call',103)`),null);
});

t('a strike request far off the board still returns the nearest, with offBy',()=>{
  const p=J(`mbgPickStrike(${R},'2026-12-24','call',200)`);
  assert.strictEqual(p.strike,105);
  assert.ok(p.offBy>90,'offBy carries the distance: '+p.offBy);
});

console.log('— attaching the contract');

// A clean move with room left: $100 stock, moved 2% of a 5% normal day.
V(`window._p=mbgAttachChain(
  mbgDayPlan({sym:'ZZZ',dir:'up',price:100,movedPct:2,normalPct:5,scanners:4,src:'alarm'},
    {positionDollars:500,todayISO:'2026-12-22'}),
  ${R},{positionDollars:500,wantDays:0,todayISO:'2026-12-23'})`);

t('attaches at the expiry the plan asked for',()=>{
  assert.strictEqual(J('_p.chain').expiry,'2026-12-24');
});

t('an up move gets a call',()=>{
  assert.strictEqual(J('_p.chain').type,'call');
});

t('carries a real ask off the board',()=>{
  assert.ok(J('_p.chain').ask>0,'ask: '+J('_p.chain').ask);
});

t('the premium is labelled prior-session, never shown as a live quote',()=>{
  assert.ok(/not a live quote/.test(J('_p.chain').asOf),J('_p.chain').asOf);
});

t('the contract plan is re-run on the real ask, so the stop follows the board',()=>{
  const p=J('_p');
  assert.ok(p.contract.stopPrice>0,'stop: '+p.contract.stopPrice);
  assert.ok(p.contract.stopPrice<p.chain.ask,
    'stop '+p.contract.stopPrice+' must sit below the ask '+p.chain.ask);
});

t('sizes from the real ask',()=>{
  assert.ok(J('_p').size.contracts>=1,'contracts: '+J('_p').size.contracts);
});

console.log('— what the chain knows that the room cannot');

t('thin open interest is flagged',()=>{
  const p=J('_p');
  assert.ok(p.flags.some(f=>/open interest/.test(f))||p.chain.openInterest>=200,
    'oi '+p.chain.openInterest+' flags '+JSON.stringify(p.flags));
});

t('says so when the board has nothing near the strike the move justifies',()=>{
  V(`window._q=mbgAttachChain(
    mbgDayPlan({sym:'ZZZ',dir:'up',price:100,movedPct:0.2,normalPct:12,scanners:3,src:'alarm'},
      {positionDollars:500,todayISO:'2026-12-22'}),
    ${R},{positionDollars:500,wantDays:0,todayISO:'2026-12-23'})`);
  const q=J('_q');
  assert.ok(q.flags.some(f=>/nearest listed strike/.test(f)),
    'wanted strike '+q.strike+', got '+q.chain.strike+'; flags '+JSON.stringify(q.flags));
});

console.log('— it never guesses');

t('an empty board invents no contract and says why',()=>{
  V(`window._r=mbgAttachChain(
    mbgDayPlan({sym:'NOPE',dir:'up',price:50,movedPct:1,normalPct:4,scanners:2,src:'alarm'},
      {positionDollars:500}),[],{positionDollars:500})`);
  assert.strictEqual(V('_r.chain'),undefined);
  assert.ok(/No chain came back/.test(V('_r.chainNote')),V('_r.chainNote'));
});

t('a blocked plan stays blocked after pricing — the board does not rescue it',()=>{
  V(`window._b=mbgAttachChain(
    mbgDayPlan({sym:'ZZZ',dir:'down',price:100,movedPct:14.5,normalPct:4.3,scanners:9,src:'alarm'},
      {positionDollars:500,todayISO:'2026-12-22'}),
    ${R},{positionDollars:500,wantDays:0,todayISO:'2026-12-23'})`);
  assert.ok(J('_b').blocks.length>0,'blocks: '+JSON.stringify(J('_b').blocks));
});

console.log('\u2014 when the board has nothing for today');

// CAMT, read off the room on 22 Dec 2026, has no weekly or same-day options
// at all: the soonest expiry is 2027-01-15, strikes are \$5 apart, and the
// nearest put is \$6.80 on a 26% spread. The picker would otherwise hand back
// a 24-day contract and price it as though it were today's.
const FAR=JSON.stringify([
  {expiration:'2027-01-15',strike:'80',type:'put',bid:'5.00',ask:'6.80',open_interest:'1286'},
  {expiration:'2027-01-15',strike:'75',type:'put',bid:'1.45',ask:'5.10',open_interest:'330'},
  {expiration:'2027-02-19',strike:'80',type:'put',bid:'7.00',ask:'8.90',open_interest:'400'}
]);

t('a day trade with no weekly on the board is blocked, with the reason',()=>{
  w.eval(`window._f=mbgAttachChain(
    mbgDayPlan({sym:'CAMT',dir:'down',price:79.53,movedPct:3.0,normalPct:4.0,
      scanners:2,src:'alarm'},{positionDollars:500,todayISO:'2026-12-22'}),
    ${FAR},{positionDollars:500,wantDays:0,todayISO:'2026-12-22'})`);
  const f=J('_f');
  assert.ok(f.blocks.some(b=>/not day-tradeable as an option/.test(b)),
    'a 24-day contract was offered for a day trade: '+JSON.stringify(f.blocks));
  assert.ok(f.blocks.some(b=>/2027-01-15/.test(b)),
    'the block does not say which expiry is the nearest');
});

t('the gap is recorded so the reason can be checked',()=>{
  assert.strictEqual(J('_f').chain.expiryGapDays,24);
});

t('a swing out a month is NOT blocked by the same board',()=>{
  w.eval(`window._g=mbgAttachChain(
    mbgDayPlan({sym:'CAMT',dir:'down',price:79.53,movedPct:3.0,normalPct:4.0,
      scanners:2,src:'alarm'},{positionDollars:500,todayISO:'2026-12-22'}),
    ${FAR},{positionDollars:500,wantDays:24,todayISO:'2026-12-22'})`);
  const g=J('_g');
  assert.ok(!g.blocks.some(b=>/not day-tradeable/.test(b)),
    'a monthly contract was blocked for a trade that wanted a month');
});

t('a wide spread on that contract still reaches the flags',()=>{
  const f=J('_f');
  assert.ok((f.flags.length+f.blocks.length)>1,
    'only one thing was said about a contract that fails on several counts');
});

console.log(fails?('\n'+fails+' failure(s)'):'\nmbg-options-chain: all green');
process.exit(fails?1:0);
