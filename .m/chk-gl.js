const fs=require('fs'),{JSDOM,VirtualConsole}=require('jsdom');
const dom=new JSDOM(fs.readFileSync('index.html','utf8'),
 {runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/',virtualConsole:new VirtualConsole()});
const w=dom.window; w.alert=()=>{}; w.HTMLElement.prototype.scrollIntoView=function(){};
for(const f of process.argv.slice(2)){
  const text=fs.readFileSync(f,'utf8');
  const label=f.replace(/^.*\//,'').replace(/^[A-Za-z0-9]{6,}-/,'');
  console.log('\n=== '+label+' ===');
  // what the broker itself states
  let stated=null, fees=null;
  const m=text.match(/Total Gain Realized[\s\S]*?\n([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)/);
  if(m){stated=parseFloat(m[1]); fees=parseFloat(m[5]);}
  const res=w.spyParseGL(text);
  if(res.err){console.log('PARSE ERROR:',res.err);continue;}
  const days=res.days||[], others=res.others||[], undated=res.undated||[];
  let dayNet=0; days.forEach(d=>dayNet+=d.netPL);
  let othNet=0; others.forEach(o=>othNet+=o.netPL);
  let undNet=0; undated.forEach(u=>undNet+=(u.gain||0));
  console.log('broker states realized : '+stated.toFixed(2)+'   (fees '+fees.toFixed(2)+')');
  console.log('parsed SPY sessions    : '+days.length+'  net '+dayNet.toFixed(2));
  console.log('parsed other positions : '+others.length+'  net '+othNet.toFixed(2));
  console.log('parsed undated/skipped : '+undated.length+'  net '+undNet.toFixed(2));
  const total=dayNet+othNet+undNet;
  console.log('PARSED TOTAL           : '+total.toFixed(2)
    +'   '+(Math.abs(total-stated)<0.02?'MATCHES BROKER':'<<< OUT BY '+(total-stated).toFixed(2)));
  if(others.length)console.log('  others: '+others.map(o=>o.date+' '+o.symbol+' '+o.module+' '+o.netPL.toFixed(2)).join(' | '));
  if(undated.length)console.log('  undated: '+undated.map(u=>(u.raw||u.symbol||'?')+' '+(u.gain||0).toFixed(2)).join(' | '));
  console.log('  sessions: '+days.map(d=>d.date+' '+d.netPL.toFixed(2)).join(' | '));
}
process.exit(0);
