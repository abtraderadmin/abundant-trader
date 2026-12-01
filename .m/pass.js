// Functional pass: stocks, options, opportunities, watchlist — on real data.
const fs=require('fs'),{JSDOM,VirtualConsole}=require('jsdom');
const errs=[];
const vc=new VirtualConsole();
vc.on('jsdomError',e=>{ if(!/scrollIntoView|Not implemented/.test(e.message))errs.push('jsdomError: '+e.message); });
vc.on('error',(...a)=>{ const s=a.join(' '); if(!/scrollIntoView/.test(s))errs.push('console.error: '+s); });
const d=new JSDOM(fs.readFileSync('index.html','utf8'),
  {runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/',virtualConsole:vc});
const w=d.window;
w.addEventListener('error',e=>errs.push('window.onerror: '+(e.message||e.error)));
w.HTMLElement.prototype.scrollIntoView=function(){};

const settings=JSON.parse(fs.readFileSync('/tmp/at/settings.json','utf8'));
const trades=JSON.parse(fs.readFileSync('/tmp/at/trades.json','utf8'));
const opps=JSON.parse(fs.readFileSync('/tmp/at/opps.json','utf8'));
// Rebuild discoveries from the mirrored rows the way the pull does.
const discoveries=opps.map(r=>Object.assign({
  id:r.id,ticker:r.ticker,status:r.status,routeDecision:r.route_decision,
  source:r.source,direction:r.direction,analysisDate:r.analysis_date,
  price:r.price,entry:r.entry,stop:r.stop,target:r.target,
  support:r.support,resistance:r.resistance,rr:r.rr,shares:r.shares,
  totalRisk:r.total_risk,setup:r.setup,condition:r.condition,note:r.note
},r.data||{}));
w.localStorage.setItem('at_v2',JSON.stringify({
  settings:settings,
  trades:Array.isArray(trades)?trades:(trades.trades||[]),
  discoveries:discoveries, importQueue:[], stockHoldings:{}
}));
w.loadState(); w.renderAll();

const $=id=>w.document.getElementById(id);
let fails=0;
const T=(name,fn)=>{ try{ fn(); console.log('  ok   '+name); }
  catch(e){ fails++; console.log('  FAIL '+name+'\n       '+(e.message||e)); } };
const as=(c,m)=>{ if(!c)throw new Error(m); };
const S=w.eval('state');
module.exports={w,S,$,T,as,errs,done:()=>{
  if(errs.length){ console.log('\n'+errs.length+' console/runtime error(s):'); errs.slice(0,12).forEach(e=>console.log('  '+e)); }
  console.log(fails||errs.length?('\n'+(fails+errs.length)+' problem(s)'):'\nall green');
  process.exit(fails||errs.length?1:0);
}};
