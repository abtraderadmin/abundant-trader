const fs=require('fs'),{JSDOM}=require('jsdom');
const html=fs.readFileSync('index.html','utf8');
const d=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/'});
const w=d.window;w.addEventListener('error',()=>{});
w.localStorage.setItem('at_v2',JSON.stringify({settings:JSON.parse(fs.readFileSync('/tmp/at/settings.json')),
  trades:JSON.parse(fs.readFileSync('/tmp/at/trades.json')),stockHoldings:{}}));
w.loadState();w.renderAll();
['futures','stock','spy','options','ore','watchlist','riskplan','log','perf','cfg'].forEach(s=>{try{w.showScreen(s);}catch(e){}});
setTimeout(()=>{
  const wanted=[...new Set((html.match(/getElementById\(['"]([\w-]+)['"]\)/g)||[])
    .map(m=>m.replace(/.*['"]([\w-]+)['"].*/,'$1')))];
  const absent=wanted.filter(id=>!w.document.getElementById(id));
  absent.forEach(id=>{
    const n=(html.match(new RegExp("getElementById\\(['\"]"+id+"['\"]\\)","g"))||[]).length;
    const created=html.indexOf("id=\""+id+"\"")>=0||html.indexOf("id='"+id+"'")>=0
      ||html.indexOf("el.id='"+id+"'")>=0||html.indexOf("id=\\\""+id)>=0;
    console.log((created?'built somewhere':'NEVER CREATED ').padEnd(16)+id+'   ('+n+' lookups)');
  });
  process.exit(0);
},80);
