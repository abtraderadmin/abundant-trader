const fs=require('fs'),{JSDOM,VirtualConsole}=require('jsdom');
const dom=new JSDOM(fs.readFileSync('index.html','utf8'),
 {runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/',virtualConsole:new VirtualConsole()});
const w=dom.window,d=w.document;
w.alert=()=>{};w.confirm=()=>true;w.HTMLElement.prototype.scrollIntoView=function(){};
w.localStorage.setItem('at_v2',JSON.stringify({
 settings:{evalAccounts:['EVAL-1'],paAccounts:[],apexAccounts:{'EVAL-1':{firm:'Apex',size:50000,drawdown:2500}},futFeePerContract:3.10},
 trades:[{id:'f1',module:'futures',account:'EVAL-1',date:'2026-12-01',entryTime:'09:31:00',
  instrument:'MES',symbol:'MES',direction:'LONG',qty:2,entry:5000,exit:5010,
  grossPL:100,feesActual:6.20,netPL:93.80,feesBackfilled:true}]}));
w.loadState();w.renderAll();
w.showScreen('futures');
if(typeof w.atSetSubTab==='function'){try{w.atSetSubTab('futures','accounts');}catch(e){console.log('subtab err',e.message);}}
const el=d.getElementById('fut-recon-panel');
console.log('panel exists   :', !!el);
console.log('panel html len :', el?el.innerHTML.length:0);
console.log('host found     :', !!w.atFuturesPanelHost());
console.log('host id        :', w.atFuturesPanelHost()?w.atFuturesPanelHost().id:'-');
console.log('names          :', JSON.stringify(w.futReconNames()));
['apex-panel','rule-ledger-panel','fut-recon-panel'].forEach(function(id){console.log(id.padEnd(20),!!d.getElementById(id));});
process.exit(0);
