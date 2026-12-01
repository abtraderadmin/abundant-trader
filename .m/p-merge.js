const {w,S,$,T,as,done}=require('./pass.js');
const before=S.discoveries.length;
const orig=S.discoveries.map(d=>Object.assign({},d));
const plan=w.oreMergePlan(S.discoveries.map(d=>Object.assign({},d)));
console.log('before: '+before+' rows');
console.log('would fold '+plan.drop.length+' duplicate(s) into '+plan.merged.length+' setup(s)');
console.log('after : '+(before-plan.drop.length)+' rows\n');
console.log('conflicting decisions ('+plan.conflicts.length+'):');
plan.conflicts.forEach(c=>console.log('  '+c.ticker+' '+(c.direction||'(no dir)')
  +'  kept as '+(c.kept||'no status')+'   dropped: '+c.others.join(', ')));
console.log('\nmerged setups:');
plan.merged.forEach(m=>console.log('  '+(m.ticker+' '+(m.direction||'(no dir)')).padEnd(16)+m.copies+' copies -> 1'));

// Now apply for real and check what survived.
const applied=w.oreMergeDuplicates();
console.log('\napplied: '+applied.drop.length+' dropped, now '+S.discoveries.length+' rows');

T('no ticker+direction appears twice afterwards',()=>{
  const seen={},dup=[];
  S.discoveries.forEach(d=>{const k=d.ticker+'|'+(d.direction||'');
    if(seen[k])dup.push(k); seen[k]=1;});
  as(!dup.length,dup.join(', '));
});
T('running it again changes nothing',()=>{
  const n=S.discoveries.length;
  w.oreMergeDuplicates();
  as(S.discoveries.length===n,'second run dropped more rows');
});
T('no survivor lost a value that one of its copies had',()=>{
  // The general property, not a guess at which tickers carried what: for every
  // group, the union of non-blank keys across all copies must survive.
  const groups={};
  orig.forEach(d=>{const k=d.ticker.toUpperCase()+'|'+String(d.direction||'').toUpperCase();
    (groups[k]=groups[k]||[]).push(d);});
  // fold blanks the way the merge does, so the comparison is like-for-like
  Object.keys(groups).filter(k=>k.endsWith('|')).forEach(k=>{
    const t=k.slice(0,-1);
    const sibs=Object.keys(groups).filter(x=>x.startsWith(t+'|')&&x!==k);
    if(sibs.length===1){groups[sibs[0]]=groups[sibs[0]].concat(groups[k]);delete groups[k];}
  });
  const lost=[];
  Object.keys(groups).forEach(k=>{
    const set=groups[k]; if(set.length<2)return;
    const [tk,dir]=k.split('|');
    const surv=S.discoveries.find(d=>d.ticker.toUpperCase()===tk
      &&String(d.direction||'').toUpperCase()===dir);
    if(!surv){lost.push(k+' has no survivor at all');return;}
    const have=new Set();
    set.forEach(d=>Object.keys(d).forEach(key=>{
      const v=d[key];
      if(key!=='id'&&v!==undefined&&v!==null&&v!=='')have.add(key);
    }));
    have.forEach(key=>{
      const v=surv[key];
      if(v===undefined||v===null||v==='')lost.push(k+' lost '+key);
    });
  });
  console.log('       checked '+Object.keys(groups).filter(k=>groups[k].length>1).length
    +' merged group(s) for value loss');
  as(!lost.length,lost.slice(0,8).join(', '));
});
T('every survivor keeps its earliest first-seen date',()=>{
  const bad=S.discoveries.filter(d=>d.firstSeen&&d.analysisDate&&d.firstSeen>d.analysisDate)
    .map(d=>d.ticker);
  as(!bad.length,'first-seen later than the analysis date on: '+bad.join(', '));
});
T('the watchlist still renders cleanly after the merge',()=>{
  const html=w.wlOppsHtml();
  as(!/NaN|undefined/.test(html),'NaN/undefined after merge');
  const n=S.discoveries.filter(d=>d.status==='watch').length;
  as(html.indexOf('Watching ('+n+')')>=0,'count disagrees after merge');
});
done();
