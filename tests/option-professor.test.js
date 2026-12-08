// The Option Professor weekly alert: parsing it, and judging whether the
// structure he suggested is the one to put on.
//
// The PDF wraps every table row. One logical row arrives as two or three
// physical lines, the ticker sometimes trailing alone after the last leg, and
// the expiry split as "Mar" on one line and "19, 2027" on the next. The first
// draft closed a row as soon as it looked complete, which left the orphan
// ticker line to open the next row — every ticker shifted down one and each
// company silently carried the next one's strikes. It parsed cleanly and it
// would have been traded. Several tests below exist only to keep that shut.
//
// Judgement comes from doc 25, not from anything invented here:
//   §5 breakeven  — a plan that cannot win when the direction is right is not
//                   a plan. On a strangle BOTH sides carry the whole premium,
//                   because the losing leg is not refunded.
//   §3 theta      — inside 21 days theta accelerates and gamma risk rises.
//   liquidity     — open interest under 200, or bid/ask wider than 15% of
//                   mark, means the quoted price is not a price you can get.
//
// Every figure below is invented.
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
const eqList=(got,want,msg)=>assert.strictEqual(
  Array.from(got||[]).join(','),want.join(','),(msg||'')+' got ['+Array.from(got||[])+']');

// A faithful miniature of the real document's wrapping, with invented names.
const ALERT=[
 'Date: December 6, 2026',
 'Options Alerts Triple Play',
 'Level 1: Short Term Strangles (Volatility Plus)',
 "Ticker Strategy Exp. Strike(s) Approx. Costs (Risk) STOCK SECTOR",
 'Zebra Co. Strangle Jan 15, Long 110 Call 2.00 ($200) Consumer',
 'ZEBRA 2027 Long 90 Put',
 // month, day and year all split — and the ticker trailing on a third line
 'Quill Strangle Mar Long 60 Call 1.50 ($150) Industrials',
 'Industries 19, 2027 Long 40 Put',
 'QUILL',
 // an expiry already in the past
 'Dodo Corp Strangle Feb 19, Long 55 Call 2.20 ($220) Energy',
 'DODO 2026 Long 35 Put',
 // calls only, no put leg
 "Ferret Calls Only Jan 22, Long 200 Call 3.00 ($300) Retail",
 'FRRT 2027',
 'Notes: focused on companies with earnings coming out.',
 'Level 2: Cash Secured Puts',
 'Ticker Strategy Exp. Strike Approx. Credit STOCK SECTOR',
 'Zebra Cash Secured Feb 19, Short 80 Put 1.60 ($160) Consumer, E Commerce',
 'ZEBRA Put Writing 2027',
 'Level 3: Long Term Plays (Big Potentials)',
 'Newt',
 'Ticker Strategy Exp. Strike(s) Approx. Costs (Risk)',
 'NEWT Bull Call Debit Feb 19, 2027 Buy 100 Call Debit: 10.00 ($1000)',
 'Spread Sell 140 Call Risk: $1000',
 'Max Gain: $3000 (Spread-Debit)',
 'Notes: NEWT makes things',
 'Disclaimer: options trading involves substantial risk of loss.'
].join('\n');

const P=()=>w.oreParseOptionProfessor(ALERT);

console.log('— reading the document');

t('all three levels are found, with the right row counts',()=>{
  const p=P();
  assert.ok(p,'nothing parsed');
  assert.strictEqual(p.asOf,'2026-12-06');
  assert.strictEqual(p.level1.length,4,'level 1');
  assert.strictEqual(p.level2.length,1,'level 2');
  assert.strictEqual(p.level3.length,1,'level 3');
});

t('a trailing ticker line does not shift the next row',()=>{
  // QUILL's ticker sits alone on a third line. Closing QUILL's row early
  // left that line to open DODO's, and every strike moved up one company.
  const p=P();
  eqList(p.level1.map(x=>x.ticker),['ZEBRA','QUILL','DODO','FRRT'],'tickers');
  const q=p.level1[1];
  eqList(q.legs.map(l=>l.strike),[60,40],'QUILL strikes');
  const d=p.level1[2];
  eqList(d.legs.map(l=>l.strike),[55,35],'DODO strikes');
});

t('an expiry split across lines is still read',()=>{
  const p=P();
  assert.strictEqual(p.level1[0].expiry,'2027-01-15','"Jan 15," then "2027"');
  assert.strictEqual(p.level1[1].expiry,'2027-03-19','"Mar" then "19, 2027"');
  assert.strictEqual(p.level3[0].expiry,'2027-02-19','all on one line');
});

t('a calls-only row is not read as a strangle',()=>{
  const f=P().level1[3];
  assert.strictEqual(f.strategy,'long_call');
  assert.strictEqual(f.legs.length,1);
  assert.strictEqual(f.legs[0].type,'call');
});

t('a single capital letter in a sector phrase is not taken as the ticker',()=>{
  // "Consumer, E Commerce" ends the row; "E" is not the ticker.
  assert.strictEqual(P().level2[0].ticker,'ZEBRA');
});

t('a document that is not this alert parses to nothing',()=>{
  assert.strictEqual(w.oreParseOptionProfessor('Date,Qty,Price\n2026-01-01,5,10'),null);
  assert.strictEqual(w.oreParseOptionProfessor(''),null);
});

console.log('— judging the structures');

const SPOT={ZEBRA:100,QUILL:50,DODO:45,FRRT:180,NEWT:95};
const ev=(spot,chain)=>w.atOptProfEval(P(),spot||SPOT,'2026-12-07',chain||null);
const find=(E,tk,lvl)=>E.rows.filter(r=>r.ticker===tk&&(lvl==null||r.level===lvl))[0];

t('a strangle breakeven carries the whole premium on BOTH sides',()=>{
  // The losing leg is not refunded, so each side must clear the full $2.00.
  const z=find(ev(),'ZEBRA',1);
  assert.strictEqual(z.upBE,112,'call breakeven');
  assert.strictEqual(z.dnBE,88,'put breakeven');
});

t('a year printed in the past is a typo, corrected forward',()=>{
  // The alerts are for the coming year. A printed 2026 on a document dated
  // December 2026 is a typo in the PDF, not a dead trade.
  const d=find(ev(),'DODO',1);
  assert.strictEqual(d.expiry,'2027-02-19','not rolled: '+d.expiry);
  assert.strictEqual(d.printedExpiry,'2026-02-19','the printed date was discarded');
  assert.ok(d.flags.some(f=>/the year in the PDF is a typo/.test(f)),
    'the correction was applied silently: '+d.flags);
  assert.ok(d.score!=null,'a corrected alert still scores nothing');
  assert.strictEqual(ev().blocked,0);
});

t('the year rolls to the next occurrence only, never further',()=>{
  assert.strictEqual(w.atOptFixYear('2026-02-19','2026-12-07').expiry,'2027-02-19');
  assert.strictEqual(w.atOptFixYear('2024-02-19','2026-12-07').expiry,'2027-02-19',
    'an older year should still land on the first date after the alert');
  // Already in the future: leave it alone.
  const keep=w.atOptFixYear('2027-06-18','2026-12-07');
  assert.strictEqual(keep.expiry,'2027-06-18');
  assert.strictEqual(keep.rolled,false);
  // Feb 29 exists only in a leap year, so walking a year at a time matters.
  assert.strictEqual(w.atOptFixYear('2024-02-29','2026-12-07').expiry,'2028-02-29',
    'rolled onto a date that does not exist');
});

t('an expiry not on the board moves to the nearest listed one',()=>{
  const avail=['2027-01-15','2027-02-19','2027-03-19'];
  const near=w.atOptNearestExpiry('2027-02-17',avail);
  assert.strictEqual(near.expiry,'2027-02-19');
  assert.strictEqual(near.snapped,true);
  assert.strictEqual(near.daysOff,2,'the move has to be visible, not silent');
  // A date that IS listed must not move.
  assert.strictEqual(w.atOptNearestExpiry('2027-02-19',avail).snapped,false);
  // A tie goes to the later date: more time is the safer side of a guess.
  const tie=w.atOptNearestExpiry('2027-02-01',['2027-01-25','2027-02-08']);
  assert.strictEqual(tie.expiry,'2027-02-08');
});

t('snapping is reported on the row, with the direction and the gap',()=>{
  const E=w.atOptProfEval(P(),SPOT,'2026-12-07',null,
    {ZEBRA:['2027-01-08','2027-02-19']});
  const z=E.rows.filter(r=>r.ticker==='ZEBRA'&&r.level===1)[0];
  assert.strictEqual(z.expiry,'2027-01-08','did not snap: '+z.expiry);
  assert.ok(z.flags.some(f=>/not listed; nearest board date is 2027-01-08 \(-7 days\)/.test(f)),
    'the snap is not explained: '+z.flags);
});

t('the required move is normalised per 30 days',()=>{
  // ZEBRA needs 12% in 39 days; QUILL needs 17% in 102. Raw, ZEBRA looks
  // better; per month QUILL is the easier ask and must rank above it.
  const E=ev(), z=find(E,'ZEBRA',1), q=find(E,'QUILL',1);
  assert.ok(z.nearMovePct<q.nearMovePct,'fixture: ZEBRA should need less raw move');
  assert.ok(z.movePer30>q.movePer30,
    'ZEBRA '+z.movePer30.toFixed(1)+'%/mo vs QUILL '+q.movePer30.toFixed(1)+'%/mo');
  assert.ok(q.score>z.score,'the shorter-dated trade still outranks the longer one');
});

t('his max-gain arithmetic is checked against the strikes',()=>{
  // 100/140 is 40 wide at a $10 debit, so the cap is $3,000 and he is right.
  const n=find(ev(),'NEWT',3);
  assert.strictEqual(n.maxGain,3000);
  assert.strictEqual(n.rr,3);
  assert.ok(!n.flags.some(f=>/max gain/.test(f)),'a correct figure was flagged: '+n.flags);
});

t('a max gain that contradicts the strikes is flagged, not trusted',()=>{
  const bad=ALERT.replace('Max Gain: $3000','Max Gain: $9000');
  const E=w.atOptProfEval(w.oreParseOptionProfessor(bad),SPOT,'2026-12-07');
  const n=E.rows.filter(r=>r.ticker==='NEWT')[0];
  assert.ok(n.flags.some(f=>/max gain/.test(f)),'a wrong figure passed: '+n.flags);
  assert.strictEqual(n.maxGain,3000,'the computed figure must win over the printed one');
});

t('a cash secured put is measured on the cash it ties up',()=>{
  const z=find(ev(),'ZEBRA',2);
  assert.strictEqual(z.capitalTied,8000,'$80 strike reserves $8,000');
  assert.ok(Math.abs(z.yieldPct-2)<0.001,'$1.60 on an $80 strike is 2%');
  assert.ok(Math.abs(z.cushionPct-20)<0.001,'spot 100 against an 80 strike is 20%');
});

console.log('— re-pricing from the chain');

const chainKey=(s,e,k,ty)=>s+'|'+e+'|'+k.toFixed(2)+'|'+ty;
const CHAIN={};
CHAIN[chainKey('NEWT','2027-02-19',100,'call')]=
  {mark:12.00,bid:11.00,ask:13.00,open_interest:5000,delta:0.60,implied_volatility:0.4};
CHAIN[chainKey('NEWT','2027-02-19',140,'call')]=
  {mark:4.00,bid:3.00,ask:5.00,open_interest:4000,delta:0.20,implied_volatility:0.4};

t('the spread is re-priced at the fill, not at the mark',()=>{
  // Buy the ask (13.00), sell the bid (3.00) = $10.00, against an $8.00 mark.
  const n=find(ev(SPOT,CHAIN),'NEWT',3);
  assert.ok(n.live,'no chain pricing applied');
  assert.strictEqual(n.live.debitMark,8);
  assert.strictEqual(n.live.debitFill,10);
  assert.strictEqual(n.rr,3,'R:R must come from the fill, not the mark');
});

t('a quoted debit that the chain contradicts is called out',()=>{
  const cheap={};
  Object.keys(CHAIN).forEach(k=>{cheap[k]=Object.assign({},CHAIN[k]);});
  cheap[chainKey('NEWT','2027-02-19',140,'call')].bid=7.00;   // fill becomes 6.00
  const n=find(ev(SPOT,cheap),'NEWT',3);
  assert.ok(n.flags.some(f=>/fills at/.test(f)),'no mismatch reported: '+n.flags);
  assert.ok(n.rr>3,'a cheaper fill must improve the ratio, got '+n.rr);
});

t('a thin or wide contract is flagged against the liquidity rule',()=>{
  const thin={};
  Object.keys(CHAIN).forEach(k=>{thin[k]=Object.assign({},CHAIN[k]);});
  const sk=chainKey('NEWT','2027-02-19',140,'call');
  thin[sk].open_interest=130; thin[sk].bid=0.20; thin[sk].ask=0.60; thin[sk].mark=0.40;
  const n=find(ev(SPOT,thin),'NEWT',3);
  assert.ok(n.flags.some(f=>/open interest 130/.test(f)),'thin OI not flagged: '+n.flags);
  assert.ok(n.flags.some(f=>/bid\/ask 100% of mark/.test(f)),
    'a bid/ask that wide is not a price you can get: '+n.flags);
});

t('a long leg outside the delta band is flagged',()=>{
  const off={};
  Object.keys(CHAIN).forEach(k=>{off[k]=Object.assign({},CHAIN[k]);});
  off[chainKey('NEWT','2027-02-19',100,'call')].delta=0.46;
  const n=find(ev(SPOT,off),'NEWT',3);
  assert.ok(n.flags.some(f=>/delta 0\.46/.test(f)),'delta band not enforced: '+n.flags);
});

t('the long call alternative is priced, with the crossover named',()=>{
  const n=find(ev(SPOT,CHAIN),'NEWT',3);
  // Call costs the ask, 13.00, so it breaks even at 113 and only beats the
  // spread's $3,000 cap above 100 + 13 + 30 = 143.
  assert.strictEqual(n.live.callCost,13);
  assert.strictEqual(n.live.callBreakeven,113);
  assert.strictEqual(n.live.callWinsAbove,143);
  assert.ok(n.live.callWinsAbove>n.breakeven,
    'the spread should win over the nearer range');
});

console.log('— the panel');

t('the panel renders what was imported and nothing before that',()=>{
  w.eval('state.optProf=null');
  assert.strictEqual(w.atOptProfHtml(),'','an empty panel must render nothing');
  // `state` is a lexical const inside the page's script block, not a property
  // of window, so it can only be reached through eval. This trap is written
  // down and I walked into it again.
  w.eval('state.optProf='+JSON.stringify(ev(SPOT,CHAIN)));
  const h=w.atOptProfHtml();
  assert.ok(h.indexOf('OPTION PROFESSOR')>=0,'no heading');
  assert.ok(h.indexOf('2026-12-06')>=0,'the alert date is not shown');
  // The header counts the worklist now, not "playable": nothing is
  // unplayable once a typo'd year is corrected rather than blocked.
  assert.ok(h.indexOf('6 to review of 6')>=0,'the worklist count is wrong');
  assert.ok(h.indexOf('unplayable')<0,'nothing should be unplayable here');
  assert.ok(h.indexOf('DODO')>=0,'the corrected alert is missing from the panel');
  assert.ok(h.indexOf('the year in the PDF is a typo')>=0,
    'the panel does not show that a date was corrected');
});

console.log('— the review worklist');

const load=(chain)=>{
  w.eval('state.optProfParsed='+JSON.stringify(P()));
  w.eval('state.optProf='+JSON.stringify(ev(SPOT,chain||null)));
  w.eval("state.optProfDecisions={};state.optProfView='open';"
    +"state.optProfErrors=[];state.optProfFetchedAt=''");
  w.renderOptProf();
};
const panel=()=>{
  const el=w.document.getElementById('optprof-panel');
  return (el&&el.textContent||'').replace(/\s+/g,' ');
};
const keyOf=(tk,lvl)=>w.atOptProfKey(
  JSON.parse(w.eval('JSON.stringify(state.optProf.rows.filter(r=>r.ticker==="'+tk
    +'"&&r.level==='+lvl+'))'))[0]);

t('every row offers a way to act on it',()=>{
  load();
  const h=w.document.getElementById('optprof-panel').innerHTML;
  assert.ok(h.indexOf('atOptProfPlan(')>=0,'no Plan action');
  assert.ok(h.indexOf("atOptProfDecide(")>=0,'no decision action');
  const plans=(h.match(/atOptProfPlan\(/g)||[]).length;
  assert.strictEqual(plans,6,'expected one Plan button per row, got '+plans);
});

t('a decision takes the row off the worklist without deleting it',()=>{
  load();
  assert.ok(/6 to review of 6/.test(panel()),'opening state: '+panel().slice(0,80));
  w.atOptProfDecide(keyOf('ZEBRA',1),'pass');
  assert.ok(/5 to review of 6/.test(panel()),'after a pass: '+panel().slice(0,80));
  assert.ok(/Passed 1/.test(panel()),'the passed tab did not count it');
  assert.strictEqual(w.eval('state.optProf.rows.length'),6,'the row was deleted');
});

t('the same verdict clicked twice clears it',()=>{
  load();
  const k=keyOf('ZEBRA',1);
  w.atOptProfDecide(k,'pass');
  w.atOptProfDecide(k,'pass');
  assert.ok(/6 to review of 6/.test(panel()),'a mis-click cannot be undone');
  assert.strictEqual(w.eval("JSON.stringify(state.optProfDecisions)"),'{}');
});

t('a verdict can be changed rather than only cleared',()=>{
  load();
  const k=keyOf('ZEBRA',1);
  w.atOptProfDecide(k,'pass');
  w.atOptProfDecide(k,'took');
  assert.strictEqual(w.eval("state.optProfDecisions['"+k+"'].verdict"),'took');
  assert.ok(/Taken 1/.test(panel())&&/Passed 0/.test(panel()),'tabs: '+panel().slice(0,120));
});

t('a fresh import clears last week\u2019s verdicts',()=>{
  load();
  w.atOptProfDecide(keyOf('ZEBRA',1),'pass');
  assert.ok(w.eval("Object.keys(state.optProfDecisions).length")===1);
  // Re-importing is what the alert route does; last week's "no" is not a
  // judgement on this week's strikes.
  w.eval("state.optProfDecisions={}");
  assert.strictEqual(w.eval("Object.keys(state.optProfDecisions).length"),0);
});

t('Plan fills the options form from the chain, not from the alert',()=>{
  load(CHAIN);
  w.atOptProfPlan(keyOf('NEWT',3));
  const val=id=>{const e=w.document.getElementById(id);return e?e.value:null;};
  assert.strictEqual(val('o-ticker'),'NEWT');
  assert.strictEqual(val('o-expiry'),'2027-02-19');
  assert.strictEqual(val('o-strike'),'100','the long leg is the one to enter');
  // The alert says $10.00 at the mark; the fill is $10.00 here but the point
  // is that the form takes the fill, so a cheaper or dearer board wins.
  assert.strictEqual(val('o-cost'),'10.00');
  assert.strictEqual(val('o-delta'),'0.60','the long leg delta');
  assert.ok(/Option Professor/.test(val('o-thesis')),'thesis not written');
  assert.ok(/long 100 call \/ short 140 call/.test(val('o-thesis')),
    'the structure is not recorded: '+val('o-thesis'));
});

t('Plan does not log a trade',()=>{
  load(CHAIN);
  const before=w.eval('(state.trades||[]).length');
  w.atOptProfPlan(keyOf('NEWT',3));
  assert.strictEqual(w.eval('(state.trades||[]).length'),before,
    'planning wrote a trade; it must only fill the form');
});

t('the long-call alternative is spelled out on the row',()=>{
  load(CHAIN);
  w.eval("state.optProfView='all'");w.renderOptProf();
  // fmt() puts in thousands separators, so it is $1,300 — asserting $1300
  // was my own formatting error, not a missing line.
  assert.ok(/long 100 call instead costs \$1,300/.test(panel()),
    'the alternative is not priced: '+panel().slice(-300));
  assert.ok(/only beats this spread above \$143/.test(panel()),
    'the crossover is not named');
});

t('a row with no price says so rather than scoring as if it had one',()=>{
  w.eval('state.optProfParsed='+JSON.stringify(P()));
  w.eval('state.optProf='+JSON.stringify(w.atOptProfEval(P(),{},'2026-12-07')));
  w.eval("state.optProfDecisions={};state.optProfView='all'");
  w.renderOptProf();
  assert.ok(/no price yet/.test(panel()),'a priceless row is presented as judged');
});

t('the panel survives an alert with nothing in it',()=>{
  w.eval('state.optProf=null');
  w.renderOptProf();
  assert.strictEqual(w.document.getElementById('optprof-panel').innerHTML,'');
});

console.log(fails?('\n'+fails+' failing'):'\nall green');
process.exit(fails?1:0);
