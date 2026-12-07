const {w,S,$,T,as,done}=require('./pass.js');
const fs=require('fs');
const F={SA:'stock_advisor',RB:'rule_breakers',HG:'hidden_gems',DI:'dividend_investor',EV:'everlasting'};
w.eval('state.discoveries=[]');
Object.keys(F).forEach(c=>w.atFoolScorecardCommit(
  w.oreParseFoolScorecard(fs.readFileSync('/tmp/at/fool/'+F[c]+'.csv','utf8'),c)));
const before=w.atFoolConviction('').total;
const rows=w.oreParseFoolRanker(fs.readFileSync('/tmp/at/fool/ranker.csv','utf8'));
const r=w.atFoolRankerCommit(rows);
const C=w.atFoolConviction('');
console.log('ranker rows parsed      : '+rows.length);
console.log('matched to a scorecard  : '+r.ranked);
console.log('ranked, held by none    : '+r.added);
console.log('names before / after    : '+before+' / '+C.total);
console.log('\nTier 1 top 8 as the board now orders it:');
C.t1.slice(0,8).forEach(x=>console.log('  '+x.symbol.padEnd(7)+x.svcCount+'svc  #'
  +String(x.rank??'-').padEnd(5)+'5Y '+String(x.fool5y??'-').padEnd(4)
  +x.svcs.join(' ')));
T('the ranker file parses and carries both superscores',()=>{
  as(rows.length>330,'rows: '+rows.length);
  const meli=rows.filter(x=>x.ticker==='MELI')[0];
  as(meli&&meli.foolRank===1,'MELI should be rank 1, got '+(meli&&meli.foolRank));
  as(meli.hgScore>90&&meli.rbScore>86,'superscores missing: '+meli.hgScore+'/'+meli.rbScore);
});
T('a scorecard export is NOT mistaken for the ranker',()=>
  as(w.oreParseFoolRanker(fs.readFileSync('/tmp/at/fool/hidden_gems.csv','utf8')).length===0,
     'a scorecard parsed as the ranker'));
T('the ranker overlays rank without touching service membership',()=>{
  const shop=C.t1.filter(x=>x.symbol==='SHOP')[0];
  as(shop,'SHOP gone');
  as(shop.svcCount===4,'services changed to '+shop.svcCount);
  as(shop.repMax>=9,'re-call count changed to '+shop.repMax);
  as(shop.rank!=null,'no rank applied');
});
T('a ranked name held by none of the five lands in the bottom tier',()=>{
  // MSFT was my first pick here and it is wrong: Microsoft IS on the Stock
  // Advisor scorecard, so it carries a service. The genuinely ranker-only
  // names are the nine the Ranker lists that no scorecard of ours carries.
  const all=C.t1.concat(C.t2,C.t3);
  const only=all.filter(x=>x.svcCount===0);
  as(only.length===9,'ranker-only names: '+only.length+' ('+only.map(x=>x.symbol)+')');
  as(only.every(x=>C.t3.indexOf(x)>=0),
    'a name no service of yours holds must not outrank one two services hold');
  as(all.filter(x=>x.symbol==='MSFT')[0].svcCount===1,
    'MSFT is on the Stock Advisor scorecard and must keep that service');
});
T('rank breaks ties inside a tier, and unranked names sort last',()=>{
  for(let i=1;i<C.t1.length;i++){
    const a=C.t1[i-1],b=C.t1[i];
    if(a.svcCount!==b.svcCount||a.repTotal!==b.repTotal)continue;
    as((a.rank==null?1e9:a.rank)<=(b.rank==null?1e9:b.rank),
      'tie misordered: '+a.symbol+' #'+a.rank+' before '+b.symbol+' #'+b.rank);
  }
});
T('every row offers a way to act on it',()=>{
  const h=w.atFoolConvictionHtml();
  as(h.indexOf('oreAnalyzeDiscovery(')>=0,'no Analyze action on a row');
  as(h.indexOf("oreSetDiscoveryStatus(")>=0,'no Pass action on a row');
  const snow=C.t1.concat(C.t2,C.t3).filter(x=>x.symbol==='SNOW')[0];
  as(snow,'SNOW missing');
  as(h.indexOf('oreAnalyzeDiscovery('+snow.d.id+')')>=0,
    'SNOW specifically has no Analyze button');
});
done();
