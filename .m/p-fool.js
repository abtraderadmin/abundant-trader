const {w,S,$,T,as,done}=require('./pass.js');
// A realistic Motley Fool "new recommendations" paste.
const FOOL=`Stock Advisor
New Recommendations

The Trade Desk (NASDAQ: TTD)
Recommended by Stock Advisor on December 1, 2026
Why we like it: The Trade Desk is the largest independent demand-side platform
in digital advertising. CEO Jeff Green has guided the company to 20%+ revenue
growth. We recommend buying shares at current prices. Risk: competition from
Amazon DSP and Google's DV360.

Celsius Holdings (NASDAQ: CELH)
Recommended by Rule Breakers on December 1, 2026
Why we like it: Energy drink share gains continue. The PepsiCo distribution
agreement, signed in 2022, remains the key driver. This is a volatile holding.

Axon Enterprise (NASDAQ: AXON)
Recommended by Stock Advisor on November 24, 2026
Why we like it: TASER and body camera franchises, plus a growing software ARR
business. Management targets 20% annual growth through 2030.

How to invest: We suggest allocating no more than 5% of your portfolio to any
single position. Hold for at least 3 to 5 years. See our FAQ and Terms of Use.
`;
console.log('detected service: '+w.oreDetectService(FOOL));
const parsed=w.oreParseMotleyFool(FOOL,'motley_fool');
console.log('tickers found: '+parsed.map(p=>p.ticker).join(', '));
parsed.forEach(p=>console.log('   '+p.ticker.padEnd(6)+' | '+(p.pattern||'(no service)').padEnd(14)
  +' | '+(p.alertDate||'(no date)').padEnd(20)+' | '+(p.special||'')));
const want=['TTD','CELH','AXON'];
const got=parsed.map(p=>p.ticker);
const missing=want.filter(t=>!got.includes(t));
const junk=got.filter(t=>!want.includes(t));
console.log('missing real tickers : '+(missing.join(', ')||'none'));
console.log('junk picked up       : '+(junk.join(', ')||'none'));

T('the Fool paste is recognised as Motley Fool',()=>{
  as(w.oreDetectService(FOOL)==='motley_fool','got '+w.oreDetectService(FOOL));
});
T('every real recommendation is found',()=>as(!missing.length,'missed '+missing.join(', ')));
T('no prose word is imported as a ticker',()=>as(!junk.length,'junk: '+junk.join(', ')));
T('Fool rows carry the fool ruleset, not the stock one',()=>{
  const rs=w.eval('AT_SOURCES')['motley_fool'];
  as(rs&&rs.ruleset==='fool','got '+JSON.stringify(rs));
  const r=w.eval('AT_RULESETS')['fool'];
  as(r&&r.noLevels===true,'fool ruleset must expect no levels');
  as(r.rrGate===false,'fool must not be gated on R:R it never publishes');
});
done();
