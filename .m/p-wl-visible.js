const {w,S,$,T,as,done}=require('./pass.js');
const doc=w.document;
w.oreMergeDuplicates();
w.showScreen('watchlist'); w.watchlistRender();

// Text you can actually read without clicking anything: skip the contents of
// any closed <details>, keep its summary.
function visible(el){
  let n=0;
  [...el.childNodes].forEach(c=>{
    if(c.nodeType===3){ n+=(c.textContent||'').replace(/\s+/g,' ').trim().length; return; }
    if(c.nodeType!==1)return;
    if(c.tagName==='DETAILS'&&!c.hasAttribute('open')){
      const sm=c.querySelector('summary');
      n+=sm?(sm.textContent||'').replace(/\s+/g,' ').trim().length:0;
      return;
    }
    if(c.hidden||c.style.display==='none')return;
    n+=visible(c);
  });
  return n;
}
const scr=doc.getElementById('screen-watchlist');
const all=(scr.textContent||'').replace(/\s+/g,' ').trim().length;
console.log('total text in the DOM     : '+all+' chars');
console.log('visible without clicking  : '+visible(scr)+' chars');
console.log('');
// visible() only tests a node's CHILDREN for being a closed <details>, so
// calling it on a top-level rollup counted the contents it is hiding. Wrap it.
const vis=el=>{
  if(el.tagName==='DETAILS'&&!el.hasAttribute('open')){
    const sm=el.querySelector('summary');
    return sm?(sm.textContent||'').replace(/\s+/g,' ').trim().length:0;
  }
  return visible(el);
};
[...scr.children].forEach(el=>{
  console.log('  '+(el.id||el.className||'').slice(0,22).padEnd(24)
    +String(vis(el)).padStart(6)+' visible');
});
const det=[...scr.querySelectorAll('details')];
console.log('\nsections: '+det.length+', open on arrival: '+det.filter(d=>d.hasAttribute('open')).length);
det.forEach(d=>{
  const sm=d.querySelector('summary');
  console.log('  ['+(d.hasAttribute('open')?'open':'shut')+'] '
    +((sm&&sm.textContent)||'').replace(/\s+/g,' ').trim().slice(0,64));
});
process.exit(0);
