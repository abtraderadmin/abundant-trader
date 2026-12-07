// The Motley Fool "New Recs" table, and what its calls mean for what you own.
//
// fool.com/premium/new-recs has no export, so the way in is a paste of the
// table. It carries the thing the prose pages never do: the ACTION — buy,
// sell, hold, reduce. A sell call on a position is money on the table today,
// and it should not have to be found by reading thirty-six tickers and
// remembering which are in which account.
//
// Fool publishes no entry, stop or target. These are theses, not trade plans,
// and nothing here invents a level.
const fs=require('fs'),path=require('path'),assert=require('assert');
const {JSDOM,VirtualConsole}=require('jsdom');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,
  url:'https://localhost/',virtualConsole:new VirtualConsole()});
const w=dom.window;
w.HTMLElement.prototype.scrollIntoView=function(){};

let fails=0;
const t=(name,fn)=>{ try{ fn(); console.log('  ok   '+name); }
  catch(e){ fails++; console.log('  FAIL '+name+'\n       '+(e.message||e)); } };

// Rows exactly as they come off the page: one cell per line.
const row=(sym,co,act,svc,s1,s2,ret,date,risk,f5y,cap)=>
  ['expand current row',sym,co,act,svc,s1,s2,ret,date,risk,f5y,cap].join('\n');
const PAGE=[
  row('PAYC','Paycom Software','SELL','SA','80','74','-','11/10/26','Moderate','68','$11.56B'),
  row('PAYC','Paycom Software','SELL','HG','80','74','-','11/10/26','Moderate','68','$11.56B'),
  row('TEAM','Atlassian','SELL','SA','79','77','-','11/10/26','Aggressive','69','$34.37B'),
  row('AXON','Axon Enterprise','BUY','SA','79','83','-12.00%','10/15/26','Moderate','78','$29.90B'),
  row('KLAC','KLA','BUY','SA','86','90','+12.38%','11/05/26','Moderate','89','$189.78B'),
  row('UPST','Upstart','HOLD','RB','70','63','-94.94%','09/30/26','Aggressive','65','$1.68B')
].join('\n');

const seed=()=>{
  const recs=w.oreParseFoolTable(PAGE,'motley_fool');
  w.localStorage.setItem('at_v2',JSON.stringify({
    settings:{cashAccounts:['Joint','Taxed'],maxLossPerTrade:200,
      stockOptionsAccountValue:40000,minRR:1.5,
      accountTaxDeferred:{'IRA':true}},
    trades:[],importQueue:[],
    discoveries:recs.map(r=>Object.assign({},r,{id:'f_'+r.ticker+'_'+r.action,
      status:r.action==='BUY'?'watch':'rejected'})),
    stockHoldings:{
      'Joint':{acctName:'Joint',positions:[
        {symbol:'PAYC',qty:2,totalCost:369.19,value:479.00,totalGain:109.81},
        {symbol:'TEAM',qty:2,totalCost:363.38,value:288.62,totalGain:-74.76}]},
      'IRA':{acctName:'IRA',positions:[
        {symbol:'AXON',qty:2,totalCost:270.16,value:713.10,totalGain:442.94},
        {symbol:'UPST',qty:9,totalCost:900,value:120,totalGain:-780}]}
    }}));
  w.loadState();
  return w.eval('state');
};

// ── the parser ───────────────────────────────────────────────────────
t('every row keeps its action',()=>{
  const r=w.oreParseFoolTable(PAGE,'motley_fool');
  const m={}; Array.from(r).forEach(x=>m[x.ticker]=x.action);
  assert.strictEqual(m.PAYC,'SELL');
  assert.strictEqual(m.AXON,'BUY');
  assert.strictEqual(m.UPST,'HOLD');
});

t('a company name in capitals is not read as a second ticker',()=>{
  // KLAC's company cell reads "KLA" and looks exactly like a ticker.
  const syms=Array.from(w.oreParseFoolTable(PAGE,'motley_fool')).map(r=>r.ticker);
  assert.ok(syms.includes('KLAC'));
  assert.ok(!syms.includes('KLA'),'invented a row for the company name');
});

t('two services calling the same name is one row that keeps both',()=>{
  const r=Array.from(w.oreParseFoolTable(PAGE,'motley_fool'))
    .filter(x=>x.ticker==='PAYC');
  assert.strictEqual(r.length,1);
  assert.strictEqual(Array.from(r[0].services).join('+'),'SA+HG');
});

t('the service, date, risk type and Fool 5Y all come across',()=>{
  const a=Array.from(w.oreParseFoolTable(PAGE,'motley_fool'))
    .find(x=>x.ticker==='AXON');
  assert.strictEqual(Array.from(a.services).join(''),'SA');
  assert.strictEqual(a.alertDate,'10/15/26');
  assert.strictEqual(a.riskType,'Moderate');
  assert.strictEqual(a.fool5y,78);
  assert.strictEqual(a.special,'Axon Enterprise');
});

t('no levels are invented',()=>{
  Array.from(w.oreParseFoolTable(PAGE,'motley_fool')).forEach(r=>{
    assert.strictEqual(r.entry,null,r.ticker);
    assert.strictEqual(r.stop,null);
    assert.strictEqual(r.target1,null);
  });
});

t('a sell is carried short-side so nothing treats it as a buy',()=>{
  const r=Array.from(w.oreParseFoolTable(PAGE,'motley_fool'));
  assert.ok(r.filter(x=>x.action==='SELL').every(x=>x.direction==='SHORT'));
  assert.ok(r.filter(x=>x.action==='BUY').every(x=>x.direction==='LONG'));
});

// ── against what you hold ────────────────────────────────────────────
t('a sell call on a position is surfaced with the position',()=>{
  seed();
  const R=w.atFoolReview();
  const syms=Array.from(R.sell).map(x=>x.symbol).sort();
  assert.strictEqual(syms.join(','),'PAYC,TEAM');
  const team=Array.from(R.sell).find(x=>x.symbol==='TEAM');
  assert.strictEqual(team.qty,2);
  assert.ok(Math.abs(team.gain+74.76)<0.01,'the loss must come with it');
});

t('a loss in a taxable account is flagged harvestable',()=>{
  seed();
  const team=Array.from(w.atFoolReview().sell).find(x=>x.symbol==='TEAM');
  assert.strictEqual(Array.from(team.harvest).length,1);
  assert.strictEqual(Array.from(team.harvest)[0].acctName,'Joint');
});

t('a gain is not called harvestable',()=>{
  seed();
  const payc=Array.from(w.atFoolReview().sell).find(x=>x.symbol==='PAYC');
  assert.strictEqual(Array.from(payc.harvest).length,0,
    'a position in profit has no loss to harvest');
});

t('a loss in a tax-deferred account is not harvestable',()=>{
  // UPST is down heavily but sits in the IRA, where the loss is tax-dead.
  const S=seed();
  S.discoveries.push({id:'f_UPST_SELL',ticker:'UPST',source:'motley_fool',
    action:'SELL',services:['RB'],alertDate:'11/10/26',special:'Upstart',
    status:'rejected',direction:'SHORT'});
  const upst=Array.from(w.atFoolReview().sell).find(x=>x.symbol==='UPST');
  assert.ok(upst,'the sell call must still be surfaced');
  assert.strictEqual(Array.from(upst.harvest).length,0,
    'a loss inside a retirement account cannot be harvested');
});

t('a buy call on something you own is a hold, not a new buy',()=>{
  seed();
  const R=w.atFoolReview();
  assert.ok(Array.from(R.holdAdd).some(x=>x.symbol==='AXON'));
  assert.ok(!Array.from(R.buyNew).some(x=>x.symbol==='AXON'));
});

t('a buy call on something you do not own is a new idea',()=>{
  seed();
  assert.ok(Array.from(w.atFoolReview().buyNew).some(x=>x.symbol==='KLAC'));
});

t('new buys are ordered by the Fool 5Y score',()=>{
  seed();
  const b=Array.from(w.atFoolReview().buyNew).map(x=>x.rec.fool5y||-1);
  for(let i=1;i<b.length;i++)assert.ok(b[i]<=b[i-1],'out of order: '+b.join(','));
});

t('the panel renders cleanly and names the account',()=>{
  seed();
  const h=w.atFoolHtml();
  assert.ok(h.indexOf('SELL CALLS ON WHAT YOU HOLD')>=0);
  assert.ok(h.indexOf('Joint')>=0,'the account must be named');
  assert.ok(h.indexOf('harvestable')>=0,'the harvest must be called out');
  assert.ok(!/NaN|undefined/.test(h),'NaN or undefined in the panel');
});

t('no Fool calls means no panel at all',()=>{
  w.localStorage.setItem('at_v2',JSON.stringify({
    settings:{cashAccounts:['C1']},trades:[],discoveries:[],importQueue:[],
    stockHoldings:{}}));
  w.loadState();
  assert.strictEqual(w.atFoolHtml(),'');
});

console.log(fails?('\n'+fails+' failure(s)'):'\nfool-recs-table: all green');
process.exit(fails?1:0);
