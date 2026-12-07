const {w,S,$,T,as,done}=require('./pass.js');
const fs=require('fs');
const F={SA:'stock_advisor',RB:'rule_breakers',HG:'hidden_gems',DI:'dividend_investor',EV:'everlasting'};
w.eval('state.discoveries=[]');
Object.keys(F).forEach(c=>w.atFoolScorecardCommit(
  w.oreParseFoolScorecard(fs.readFileSync('/tmp/at/fool/'+F[c]+'.csv','utf8'),c)));
w.atFoolRankerCommit(w.oreParseFoolRanker(fs.readFileSync('/tmp/at/fool/ranker.csv','utf8')));
// Invented holdings: three names the scorecards carry, in a made-up account.
w.eval("state.stockHoldings={a1:{acctName:'Brokerage A',positions:["
 +"{symbol:'SHOP',qty:59,totalCost:3321,value:8305,totalGain:4983,totalGainPct:150},"
 +"{symbol:'AMZN',qty:7,totalCost:874,value:1791,totalGain:917,totalGainPct:105},"
 +"{symbol:'CRWD',qty:5,totalCost:115,value:1170,totalGain:1055,totalGainPct:917}]}}");
w.renderDiscoveries();
const el=()=>w.document.getElementById('wl-fool-conv');
const old=w.document.getElementById('wl-fool');
const seen=()=>{
  const c=el().cloneNode(true);
  Array.from(c.querySelectorAll('details')).forEach(d=>{
    if(d.hasAttribute('open'))return;
    Array.from(d.children).forEach(k=>{if(k.tagName.toLowerCase()!=='summary')k.remove();});
  });
  return (c.textContent||'').replace(/\s+/g,' ').trim();
};
const vis=seen();
console.log('old separate panel content : '+JSON.stringify(old.innerHTML));
console.log('visible characters         : '+vis.length);
console.log('\n'+vis.slice(0,620)+'\n');
T('there is only one Fool section on the screen',()=>
  as(old.innerHTML==='','the old panel still renders: '+old.innerHTML.length+' chars'));
T('what you own is shown once, with a total',()=>{
  as(vis.indexOf('FOOL NAMES YOU OWN')>0,'no owned block');
  as(/\$11,266\.00/.test(vis)||/\$11,266/.test(vis),'value total missing from: '+vis.slice(0,300));
  as(/\+\$6,955/.test(vis),'gain total missing');
});
T('a sell call on something held is called out first',()=>{
  const iSell=vis.indexOf('Fool has called');
  const iTier=vis.indexOf('ON TWO OR MORE SERVICES');
  as(iSell>0&&iSell<iTier,'the sell call is not above the tiers');
  as(vis.indexOf('CRWD')>0&&vis.indexOf('CRWD')<iTier,'CRWD not in the owned block');
});
T('a name you own does NOT appear again in the tiers',()=>{
  const html=el().innerHTML;
  ['SHOP','AMZN','CRWD'].forEach(sym=>{
    const n=(html.match(new RegExp('>'+sym+'<','g'))||[]).length
           +(html.match(new RegExp('>'+sym+' <','g'))||[]).length;
    as(n<=1,sym+' appears '+n+' times in the board');
  });
});
T('the tier counts describe what they show, not the whole universe',()=>{
  const C=w.atFoolConviction('');
  const heldInT1=C.t1.filter(r=>['SHOP','AMZN','CRWD'].indexOf(r.symbol)>=0).length;
  as(heldInT1===3,'fixture wrong: expected all three held names in tier 1');
  // The count renders in its own span, so there is no space before it in the
  // concatenated text. Asserting a space was my error, not a layout bug.
  as(vis.indexOf('ON TWO OR MORE SERVICES'+(C.t1.length-3))>0,
    'tier 1 count should be '+(C.t1.length-3)+' after excluding held names');
  as(vis.indexOf('3 owned')>0,'the summary line does not say how many are owned');
  as(vis.indexOf((C.t1.length-3)+' on 2+ to look at')>0,
    'the summary line still counts names the tiers no longer show');
});
T('the once-called names are buttons you can act on',()=>{
  const btns=el().querySelectorAll('details button');
  as(btns.length>50,'only '+btns.length+' clickable names in the folded tiers');
  const any=Array.from(btns).filter(b=>/oreAnalyzeDiscovery/.test(b.getAttribute('onclick')||''));
  as(any.length>50,'the once-called chips are still inert');
});
T('the board is still short enough to read without scrolling past it',()=>
  as(vis.length<2000,'visible characters: '+vis.length));
done();
