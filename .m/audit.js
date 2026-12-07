const fs=require('fs'),{JSDOM,VirtualConsole}=require('jsdom');
const html=fs.readFileSync('index.html','utf8');
const errs=[],warns=[];
const vc=new VirtualConsole();
vc.on('jsdomError',e=>errs.push('jsdomError: '+(e.message||e).slice(0,160)));
vc.on('error',(...a)=>errs.push('console.error: '+a.join(' ').slice(0,160)));
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/',virtualConsole:vc});
const w=dom.window,d=w.document;
w.addEventListener('error',e=>errs.push('onerror: '+(e.message||e.error)));
// Account names come from the local fixture in /tmp/at, which is never
// committed. This repo is public and these scripts must carry no account
// name, id or balance of their own.
const _st=JSON.parse(fs.readFileSync('/tmp/at/settings.json','utf8'));
const cashAcct=((_st.cashAccounts||[]).filter(Boolean)[0])||'Cash';
w.localStorage.setItem('at_v2',JSON.stringify({
  settings:JSON.parse(fs.readFileSync('/tmp/at/settings.json','utf8')),
  trades:JSON.parse(fs.readFileSync('/tmp/at/trades.json','utf8')),
  stockHoldings:{[cashAcct]:{acctName:cashAcct,accountType:'cash',cash:1000,ts:'Nov 6 2026 06:58 PM ET',
    positions:[{symbol:'AAA',qty:10,price:100,value:1000,totalCost:800,totalGain:200,totalGainPct:25,daysGain:1,changePct:.5}],
    summary:{netValue:1000}}}}));
w.loadState(); w.renderAll();
const screens=[...d.querySelectorAll('section.screen')].map(s=>s.id.replace('screen-',''));
for(const s of screens){try{w.showScreen(s);}catch(e){errs.push('showScreen('+s+'): '+e.message);}}

setTimeout(()=>{
  // 1. every handler named in markup must exist
  const attrs=['onclick','onchange','oninput','onsubmit','ontoggle','onblur','onkeydown','onfocus'];
  const missing=new Set(), seen=new Set();
  d.querySelectorAll('*').forEach(el=>{
    attrs.forEach(a=>{
      const v=el.getAttribute&&el.getAttribute(a); if(!v)return;
      (v.match(/\b([A-Za-z_$][\w$]*)\s*\(/g)||[]).forEach(m=>{
        const fn=m.slice(0,-1).trim();
        if(['if','for','while','return','function','catch','switch','typeof','new','this'].includes(fn))return;
        seen.add(fn);
        let ok=false; try{ok=typeof w.eval('typeof '+fn)==='string'&&w.eval('typeof '+fn)==='function';}catch(e){}
        if(!ok)missing.add(fn+'  [<'+el.tagName.toLowerCase()+' '+a+'>]');
      });
    });
  });
  console.log('handlers referenced in markup : '+seen.size);
  console.log('handlers that do not exist    : '+missing.size);
  [...missing].slice(0,14).forEach(m=>errs.push('missing handler: '+m));

  // 2. duplicate element ids
  const ids={};
  d.querySelectorAll('[id]').forEach(e=>{ids[e.id]=(ids[e.id]||0)+1;});
  const dups=Object.entries(ids).filter(([,n])=>n>1);
  console.log('duplicate element ids         : '+dups.length);
  dups.slice(0,10).forEach(([k,n])=>warns.push('duplicate id #'+k+' ×'+n));

  // 3. getElementById targets that never exist
  const wanted=[...new Set((html.match(/getElementById\(['"]([\w-]+)['"]\)/g)||[])
    .map(m=>m.replace(/.*['"]([\w-]+)['"].*/,'$1')))];
  const absent=wanted.filter(id=>!d.getElementById(id));
  console.log('getElementById ids, total     : '+wanted.length+'  never present: '+absent.length);

  console.log('\nscreens visited               : '+screens.length);
  console.log('ERRORS  : '+errs.length);
  errs.slice(0,16).forEach(e=>console.log('   ! '+e));
  console.log('WARNINGS: '+warns.length);
  warns.slice(0,12).forEach(e=>console.log('   ~ '+e));
  process.exit(0);
},120);
