const fs=require('fs'),{JSDOM}=require('jsdom');
const settings=JSON.parse(fs.readFileSync('/tmp/at/settings.json','utf8'));
const all=JSON.parse(fs.readFileSync('/tmp/at/trades.json','utf8'));
function run(trades,label){
  const d=new JSDOM(fs.readFileSync('index.html','utf8'),
    {runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/'});
  const w=d.window; w.addEventListener('error',()=>{});
  w.localStorage.setItem('at_v2',JSON.stringify({settings,trades,stockHoldings:{}}));
  w.loadState(); w.renderAll(); w.showScreen('spy');
  const spy=w.document.getElementById('screen-spy');
  const m=[...spy.querySelectorAll('#spy-rings-container-day > div > div')].map(e=>e.textContent.replace(/\s+/g,' ').trim()).filter(t=>/\$/.test(t)&&t.length<32);
  const rib=w.document.getElementById('goalsRibbon2');
  const stat=rib?[...w.document.querySelectorAll('#statsRow2 .stat-tile')]
    .slice(0,2).map(t=>t.textContent.replace(/\s+/g,' ').trim()).join(' | '):'';
  console.log(label.padEnd(26)+' spy chips: '+m.join(' ')+'   stock stats: '+stat);
  w.close();
}
// Account names come from the local fixture in /tmp/at, which is never
// committed. This repo is public and these scripts must carry no account
// name, id or balance of their own.
const _st=JSON.parse(require('fs').readFileSync('/tmp/at/settings.json','utf8'));
const cashAcct=((_st.cashAccounts||[]).filter(Boolean)[0])||'Cash';
const yazSpy=all.filter(t=>t.module==='spy_day'&&t.account===cashAcct);
const drop=yazSpy.sort((a,b)=>Math.abs(b.netPL)-Math.abs(a.netPL))[0];
console.log('dropping one Yaz SPY trade worth '+drop.netPL.toFixed(2)+' ('+drop.date+')\n');
run(all,'as imported');
run(all.filter(t=>t.id!==drop.id),'with that trade removed');
