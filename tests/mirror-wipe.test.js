// An empty local collection must never wipe the mirrored one.
//
// What this caught: holdings ids are "account|SYMBOL" and the tombstone pass in
// atPushRows works off the stored signature map, not off the table. A save made
// while state.stockHoldings was {} sent zero rows, so every id in the signature
// map was tombstoned -- all 39 positions, with the cost basis and acquisition
// dates the year-end write-off is built from. The portfolio is filled only by
// broker import and is never emptied by hand, so an empty object is always "not
// loaded on this device".
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync(require('path').join(__dirname,'..','index.html'),'utf8');

function sandbox(){
  const src=html.slice(html.indexOf('function atSigGet'));
  const body=src.slice(0,src.indexOf('\nfunction atAcctId'));
  const store={},upserts=[];
  const ctx={
    localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>{store[k]=v;}},
    atUser:{id:'u'}, atHash:s=>'h'+s.length,
    atSbReady:()=>({from:()=>({upsert:async r=>{upserts.push(r);return{};}})}),
    console:{warn(){},log(){}},
    JSON,Date,Object,String,Array
  };
  vm.createContext(ctx);
  vm.runInContext(body,ctx);
  return {ctx,upserts};
}
const rows=n=>Array.from({length:n},(_,i)=>
  ({id:'Acct|SYM'+i,user_id:'u',symbol:'SYM'+i,deleted:false,updated_at:'t'}));

let fails=0;
const t=(name,fn)=>{ try{ fn(); console.log('  ok   '+name); }
  catch(e){ fails++; console.log('  FAIL '+name+'\n       '+e.message); } };

t('atPushRows still tombstones a row that really went away',async()=>{
  const {ctx,upserts}=sandbox();
  await ctx.atPushRows('holdings','sig',rows(3),{data:{}});
  upserts.length=0;
  await ctx.atPushRows('holdings','sig',rows(3).slice(0,2),{data:{}});
  const sent=upserts[0]||[];
  assert.strictEqual(sent.length,1,'one row left, so one tombstone');
  assert.strictEqual(sent[0].deleted,true);
  assert.strictEqual(sent[0].id,'Acct|SYM2');
});

t('an un-imported portfolio does not wipe the mirrored one',()=>{
  // The guard lives in atPushHoldings, so assert on the source: an empty
  // stockHoldings has to return before any row is built.
  const i=html.indexOf('async function atPushHoldings');
  assert.ok(i>0,'atPushHoldings present');
  const head=html.slice(i,html.indexOf('var rows=[], snaps=[];',i));
  assert.ok(/Object\.keys\(state\.stockHoldings\)\.length/.test(head),
    'atPushHoldings must return early when no accounts are loaded, or a save\n'
    +'       with nothing imported tombstones every mirrored position');
});

t('an un-imported transaction history does not wipe the mirrored one',()=>{
  const i=html.indexOf('async function atPushTransactions');
  assert.ok(i>0,'atPushTransactions present');
  const head=html.slice(i,html.indexOf('var rows=[];',i));
  assert.ok(/Object\.keys\(state\.transactionHistory\)\.length/.test(head),
    'atPushTransactions must return early when nothing is loaded');
});

t('a whole-table tombstone is not silent',()=>{
  assert.ok(/push sent no rows and is tombstoning all/.test(html),
    'atPushRows must warn when it wipes every mirrored row');
});

setTimeout(()=>{
  console.log(fails?('\n'+fails+' failure(s)'):'\nmirror-wipe: all green');
  process.exit(fails?1:0);
},40);
