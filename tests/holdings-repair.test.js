// Positions the mirror has never heard of get pushed on their own.
//
// A save made before the portfolio had been imported sent zero rows and
// tombstoned all 39 mirrored positions. That push also wrote an empty
// signature map, so the next push WOULD have restored everything -- but a push
// only happens on saveState(), and opening the app changes nothing. The repair
// never fired, and the cost basis behind the year-end write-off sat flagged
// deleted while the one device holding it did nothing. "Open it and let it
// save" is not a recovery path for a data-integrity problem.
const fs=require('fs'),path=require('path'),assert=require('assert');
const {JSDOM,VirtualConsole}=require('jsdom');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,
  url:'https://localhost/',virtualConsole:new VirtualConsole()});
const w=dom.window;
w.HTMLElement.prototype.scrollIntoView=function(){};

let fails=0;
const t=(name,fn)=>{ try{ return fn(); }catch(e){ fails++;
  console.log('  FAIL '+name+'\n       '+(e.message||e)); } };
const ok=name=>console.log('  ok   '+name);

const positions=n=>Array.from({length:n},(_,i)=>
  ({symbol:'SYM'+i,qty:10,pricePaid:5,lastPrice:6,value:60,totalCost:50,totalGain:10}));

function setup(holdings,sig){
  w.localStorage.clear();
  w.localStorage.setItem('at_v2',JSON.stringify({
    settings:{cashAccounts:['Acct']},trades:[],discoveries:[],importQueue:[],
    stockHoldings:holdings}));
  if(sig)w.localStorage.setItem('at_holdings_sig',JSON.stringify(sig));
  w.loadState();
  const sent=[];
  w.eval('window.__sent=[]');
  // atUser is declared with let, so it is a lexical binding rather than a
  // window property -- set it the way the app would.
  w.eval('atUser={id:"u"}');
  w.atPushHoldings=async function(){ w.__sent.push('pushed'); return true; };
  return w.__sent;
}

(async()=>{
  await t('positions the mirror does not know about are pushed',async()=>{
    const sent=setup({Acct:{acctName:'Acct',positions:positions(39)}},null);
    const r=await w.atRepairHoldingsMirror();
    assert.strictEqual(r,true,'the repair must run');
    assert.strictEqual(Array.from(sent).length,1,'exactly one push');
    ok('positions the mirror does not know about are pushed');
  });

  await t('nothing is pushed once the mirror knows about them',async()=>{
    const sent=setup({Acct:{acctName:'Acct',positions:positions(39)}},
                     {'Acct|SYM0':'h1'});
    const r=await w.atRepairHoldingsMirror();
    assert.strictEqual(r,false,'must not re-push what is already mirrored');
    assert.strictEqual(Array.from(sent).length,0);
    ok('nothing is pushed once the mirror knows about them');
  });

  await t('a device with no portfolio pushes nothing',async()=>{
    const sent=setup({},null);
    const r=await w.atRepairHoldingsMirror();
    assert.strictEqual(r,false,'an empty portfolio must never reach the mirror');
    assert.strictEqual(Array.from(sent).length,0);
    ok('a device with no portfolio pushes nothing');
  });

  await t('an account with an empty position list pushes nothing',async()=>{
    const sent=setup({Acct:{acctName:'Acct',positions:[]}},null);
    assert.strictEqual(await w.atRepairHoldingsMirror(),false);
    assert.strictEqual(Array.from(sent).length,0);
    ok('an account with an empty position list pushes nothing');
  });

  await t('it is idempotent across repeated loads',async()=>{
    setup({Acct:{acctName:'Acct',positions:positions(3)}},null);
    let pushes=0;
    w.atPushHoldings=async function(){
      pushes++;
      w.localStorage.setItem('at_holdings_sig',JSON.stringify({'Acct|SYM0':'h'}));
      return true;
    };
    await w.atRepairHoldingsMirror();
    await w.atRepairHoldingsMirror();
    await w.atRepairHoldingsMirror();
    assert.strictEqual(pushes,1,'pushed '+pushes+' times; must settle after one');
    ok('it is idempotent across repeated loads');
  });

  await t('a signed-out device does nothing',async()=>{
    const sent=setup({Acct:{acctName:'Acct',positions:positions(5)}},null);
    w.eval('atUser=null');
    assert.strictEqual(await w.atRepairHoldingsMirror(),false);
    assert.strictEqual(Array.from(sent).length,0);
    ok('a signed-out device does nothing');
  });

  await t('a failing push is reported, not swallowed as success',async()=>{
    setup({Acct:{acctName:'Acct',positions:positions(5)}},null);
    w.atPushHoldings=async function(){ throw new Error('network'); };
    assert.strictEqual(await w.atRepairHoldingsMirror(),false);
    ok('a failing push is reported, not swallowed as success');
  });

  t('the repair runs as part of the reconcile, not only on a save',()=>{
    assert.match(html,/await atRepairHoldingsMirror\(\);/,
      'nothing calls the repair, so it would never fire on load');
    // atReconcileBlob matches a loose search first, so anchor on the exact one.
    const i=html.indexOf('async function atReconcile(){');
    const body=html.slice(i,i+1400);
    assert.ok(body.indexOf('atRepairHoldingsMirror')>body.indexOf('await pulls[i][1]()'),
      'the repair must run AFTER the pulls, or it judges a stale signature map');
    ok('the repair runs as part of the reconcile, not only on a save');
  });

  t('the pull merges and never replaces the local portfolio',()=>{
    const i=html.indexOf('async function atPullHoldings');
    const body=html.slice(i,html.indexOf('async function atPullTransactions'));
    assert.match(body,/if\(!pos\.length&&!snap\.length\)return/,
      'an all-tombstoned table must leave the local copy alone');
    assert.match(body,/Object\.keys\(next\)\.forEach/,
      'accounts the pull did not mention must keep what is loaded');
    assert.ok(!/state\.stockHoldings\s*=\s*next/.test(body),
      'the pull must not overwrite the whole portfolio');
    ok('the pull merges and never replaces the local portfolio');
  });


  // ── asking the server, not the local cache ─────────────────────────────
function withServer(liveCount){
  const sent=[];
  w.eval('atUser={id:"u"}');
  // A PostgREST query builder is a thenable that keeps returning itself from
  // each filter, so the stub has to be chainable rather than a promise handed
  // back by the last .eq().
  const chain={
    eq:function(){ return chain; },
    then:function(res){ return res({count:liveCount}); }
  };
  w.atSbReady=function(){
    return { from:function(){ return { select:function(){ return chain; } }; } };
  };
  w.atPushHoldings=async function(){ sent.push('pushed'); return true; };
  return sent;
}

  await t('a full local signature map does not stop the repair when the server is short',async()=>{
    // The exact case that left the rows tombstoned for six days: the bad push
    // happened on another device, so THIS device still had a complete
    // signature map and concluded everything was mirrored.
    w.localStorage.clear();
    w.localStorage.setItem('at_v2',JSON.stringify({
      settings:{cashAccounts:['Acct']},trades:[],discoveries:[],importQueue:[],
      stockHoldings:{Acct:{acctName:'Acct',positions:positions(39)}}}));
    w.localStorage.setItem('at_holdings_sig',JSON.stringify({'Acct|SYM0':'h1'}));
    w.loadState();
    const sent=withServer(0);
    const r=await w.atRepairHoldingsMirror();
    assert.strictEqual(r,true,'the repair must run when the server is short');
    assert.strictEqual(Array.from(sent).length,1);
    const sig=JSON.parse(w.localStorage.getItem('at_holdings_sig')||'{}');
    assert.strictEqual(Object.keys(sig).length,0,
      'the stale signature map must be cleared or nothing will be sent');
    ok('a full local signature map does not stop the repair when the server is short');
  });

  await t('a server that already holds them is left alone',async()=>{
    w.localStorage.clear();
    w.localStorage.setItem('at_v2',JSON.stringify({
      settings:{cashAccounts:['Acct']},trades:[],discoveries:[],importQueue:[],
      stockHoldings:{Acct:{acctName:'Acct',positions:positions(39)}}}));
    w.loadState();
    const sent=withServer(39);
    assert.strictEqual(await w.atRepairHoldingsMirror(),false);
    assert.strictEqual(Array.from(sent).length,0,'nothing to repair, nothing sent');
    ok('a server that already holds them is left alone');
  });

  await t('no answer from the server falls back to the local test, not a blind push',async()=>{
    w.localStorage.clear();
    w.localStorage.setItem('at_v2',JSON.stringify({
      settings:{cashAccounts:['Acct']},trades:[],discoveries:[],importQueue:[],
      stockHoldings:{Acct:{acctName:'Acct',positions:positions(5)}}}));
    w.localStorage.setItem('at_holdings_sig',JSON.stringify({'Acct|SYM0':'h1'}));
    w.loadState();
    w.eval('atUser={id:"u"}');
    w.atSbReady=function(){ throw new Error('offline'); };
    let pushes=0;
    w.atPushHoldings=async function(){ pushes++; return true; };
    assert.strictEqual(await w.atRepairHoldingsMirror(),false);
    assert.strictEqual(pushes,0,'offline must not trigger a blind push');
    ok('no answer from the server falls back to the local test, not a blind push');
  });

  console.log(fails?('\n'+fails+' failure(s)'):'\nholdings-repair: all green');
  process.exit(fails?1:0);
})();

