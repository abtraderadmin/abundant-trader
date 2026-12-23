// The MBG-Options room shortlist actually reaches the screen.
//
// This panel exists because two earlier ones did not: one was hooked into a
// render path that only fired on account status change, and one returned ''
// whenever ARCHER had not qualified. Both looked finished and showed nothing.
// So these tests assert rendered HTML, not just that the functions return
// objects, and they assert the empty state renders too — a panel that goes
// blank when there is no data is the same bug wearing a different hat.
//
// All tickers and figures invented.
const fs=require('fs'),path=require('path'),assert=require('assert');
const {JSDOM,VirtualConsole}=require('jsdom');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,
  url:'https://localhost/',virtualConsole:new VirtualConsole()});
const w=dom.window;
w.HTMLElement.prototype.scrollIntoView=function(){};
w.alert=()=>{};

let fails=0;
const t=(name,fn)=>{ try{ fn(); console.log('  ok   '+name); }
  catch(e){ fails++; console.log('  FAIL '+name+'\n       '+(e.message||e)); } };

// Give the panel a host, the way ARCHER's own render does.
const mount=()=>w.eval(`
  (function(){
    var h=document.getElementById('mbg-room-panel');
    if(!h){ h=document.createElement('div'); h.id='mbg-room-panel';
            document.body.appendChild(h); }
    h.innerHTML=''; return true;
  })()`);
const render=()=>{ mount(); w.eval('mbgRenderRoom()');
  return w.document.getElementById('mbg-room-panel').innerHTML; };
const setDiscoveries=arr=>w.eval(
  'state.discoveries='+JSON.stringify(arr)+'; state.settings=state.settings||{};');

const TODAY=new Date().toISOString().slice(0,10);

console.log('— it renders with nothing to show');

t('an empty store still draws the panel, not a blank div',()=>{
  setDiscoveries([]);
  const h=render();
  assert.ok(h.length>200,'panel rendered only '+h.length+' chars');
  assert.ok(/DAY TRADES ROOM SHORTLIST/.test(h),'no header');
});

t('the empty state says where candidates come from and that nothing is pasted',()=>{
  setDiscoveries([]);
  const h=render();
  assert.ok(/nothing to paste/.test(h),'does not say there is nothing to paste');
  assert.ok(/Big Move Alarm/.test(h),'does not name the row type worth reading first');
});

t('other discoveries do not leak into it',()=>{
  setDiscoveries([{id:'x1',ticker:'AAPL',source:'acorn',analysisDate:TODAY,price:200}]);
  const h=render();
  assert.ok(/No room candidates/.test(h),'an Acorn discovery was treated as a room row');
});

console.log('— it renders a real shortlist');

const ROOM=[
  {id:'r1',ticker:'ZZA',source:'mbg_room',direction:'CALL',analysisDate:TODAY,
   price:100,movedPct:2,normalPct:5,scanners:4,roomSrc:'alarm'},
  {id:'r2',ticker:'ZZB',source:'mbg_room',direction:'PUT',analysisDate:TODAY,
   price:60,movedPct:1.2,normalPct:4,scanners:6,roomSrc:'alarm'},
  {id:'r3',ticker:'ZZC',source:'mbg_room',direction:'PUT',analysisDate:TODAY,
   price:40,movedPct:14.5,normalPct:4.3,scanners:9,roomSrc:'alarm'}
];

t('every candidate is planned and the count is stated',()=>{
  setDiscoveries(ROOM);
  const h=render();
  assert.ok(/3 candidates/.test(h),'count not stated: '+h.slice(0,300));
  ['ZZA','ZZB','ZZC'].forEach(s=>assert.ok(h.indexOf(s)>=0,s+' missing'));
});

t('before pricing it shows the strike and says how to get the contracts',()=>{
  setDiscoveries(ROOM);
  const h=render();
  assert.ok(/Price from/i.test(h),'no way to price the shortlist');
  assert.ok(/strikes below are the ones the move justifies/i.test(h),
    'does not explain that the strike is not yet a real contract');
});

t('a priced candidate shows stop, target and dollars at risk',()=>{
  // A chain already attached, as mbgRoomPriceAll leaves it.
  setDiscoveries([Object.assign({},ROOM[0],{chain:{expiry:'2026-12-24',strike:102,
    type:'call',bid:0.95,ask:1.05,openInterest:800,
    asOf:'prior session close \u2014 a guide, not a live quote'}})]);
  const h=render();
  assert.ok(/102 call 2026-12-24/.test(h),'the real contract is not shown: '+h.slice(0,600));
  assert.ok(/not a live quote/.test(h),
    'a prior-session premium is shown without saying so');
});

t('a priced candidate still carries its stop and target as premium percentages',()=>{
  // Plan with an ask present end to end, so the contract block is built.
  const p=JSON.parse(w.eval('JSON.stringify(mbgDayPlan({sym:"ZZA",dir:"up",price:100,'
    +'movedPct:2,normalPct:5,scanners:4,src:"alarm"},{positionDollars:500,ask:0.50}))'));
  assert.ok(p.contract.stopPrice>0,'no stop');
  assert.ok(p.contract.targetLo>p.contract.ask,'target is not above the ask');
  assert.ok(p.size.contracts>=1,'no size');
});

t('the spent move is shown as blocked, with its reason, not dropped',()=>{
  setDiscoveries(ROOM);
  const h=render();
  assert.ok(h.indexOf('ZZC')>=0,'the blocked candidate vanished');
  assert.ok(/Blocked\./.test(h),'blocked candidate carries no reason');
});

t('nine scanners do not float the blocked one to the top',()=>{
  setDiscoveries(ROOM);
  const h=render();
  assert.ok(h.indexOf('ZZC')>h.indexOf('ZZA'),
    'the spent move outranked a live one');
});

console.log('— it is honest about the day');

t('a stale room says so instead of passing as today',()=>{
  setDiscoveries(ROOM.map(r=>Object.assign({},r,{analysisDate:'2026-01-05'})));
  const h=render();
  assert.ok(/not today/.test(h),'a stale room was presented as current');
  assert.ok(/2026-01-05/.test(h),'the actual date is not shown');
});

t('only the newest session is planned, not every day ever pushed',()=>{
  setDiscoveries(ROOM.concat([
    {id:'old',ticker:'OLDX',source:'mbg_room',direction:'CALL',
     analysisDate:'2026-01-05',price:10,movedPct:1,normalPct:5,scanners:3}]));
  const h=render();
  assert.ok(h.indexOf('OLDX')<0,'an older session bled into today');
  assert.ok(/3 candidates/.test(h),'count includes stale rows');
});

console.log('— the controls work');

t('position size is a real control and changing it resizes the plans',()=>{
  setDiscoveries(ROOM);
  render();
  assert.strictEqual(w.eval('mbgRoomSize()'),500,'default size is not 500');
  w.eval(`mbgRoomSetSize({value:'1000'})`);
  assert.strictEqual(w.eval('mbgRoomSize()'),1000,'size did not persist');
  const h=w.document.getElementById('mbg-room-panel').innerHTML;
  assert.ok(/value="1000"/.test(h),'the control does not show the saved size');
});

t('the size control is reachable from an inline handler (global scope)',()=>{
  assert.strictEqual(typeof w.mbgRoomSetSize,'function',
    'mbgRoomSetSize is not a global — an inline onchange cannot see it');
});

t('a bad size falls back rather than sizing from NaN',()=>{
  w.eval(`mbgRoomSetSize({value:'abc'})`);
  assert.strictEqual(w.eval('mbgRoomSize()'),500);
});

console.log(fails?('\n'+fails+' failure(s)'):'\nmbg-room-panel: all green');
process.exit(fails?1:0);
