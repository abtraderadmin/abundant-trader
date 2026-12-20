const fs=require('fs'),{JSDOM,VirtualConsole}=require('jsdom');
const dom=new JSDOM(fs.readFileSync('index.html','utf8'),
 {runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/',virtualConsole:new VirtualConsole()});
const w=dom.window; w.alert=()=>{}; w.HTMLElement.prototype.scrollIntoView=function(){};
const want={'8ab03f4c':['2026-12-14'],'685a5f23':['2026-12-10','2026-12-14'],
            '5e79e911':['2026-12-10','2026-12-14']};
for(const f of process.argv.slice(2)){
  const key=f.replace(/^.*\//,'').slice(0,8);
  const res=w.spyParseGL(fs.readFileSync(f,'utf8'));
  (res.days||[]).filter(d=>(want[key]||[]).includes(d.date)).forEach(d=>{
    console.log(JSON.stringify({file:key,date:d.date,netPL:d.netPL,qty:d.qty,
      symbol:d.symbol,legs:d.legs.length,legSyms:d.legs.map(l=>l.sym)}));
  });
}
process.exit(0);
