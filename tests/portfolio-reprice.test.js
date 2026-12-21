// Repricing held positions without re-importing the portfolio.
//
// Value, total gain and day's gain came only from the CSV, so the only way to
// see a current figure was to export the whole portfolio again — daily, to
// learn a price. But a holding does not change when a price does: shares and
// cost basis are already stored, and they move only on a buy or a sell, which
// arrives on an import anyway. Everything else is arithmetic on a quote.
//
// All symbols and figures invented.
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

// 10 shares bought at 100 (cost 1000), last priced at 110.
const pos=(o)=>Object.assign({symbol:'AAA',qty:10,pricePaid:100,totalCost:1000,
  lastPrice:110,value:1100,totalGain:100,totalGainPct:10,daysGain:0,
  change:0,changePct:0,dateAcquired:''},o||{});

const apply=(p,price,prev)=>{
  ev('window._tp='+JSON.stringify(p));
  const ok=ev('portfolioApplyQuote(window._tp,'+price+','+
    (prev==null?'undefined':prev)+')');
  return{ok:ok,p:J('window._tp')};
};

console.log('— the arithmetic');

t('value is price times shares',()=>{
  const r=apply(pos(),120,115);
  assert.strictEqual(r.p.value,1200);
});

t('total gain is value less what it cost',()=>{
  const r=apply(pos(),120,115);
  assert.strictEqual(r.p.totalGain,200);     // 1200 - 1000
  assert.strictEqual(r.p.totalGainPct,20);
});

t("day's gain is the move from the previous close, not from cost",()=>{
  // The distinction that makes the figure mean anything.
  const r=apply(pos(),120,115);
  assert.strictEqual(r.p.daysGain,50);       // (120 - 115) x 10
  assert.strictEqual(r.p.change,5);
});

t('a fall is carried as a loss, not an absolute',()=>{
  const r=apply(pos(),90,95);
  assert.strictEqual(r.p.value,900);
  assert.strictEqual(r.p.totalGain,-100);
  assert.strictEqual(r.p.daysGain,-50);
});

t('a short position gains when the price falls',()=>{
  // Negative shares: the sign has to survive the multiplication.
  const r=apply(pos({qty:-10,totalCost:-1000}),90,95);
  assert.strictEqual(r.p.value,-900);
  assert.strictEqual(r.p.daysGain,50);       // (90 - 95) x -10
  assert.strictEqual(r.p.totalGain,100);     // -900 - (-1000)
});

t('cost per share is used when there is no total cost',()=>{
  const r=apply(pos({totalCost:0,pricePaid:0,costPerShare:100}),120,115);
  assert.strictEqual(r.p.totalGain,200);
});

t('with no cost basis at all the gain is left alone, not invented',()=>{
  const r=apply(pos({totalCost:0,pricePaid:0,costPerShare:0,totalGain:777}),120,115);
  assert.strictEqual(r.p.value,1200);        // value is still knowable
  assert.strictEqual(r.p.totalGain,777);     // the gain is not
});

t('with no previous close the value updates and the day move does not',()=>{
  const r=apply(pos({daysGain:42}),120,null);
  assert.strictEqual(r.p.value,1200);
  assert.strictEqual(r.p.daysGain,42);
});

t('a junk price changes nothing and reports failure',()=>{
  const r=apply(pos(),0,115);
  assert.strictEqual(r.ok,false);
  assert.strictEqual(r.p.value,1100);
  const n=apply(pos(),NaN,115);
  assert.strictEqual(n.ok,false);
});

t('the time it was priced is stamped on the position',()=>{
  const r=apply(pos(),120,115);
  assert.ok(r.p.pricedAt,'nothing records when this figure was taken');
});

console.log('\u2014 which positions get quoted');

t('stock positions across every account are collected once each',()=>{
  ev('state.stockHoldings='+JSON.stringify({
    'ACCT-1':{positions:[{symbol:'AAA',qty:1},{symbol:'BBB',qty:2}]},
    'ACCT-2':{positions:[{symbol:'AAA',qty:3}]}}));
  assert.deepStrictEqual(Array.from(J('portfolioQuotableSymbols().symbols')),
    ['AAA','BBB']);
});

t('options are skipped and counted, not priced wrongly',()=>{
  // A contract multiplier and a different endpoint; a wrong number here is
  // worse than a stale one.
  ev('state.stockHoldings='+JSON.stringify({
    'ACCT-1':{positions:[{symbol:'AAA',qty:1},
                         {symbol:'SHOP241220C00100000',qty:2}]}}));
  const q=J('portfolioQuotableSymbols()');
  assert.deepStrictEqual(Array.from(q.symbols),['AAA']);
  assert.strictEqual(q.skipped.length,1);
});

t('an empty portfolio yields nothing rather than throwing',()=>{
  ev('state.stockHoldings={}');
  assert.strictEqual(J('portfolioQuotableSymbols().symbols').length,0);
});

console.log('\u2014 saying how old the figures are');

t('a fresh reprice reads as recent',()=>{
  assert.match(String(ev('atAgoWords(new Date().toISOString())')),/just now|minute/);
});

t('an old one reads in days',()=>{
  const d=new Date(Date.now()-3*86400000).toISOString();
  assert.strictEqual(ev('atAgoWords('+JSON.stringify(d)+')'),'3 days ago');
});

t('an unreadable stamp does not render as NaN',()=>{
  assert.strictEqual(ev("atAgoWords('not a date')"),'at an unknown time');
});

t('the button names a function the page can call',()=>{
  assert.strictEqual(ev('typeof portfolioRefreshPrices'),'function');
});

console.log(fails?('\n'+fails+' failure(s)'):'\nportfolio-reprice: all green');
process.exit(fails?1:0);
