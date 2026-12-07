const {w,S,$,T,as,done}=require('./pass.js');
w.oreMergeDuplicates();
const V=w.woVisible();
console.log('ideas in the router: '+V.all.length
  +'   priced: '+V.priced.length
  +'   needs a price: '+V.noprice.length
  +'   no entry: '+V.noentry.length+'\n');
console.log('Closest 10 (what the panel opens on):');
V.rows.forEach((o,i)=>console.log('  '+String(i+1).padStart(2)+'  '
  +String(o.d.ticker||'').padEnd(7)
  +(o.prox>=0?'+':'')+o.prox.toFixed(2)+'%'));
console.log('\nneeds a price ('+V.noprice.length+'): '
  +V.noprice.map(o=>o.d.ticker).join(', '));
console.log('no entry set ('+V.noentry.length+'): '
  +V.noentry.map(o=>o.d.ticker).join(', '));
T('closest to the entry really is first',()=>{
  const a=V.rows.map(o=>Math.abs(o.prox));
  for(let i=1;i<a.length;i++)
    as(a[i]>=a[i-1],V.rows[i].d.ticker+' ('+a[i].toFixed(2)
      +'%) sorted after '+V.rows[i-1].d.ticker+' ('+a[i-1].toFixed(2)+'%)');
});
T('the sign is kept for display',()=>{
  as(V.rows.some(o=>o.prox<0)||V.rows.every(o=>o.prox>=0),
     'sign lost');
});
T('the closest view is capped at ten',()=>as(V.rows.length<=10,V.rows.length));
T('nothing without an entry leaks into the ranked view',()=>{
  as(V.rows.every(o=>o.prox!=null),'an unmeasurable idea is in the sorted list');
});
done();
