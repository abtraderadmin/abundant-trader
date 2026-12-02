const {w,S,$,T,as,done}=require('./pass.js');
w.oreMergeDuplicates();
const r=w.atTodayRank();
console.log('tradeable today: '+r.ranked.length+'   held back: '+r.held.length+'\n');
console.log('rank ticker  score  why');
r.ranked.forEach((x,i)=>console.log(
  String(i+1).padStart(3)+'  '+(x.d.ticker||'').padEnd(7)
  +String(Math.round(x.score)).padStart(5)+'  '+x.why.join(' · ')
  +(x.fit?('  ['+x.fit+' sh fit]'):'')
  +(x.route?('  [option priced]'):'')));
console.log('\nheld back:');
const byWhy={};
r.held.forEach(x=>{const k=(x.why||'').slice(0,42);(byWhy[k]=byWhy[k]||[]).push(x.d.ticker);});
Object.keys(byWhy).forEach(k=>console.log('  '+byWhy[k].length+'x  '+k+'  ('+byWhy[k].join(', ')+')'));
process.exit(0);
