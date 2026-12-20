const fs=require('fs'),{JSDOM,VirtualConsole}=require('jsdom');
const dom=new JSDOM(fs.readFileSync('/home/claude/abundant-trader/index.html','utf8'),
 {runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/',virtualConsole:new VirtualConsole()});
const w=dom.window; w.alert=()=>{}; w.HTMLElement.prototype.scrollIntoView=function(){};
w.eval("state.settings.evalAccounts=['EVAL-SIM'];state.settings.paAccounts=['PA-FUNDED'];state.settings.cashAccounts=['CASH-1'];state.settings.paperAccounts=['PAPER-1']");
w.eval('state.trades='+JSON.stringify([
 {id:'r1',module:'futures',account:'PA-FUNDED',date:'2026-12-01',netPL:100,entryTime:'10:00:00',qty:1,direction:'LONG'},
 {id:'s1',module:'futures',account:'EVAL-SIM',date:'2026-12-03',netPL:9999,entryTime:'10:00:00',qty:1,direction:'LONG'},{id:'r2',module:'stock',account:'CASH-1',date:'2026-12-02',netPL:50,qty:10,direction:'LONG'},{id:'s2',module:'stock',account:'PAPER-1',date:'2026-12-04',netPL:-500,qty:5,direction:'LONG'}]));
w.eval("state.perfFilter={acct:'all',mod:'all',dir:'all',nature:'all'}");
const d=w.document; const el=d.createElement('div'); el.id='perfContent'; d.body.appendChild(el);
w.eval('renderPerf()');
const h=el.innerHTML;
h.split(/</).forEach(seg=>{ if(/9,?999/.test(seg)) console.log('HIT:',seg.slice(0,160)); });
process.exit(0);
