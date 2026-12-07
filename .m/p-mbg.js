const {w,S,$,T,as,done}=require('./pass.js');
const d=w.document;
// The MBG swing area: SPY screen -> Swing Trade Checklist subtab.
w.atGoTo('spy','swing','spy');
if(typeof w.showSpyTab==='function')w.showSpyTab('swing');
const checks=Array.from(d.querySelectorAll('[id^="sw-c"]'))
  .filter(e=>/^sw-c\d+$/.test(e.id));
const pane=d.getElementById('spytab-swing');
console.log('swing subtab button present : '+!!pane);
console.log('checklist items             : '+checks.length);
const mbg=Array.from(d.querySelectorAll('.chk-text'))
  .map(e=>e.textContent).filter(t=>/MBG/i.test(t));
console.log('MBG-specific checks         : '+JSON.stringify(mbg));
T('the MBG swing checklist is reachable and intact',()=>{
  as(!!pane,'no Swing Trade Checklist tab');
  as(checks.length>=15,'only '+checks.length+' checks found, expected 16');
  as(mbg.length>=1,'the MBG half-move strike rule is gone from the checklist');
});
T('the gate still computes as boxes are ticked',()=>{
  as(typeof w.updateSwingGate==='function','updateSwingGate is missing');
  checks.forEach(c=>{c.checked=false;});
  w.updateSwingGate();
  const read=()=>{
    const el=d.getElementById('sw-gate')||d.getElementById('swing-gate');
    return el?el.textContent:(d.body.textContent.match(/\d+\s*\/\s*1[0-9]/)||[''])[0];
  };
  const none=read();
  checks.forEach(c=>{c.checked=true;});
  w.updateSwingGate();
  const all=read();
  as(none!==all,'the gate did not move when every box was ticked ('+none+' -> '+all+')');
  console.log('gate none ticked            : '+JSON.stringify(none));
  console.log('gate all ticked             : '+JSON.stringify(all));
  checks.forEach(c=>{c.checked=false;}); w.updateSwingGate();
});
T('the MBG source is registered with the options ruleset',()=>{
  as(w.eval("!!AT_SOURCES['mbg']"),'mbg is not a registered source');
  as(w.atRulesetOf({source:'mbg'})==='options',
    'MBG is the halfway-strike OPTIONS method; it got the '
    +w.atRulesetOf({source:'mbg'})+' ruleset');
});
done();
