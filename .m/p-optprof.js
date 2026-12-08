const {w,T,as,done}=require('./pass.js');
const fs=require('fs');
const txt=fs.readFileSync('/tmp/at/opt/alert.txt','utf8');
const spot=JSON.parse(fs.readFileSync('/tmp/at/opt/data.json','utf8')).spot;
const P=w.oreParseOptionProfessor(txt);
const E=w.atOptProfEval(P,spot,'2026-12-07');
console.log('parsed  L1 '+P.level1.length+'  L2 '+P.level2.length+'  L3 '+P.level3.length);
console.log('blocked rows: '+E.blocked+' of '+E.rows.length);
console.log('\nLOOK AT FIRST');
console.log('scr  lvl  tkr    strategy            exp         DTE  move/30d  R:R   note');
console.log('-'.repeat(104));
E.rows.slice(0,14).forEach(r=>console.log(
  String(r.score==null?'—':r.score).padStart(3)+'  '+r.level+'    '+String(r.ticker).padEnd(6)+
  ' '+String(r.strategy).padEnd(19)+String(r.expiry).padEnd(12)+String(r.dte).padStart(4)+'  '+
  (r.level===2?((r.yieldPer30||0).toFixed(2)+'%/mo yld').padStart(9)
    :((r.movePer30!=null?r.movePer30.toFixed(1):'—')+'%').padStart(9))+'  '+
  (r.rr!=null?r.rr.toFixed(2):'  — ').padStart(5)+'  '+
  (r.flags.concat(r.blocks).join('; '))));
console.log('\nBLOCKED');
E.rows.filter(r=>r.blocks.length).forEach(r=>console.log(
  '  '+String(r.ticker).padEnd(6)+r.strategy.padEnd(20)+r.blocks.join('; ')));

T('all 32 alerts parse, in the right three levels',()=>{
  as(P.level1.length===24,'L1 '+P.level1.length);
  as(P.level2.length===3,'L2 '+P.level2.length);
  as(P.level3.length===5,'L3 '+P.level3.length);
});
T('no row carries another row’s strikes',()=>{
  const want={TJX:[145,120],CCI:[92.5,55],ORCL:[125,55],AAPL:[357.5,310],
    BAC:[47.5,40],WFC:[85,55],SCHW:[95,60],NEM:[135,100],ADBE:[265,180]};
  Object.keys(want).forEach(t=>{
    const r=P.level1.filter(x=>x.ticker===t)[0];
    as(r,t+' missing from level 1');
    as(r.legs[0].strike===want[t][0]&&r.legs[1].strike===want[t][1],
      t+' got '+JSON.stringify(r.legs.map(l=>l.strike))+', expected '+JSON.stringify(want[t]));
  });
});
T('a company with no printed ticker is still resolved',()=>{
  as(P.level1.filter(x=>x.ticker==='HL').length===1,'Hecla did not resolve to HL');
});
T('the calls-only row is not read as a strangle',()=>{
  const low=P.level1.filter(x=>x.ticker==='LOW')[0];
  as(low&&low.strategy==='long_call','LOW is '+(low&&low.strategy));
  as(low.legs.length===1,'LOW has '+low.legs.length+' legs');
});
T('dates split across lines are read',()=>{
  const m={CCI:'2027-03-19',CCJ:'2027-02-19',HL:'2027-03-19',TJX:'2027-01-15'};
  Object.keys(m).forEach(t=>{
    const r=P.level1.filter(x=>x.ticker===t)[0];
    as(r.expiry===m[t],t+' expiry '+r.expiry+', expected '+m[t]);
  });
});
T('a year printed in the past is corrected forward and the change is shown',()=>{
  // Confirmed by the user: these are 2027 alerts and a 2026 year is a typo.
  const rolled=E.rows.filter(r=>r.flags.some(f=>/the year in the PDF is a typo/.test(f)));
  as(rolled.length===5,'expected 5 corrected rows, got '+rolled.length+
    ' ('+rolled.map(r=>r.ticker)+')');
  as(rolled.every(r=>r.expiry.slice(0,4)==='2027'),
    'a corrected row is not in 2027: '+rolled.map(r=>r.ticker+' '+r.expiry));
  as(rolled.every(r=>r.score!=null),'a corrected alert is still scoring nothing');
  as(E.blocked===0,'still blocking '+E.blocked+' rows');
  // The printed value stays on the record so the two can be compared.
  as(rolled.every(r=>r.printedExpiry&&r.printedExpiry.slice(0,4)==='2026'),
    'the original printed date was discarded');
});
T('his max-gain arithmetic is checked, and it holds',()=>{
  const l3=E.rows.filter(r=>r.level===3);
  as(l3.length===5,'L3 rows '+l3.length);
  l3.forEach(r=>as(!r.flags.some(f=>/max gain/.test(f)),
    r.ticker+' max gain disagrees: '+r.flags));
});
T('required move is normalised per 30 days, not taken raw',()=>{
  const aapl=E.rows.filter(r=>r.ticker==='AAPL'&&r.level===1)[0];
  const schw=E.rows.filter(r=>r.ticker==='SCHW')[0];
  as(aapl.nearMovePct<schw.nearMovePct,'fixture: AAPL should need the smaller raw move');
  as(aapl.movePer30>schw.movePer30,
    'AAPL needs '+aapl.movePer30.toFixed(1)+'%/mo vs SCHW '+schw.movePer30.toFixed(1)
    +'% — eleven days has to cost it');
  as(schw.score>aapl.score,'the eleven-day trade still outranks the seventy-four-day one');
});
T('a strangle breakeven carries the whole premium on both sides',()=>{
  const tjx=E.rows.filter(r=>r.ticker==='TJX'&&r.level===1)[0];
  as(Math.abs(tjx.upBE-(145+2.65))<0.01,'call BE '+tjx.upBE);
  as(Math.abs(tjx.dnBE-(120-2.65))<0.01,'put BE '+tjx.dnBE);
});
done();
