// Sessions the orders import loses without saying so.
//
// The FIFO pairing discards any fill that never found its other side. When a
// whole session goes that way — a position carried across the file boundary,
// a leg the export did not include — the day vanishes from the journal, and a
// missing day looks exactly like a day that was not traded. The totals then
// quietly stop matching the broker and nothing points at the cause.
//
// All figures invented.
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
const J=(src)=>JSON.parse(w.eval('JSON.stringify('+src+')'));

// Fills as the parser holds them, and trades as the pairing emits them.
const fill=(date,qty)=>({date:new Date(date+'T14:30:00Z'),qty:qty,
  price:5000,instKey:'MES'});
const made=(date)=>({date:date,instKey:'MES',direction:'LONG',qty:1,grossPL:50});

const call=(rows,trades,leftover)=>{
  w.eval('window._tRows='+JSON.stringify(rows.map(r=>({d:r.date.toISOString(),q:r.qty}))));
  w.eval('window._tTrades='+JSON.stringify(trades));
  w.eval('window._tLeft='+JSON.stringify(leftover.map(r=>({d:r.date.toISOString(),q:r.qty}))));
  return J("futDroppedDays("
    +"window._tRows.map(function(x){return{date:new Date(x.d),qty:x.q};}),"
    +"window._tTrades,"
    +"window._tLeft.map(function(x){return{date:new Date(x.d),qty:x.q};}))");
};

console.log('— finding the day that was lost');

t('a day with fills and no resulting trade is reported',()=>{
  const r=call([fill('2026-12-10',2),fill('2026-12-10',-2),fill('2026-12-14',1)],
               [made('2026-12-14')],[]);
  assert.strictEqual(r.lostDays.length,1);
  assert.strictEqual(r.lostDays[0].date,'2026-12-10');
  assert.strictEqual(r.lostDays[0].fills,2);
});

t('the contract count is reported, not just the fill count',()=>{
  const r=call([fill('2026-12-10',3),fill('2026-12-10',-3)],[],[]);
  assert.strictEqual(r.lostDays[0].contracts,6);
});

t('two separate lost days are both named, in date order',()=>{
  const r=call([fill('2026-12-11',1),fill('2026-12-10',1),fill('2026-12-14',1)],
               [made('2026-12-14')],[]);
  assert.strictEqual(r.lostDays.map(x=>x.date).join(','),'2026-12-10,2026-12-11');
});

t('a day that paired cleanly is not reported as lost',()=>{
  const r=call([fill('2026-12-14',1),fill('2026-12-14',-1)],[made('2026-12-14')],[]);
  assert.strictEqual(r.lostDays.length,0);
});

t('a day that produced at least one trade is not lost, even with leftovers',()=>{
  // Partial is a different fault from absent, and only absent hides a session.
  const r=call([fill('2026-12-14',2),fill('2026-12-14',-1)],[made('2026-12-14')],
               [fill('2026-12-14',1)]);
  assert.strictEqual(r.lostDays.length,0);
  assert.strictEqual(r.openTotal,1);
});

console.log('\u2014 positions that cross the file boundary');

t('unpaired contracts are counted and attributed to their day',()=>{
  const r=call([fill('2026-12-18',4)],[],[fill('2026-12-18',4)]);
  assert.strictEqual(r.openTotal,4);
  assert.strictEqual(r.openByDay['2026-12-18'],4);
});

t('a short leftover counts by size, not by sign',()=>{
  const r=call([fill('2026-12-18',-3)],[],[fill('2026-12-18',-3)]);
  assert.strictEqual(r.openTotal,3);
});

t('nothing left over means nothing reported',()=>{
  const r=call([fill('2026-12-14',1),fill('2026-12-14',-1)],[made('2026-12-14')],[]);
  assert.strictEqual(r.openTotal,0);
});

console.log('\u2014 what the preview says');

t('a clean file produces no banner at all',()=>{
  w.eval('_importDropped='+JSON.stringify(
    {lostDays:[],openByDay:{},openTotal:0,fillDayCount:1,tradeDayCount:1}));
  assert.strictEqual(String(w.eval('futDroppedHtml()')),'');
});

t('a lost day is named with its date, so it can be re-exported',()=>{
  w.eval('_importDropped='+JSON.stringify({lostDays:[{date:'2026-12-10',fills:12,contracts:24}],
    openByDay:{},openTotal:0,fillDayCount:3,tradeDayCount:2}));
  const h=String(w.eval('futDroppedHtml()'));
  assert.match(h,/2026-12-10/);
  assert.match(h,/12 fills/);
  assert.match(h,/produced no trade at all/);
});

t('a carried position says which file to re-export, not just that it failed',()=>{
  w.eval('_importDropped='+JSON.stringify({lostDays:[],openByDay:{'2026-12-18':2},
    openTotal:2,fillDayCount:1,tradeDayCount:1}));
  const h=String(w.eval('futDroppedHtml()'));
  assert.match(h,/never closed inside this file/);
  assert.match(h,/covers both ends/);
});

t('both faults at once read as two findings, not one muddled sentence',()=>{
  w.eval('_importDropped='+JSON.stringify({lostDays:[{date:'2026-12-10',fills:4,contracts:8}],
    openByDay:{'2026-12-18':2},openTotal:2,fillDayCount:2,tradeDayCount:1}));
  const h=String(w.eval('futDroppedHtml()'));
  assert.match(h,/produced no trade at all/);
  assert.match(h,/never closed inside this file/);
});

t('no analysis yet means no banner, rather than a thrown render',()=>{
  w.eval('_importDropped=null');
  assert.strictEqual(String(w.eval('futDroppedHtml()')),'');
});

console.log(fails?('\n'+fails+' failure(s)'):'\nfutures-dropped-days: all green');
process.exit(fails?1:0);
