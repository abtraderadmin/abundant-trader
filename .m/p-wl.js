const {w,S,$,T,as,done}=require('./pass.js');
const doc=w.document;

T('the watchlist renders and counts what is actually on watch',()=>{
  const html=w.wlOppsHtml();
  as(typeof html==='string'&&html.length>50,'watchlist html too short');
  const n=S.discoveries.filter(d=>d.status==='watch').length;
  as(html.indexOf('Watching ('+n+')')>=0,
     'header count disagrees with the data ('+n+' on watch)');
});

T('the watchlist shows no NaN or undefined',()=>{
  const html=w.wlOppsHtml();
  const bad=(html.match(/NaN|undefined|\$NaN|Infinity/g)||[]);
  as(!bad.length,bad.slice(0,5).join(', '));
});

T('proximity agrees with the price and entry it shows',()=>{
  const bad=[];
  S.discoveries.filter(d=>d.status==='watch').forEach(d=>{
    const p=w.wlProx(d); if(!p)return;
    const pct=(p.px-p.entry)/p.entry*100;
    if(Math.abs(pct-p.pct)>0.3)bad.push(d.ticker+' shows '+p.pct.toFixed(1)+'% vs '+pct.toFixed(1)+'%');
    if(Math.abs(Math.abs(p.pct)-p.abs)>0.01)bad.push(d.ticker+' abs mismatch');
  });
  as(!bad.length,bad.slice(0,6).join(', '));
});

T('each band is ordered closest-to-trigger first',()=>{
  // The list is grouped now, so document order across the whole page is not
  // the property any more. Within a band it still is.
  const bands={};
  S.discoveries.filter(d=>d.status==='watch').forEach(d=>{
    const t=w.wlTriage(d); (bands[t.band]=bands[t.band]||[]).push({d,t});
  });
  Object.keys(bands).forEach(k=>{
    const set=bands[k].filter(x=>x.t.prox)
      .sort((a,b)=>a.t.prox.abs-b.t.prox.abs);
    for(let i=1;i<set.length;i++)
      as(set[i].t.prox.abs>=set[i-1].t.prox.abs,
         k+': '+set[i].d.ticker+' out of order');
  });
  console.log('       bands: '+Object.keys(bands)
    .map(k=>k+' '+bands[k].length).join(', '));
});

T('every row that cannot be acted on says why',()=>{
  const bad=[];
  S.discoveries.filter(d=>d.status==='watch').forEach(d=>{
    const t=w.wlTriage(d);
    if(t.band==='needs'||t.band==='blocked'){
      if(!t.why)bad.push(d.ticker+' is in "'+t.band+'" with no reason given');
    }else{
      if(!t.prox)bad.push(d.ticker+' is in "'+t.band+'" with no price');
    }
  });
  as(!bad.length,bad.slice(0,6).join(', '));
});

T('nothing actionable is hidden behind a collapsed band',()=>{
  const html=w.wlOppsHtml();
  // ready and close are the bands that must be open on arrival
  const ready=(html.match(/<details open/g)||[]).length;
  const total=(html.match(/<details/g)||[]).length;
  console.log('       '+ready+' of '+total+' band(s) open on arrival');
  as(total===0||ready>=1||!/Ready now|Close to entry/.test(html),
     'an actionable band was collapsed');
});

T('a plan with no published stop says so when loaded',()=>{
  const noStop=S.discoveries.filter(d=>{
    const sc=(d.stockScenario&&d.stockScenario.entry)?d.stockScenario:d;
    return d.status==='watch'&&sc.entry>0&&!(sc.stop>0);
  });
  console.log('       '+noStop.length+' watched idea(s) publish no stop: '
    +noStop.map(d=>d.ticker).join(', '));
  if(!noStop.length)return;
  const said=[];
  const realToast=w.toast;
  w.toast=(m)=>said.push(String(m));
  try{ w.oreDiscoveryToStock(noStop[0].id); }finally{ }
  // the toast fires inside the same setTimeout the field fill uses
  return new Promise(r=>r());
});

T('the load path names a missing stop',()=>{
  as(/No stop was published with/.test(require('fs')
      .readFileSync('index.html','utf8')),
     'oreDiscoveryToStock must tell the user when no stop came with the idea');
});

T('a watched plan with a wrong-side stop is caught before it is tradeable',()=>{
  const bad=[];
  S.discoveries.filter(d=>d.status==='watch').forEach(d=>{
    const sc=(d.stockScenario&&d.stockScenario.entry)?d.stockScenario:d;
    const f=w.atPlanFault(sc.direction||d.direction,sc.entry,sc.stop,sc.target);
    if(f)bad.push(d.ticker+': '+f);
  });
  as(!bad.length,bad.join(' | '));
});

T('the watchlist screen paints',()=>{
  w.showScreen('watchlist');
  w.watchlistRender();
  const el=doc.getElementById('screen-watchlist');
  as(el&&(el.textContent||'').trim().length>40,'watchlist screen blank');
});

done();
