const {w,S,$,T,as,done}=require('./pass.js');
const doc=w.document;
w.showScreen('spy');
try{w.showSpyTab('orders');}catch(e){}
try{w.spySessRender();}catch(e){}

const accts=[...new Set((S.trades||[]).filter(t=>t.module==='spy_day')
  .map(t=>t.account).filter(Boolean))];
console.log('spy_day accounts: '+accts.join(', '));

const sessText=()=>{const e=doc.getElementById('spy-sess-block')
  ||doc.querySelector('[id*="sess"]');return e?(e.textContent||''):'';};

T('the session totals follow the account dropdown',()=>{
  const sel=$('txn-acct-select');
  as(sel,'no account dropdown');
  // make sure both accounts are options
  accts.forEach(a=>{ if(![...sel.options].some(o=>o.value===a)){
    const o=doc.createElement('option');o.value=a;o.textContent=a;sel.appendChild(o);} });
  const snap=[];
  accts.slice(0,2).forEach(a=>{
    sel.value=a;
    sel.dispatchEvent(new w.Event('change',{bubbles:true}));
    snap.push({a:a,sess:sessText().slice(0,400)});
  });
  as(snap.length>1,'need two accounts to compare');
  as(snap[0].sess!==snap[1].sess,
     'session totals showed IDENTICAL text for '+snap[0].a+' and '+snap[1].a
     +' — the panel does not follow the dropdown');
});

T('the journal does not claim to be raw fills when it is not',()=>{
  const sel=$('txn-acct-select');
  const a=accts[0]; sel.value=a;
  sel.dispatchEvent(new w.Event('change',{bubbles:true}));
  const hasTxn=!!(S.transactionHistory&&S.transactionHistory[a]
    &&S.transactionHistory[a].days&&S.transactionHistory[a].days.length);
  const sum=doc.getElementById('txn-summary');
  const painted=!!(sum&&(sum.innerHTML||'').trim());
  console.log('       '+a+': raw fills imported? '+(hasTxn?'yes':'no')
    +'   journal summary painted? '+(painted?'yes':'no'));
  if(hasTxn||!painted)return;
  // Falling back to session data. The surrounding copy must not call it fills.
  const hd=doc.getElementById('spy-orders-hd');
  const blurb=(hd&&hd.parentNode)?(hd.parentNode.textContent||''):'';
  as(!/E-Trade transaction history/.test(blurb)||/same figures|session|fallback/i.test(blurb),
     'the journal is showing session data but still labelled "E-Trade transaction history"');
});

T('session rows do not say "not in the list below" when the list IS that data',()=>{
  const sel=$('txn-acct-select'); const a=accts[0];
  sel.value=a; sel.dispatchEvent(new w.Event('change',{bubbles:true}));
  try{w.spySessRender();}catch(e){}
  const hasTxn=!!(S.transactionHistory&&S.transactionHistory[a]
    &&S.transactionHistory[a].days&&S.transactionHistory[a].days.length);
  const txt=sessText();
  const claims=(txt.match(/not in the list below/g)||[]).length;
  console.log('       '+a+': '+claims+' row(s) say "not in the list below", raw fills: '+(hasTxn?'yes':'no'));
  as(hasTxn||!claims,
     claims+' rows claim they are missing from a list that is showing the very same sessions');
});

T('closed accounts show no running total in the collapsed header',()=>{
  as(!/shutPL/.test('x'),'placeholder');
  const src=require('fs').readFileSync('index.html','utf8');
  const i=src.indexOf("'<span style=\"font-weight:700;color:var(--fg2)\">Closed accounts</span>'");
  as(i>0,'closed-accounts header not found');
  const header=src.slice(i,i+700);
  as(!/shutPL/.test(header),
     'the collapsed header still renders a summed P&L for closed accounts');
});

done();
