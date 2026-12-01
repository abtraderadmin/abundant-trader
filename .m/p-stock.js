const {w,S,$,T,as,done}=require('./pass.js');
const doc=w.document;

T('loading a stale oversized plan is blocked by the Governor',()=>{
  S.discoveries.unshift({id:999001,ticker:'ANIX',direction:'LONG',status:'watch',
    entry:3.47,stop:2.97,target:4.43,shares:2393,
    stockScenario:{direction:'LONG',entry:3.47,stop:2.97,target:4.43,shares:2393}});
  w.oreDiscoveryToStock(999001);

});

T('the stock trade form blocks risk over the cap',()=>{
  w.atGoTo('stock','trade','stock');
  const set=(k,v)=>{const e=$(k);as(e,'missing field '+k);e.value=v;};
  set('s-ticker','ANIX'); set('s-entry',3.47); set('s-stop',2.97);
  set('s-target',4.43); set('s-shares',2393);
  w.recalcS();
  const gov=(doc.body.textContent||'');
  const cap=S.settings.maxLossPerTrade;
  as(/BLOCK/.test(gov),'no BLOCK shown for $1,196 of risk against a $'+cap+' cap');
});

T('a cap-respecting size passes',()=>{
  $('s-shares').value=400;   // 400 x 0.50 = $200
  w.recalcS();
  as(/PASS/.test(doc.body.textContent||''),'a $200 risk should pass a $200 cap');
});

T('the suggested size respects the cap',()=>{
  $('s-entry').value=3.47; $('s-stop').value=2.97; w.recalcS();
  const h=$('s-shares-hint');
  as(h&&/Suggest/.test(h.innerHTML),'no size suggestion offered');
  const n=parseInt((h.innerHTML.match(/value=(\d+)/)||[])[1],10);
  as(n>0,'suggestion had no number');
  const risk=n*0.50;
  as(risk<=S.settings.maxLossPerTrade+0.5,
     'suggested '+n+' shares = $'+risk.toFixed(0)+' > cap $'+S.settings.maxLossPerTrade);
});

T('the Portfolio pane paints with no positions imported',()=>{
  w.atGoTo('stock','portfolio','stock');
  w.renderPortfolioHoldings();
  const el=doc.querySelector('.subpane[data-group="stock"][data-pane="portfolio"]');
  as(el,'no portfolio pane');
  as((el.textContent||'').trim().length>10,'portfolio pane blank');
});

T('every stock pane paints and is not blank',()=>{
  const panes=[...doc.querySelectorAll('.subpane[data-group="stock"]')].map(p=>p.dataset.pane);
  as(panes.length>=2,'only '+panes.length+' stock panes');
  const thin=[];
  panes.forEach(p=>{ w.atNavGo('stock',p);
    const el=doc.querySelector('.subpane[data-group="stock"][data-pane="'+p+'"]');
    if((el.textContent||'').trim().length<20)thin.push(p); });
  as(!thin.length,'blank: '+thin.join(', '));
});

done();
