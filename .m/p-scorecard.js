const {w,S,$,T,as,done}=require('./pass.js');
const fs=require('fs');
const FILES={SA:'stock_advisor',RB:'rule_breakers',HG:'hidden_gems',
             DI:'dividend_investor',EV:'everlasting'};
w.eval('state.discoveries=[]');
let grand=0;
Object.keys(FILES).forEach(code=>{
  const txt=fs.readFileSync('/tmp/at/fool/'+FILES[code]+'.csv','utf8');
  const rows=w.oreParseFoolScorecard(txt,code);
  const r=w.atFoolScorecardCommit(rows);
  grand+=rows.length;
  console.log(code.padEnd(3)+String(rows.length).padStart(4)+' names  '
    +'+'+String(r.added).padStart(3)+' new  '+String(r.merged).padStart(3)+' merged');
});
const C=w.atFoolConviction('');
console.log('\nsymbols filed: '+C.total+'  (from '+grand+' service-rows)');
console.log('tier1 2+ services : '+C.t1.length);
console.log('tier2 re-called 2+: '+C.t2.length);
console.log('tier3 single call : '+C.t3.length);
console.log('\nTop of tier 1:');
C.t1.slice(0,8).forEach(r=>console.log('  '+r.symbol.padEnd(7)+r.svcCount+'svc  rep='
  +r.repMax+'  tot='+String(r.repTotal).padStart(2)+'  5Y='+String(r.fool5y??'-').padEnd(4)
  +r.svcs.join('+')));
console.log('\nTop of tier 2:');
C.t2.slice(0,5).forEach(r=>console.log('  '+r.symbol.padEnd(7)+'x'+r.repMax
  +'  5Y='+String(r.fool5y??'-').padEnd(4)+r.svcs.join('+')));

// 462 is symbols-per-service summed (168+113+64+57+60), NOT the 751 raw CSV
// rows -- a symbol re-called nine times in one service collapses to one entry
// carrying nine. Asserting the row count here was my own arithmetic error.
T('all five scorecards parse',()=>{
  as(grand===462,'service-entries: '+grand+', expected 462');
  as(C.total===335,'distinct symbols: '+C.total+', expected 335');
});
T('tiers account for every symbol',()=>
  as(C.t1.length+C.t2.length+C.t3.length===C.total,'tiers do not sum'));
T('cross-service beats repeat-in-one-service',()=>{
  as(C.t1.every(r=>r.svcCount>=2),'tier1 holds a single-service name');
  as(C.t2.every(r=>r.svcCount<2&&r.repMax>=2),'tier2 misfiled');
  as(C.t3.every(r=>r.svcCount<2&&r.repMax<2),'tier3 holds a repeat');
});
T('tier 1 is ordered by how many services agree',()=>{
  for(let i=1;i<C.t1.length;i++)
    as(C.t1[i-1].svcCount>=C.t1[i].svcCount,'tier1 out of order at '+i);
});
T('merging is additive -- SHOP keeps all four services',()=>{
  const shop=C.t1.filter(r=>r.symbol==='SHOP')[0];
  as(shop,'SHOP missing');
  as(shop.svcCount===4,'SHOP has '+shop.svcCount+' services, expected 4');
  as(shop.repMax>=9,'SHOP repMax '+shop.repMax+', expected >=9 from Stock Advisor');
});
T('a dual-symbol cell files both tickers',()=>{
  const syms=C.t1.concat(C.t2,C.t3).map(r=>r.symbol);
  as(syms.indexOf('ZG')>=0&&syms.indexOf('Z')>=0,'ZG/Z cell not split');
  as(syms.indexOf('GOOGL')>=0&&syms.indexOf('GOOG')>=0,'GOOGL/GOOG cell not split');
});
T("Fool's own Times Rec'd is kept but is NOT the conviction count",()=>{
  const shop=C.t1.filter(r=>r.symbol==='SHOP')[0];
  as(shop.d.timesRecd>0,'timesRecd dropped');
  as(shop.d.timesRecd!==shop.svcCount,'timesRecd must not be read as service count');
});
T('the newest row decides the action -- CRWD reads Reduce',()=>{
  const c=C.t1.filter(r=>r.symbol==='CRWD')[0];
  as(c,'CRWD missing');
  as(c.action==='REDUCE','CRWD action is '+c.action+', expected REDUCE');
});
T('no levels are invented on a thesis',()=>{
  const all=C.t1.concat(C.t2,C.t3);
  as(all.every(r=>r.d.entry==null&&r.d.stop==null&&r.d.target==null),'levels appeared');
});
T('re-importing one service does not double its count',()=>{
  const before=w.atFoolConviction('').t1.filter(r=>r.symbol==='SHOP')[0].repMax;
  const txt=fs.readFileSync('/tmp/at/fool/rule_breakers.csv','utf8');
  w.atFoolScorecardCommit(w.oreParseFoolScorecard(txt,'RB'));
  const after=w.atFoolConviction('').t1.filter(r=>r.symbol==='SHOP')[0];
  as(after.repMax===before,'repMax moved '+before+' -> '+after.repMax);
  as(after.svcCount===4,'svcCount moved to '+after.svcCount);
});
T('a rejected thesis stays rejected through a refresh',()=>{
  w.eval("(function(){var d=state.discoveries.filter(function(x){return x.ticker==='SHOP';})[0];d.status='reject';})()");
  const txt=fs.readFileSync('/tmp/at/fool/hidden_gems.csv','utf8');
  w.atFoolScorecardCommit(w.oreParseFoolScorecard(txt,'HG'));
  const shop=w.atFoolConviction('').t1.filter(r=>r.symbol==='SHOP')[0];
  as(shop.rejected,'rejection was wiped by the refresh');
  w.eval("(function(){var d=state.discoveries.filter(function(x){return x.ticker==='SHOP';})[0];d.status='watch';})()");
});
T('service filter narrows the list but keeps the real service counts',()=>{
  const di=w.atFoolConviction('DI');
  as(di.total>0&&di.total<C.total,'DI filter did nothing: '+di.total);
  as(di.t1.concat(di.t2,di.t3).every(r=>r.svcs.indexOf('DI')>=0),'filter leaked');
  const spg=di.t1.filter(r=>r.symbol==='SPG')[0];
  as(spg&&spg.svcCount===2,'SPG must still read 2 services under a DI filter');
});
T('a filename names its service, and an unknown one names none',()=>{
  as(w.atFoolSvcFromFilename('hidden_Gems_table-scorecard-2026-12-07.csv')==='HG','HG');
  as(w.atFoolSvcFromFilename('Rule_Breakers_table-scorecard.csv')==='RB','RB');
  as(w.atFoolSvcFromFilename('epic_table-scorecard.csv')==='EV','EV');
  as(w.atFoolSvcFromFilename('842f5d92-stock_Advisor_table-scorecard.csv')==='SA','SA');
  as(w.atFoolSvcFromFilename('Orders_11-20.csv')==='','a non-scorecard must pick nothing');
});
T('a non-scorecard CSV is refused rather than mangled',()=>
  as(w.oreParseFoolScorecard('Date,Qty,Price\n2026-01-01,5,10','SA').length===0,'parsed junk'));
T('the board renders and names the top tier',()=>{
  const h=w.atFoolConvictionHtml();
  as(h.length>500,'board is empty');
  as(h.indexOf('ON TWO OR MORE SERVICES')>=0,'tier 1 heading missing');
  as(h.indexOf('SHOP')>=0,'SHOP not on the board');
});
done();
