const {w,S,$,T,as,done}=require('./pass.js');
const doc=w.document;

T('option plans agree with their own direction',()=>{
  const bad=[];
  S.discoveries.forEach(d=>{
    const o=d.optionPlan; if(!o||!o.type)return;
    const long=o.type==='CALL';
    if(d.direction&&((long&&d.direction==='SHORT')||(!long&&d.direction==='LONG')))
      bad.push(d.ticker+' '+d.direction+' -> '+o.type);
  });
  as(!bad.length,bad.join(', '));
});

T('a CALL strike sits above spot, a PUT strike below',()=>{
  const bad=[];
  S.discoveries.forEach(d=>{
    const o=d.optionPlan; if(!o||!(o.strike>0)||!(o.underlyingNow>0))return;
    if(o.type==='CALL'&&o.strike<o.underlyingNow)bad.push(d.ticker+' CALL '+o.strike+' < spot '+o.underlyingNow);
    if(o.type==='PUT' &&o.strike>o.underlyingNow)bad.push(d.ticker+' PUT '+o.strike+' > spot '+o.underlyingNow);
  });
  as(!bad.length,bad.slice(0,8).join(', '));
});

T('an option target is on the profitable side of the strike',()=>{
  const bad=[];
  S.discoveries.forEach(d=>{
    const o=d.optionPlan; if(!o||!(o.strike>0)||!(o.target>0))return;
    if(o.type==='CALL'&&o.target<=o.strike)bad.push(d.ticker+' CALL t'+o.target+' <= k'+o.strike);
    if(o.type==='PUT' &&o.target>=o.strike)bad.push(d.ticker+' PUT t'+o.target+' >= k'+o.strike);
  });
  as(!bad.length,bad.slice(0,8).join(', '));
});

// Long options risk the premium, not a stop, so the Governor is cost-based.
// The equivalent fault is a price target on the wrong side of the direction:
// the expected move is |target - now|, which is positive either way.
T('the options Governor blocks a target on the wrong side',()=>{
  w.showScreen('options');
  const set=(k,v)=>{const e=$(k);if(e)e.value=v;};
  const gov=()=>{const e=$('oGovMsg');return e?e.textContent:'';};
  const plan=(dir,now,tgt)=>{
    w.eval("state.oDir='"+dir+"'");
    set('o-ticker','X'); set('o-price-now',now); set('o-price-target',tgt);
    set('o-cost',2.5); set('o-contracts',2); set('o-strike',now+2);
    set('o-expiry','2026-12-19'); set('o-delta',0.5);
    w.recalcO();
  };
  plan('BULLISH',100,110); as(/Governor|Within rules/.test(gov())&&!/BLOCKED/.test(gov()),
    'a sane bullish plan was blocked: '+gov());
  plan('BULLISH',100,90);  as(/BLOCKED/.test(gov()),'bullish with a lower target passed: '+gov());
  plan('BEARISH',100,110); as(/BLOCKED/.test(gov()),'bearish with a higher target passed: '+gov());
});

T('the options planner runs on a real idea without throwing',()=>{
  const d=S.discoveries.find(x=>x.optionPlan&&x.optionPlan.strike>0);
  as(d,'no idea carries an option plan');
  if(typeof w.atOptionsAlternative==='function'){
    const r=w.atOptionsAlternative(d);
    as(r===null||typeof r==='object','atOptionsAlternative returned '+typeof r);
  }
  if(typeof w.atOptionsAlternativeHtml==='function'){
    const h=w.atOptionsAlternativeHtml(d);
    as(typeof h==='string','html helper returned '+typeof h);
    as(!/undefined|NaN|\$NaN/.test(h),'option panel shows undefined/NaN');
  }
});

T('the options contract planner produces no NaN on a real idea',()=>{
  if(typeof w.oreRenderOptions!=='function'){ return; }
  const d=S.discoveries.find(x=>x.optionPlan&&x.optionPlan.strike>0);
  w.oreAnalyzeDiscovery(d.id);
  const el=typeof w.oreOptionsEl==='function'?w.oreOptionsEl():null;
  if(!el)return;
  const txt=el.textContent||'';
  as(!/NaN|undefined/.test(txt),'options panel text contains NaN/undefined');
});

T('every options pane paints and is not blank',()=>{
  const panes=[...doc.querySelectorAll('.subpane[data-group="options"]')].map(p=>p.dataset.pane);
  if(!panes.length)return;
  const thin=[];
  panes.forEach(p=>{ w.atNavGo('options',p);
    const el=doc.querySelector('.subpane[data-group="options"][data-pane="'+p+'"]');
    if((el.textContent||'').trim().length<20)thin.push(p); });
  as(!thin.length,'blank: '+thin.join(', '));
});

done();
