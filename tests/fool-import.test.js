// Importing Motley Fool recommendations.
//
// There was no Fool parser at all. A paste fell through to the loose ticker
// scan, which reads any run of capitals as a symbol -- on a real page that
// returned NASDAQ, DSP, TASER, ARR and FAQ alongside the three actual
// recommendations. Five junk rows out of eight, each needing rejecting by hand.
//
// Fool always prints the exchange with the symbol, so when that pattern is
// present it is the answer and the loose scan is not consulted.
const fs=require('fs'),path=require('path'),assert=require('assert');
const {JSDOM,VirtualConsole}=require('jsdom');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,
  url:'https://localhost/',virtualConsole:new VirtualConsole()});
const w=dom.window;
w.HTMLElement.prototype.scrollIntoView=function(){};
w.localStorage.setItem('at_v2',JSON.stringify({
  settings:{cashAccounts:['C1'],maxLossPerTrade:200,stockOptionsAccountValue:40000},
  trades:[],discoveries:[],importQueue:[]}));
w.loadState();

let fails=0;
const t=(name,fn)=>{ try{ fn(); console.log('  ok   '+name); }
  catch(e){ fails++; console.log('  FAIL '+name+'\n       '+(e.message||e)); } };
const syms=rows=>Array.from(rows).map(r=>r.ticker);

const PAGE=`Stock Advisor
New Recommendations

The Trade Desk (NASDAQ: TTD)
Recommended by Stock Advisor on December 1, 2026
Why we like it: the largest independent demand-side platform in digital
advertising. Risk: competition from Amazon DSP and Google's DV360.

Celsius Holdings (NASDAQ: CELH)
Recommended by Rule Breakers on December 1, 2026
Why we like it: energy drink share gains continue under the PepsiCo agreement.

Axon Enterprise (NASDAQ: AXON)
Recommended by Stock Advisor on November 24, 2026
Why we like it: TASER and body camera franchises, plus a growing software ARR.

How to invest: allocate no more than 5% to any single position. See our FAQ.`;

t('a real page gives exactly the recommendations',()=>{
  const got=syms(w.oreParseMotleyFool(PAGE,'motley_fool')).sort();
  assert.strictEqual(got.join(','),'AXON,CELH,TTD',
    'got '+got.join(',')+' -- prose words must not become tickers');
});

t('the company name, service and date come with it',()=>{
  const rows=w.oreParseMotleyFool(PAGE,'motley_fool');
  const ttd=Array.from(rows).find(r=>r.ticker==='TTD');
  assert.strictEqual(ttd.special,'The Trade Desk');
  assert.strictEqual(ttd.pattern,'Stock Advisor');
  assert.strictEqual(ttd.alertDate,'December 1, 2026');
  const celh=Array.from(rows).find(r=>r.ticker==='CELH');
  assert.strictEqual(celh.pattern,'Rule Breakers','the service is per-row, not per-page');
});

t('no levels are invented',()=>{
  w.oreParseMotleyFool(PAGE,'motley_fool').forEach(r=>{
    assert.strictEqual(r.entry,null,r.ticker+' got an entry Fool never published');
    assert.strictEqual(r.stop,null);
    assert.strictEqual(r.target1,null);
    assert.strictEqual(r._symbolsOnly,true);
  });
});

t('the other exchange spellings are read',()=>{
  const txt=`Stock Advisor picks:
Brookfield (NYSE: BN)
Jackson Financial (NYSEMKT: JXN)
Nu Holdings (NYSE American: NU)
Grayscale (OTCMKTS: GBTC)
Berkshire (NYSE: BRK.B)`;
  const got=syms(w.oreParseMotleyFool(txt,'motley_fool')).sort();
  assert.strictEqual(got.join(','),'BN,BRK.B,GBTC,JXN,NU','got '+got.join(','));
});

t('spacing around the colon does not matter',()=>{
  const a=syms(w.oreParseMotleyFool('Stock Advisor\nFoo (NASDAQ:ABC)','motley_fool'));
  const b=syms(w.oreParseMotleyFool('Stock Advisor\nFoo (NASDAQ : ABC)','motley_fool'));
  assert.strictEqual(Array.from(a).join(','),'ABC');
  assert.strictEqual(Array.from(b).join(','),'ABC');
});

t('the same name twice is one row',()=>{
  const txt='Stock Advisor\nTrade Desk (NASDAQ: TTD)\nMore on Trade Desk (NASDAQ: TTD)';
  assert.strictEqual(syms(w.oreParseMotleyFool(txt,'motley_fool')).length,1);
});

t('a plain symbol list still imports',()=>{
  // No exchange prefix anywhere: the loose scan is the fallback, not the
  // first choice.
  const got=syms(w.oreParseMotleyFool('TTD CELH AXON','motley_fool'));
  assert.ok(Array.from(got).includes('TTD')&&Array.from(got).includes('AXON'),
    'got '+Array.from(got).join(','));
});

t('the loose fallback no longer reads NASDAQ or FAQ as tickers',()=>{
  const got=Array.from(syms(w.oreParseTickerList(PAGE,'motley_fool')));
  ['NASDAQ','ARR','FAQ','OTC','SEC'].forEach(junk=>
    assert.ok(!got.includes(junk),junk+' is still being read as a ticker'));
});

t('the page is detected as Motley Fool',()=>{
  assert.strictEqual(w.oreDetectService(PAGE),'motley_fool');
});

t('Fool ideas are judged by the Fool rules, not the stock rules',()=>{
  const src=w.eval('AT_SOURCES')['motley_fool'];
  assert.strictEqual(src.ruleset,'fool');
  const rs=w.eval('AT_RULESETS')['fool'];
  assert.strictEqual(rs.noLevels,true,'Fool publishes no levels');
  assert.strictEqual(rs.rrGate,false,'and must not be gated on an R:R it never gives');
  assert.strictEqual(rs.sizeBy,'capital','sized by capital, not risk-to-stop');
});

t('an Acorn report is not claimed by the Fool parser',()=>{
  const acorn='Pattern/Why- Bull Flag\nEntry Criteria - above 55.33\nAAPL';
  assert.strictEqual(w.oreDetectService(acorn),'acorn_wealth');
});

console.log(fails?('\n'+fails+' failure(s)'):'\nfool-import: all green');
process.exit(fails?1:0);
