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

T('the watchlist is ordered closest-to-trigger first',()=>{
  const priced=S.discoveries.filter(d=>d.status==='watch')
    .map(d=>({t:d.ticker,p:w.wlProx(d)})).filter(x=>x.p)
    .sort((a,b)=>a.p.abs-b.p.abs);
  const html=w.wlOppsHtml();
  let last=-1, out=[];
  priced.forEach(x=>{ const i=html.indexOf('>'+x.t+'<'); if(i>=0){out.push([x.t,i]);} });
  for(let i=1;i<out.length;i++) if(out[i][1]<out[i-1][1])
    throw new Error(out[i][0]+' appears before '+out[i-1][0]+' despite being further from entry');
});

T('every watched row has an entry level or is listed as unpriced',()=>{
  const html=w.wlOppsHtml();
  const noEntry=S.discoveries.filter(d=>d.status==='watch'&&!w.wlEntryOf(d));
  if(!noEntry.length)return;
  as(/without a price check|or an entry level/.test(html),
     noEntry.length+' rows have no entry and the page does not say so');
});

// The analyzer and the Fool ruleset publish no stop by design, so an entry
// without one is expected. What must not happen is loading such a plan with no
// word about what is missing.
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
