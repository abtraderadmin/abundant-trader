const fs=require('fs'),{JSDOM,VirtualConsole}=require('jsdom');
const dom=new JSDOM(fs.readFileSync('index.html','utf8'),
 {runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/',virtualConsole:new VirtualConsole()});
const w=dom.window; w.alert=()=>{}; w.HTMLElement.prototype.scrollIntoView=function(){};
for(const f of process.argv.slice(2)){
  const text=fs.readFileSync(f,'utf8');
  const p=w.paOrdParse(text);
  const byDay={};
  p.trades.forEach(t=>{
    const d=w.atTradeDay({module:'futures',date:t.date,entryTime:t.entryTime});
    byDay[d]=(byDay[d]||0)+(parseFloat(t.netPL)||0);
  });
  const stated={};
  text.split(/\r?\n/).forEach(l=>{const m=l.match(/Session (\d{4}-\d{2}-\d{2}).*?,([-\d.]+),\s*$/);
    if(m)stated[m[1]]=parseFloat(m[2]);});
  console.log('\n=== '+f.replace(/^.*\//,'').replace(/[A-Za-z0-9]{6,}-/,'')+' ===');
  Object.keys(stated).sort().forEach(d=>{
    const g=byDay[d]==null?null:Number(byDay[d].toFixed(2));
    console.log('  '+d+'  file '+stated[d].toFixed(2)+'   app-session-day '
      +(g==null?'MISSING':g.toFixed(2))+'   '
      +(g!=null&&Math.abs(g-stated[d])<0.005?'OK':'<-- MISMATCH'));
  });
  Object.keys(byDay).sort().forEach(d=>{if(stated[d]==null)
    console.log('  '+d+'  app has '+byDay[d].toFixed(2)+', file states no session');});
}
process.exit(0);
