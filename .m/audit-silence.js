// Does each parser SAY when it could not use part of its input?
// Feed every importer a file with rows it will accept and rows it will not,
// then ask: does the result expose the rejects at all?
const fs=require('fs'),{JSDOM,VirtualConsole}=require('jsdom');
const dom=new JSDOM(fs.readFileSync('index.html','utf8'),
 {runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/',virtualConsole:new VirtualConsole()});
const w=dom.window; w.alert=()=>{}; w.HTMLElement.prototype.scrollIntoView=function(){};

const REJECT_KEYS=/skip|drop|reject|fail|unparsed|undated|warn|err|ignored|unknown|left|miss/i;

function probe(name,call,goodCount){
  let out;
  try{ out=call(); }catch(e){ return{name,verdict:'THREW',detail:e.message.slice(0,60)}; }
  if(out==null)return{name,verdict:'NULL'};
  const arr=Array.isArray(out)?out:null;
  const got=arr?arr.length:(out.days?out.days.length:
             (out.trades?out.trades.length:(out.items?out.items.length:
             (out.positions?out.positions.length:null))));
  // does the shape carry anything about what it refused?
  const keys=arr?[]:Object.keys(out);
  const tell=keys.filter(k=>REJECT_KEYS.test(k)&&
    (Array.isArray(out[k])?out[k].length:out[k]));
  const tellAny=keys.filter(k=>REJECT_KEYS.test(k));
  return{name,
    accepted:got,
    expectedGood:goodCount,
    reportsRejects: tell.length?('yes: '+tell.join(',')) :
                    (tellAny.length?('field exists but empty: '+tellAny.join(',')):'NO'),
    verdict: tell.length?'reports':(tellAny.length?'has field':'SILENT')};
}

const JUNK='\n!!! not a row at all !!!\nZZZZZZZZZZ,,,,,,,,,\n';

const cases=[
 ['oreParseAcornSetups',()=>w.oreParseAcornSetups(
   'AAA\nEntry: 10.00 Stop: 9.00 Target: 12.00\n'+JUNK),1],
 ['oreParseAcornWealth',()=>w.oreParseAcornWealth(
   'AAA Bullish Smart Surge\nEntry 10.00 Stop 9.00 Target 12.00\n'+JUNK),1],
 ['oreParseFoolScorecard',()=>w.oreParseFoolScorecard(
   'Symbol,Company,Action,Times Rec\'d\nAAA,Alpha,Buy,2\n'+JUNK,'SA'),1],
 ['oreParseFoolRanker',()=>w.oreParseFoolRanker(
   'Rank,Symbol\n1,AAA\n'+JUNK),1],
 ['oreParseOptionProfessor',()=>w.oreParseOptionProfessor(
   'Buy AAA Jan 15, 2027 100 Call\n'+JUNK),1],
 ['parseEtradePortfolio',()=>w.parseEtradePortfolio(
   'Symbol,Last Price,Change,%Change,Qty,Price Paid,Day\'s Gain,Total Gain,%,Value,Cost/Share,YTD,%,Total Cost,Date,PE\n'
   +'AAA,10,0,0,5,8,1,10,2,50,8,0,0,40,,0\n'+JUNK),1],
 ['parseEtradeTransactions',()=>w.parseEtradeTransactions(
   'TransactionDate,TransactionType,SecurityType,Symbol,Quantity,Amount,Price,Commission,Description\n'
   +'12/01/2026,Bought,EQ,AAA,10,-100,10,0,buy\n'+JUNK),1],
 ['spyParseGL',()=>w.spyParseGL(
   'TAXABLE G&L DETAILS\nSymbol,Quantity,Date,Cost/Share $,Total Cost $,Date,Price/Share $,Proceeds $,Gain $,Deferred Loss $,Term,Lot Selection\n'
   +"SPY Dec 07 '26 $700 Call,2,--,--,200.00,--,--,300.00,100.00,--,Short,--\n"
   +'    Sell To Close,2,12/07/2026,1.00,200.00,12/07/2026,1.50,300.00,100.00,.00,Short,FIFO,\n'
   +"BBB Dec 07 '26 $1 Call,1,--,--,1.00,--,--,2.00,1.00,--,Short,--\n"   // no lot row = no date
   +'Total,,,,,,,,,,'),1],
];

console.log('parser                        accepted   reports what it refused');
console.log('-------------------------------------------------------------------');
const bad=[];
cases.forEach(([n,fn,g])=>{
  const r=probe(n,fn,g);
  const v=(r.verdict==='reports')?'ok' :
          (r.verdict==='has field'?'~ ':'<<');
  console.log(v+' '+n.padEnd(27)+String(r.accepted==null?'?':r.accepted).padEnd(10)
    +(r.reportsRejects||r.verdict||''));
  if(r.verdict==='SILENT'||r.verdict==='THREW')bad.push(n+' ('+r.verdict+')');
});
console.log('\nSILENT or THREW: '+(bad.length?bad.join(' | '):'none'));
process.exit(0);
