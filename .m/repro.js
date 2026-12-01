const fs=require('fs'),{JSDOM,VirtualConsole}=require('jsdom');
const errs=[];
const vc=new VirtualConsole();
vc.on('jsdomError',e=>errs.push('jsdomError: '+(e.message||e)));
vc.on('error',(...a)=>errs.push('console.error: '+a.join(' ').slice(0,200)));
const dom=new JSDOM(fs.readFileSync('/home/claude/abundant-trader/index.html','utf8'),
  {runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/',virtualConsole:vc});
const w=dom.window;
w.addEventListener('error',e=>errs.push('window.onerror: '+(e.message||e.error)));
const settings=JSON.parse(fs.readFileSync('/tmp/at/settings.json','utf8'));
const trades=JSON.parse(fs.readFileSync('/tmp/at/trades.json','utf8'));
w.localStorage.setItem('at_v2',JSON.stringify({settings,trades,stockHoldings:{}}));
try{ w.loadState(); }catch(e){ errs.push('loadState THREW: '+e.message); }
try{ w.renderAll(); }catch(e){ errs.push('renderAll THREW: '+e.message); }
setTimeout(()=>{
  const txt=id=>{const e=w.document.getElementById(id);return e?e.textContent.replace(/\s+/g,' ').trim():'(no #'+id+')';};
  console.log('state.trades loaded :',w.eval('(typeof state!=="undefined"&&state.trades||[]).length'));
  const rib=w.document.getElementById('goalsRibbon');
  [...rib.children].forEach(c=>{
    if(c.classList.contains('goal-sep')){console.log('  --- '+c.textContent.trim()+' ---');return;}
    const t=c.textContent.replace(/\s+/g,' ').trim();
    console.log('  '+t);
  });
  console.log('\n  transactionHistory after render:',
    w.eval('JSON.stringify(Object.keys(state.transactionHistory||{}))'));
  console.log('  one record:',
    w.eval('(function(){var v=Object.values(state.transactionHistory||{})[0];return v?JSON.stringify({dateRange:v.dateRange,totalNet:v.totalNet,days:(v.days||[]).length}):"none";})()'));
  console.log('\n  atAcctClosed() says:');
  ['BVFE1E00IWNI','BVFE1E00IWNJ','BVFE1E00IWNK','Apex-4687-102','Apex-4687-107',
   'Apex-4687-108','APEX-4687-105','APEX-4687-106','PA-APEX-4687-12','PA-APEX-4687-13']
   .forEach(n=>console.log('    %s  status=%s  closed=%s',n.padEnd(18),
     w.eval('atAcctStatus('+JSON.stringify(n)+')').padEnd(8),
     w.eval('atAcctClosed('+JSON.stringify(n)+')')));
  console.log('\n  acctNature of a PA trade:',
    w.eval('acctNature({account:"PA-APEX-4687-13",module:"futures"})'));
  console.log('');
  for(const scr of ['futures','spy','stock','perf']){
    try{ w.showScreen(scr); }catch(e){ errs.push('showScreen('+scr+') THREW: '+e.message); }
  }
  const tiles=id=>{const e=w.document.getElementById(id);if(!e)return '(no #'+id+')';
    return [...e.querySelectorAll('.stat-tile')].map(t=>
      t.querySelector('.stat-lbl').textContent.trim()+'='+t.querySelector('.stat-val').textContent.trim()).join('  ');};
  w.showScreen('futures');
  console.log('\nFUTURES stats :',tiles('statsRow'));
  w.showScreen('stock');
  console.log('STOCK stats   :',tiles('statsRow'));
  console.log('STOCK ribbon2 :',tiles('statsRow2'));
  w.showScreen('spy');
  const spy=w.document.getElementById('screen-spy');
  const rc=w.document.getElementById('spy-rings-container-day');
  console.log('   rings container children:',rc?rc.children.length:'(none)');
  const hit=[...spy.querySelectorAll('*')].filter(e=>e.children.length===0
    && /1718\.49/.test(e.textContent));
  hit.slice(0,3).forEach(e=>console.log('   1718.49 in <'+e.tagName.toLowerCase()
    +'> parent=<'+(e.parentElement&&e.parentElement.tagName.toLowerCase())
    +' id='+(e.parentElement&&e.parentElement.id)+'> text='+e.textContent.trim().slice(0,40)));
  [...spy.children].forEach(c=>{
    if(c.innerHTML.length<30)return;
    console.log('   SPY > '+(c.id||c.className||c.tagName).slice(0,26).padEnd(26)
      +String(c.innerHTML.length).padStart(6)+'  '
      +c.textContent.replace(/\s+/g,' ').trim().slice(0,64));});
  const sp=w.eval('(state.trades||[]).filter(t=>t.module==="spy_day")');
  console.log('   spy trades in state:',sp.length,
    ' net=',sp.reduce((s,t)=>s+(+t.netPL||0),0).toFixed(2),
    ' open=',sp.filter(t=>!t.status||t.status==='open').length);
  w.showScreen('perf');
  const perf=w.document.getElementById('screen-perf');
  console.log('PERF $ (first 12):',(perf.textContent.match(/-?\$[\d,]+\.\d\d/g)||[]).slice(0,12).join('  '));
  console.log('');
  console.log(errs.length?('PROBLEMS ('+errs.length+'):\n  '+errs.slice(0,12).join('\n  ')):'no console errors');
  process.exit(0);
},80);
