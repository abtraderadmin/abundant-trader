// Merge the room's views into candidates. The alarm is the only view carrying
// "normal day"; the scanner and Top 10 views are the only ones carrying price.
// Neither is complete alone.
const fs=require('fs');const {JSDOM,VirtualConsole}=require('jsdom');
const dom=new JSDOM(fs.readFileSync('/home/claude/abundant-trader/index.html','utf8'),
  {runScripts:'dangerously',url:'https://localhost/',virtualConsole:new VirtualConsole()});
const w=dom.window; w.HTMLElement.prototype.scrollIntoView=()=>{};
const parse=f=>JSON.parse(w.eval('JSON.stringify(mbgParseRoom('+
  JSON.stringify(fs.readFileSync(f,'utf8'))+'))'));
const alarm=parse('/tmp/at/room2.txt').filter(x=>x.src==='alarm');
const other=parse('/tmp/at/room2.txt').filter(x=>x.src!=='alarm')
  .concat(parse('/tmp/at/scan.txt'));
const px={}; other.forEach(o=>{ if(o.price&&!px[o.sym])px[o.sym]=o.price; });
const out=[];
alarm.forEach(a=>out.push(Object.assign({},a,{price:px[a.sym]||null})));
other.forEach(o=>{ if(!out.some(x=>x.sym===o.sym))out.push(o); });
console.log(JSON.stringify(out.map(o=>({sym:o.sym,dir:o.dir,price:o.price||null,
  movedPct:o.movedPct,normalPct:o.normalPct||null,scanners:o.scanners||0,
  setup:o.setup||null,src:o.src,dirConflict:!!o.dirConflict})),null,0));
process.exit(0);
