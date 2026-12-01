const fs=require('fs'),{JSDOM}=require('jsdom');
const d=new JSDOM(fs.readFileSync('index.html','utf8'),{runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/'});
const w=d.window; w.addEventListener('error',e=>console.log('ERR',e.message));
w.localStorage.setItem('at_v2',JSON.stringify({settings:JSON.parse(fs.readFileSync('/tmp/at/settings.json')),
  trades:JSON.parse(fs.readFileSync('/tmp/at/trades.json')),stockHoldings:{}}));
w.loadState(); w.renderAll(); w.showScreen('perf');
const perf=w.document.getElementById('screen-perf');
const tiles=()=>[...perf.querySelectorAll('.stat-tile')].slice(0,3)
  .map(t=>t.querySelector('.stat-lbl').textContent.trim()+'='+t.querySelector('.stat-val').textContent.trim()).join('  ');
console.log('default view  :',tiles());
console.log('by-account    :',[...perf.querySelectorAll('.section-title')]
  .map(s=>s.textContent.trim()).filter(x=>/^(APEX|VAULT|PA-|Apex|BVFE)/i.test(x)).join(', ')||'(none)');
const dd=w.document.getElementById('ddm-pf-acct');
console.log('filter offers :',dd?[...dd.children].map(c=>c.textContent.trim()).join(' | '):'(no dropdown)');
w.perfSetAcct && w.perfSetAcct('BVFE1E00IWNI');
w.showScreen('perf');
console.log('\npicking a closed account:');
console.log('  tiles       :',tiles());
process.exit(0);
