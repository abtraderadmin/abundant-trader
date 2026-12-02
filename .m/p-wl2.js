const {w,S,$,T,as,done}=require('./pass.js');
const doc=w.document;
w.oreMergeDuplicates();
w.showScreen('watchlist'); w.watchlistRender();
w.setWlFilter('watch');
const scr=doc.getElementById('screen-watchlist');
let total=0;
[...scr.children].forEach((el,i)=>{
  const txt=(el.textContent||'').replace(/\s+/g,' ').trim();
  total+=txt.length;
  console.log(String(i).padStart(2)+'  '+(el.id||el.className||'').slice(0,24).padEnd(26)
    +String(txt.length).padStart(6)+'  '+txt.slice(0,58));
});
console.log('total: '+total+' chars');
const body=doc.getElementById('ore-wl-body');
console.log('bands rendered in the tab? '+(/Ready now|Close to entry/.test(body.textContent||'')?'yes':'NO'));
process.exit(0);
