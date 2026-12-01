const {w,S,$,T,as,done}=require('./pass.js');
const cnt=l=>({rows:l.length,watch:l.filter(d=>d.status==='watch').length,
               rejected:l.filter(d=>d.status==='rejected').length,
               other:l.filter(d=>!['watch','rejected'].includes(d.status)).length});
const b=cnt(S.discoveries);
w.oreMergeDuplicates();
const a=cnt(S.discoveries);
console.log('              rows  watch  rejected  other');
console.log('before        '+String(b.rows).padEnd(6)+String(b.watch).padEnd(7)+String(b.rejected).padEnd(10)+b.other);
console.log('after         '+String(a.rows).padEnd(6)+String(a.watch).padEnd(7)+String(a.rejected).padEnd(10)+a.other);
console.log('\nwatchlist now:');
console.log('  '+S.discoveries.filter(d=>d.status==='watch').map(d=>d.ticker+' '+(d.direction||'')).join('\n  '));
process.exit(0);
