// The rows exactly as atOppFromRow produces them from the DB, through the panel.
const fs=require('fs');const {JSDOM,VirtualConsole}=require('jsdom');
const dom=new JSDOM(fs.readFileSync('index.html','utf8'),
 {runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/',virtualConsole:new VirtualConsole()});
const w=dom.window; w.HTMLElement.prototype.scrollIntoView=()=>{}; w.alert=()=>{};
const ROWS=[
 {id:'room-20261222-WYY',ticker:'WYY',status:'new',source:'mbg_room',direction:'PUT',analysisDate:'2026-12-22',price:10.54,setup:'Big Move Alarm',movedPct:14.5,normalPct:4.3,scanners:2,roomSrc:'alarm'},
 {id:'room-20261222-LSCC',ticker:'LSCC',status:'new',source:'mbg_room',direction:'CALL',analysisDate:'2026-12-22',price:188.07,setup:'Big Move Alarm',movedPct:3.5,normalPct:5.4,scanners:2,roomSrc:'alarm'},
 {id:'room-20261222-RMBS',ticker:'RMBS',status:'new',source:'mbg_room',direction:'CALL',analysisDate:'2026-12-22',price:95.07,setup:'Big Move Alarm',movedPct:3.4,normalPct:4.7,scanners:2,roomSrc:'alarm'},
 {id:'room-20261222-CAMT',ticker:'CAMT',status:'new',source:'mbg_room',direction:'PUT',analysisDate:'2026-12-22',price:79.53,setup:'Big Move Alarm',movedPct:3.0,normalPct:4.0,scanners:2,roomSrc:'alarm'},
 {id:'room-20261222-AXON',ticker:'AXON',status:'new',source:'mbg_room',direction:'PUT',analysisDate:'2026-12-22',price:431.99,setup:'Big Move Alarm',movedPct:2.5,normalPct:3.3,scanners:1,roomSrc:'alarm'}
];
w.eval('state.discoveries='+JSON.stringify(ROWS)+'; state.settings=state.settings||{};');
w.eval(`(function(){var h=document.getElementById('mbg-room-panel');
 if(!h){h=document.createElement('div');h.id='mbg-room-panel';document.body.appendChild(h);}
 h.innerHTML='';})()`);
w.eval('mbgRenderRoom()');
const html=w.document.getElementById('mbg-room-panel').innerHTML;
console.log('rendered chars: '+html.length);
// What the trader actually reads, in order.
const txt=html.replace(/<[^>]+>/g,'\n').replace(/\n{2,}/g,'\n').trim();
console.log('----');
console.log(txt);
process.exit(0);
