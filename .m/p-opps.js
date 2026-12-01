const {w,S,$,T,as,done}=require('./pass.js');
console.log('discoveries loaded: '+S.discoveries.length);

T('every discovery has a ticker and a status',()=>{
  const bad=S.discoveries.filter(d=>!d.ticker||!d.status);
  as(!bad.length,bad.length+' without ticker/status');
});

// Acorn rewrites stops once an idea has run, so published level sets do arrive
// self-contradicting. The app's job is not to receive clean data -- it is to
// refuse to size or trade a set that contradicts itself.
T('the app refuses to size any self-contradicting level set',()=>{
  const faulted=S.discoveries.filter(d=>w.atPlanFault(d.direction,d.entry,d.stop,d.target));
  console.log('       '+faulted.length+' of '+S.discoveries.length
    +' published sets contradict themselves: '+faulted.map(d=>d.ticker+'/'+d.status).join(', '));
  const sized=faulted.filter(d=>d.shares>0||d.rr>0||d.totalRisk>0)
    .map(d=>d.ticker+' sh'+d.shares+' rr'+d.rr);
  as(!sized.length,'sized despite contradicting itself: '+sized.join(', '));
  const onWatch=faulted.filter(d=>d.status==='watch').map(d=>d.ticker);
  as(!onWatch.length,'contradicting set sitting on the watchlist: '+onWatch.join(', '));
});

T('no stored size can be carried past the risk cap',()=>{
  const cap=S.settings.maxLossPerTrade||600;
  const over=S.discoveries.filter(d=>d.shares>0&&d.entry>0&&d.stop>0
    &&d.shares*Math.abs(d.entry-d.stop)>cap*1.02);
  console.log('       '+over.length+' row(s) carry a pre-fix size over the $'+cap+' cap: '
    +over.map(d=>d.ticker+' $'+(d.shares*Math.abs(d.entry-d.stop)).toFixed(0)).join(', '));
  // The load path has to cut them, so check it does rather than that they are absent.
  over.forEach(d=>{
    const rps=Math.abs(d.entry-d.stop), fit=Math.floor(cap/rps);
    as(fit>=0,'cannot size '+d.ticker);
  });
  const bad=over.filter(d=>{
    S.discoveries.unshift({id:990000+Math.floor(Math.random()*9999),ticker:d.ticker,
      direction:d.direction,status:'watch',entry:d.entry,stop:d.stop,target:d.target,
      shares:d.shares,stockScenario:{direction:d.direction,entry:d.entry,stop:d.stop,
      target:d.target,shares:d.shares}});
    const id=S.discoveries[0].id;
    w.oreDiscoveryToStock(id);
    const el=w.document.getElementById('s-shares');
    const loaded=parseFloat(el&&el.value)||0;
    return loaded*rpsOf(d)>cap*1.02;
    function rpsOf(x){return Math.abs(x.entry-x.stop);}
  }).map(d=>d.ticker);
  as(!bad.length,'loaded over cap: '+bad.join(', '));
});



T('a LONG target is above entry, a SHORT target below',()=>{
  const bad=S.discoveries.filter(d=>d.entry>0&&d.target>0&&
    (d.direction==='LONG'?d.target<=d.entry:d.direction==='SHORT'?d.target>=d.entry:false))
    .map(d=>d.ticker+' '+d.direction+' e'+d.entry+' t'+d.target+' ['+d.status+']');
  as(!bad.length,bad.join(', '));
});

T('stored R:R matches the levels it was computed from',()=>{
  const bad=[];
  S.discoveries.forEach(d=>{
    if(!(d.rr>0)||!(d.entry>0)||!(d.stop>0)||!(d.target>0))return;
    const risk=Math.abs(d.entry-d.stop), rew=Math.abs(d.target-d.entry);
    if(!risk)return;
    const calc=rew/risk;
    if(Math.abs(calc-d.rr)>0.06)bad.push(d.ticker+' stored '+d.rr+' vs '+calc.toFixed(2));
  });
  as(!bad.length,bad.join(', '));
});



T('stored totalRisk matches shares x risk-per-share',()=>{
  const bad=[];
  S.discoveries.forEach(d=>{
    if(!(d.shares>0)||!(d.entry>0)||!(d.stop>0)||!(d.totalRisk>0))return;
    const calc=d.shares*Math.abs(d.entry-d.stop);
    if(Math.abs(calc-d.totalRisk)>Math.max(1,calc*0.02))
      bad.push(d.ticker+' stored '+d.totalRisk+' vs '+calc.toFixed(2));
  });
  as(!bad.length,bad.join(', '));
});

T('the gap reading agrees with entry vs price',()=>{
  const bad=[];
  S.discoveries.forEach(d=>{
    const g=d.gap; if(!g||!(g.entry>0)||!(g.price>0))return;
    const dist=Math.abs(g.price-g.entry);
    if(Math.abs(dist-g.distance)>0.02)bad.push(d.ticker+' distance '+g.distance+' vs '+dist.toFixed(2));
    const pct=dist/g.price*100;   // the move needed as a share of today's price
    if(Math.abs(pct-g.pct)>0.6)bad.push(d.ticker+' pct '+g.pct+' vs '+pct.toFixed(2));
  });
  as(!bad.length,bad.slice(0,6).join(', '));
});

T('the Opportunities screen renders with every pane present',()=>{
  w.showScreen('ore');
  const panes=[...w.document.querySelectorAll('.subpane[data-group="ore"]')].map(p=>p.dataset.pane);
  as(panes.length>=2,'only '+panes.length+' panes: '+panes);
  const act=[...w.document.querySelectorAll('.subpane[data-group="ore"].active')];
  as(act.length===1,act.length+' active panes');
});

T('each ore pane paints without throwing and is not blank',()=>{
  const panes=[...w.document.querySelectorAll('.subpane[data-group="ore"]')].map(p=>p.dataset.pane);
  const thin=[];
  panes.forEach(p=>{
    w.atNavGo('ore',p);
    const el=w.document.querySelector('.subpane[data-group="ore"][data-pane="'+p+'"]');
    if((el.textContent||'').trim().length<20)thin.push(p);
  });
  as(!thin.length,'blank pane(s): '+thin.join(', '));
});

T('Analyze lands on the pane that shows the result',()=>{
  w.atNavGo('ore','add');
  const d=S.discoveries.find(x=>x.ticker);
  w.oreAnalyzeDiscovery(d.id);
  const act=w.document.querySelector('.subpane[data-group="ore"].active');
  as(act&&act.dataset.pane!=='add','Analyze left the user on "'+(act&&act.dataset.pane)+'"');
});

done();
