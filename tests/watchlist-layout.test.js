// The watchlist screen's shape: what you see without scrolling or clicking.
//
// What this caught: the ranked panel was being rendered INSIDE the Decision
// History roll-up at the foot of a 30,000 character page, because
// watchlistRender wrote wlOppsHtml() into #watchlist-content and that element
// lives inside that roll-up. The panel existed and was invisible. Option Routes
// was another 18,000 characters, open, above it. And the status list landed on
// "All" -- a flat dump of every idea ever saved, rejected and traded included.
//
// The shape now: decide, then browse, then history.
//   1. the ranked panel, pinned, never collapsible, always first
//   2. the status list, landing on Watching, banded by readiness
//   3. Option Routes, collapsed -- a surface you go to on purpose
//   4. Decision History, collapsed, holding the class-session record only
const fs=require('fs'),path=require('path'),assert=require('assert');
const {JSDOM,VirtualConsole}=require('jsdom');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,
  url:'https://localhost/',virtualConsole:new VirtualConsole()});
const w=dom.window,doc=w.document;
w.HTMLElement.prototype.scrollIntoView=function(){};

let fails=0;
const t=(name,fn)=>{ try{ fn(); console.log('  ok   '+name); }
  catch(e){ fails++; console.log('  FAIL '+name+'\n       '+(e.message||e)); } };

const idea=o=>Object.assign({status:'watch',direction:'LONG',source:'acorn_wealth',
  entry:100,stop:95,target:115,
  stockScenario:{direction:'LONG',entry:100,stop:95,target:115}},o);
const many=[];
for(let i=0;i<14;i++)many.push(idea({id:i+1,ticker:'T'+i,livePrice:100+i}));
many.push(idea({id:90,ticker:'GONE',status:'rejected',livePrice:100}));
many.push(idea({id:91,ticker:'DONE',status:'entered',livePrice:100}));
w.localStorage.setItem('at_v2',JSON.stringify({
  settings:{cashAccounts:['C1'],maxLossPerTrade:200,capitalCeiling:5000,
    stockOptionsAccountValue:40000,tradeRiskPct:2,minRR:1.5},
  trades:[],discoveries:many,importQueue:[]}));
w.loadState(); w.renderAll();
w.showScreen('watchlist'); w.watchlistRender();
const scr=doc.getElementById('screen-watchlist');

// Text readable without clicking: a closed <details> contributes its summary.
function visible(el){
  let n=0;
  [...el.childNodes].forEach(c=>{
    if(c.nodeType===3){ n+=(c.textContent||'').replace(/\s+/g,' ').trim().length; return; }
    if(c.nodeType!==1)return;
    if(c.tagName==='DETAILS'&&!c.hasAttribute('open')){
      const sm=c.querySelector('summary');
      n+=sm?(sm.textContent||'').replace(/\s+/g,' ').trim().length:0; return;
    }
    if(c.hidden||c.style.display==='none')return;
    n+=visible(c);
  });
  return n;
}

t('the ranked panel has its own container, first on the screen',()=>{
  const el=doc.getElementById('wl-today');
  assert.ok(el,'#wl-today is missing');
  const kids=[...scr.children];
  assert.ok(kids.indexOf(el)<=1,
    'the ranked panel is at position '+kids.indexOf(el)+'; it must lead the screen');
  assert.ok((el.textContent||'').indexOf('LOOK AT THESE FIRST')>=0);
});

t('the ranked panel is not inside any roll-up',()=>{
  const el=doc.getElementById('wl-today');
  assert.strictEqual(el.closest('details'),null,
    'the panel is nested in a roll-up and can be collapsed out of sight');
});

t('Decision History holds the class record, not a second watchlist',()=>{
  const el=doc.getElementById('watchlist-content');
  assert.ok(el,'#watchlist-content missing');
  const txt=el.textContent||'';
  assert.ok(txt.indexOf('LOOK AT THESE FIRST')<0,
    'the ranked panel is being rendered inside Decision History again');
  assert.ok(txt.indexOf('Close to entry')<0&&txt.indexOf('Waiting for the level')<0,
    'the band list is being rendered inside Decision History again');
});

t('Option Routes is collapsed on arrival',()=>{
  const host=doc.getElementById('wo-host');
  assert.ok(host,'#wo-host missing');
  const ru=host.closest('details');
  assert.ok(ru,'Option Routes must sit in a roll-up — it is the bulk of the page');
  assert.ok(!ru.hasAttribute('open'),'it must not be open on arrival');
});

t('the status list lands on Watching, not on everything ever saved',()=>{
  assert.strictEqual(w.eval('wlFilter'),'watch');
  const active=doc.querySelector('.ftab[data-wf].active');
  assert.ok(active,'no tab marked active');
  assert.strictEqual(active.dataset.wf,'watch',
    'the active tab is '+active.dataset.wf);
});

t('the Watching tab shows the bands, not a flat list',()=>{
  w.setWlFilter('watch');
  const body=doc.getElementById('ore-wl-body');
  assert.ok((body.textContent||'').indexOf('Waiting for the level')>=0,
    'the Watching tab is still a flat list');
});

t('the other tabs stay flat, because they are records',()=>{
  w.setWlFilter('rejected');
  const body=doc.getElementById('ore-wl-body');
  assert.ok((body.textContent||'').indexOf('Waiting for the level')<0,
    'a record list does not need readiness bands');
  assert.ok((body.textContent||'').indexOf('GONE')>=0,
    'the rejected tab must still list the rejected idea');
  w.setWlFilter('watch');
});

t('the bands do not repeat the count the tabs already carry',()=>{
  const body=doc.getElementById('ore-wl-body');
  assert.ok((body.textContent||'').indexOf('Opportunities — Watching')<0,
    'the banded view is repeating the wrapper heading');
});

t('arriving at the screen is a short read',()=>{
  w.setWlFilter('watch');
  const all=(scr.textContent||'').replace(/\s+/g,' ').trim().length;
  const vis=visible(scr);
  assert.ok(vis<2600,'visible on arrival is '+vis+' chars — too long to scan');
  assert.ok(vis<all/4,'visible '+vis+' of '+all+' — most of the page must start folded');
});

t('only an actionable band is open on arrival',()=>{
  w.setWlFilter('watch');
  const open=[...scr.querySelectorAll('details[open]')]
    .map(d=>((d.querySelector('summary')||{}).textContent||'').trim());
  open.forEach(lbl=>assert.ok(/Ready now|Close to entry/.test(lbl),
    '"'+lbl.slice(0,40)+'" is open on arrival but is not actionable'));
});

console.log(fails?('\n'+fails+' failure(s)'):'\nwatchlist-layout: all green');
process.exit(fails?1:0);
