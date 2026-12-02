const {w,S,$,T,as,done}=require('./pass.js');
const doc=w.document;
w.oreMergeDuplicates();
w.showScreen('watchlist'); w.watchlistRender();
const scr=doc.getElementById('screen-watchlist');
console.log('watchlist screen children, in order:\n');
let total=0;
[...scr.children].forEach((el,i)=>{
  const txt=(el.textContent||'').replace(/\s+/g,' ').trim();
  total+=txt.length;
  const hd=txt.slice(0,70);
  console.log(String(i).padStart(2)+'  '+(el.id||el.className||el.tagName).slice(0,26).padEnd(28)
    +String(txt.length).padStart(6)+' chars  '+hd);
});
console.log('\ntotal text on the screen: '+total+' chars');
const det=scr.querySelectorAll('details');
console.log('collapsible sections: '+det.length+'  (open by default: '
  +[...det].filter(d=>d.hasAttribute('open')).length+')');
process.exit(0);
