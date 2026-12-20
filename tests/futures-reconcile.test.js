// Reconciling the app's futures sessions against the broker's own dashboard.
//
// The drift this covers: the broker's order export has no fee column, so the
// import applies a per-contract commission of its own. On a dashboard whose
// Account Balance moves by exactly its Closed P&L, that figure is already net
// of whatever the firm charges — so the app subtracts a second time, every
// session, always in the same direction. Nothing noticed, and the standing
// repair was a hand-typed "Prior $" plug that had to be redone every week.
//
// All account names and figures below are invented.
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

const ev=(src)=>w.eval(src);
const J=(src)=>JSON.parse(w.eval('JSON.stringify('+src+')'));

// A futures trade as the CSV import writes one: gross preserved, a commission
// applied on top, feesBackfilled set so the repair tool leaves it alone.
const trade=(o)=>Object.assign({module:'futures',account:'EVAL-1',date:'2026-12-01',
  entryTime:'09:31:00',instrument:'MES',symbol:'MES',direction:'LONG',
  qty:2,grossPL:100,feesActual:6.20,netPL:93.80,feesBackfilled:true},o||{});

const seed=(rows)=>ev('state.trades='+JSON.stringify(rows));

console.log('— reading the broker\u2019s session table');

t('a pasted dashboard row yields date, balance, P/L and fill count',()=>{
  const r=J("futParseBrokerSessions('2026-12-01  $50,657.19  $256.34  29')");
  assert.strictEqual(r.length,1);
  assert.strictEqual(r[0].date,'2026-12-01');
  assert.strictEqual(r[0].balance,50657.19);
  assert.strictEqual(r[0].brokerPL,256.34);
  assert.strictEqual(r[0].fills,29);
});

t('a loss is read as negative however the minus sits against the $',()=>{
  const a=J("futParseBrokerSessions('2026-12-02  $50,244.79  $-412.40  8')");
  const b=J("futParseBrokerSessions('2026-12-02  $50,244.79  -$412.40  8')");
  assert.strictEqual(a[0].brokerPL,-412.40);
  assert.strictEqual(b[0].brokerPL,-412.40);
});

t('header rows and blank lines are ignored, not parsed as sessions',()=>{
  const r=J("futParseBrokerSessions('Trade Date\\tBalance\\tClosed P&L\\tFills\\n\\n"
    +"2026-12-03  $50,507.39  $262.60  7\\n')");
  assert.strictEqual(r.length,1);
  assert.strictEqual(r[0].date,'2026-12-03');
});

t('rows come back in date order whatever order they were pasted in',()=>{
  const r=J("futParseBrokerSessions('2026-12-10 $2.00 $2.00 1\\n"
    +"2026-12-01 $1.00 $1.00 1\\n2026-12-04 $3.00 $3.00 1')");
  assert.strictEqual(r.map(x=>x.date).join(','),
    '2026-12-01,2026-12-04,2026-12-10');
});

t('the same session pasted twice is counted once',()=>{
  const r=J("futParseBrokerSessions('2026-12-01 $1.00 $1.00 1\\n"
    +"2026-12-01 $1.00 $1.00 1')");
  assert.strictEqual(r.length,1);
});

console.log('\u2014 what the app believes a session made');

t('several trades in one day sum into one session',()=>{
  seed([trade({grossPL:60,feesActual:3.10,netPL:56.90}),
        trade({grossPL:40,feesActual:3.10,netPL:36.90,entryTime:'10:02:00'})]);
  const a=J("futAppSessions('EVAL-1')");
  assert.strictEqual(a['2026-12-01'].n,2);
  assert.strictEqual(Number(a['2026-12-01'].gross.toFixed(2)),100);
  assert.strictEqual(Number(a['2026-12-01'].net.toFixed(2)),93.80);
});

t('another account\u2019s trades never land in this account\u2019s session',()=>{
  seed([trade({account:'EVAL-1',grossPL:100}),
        trade({account:'EVAL-2',grossPL:999})]);
  const a=J("futAppSessions('EVAL-1')");
  assert.strictEqual(Number(a['2026-12-01'].gross.toFixed(2)),100);
});

t('stock trades are not counted as futures sessions',()=>{
  seed([trade({grossPL:100}),
        Object.assign(trade({grossPL:500}),{module:'stock'})]);
  const a=J("futAppSessions('EVAL-1')");
  assert.strictEqual(a['2026-12-01'].n,1);
});

console.log('\u2014 naming the cause, not just the number');

t('a session that agrees to the cent is reported as agreeing',()=>{
  seed([trade({grossPL:100,feesActual:0,netPL:100})]);
  const r=J("futReconcile('EVAL-1',futParseBrokerSessions("
    +"'2026-12-01 $50,100.00 $100.00 4'))");
  assert.strictEqual(r.rows[0].cause,'match');
  assert.strictEqual(r.gap,0);
  assert.strictEqual(r.bad,0);
});

t('gross matching the broker exactly means the gap is the commission',()=>{
  // The whole bug in one row: gross 100 = broker 100, app net 93.80.
  seed([trade({grossPL:100,feesActual:6.20,netPL:93.80})]);
  const r=J("futReconcile('EVAL-1',futParseBrokerSessions("
    +"'2026-12-01 $50,100.00 $100.00 4'))");
  assert.strictEqual(r.rows[0].cause,'fees');
  assert.strictEqual(r.rows[0].delta,-6.20);
  assert.strictEqual(r.feeTotal,6.20);
});

t('a real difference is not excused as commission',()=>{
  // Gross does not match either, so the commission cannot explain it.
  seed([trade({grossPL:80,feesActual:6.20,netPL:73.80})]);
  const r=J("futReconcile('EVAL-1',futParseBrokerSessions("
    +"'2026-12-01 $50,100.00 $100.00 4'))");
  assert.strictEqual(r.rows[0].cause,'differs');
});

t('a session the broker shows and the app has not imported is flagged missing',()=>{
  seed([trade({date:'2026-12-01'})]);
  const r=J("futReconcile('EVAL-1',futParseBrokerSessions("
    +"'2026-12-01 $1.00 $93.80 1\\n2026-12-02 $2.00 $250.00 9'))");
  const miss=r.rows.filter(x=>x.cause==='missing');
  assert.strictEqual(miss.length,1);
  assert.strictEqual(miss[0].date,'2026-12-02');
});

t('a session the app holds and the broker does not is flagged too',()=>{
  // The direction the old plug number hid best: an over-count still nets out.
  seed([trade({date:'2026-12-01'}),trade({date:'2026-12-09'})]);
  const r=J("futReconcile('EVAL-1',futParseBrokerSessions("
    +"'2026-12-01 $1.00 $93.80 1'))");
  const extra=r.rows.filter(x=>x.cause==='extra');
  assert.strictEqual(extra.length,1);
  assert.strictEqual(extra[0].date,'2026-12-09');
});

t('two sessions off in opposite directions still both report',()=>{
  // A net-zero total is the failure mode of every running-total repair.
  seed([trade({date:'2026-12-01',grossPL:150,feesActual:0,netPL:150}),
        trade({date:'2026-12-02',grossPL:50,feesActual:0,netPL:50})]);
  const r=J("futReconcile('EVAL-1',futParseBrokerSessions("
    +"'2026-12-01 $1.00 $100.00 3\\n2026-12-02 $2.00 $100.00 3'))");
  assert.strictEqual(r.gap,0);          // the totals agree
  assert.strictEqual(r.bad,2);          // and both days are still named
});

console.log('\u2014 the repair');

t('removing the commission puts net back onto gross and zeroes the rate',()=>{
  seed([trade({grossPL:100,feesActual:6.20,netPL:93.80})]);
  ev('window.confirm=function(){return true;}');
  ev("futReconZeroFees('EVAL-1')");
  const rows=J('state.trades');
  assert.strictEqual(rows[0].netPL,100);
  assert.strictEqual(rows[0].feesActual,0);
  assert.strictEqual(rows[0].grossPL,100);   // gross untouched, so it reverses
  assert.strictEqual(Number(ev('state.settings.futFeePerContract')),0);
});

t('declining the confirm changes nothing',()=>{
  seed([trade({grossPL:100,feesActual:6.20,netPL:93.80})]);
  ev('window.confirm=function(){return false;}');
  ev("futReconZeroFees('EVAL-1')");
  assert.strictEqual(J('state.trades')[0].netPL,93.80);
});

t('the repair touches only the named account',()=>{
  seed([trade({account:'EVAL-1',grossPL:100,feesActual:6.20,netPL:93.80}),
        trade({account:'EVAL-2',grossPL:100,feesActual:6.20,netPL:93.80})]);
  ev('window.confirm=function(){return true;}');
  ev("futReconZeroFees('EVAL-1')");
  const rows=J('state.trades');
  assert.strictEqual(rows.filter(x=>x.account==='EVAL-2')[0].netPL,93.80);
});

t('after the repair the same sessions reconcile',()=>{
  seed([trade({grossPL:100,feesActual:6.20,netPL:93.80})]);
  ev('window.confirm=function(){return true;}');
  ev("futReconZeroFees('EVAL-1')");
  const r=J("futReconcile('EVAL-1',futParseBrokerSessions("
    +"'2026-12-01 $50,100.00 $100.00 4'))");
  assert.strictEqual(r.gap,0);
  assert.strictEqual(r.rows[0].cause,'match');
});

console.log('\u2014 what reaches the screen');

t('the panel names a function the page can actually call',()=>{
  // Inline handlers run in global scope, where lexical consts are invisible.
  seed([trade({grossPL:100,feesActual:6.20,netPL:93.80})]);
  ev("state.settings.evalAccounts=['EVAL-1']");
  ev("state.settings.futRecon={'EVAL-1':'2026-12-01 $50,100.00 $100.00 4'}");
  ev("state.settings.futReconAcct='EVAL-1'");
  const h=String(ev('futReconHtml()'));
  const names=(h.match(/on\w+="([a-zA-Z_$][\w$]*)\(/g)||[])
    .map(x=>x.replace(/^on\w+="/,'').replace(/\($/,''));
  assert.ok(names.length>0,'no handlers found in the panel');
  names.forEach(n=>assert.strictEqual(ev('typeof '+n),'function',
    n+' is referenced by the panel but is not callable from global scope'));
});

t('the commission finding is stated, with the amount to be given back',()=>{
  seed([trade({grossPL:100,feesActual:6.20,netPL:93.80})]);
  ev("state.settings.evalAccounts=['EVAL-1']");
  ev("state.settings.futRecon={'EVAL-1':'2026-12-01 $50,100.00 $100.00 4'}");
  ev("state.settings.futReconAcct='EVAL-1'");
  const h=String(ev('futReconHtml()'));
  assert.match(h,/differ only by commission/);
  assert.match(h,/6\.20/);
});

t('with nothing pasted the panel explains itself instead of showing a table',()=>{
  ev("state.settings.evalAccounts=['EVAL-1']");
  ev("state.settings.futRecon={}");
  ev("state.settings.futReconAcct='EVAL-1'");
  const h=String(ev('futReconHtml()'));
  assert.match(h,/Nothing pasted yet/);
  assert.ok(!/Session/.test(h.replace(/placeholder="[^"]*"/g,'')),
    'a table was rendered with no broker data');
});

t('a paste with no dated rows says so rather than reporting zero sessions',()=>{
  ev("state.settings.evalAccounts=['EVAL-1']");
  ev("state.settings.futRecon={'EVAL-1':'no dates in here at all'}");
  ev("state.settings.futReconAcct='EVAL-1'");
  assert.match(String(ev('futReconHtml()')),/No dated session rows/);
});

t('closed and blown accounts are still offered, and marked as closed',()=>{
  // They are excluded from every total elsewhere, and that is unchanged.
  // But their trades are in the log carrying a commission that was never
  // charged, so the history is wrong until it is corrected here.
  ev("state.settings.evalAccounts=['EVAL-1','EVAL-BLOWN']");
  ev("state.settings.paAccounts=[]");
  ev("apexSetStatus('EVAL-BLOWN','closed')");
  const names=J('futReconNames()');
  assert.ok(names.indexOf('EVAL-BLOWN')>=0,'a closed account cannot be repaired');
  assert.match(String(ev("futReconLabel('EVAL-BLOWN')")),/closed/);
  assert.strictEqual(String(ev("futReconLabel('EVAL-1')")),'EVAL-1');
});

t('a closed account says its result still stays out of the totals',()=>{
  seed([trade({account:'EVAL-BLOWN',grossPL:100,feesActual:6.20,netPL:93.80})]);
  ev("state.settings.evalAccounts=['EVAL-BLOWN']");
  ev("apexSetStatus('EVAL-BLOWN','closed')");
  ev("state.settings.futRecon={'EVAL-BLOWN':'2026-12-01 $50,100.00 $100.00 4'}");
  ev("state.settings.futReconAcct='EVAL-BLOWN'");
  assert.match(String(ev('futReconHtml()')),/stays out of every total/);
});

t('the panel mounts on an ordinary repaint, not only on a status change',()=>{
  // It was hooked into atRenderAcctPanels, which runs when an account is
  // opened or closed — so on a normal page view the panel never appeared.
  ev("state.settings.evalAccounts=['EVAL-1']");
  ev("state.settings.futReconAcct='EVAL-1'");
  ev('document.getElementById("fut-recon-panel")&&'
    +'document.getElementById("fut-recon-panel").remove()');
  ev('renderAll()');
  assert.ok(ev('!!document.getElementById("fut-recon-panel")'),
    'renderAll did not mount the reconcile panel');
});

console.log(fails?('\n'+fails+' failure(s)'):'\nfutures-reconcile: all green');
process.exit(fails?1:0);
