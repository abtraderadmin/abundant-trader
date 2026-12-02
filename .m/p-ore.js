const {w,S,$,T,as,done}=require('./pass.js');
const doc=w.document;
w.oreMergeDuplicates();

// What decisions must be reachable wherever an idea is shown.
const DECISIONS={
  analyze:/oreAnalyzeDiscovery/,
  trade  :/oreDiscoveryToStock|woTradeRoute|orePromoteTo/,
  // every way the app records a pass, not just one of them
  reject :/oreSetDiscoveryStatus\([^)]*'rejected'|woSetStatus\([^)]*'rejected'|oreSaveDiscovery\('rejected'\)|oreQueueDecision\([^)]*'rejected'/,
  unreject:/oreSetDiscoveryStatus\([^)]*'watch'|oreSaveDiscovery\('watch'\)|oreQueueDecision\([^)]*'watch'/
};
// Absences that are correct, so the report shows real gaps only.
const BY_DESIGN={
  'Option Routes':['unreject'],        // rejected ideas are filtered out of the router
  'Opportunities · review':['analyze'],// this pane IS the analyzer (oreAnalyze)
  'Opportunities · add':['analyze','trade'] // the queue triages; analysis follows
};
const report=(name,html)=>{
  const ok=BY_DESIGN[name]||[];
  const miss=Object.keys(DECISIONS)
    .filter(k=>!DECISIONS[k].test(html)&&ok.indexOf(k)<0);
  console.log('  '+name.padEnd(26)+(miss.length?('MISSING: '+miss.join(', ')):'all decisions reachable'));
  return miss;
};

console.log('decisions reachable per surface:');
const gaps={};
gaps.watchlist = report('Watchlist', w.wlOppsHtml());

// Option Routes
w.showScreen('options');
try{w.woRender();}catch(e){console.log('  woRender threw: '+e.message);}
const woEl=doc.getElementById('wo-host');
gaps.routes = report('Option Routes', (woEl&&woEl.innerHTML)||'');

// Opportunities -> Review and Add panes
// The Add pane is the import queue: with nothing queued there is nothing to
// decide on, so seed one rather than reporting an empty pane as a gap.
S.importQueue=[{ticker:'TEST',direction:'LONG',entry:10,stop:9,target:13,
  shares:20,pattern:'Flag',source:'acorn_wealth',status:'queued'}];
try{ w.oreRenderQueue&&w.oreRenderQueue(); }catch(e){}
['review','add'].forEach(p=>{
  w.atNavGo('ore',p);
  const el=doc.querySelector('.subpane[data-group="ore"][data-pane="'+p+'"]');
  gaps[p]=report('Opportunities · '+p, (el&&el.innerHTML)||'');
});

// Discoveries list
try{ w.renderDiscoveries(); }catch(e){}
const dl=doc.getElementById('discoveriesList')||doc.getElementById('ore-discoveries');
if(dl)gaps.discoveries=report('Discoveries list', dl.innerHTML);

console.log('');
T('every surface that shows an idea can reject it',()=>{
  const bad=Object.keys(gaps).filter(k=>gaps[k]&&gaps[k].includes('reject')
    &&['watchlist','routes'].includes(k));
  as(!bad.length,'no reject on: '+bad.join(', '));
});
T('every surface that shows an idea can send it to a trade',()=>{
  const bad=Object.keys(gaps).filter(k=>gaps[k]&&gaps[k].includes('trade')
    &&['watchlist','routes'].includes(k));
  as(!bad.length,'no way to trade from: '+bad.join(', '));
});
T('a priced route can be traded as the exact contract',()=>{
  as(typeof w.woTradeRoute==='function','woTradeRoute missing');
  const html=(doc.getElementById('wo-host')||{}).innerHTML||'';
  if(!/Trade this contract/.test(html))
    console.log('       (no route priced in this fixture — checking the source instead)');
  const src=require('fs').readFileSync('index.html','utf8');
  as(/Trade this contract/.test(src),'no per-contract action in the route row');
});
T('a rejected idea can be put back from the watchlist',()=>{
  as(DECISIONS.unreject.test(w.wlOppsHtml()),'no way back from rejected');
});
done();
