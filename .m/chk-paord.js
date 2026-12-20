const fs=require('fs'),{JSDOM,VirtualConsole}=require('jsdom');
const dom=new JSDOM(fs.readFileSync('index.html','utf8'),
 {runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/',virtualConsole:new VirtualConsole()});
const w=dom.window;
w.alert=()=>{};w.HTMLElement.prototype.scrollIntoView=function(){};
const files=process.argv.slice(2);
for(const f of files){
  const text=fs.readFileSync(f,'utf8');
  console.log('\n=== '+f.replace(/^.*\//,'').replace(/[A-Za-z0-9]{6,}-/,'')+' ===');
  console.log('old importer recognises it :', /order_date/.test(text.split('\n')[0]));
  console.log('PA importer recognises it  :', w.paOrdLooks(text));
  if(!w.paOrdLooks(text))continue;
  const p=w.paOrdParse(text);
  console.log('trades parsed              :', p.trades.length);
  console.log('warnings                   :', JSON.stringify(p.warn||[]));
  const byDay={};
  p.trades.forEach(t=>{const d=String(t.date).slice(0,10);
    byDay[d]=(byDay[d]||0)+(parseFloat(t.netPL!=null?t.netPL:t.profit)||0);});
  // The file states its own session totals; compare against them.
  const stated={};
  text.split(/\r?\n/).forEach(l=>{const m=l.match(/Session (\d{4}-\d{2}-\d{2}).*?,([-\d.]+),\s*$/);
    if(m)stated[m[1]]=parseFloat(m[2]);});
  Object.keys(stated).sort().forEach(d=>{
    const got=byDay[d]==null?null:Number(byDay[d].toFixed(2));
    console.log('  '+d+'  file says '+stated[d].toFixed(2)
      +'   parser '+(got==null?'MISSING':got.toFixed(2))
      +'   '+(got!=null&&Math.abs(got-stated[d])<0.005?'OK':'<-- MISMATCH'));
  });
  Object.keys(byDay).sort().forEach(d=>{ if(stated[d]==null)
    console.log('  '+d+'  parser has '+byDay[d].toFixed(2)+' but file states no session total'); });
}
process.exit(0);
