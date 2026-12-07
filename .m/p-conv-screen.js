const {w,S,$,T,as,done}=require('./pass.js');
const fs=require('fs');
const FILES={SA:'stock_advisor',RB:'rule_breakers',HG:'hidden_gems',
             DI:'dividend_investor',EV:'everlasting'};
w.eval('state.discoveries=[]');
Object.keys(FILES).forEach(c=>w.atFoolScorecardCommit(
  w.oreParseFoolScorecard(fs.readFileSync('/tmp/at/fool/'+FILES[c]+'.csv','utf8'),c)));
// Render the watchlist the way the app does, not by calling the board direct.
try{ w.renderDiscoveries(); }catch(e){ console.log('renderDiscoveries threw: '+e.message); }
// Re-query AFTER the render. Holding the node from before the render and
// reading it after was my own mistake and it read as a broken board.
const el=()=>w.document.getElementById('wl-fool-conv');
// Visible means outside a closed <details>, which is what the user actually
// lands on -- the DOM size says nothing about how far they have to scroll.
const seen=()=>{
  const c=el().cloneNode(true);
  // A closed <details> still shows its <summary> -- that line is how the user
  // knows there is more and is the opposite of hidden. Removing the whole
  // element dropped those headings and read as if they were missing.
  Array.from(c.querySelectorAll('details')).forEach(d=>{
    if(d.hasAttribute('open'))return;
    Array.from(d.children).forEach(k=>{ if(k.tagName.toLowerCase()!=='summary')k.remove(); });
  });
  return (c.textContent||'').replace(/\s+/g,' ').trim();
};
const vis=seen();
console.log('board rendered by the watchlist path: '+(el().innerHTML.length>0));
console.log('visible characters on the board    : '+vis.length+'  (DOM '+el().innerHTML.length+')');
console.log('\nfirst 900 visible characters:\n');
console.log(vis.slice(0,900));
T('the watchlist render path puts the board on screen',()=>
  as(el().innerHTML.length>1000,'board length '+el().innerHTML.length));
T('the top tier is the first thing on it',()=>{
  const i1=vis.indexOf('ON TWO OR MORE SERVICES');
  const i2=vis.indexOf('RE-CALLED TWICE OR MORE');
  as(i1>0&&i2>i1,'tiers are out of order: '+i1+' / '+i2);
  as(vis.indexOf('SHOP')>0&&vis.indexOf('SHOP')<i2,'SHOP is not in tier 1');
});
T('the bottom tier is collapsed, not 154 rows of scroll',()=>{
  as(el().querySelectorAll('details').length>=1,'tier 3 is not behind a disclosure');
  as(vis.indexOf('Called once, by one service (154)')>0,'tier 3 count not shown');
});
T('the board stays short enough to read without scrolling past it',()=>{
  as(vis.length<4000,'visible characters: '+vis.length);
  as(vis.indexOf('more in this tier')>0,'the tail of a tier is not folded away');
});
T('a service chip filters the board and survives a re-render',()=>{
  w.atFoolSetSvc('DI');
  const t=(w.document.getElementById('wl-fool-conv').textContent||'').replace(/\s+/g,' ');
  as(t.indexOf('Showing only names Dividend Investor holds')>0,'filter note missing');
  as(t.indexOf('SHOP')<0,'SHOP is not a DI name and must drop out');
  as(t.indexOf('SPG')>0,'SPG is a DI name and must remain');
  w.atFoolSetSvc('DI');
  as((w.document.getElementById('wl-fool-conv').textContent||'').indexOf('SHOP')>0,
    'clicking the same chip again must clear the filter');
});
done();
