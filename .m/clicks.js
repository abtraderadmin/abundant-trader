const fs=require('fs'),{JSDOM,VirtualConsole}=require('jsdom');
const vc=new VirtualConsole(); const thrown=[];
vc.on('jsdomError',e=>{const m=(e.message||'')+''; if(!/Not implemented/.test(m))thrown.push('jsdom: '+m.slice(0,120));});
const dom=new JSDOM(fs.readFileSync('index.html','utf8'),
  {runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/',virtualConsole:vc});
const w=dom.window,d=w.document;
w.alert=()=>{}; w.confirm=()=>false; w.prompt=()=>null; w.open=()=>null;
w.print=()=>{}; w.scrollTo=()=>{};
// jsdom has no layout, so this is harness noise, not an app fault.
w.HTMLElement.prototype.scrollIntoView=function(){};
w.addEventListener('error',e=>thrown.push('onerror: '+(e.message||e.error)));
const _settings=JSON.parse(fs.readFileSync('/tmp/at/settings.json','utf8'));
// Take the account name from the local fixture rather than hardcoding one:
// this file is committed to a public repo and must carry no account names.
const _acct=((_settings.cashAccounts||[]).filter(n=>n&&n.trim())[0])||'Cash';
w.localStorage.setItem('at_v2',JSON.stringify({
  settings:_settings,
  trades:JSON.parse(fs.readFileSync('/tmp/at/trades.json','utf8')),
  stockHoldings:{[_acct]:{acctName:_acct,accountType:'cash',cash:100,ts:'Nov 6 2026 06:58 PM ET',
    positions:[{symbol:'AAA',qty:10,price:100,value:1000,totalCost:800,totalGain:200,totalGainPct:25,daysGain:1,changePct:.5}],
    summary:{netValue:1000}}}}));
w.loadState(); w.renderAll();
const screens=[...d.querySelectorAll('section.screen')].map(s=>s.id.replace('screen-',''));
const DANGER=/delete|clear|reset|wipe|remove|purge|restore|signOut|logout|retire/i;
let clicked=0,skipped=0;
const fails=[];
for(const scr of screens){
  w.showScreen(scr);
  const els=[...d.querySelectorAll('#screen-'+scr+' [onclick]')];
  for(const el of els){
    const h=el.getAttribute('onclick')||'';
    if(DANGER.test(h)){skipped++;continue;}
    const before=thrown.length;
    try{ el.dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true})); }
    catch(e){ fails.push(scr+' :: '+h.slice(0,70)+'  -> '+e.message); }
    if(thrown.length>before)fails.push(scr+' :: '+h.slice(0,70)+'  -> '+thrown[thrown.length-1].slice(0,90));
    clicked++;
  }
}
console.log('clicked          : '+clicked);
console.log('skipped (danger) : '+skipped);
console.log('failures         : '+fails.length);
[...new Set(fails)].slice(0,18).forEach(f=>console.log('   ! '+f));
process.exit(0);
