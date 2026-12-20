const fs=require('fs'),{JSDOM,VirtualConsole}=require('jsdom');
const dom=new JSDOM(fs.readFileSync('index.html','utf8'),
 {runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/',virtualConsole:new VirtualConsole()});
const w=dom.window; w.alert=()=>{}; w.HTMLElement.prototype.scrollIntoView=function(){};
for(const f of process.argv.slice(2)){
  const text=fs.readFileSync(f,'utf8');
  const res=w.spyParseGL(text);
  const label=f.replace(/^.*\//,'').replace(/^[A-Za-z0-9]{6,}-/,'');
  console.log('\n=== '+label+' ===');
  console.log('summary:',JSON.stringify(res.summary));
  let d=0; (res.days||[]).forEach(x=>d+=(x.deferred||0));
  (res.others||[]).forEach(x=>d+=(x.deferred||0));
  console.log('deferred summed from rows : '+d.toFixed(2)
    +'   summary says '+(res.summary&&res.summary.deferred!=null?res.summary.deferred.toFixed(2):'?')
    +'   '+(res.summary&&Math.abs(d-(res.summary.deferred||0))<0.02?'MATCHES':'<<< OUT'));
  (res.others||[]).filter(o=>o.deferred).forEach(o=>
    console.log('   deferred on '+o.symbol+' '+o.date+': '+o.deferred.toFixed(2)));
}
process.exit(0);
