// The SPY screen: the session totals must follow the account dropdown, must say
// which account they are showing, and closed accounts must not carry a total.
//
// What this caught:
//   1. SESSION TOTALS reads the same dropdown as the orders journal through
//      spySessAcct(), but nothing re-rendered it when the selection changed --
//      it was only painted by three load-time timers. Picking an account moved
//      the journal and left the headline figures above it on whatever account
//      happened to be selected at 800ms. The fix had to go in the IIFE wrapper
//      that REPLACES window.renderTransactionJournal at load, not in the
//      function declaration it supersedes.
//   2. "did the filter do anything" was inferred by comparing day counts with
//      the unfiltered set, which collides when one account holds every date
//      there is -- the Joint account's correct total read "across every
//      account".
//   3. Every session row was flagged "not in the list below" when no raw fills
//      were imported, so the same figures appeared twice as two records that
//      disagreed.
//   4. The closed-accounts header rendered a summed P&L. A blown funded account
//      is gone; a figure in a header reads as a total whatever the copy says.
const fs=require('fs'),path=require('path'),assert=require('assert');
const {JSDOM,VirtualConsole}=require('jsdom');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,
  url:'https://localhost/',virtualConsole:new VirtualConsole()});
const w=dom.window,doc=w.document;
w.HTMLElement.prototype.scrollIntoView=function(){};

const day=(acct,date,net)=>({id:acct+date,module:'spy_day',account:acct,date:date,
  symbol:'SPY',qty:4,netPL:net,feesActual:0});
w.localStorage.setItem('at_v2',JSON.stringify({
  settings:{cashAccounts:['A-1111','B-2222'],maxLossPerTrade:200,
            stockOptionsAccountValue:40000,tradeRiskPct:2},
  trades:[
    day('A-1111','2026-11-02',100), day('A-1111','2026-11-03',-50),
    // B holds every date A does, plus none of its own: the count collision.
    day('B-2222','2026-11-02',-200), day('B-2222','2026-11-03',-300)
  ],
  discoveries:[],importQueue:[],transactionHistory:{}}));
w.loadState(); w.renderAll(); w.showScreen('spy');
try{w.showSpyTab('orders');}catch(e){}

let fails=0;
const t=(name,fn)=>{ try{ fn(); console.log('  ok   '+name); }
  catch(e){ fails++; console.log('  FAIL '+name+'\n       '+(e.message||e)); } };

const sel=doc.getElementById('txn-acct-select');
['A-1111','B-2222'].forEach(a=>{
  if(sel&&![...sel.options].some(o=>o.value===a)){
    const o=doc.createElement('option'); o.value=a; o.textContent=a; sel.appendChild(o);
  }
});
const panel=()=>{
  const b=doc.getElementById('spy-sess-block');
  return (b&&b.textContent||'').replace(/\s+/g,' ');
};
const pick=a=>{ sel.value=a; sel.dispatchEvent(new w.Event('change',{bubbles:true})); };

t('the dropdown is wired to something',()=>assert.ok(sel,'no txn-acct-select'));

t('the session totals follow the dropdown',()=>{
  pick('A-1111'); const a=panel();
  pick('B-2222'); const b=panel();
  assert.notStrictEqual(a,b,'the panel showed identical text for both accounts');
  assert.ok(/\+?\$?50\.00/.test(a),'A-1111 should net $50: '+a.slice(0,160));
  assert.ok(/500\.00/.test(b),'B-2222 should net -$500: '+b.slice(0,160));
});

t('it names the account it is showing',()=>{
  pick('A-1111');
  assert.ok(/reports for A-1111/.test(panel()),panel().slice(0,160));
});

t('an account holding every date is still labelled as filtered',()=>{
  // B-2222 has 2 of the 2 distinct dates — the case the old count test failed.
  pick('B-2222');
  assert.ok(/reports for B-2222/.test(panel()),
    'an account with every date read as unfiltered: '+panel().slice(0,160));
});

t('spySessDays reports when it fell back to everything',()=>{
  assert.strictEqual(w.spySessDays('A-1111').fellBack,false);
  assert.strictEqual(w.spySessDays('NOPE-9999').fellBack,true,
    'an unmatched account must declare the fallback, not be inferred');
  assert.strictEqual(w.spySessDays('').fellBack,false,
    'asking for everything is not a fallback');
});

t('no session is called missing when there is no fills list',()=>{
  pick('A-1111');
  assert.ok(!/not in the list below/.test(panel()),
    'rows flagged as missing from a list that is showing them');
});

t('a session IS flagged when fills exist and it is absent',()=>{
  const S=w.eval('state');
  S.transactionHistory={'A-1111':{days:[{date:'2026-11-02',net:100}]}};
  pick('A-1111');
  assert.ok(/not in the list below/.test(panel()),
    'with fills imported, a session missing from them must still be flagged');
  S.transactionHistory={};
});

t('the closed-accounts header carries no total',()=>{
  const i=html.indexOf('>Closed accounts</span>');
  assert.ok(i>0,'closed-accounts header not found');
  const header=html.slice(i,i+600);
  assert.ok(!/shutPL/.test(header),
    'the collapsed header still renders a summed P&L for closed accounts');
  assert.ok(!/shutPL/.test(html),'shutPL should be gone entirely');
});

t('the journal says so when it is showing sessions, not fills',()=>{
  assert.ok(/No raw transaction history imported for this/.test(html),
    'the fallback journal must say it is the same sessions shown above');
});

console.log(fails?('\n'+fails+' failure(s)'):'\nspy-account-switch: all green');
process.exit(fails?1:0);
