// Going to a screen means going to the pane that holds the form.
//
// A screen inside a nav group opens on whichever pane was used last. Six
// handlers fill in a form and then jump to its screen, so after an import --
// which leaves Opportunities sitting on Add & Import -- pressing Analyze on a
// watchlist row landed on Add & Import, with the analysis running on the
// hidden Review pane. It looked like the button went to the wrong place.
//
// The stock callers were worse: they populate the trade form and could land
// on Portfolio, leaving a filled-in form nobody could see.
//
//   node tests/jump-to-pane.test.js

const fs=require('fs'),assert=require('assert'),{JSDOM}=require('jsdom');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/'});
const w=dom.window,d=w.document;
w.alert=()=>{}; w.addEventListener('error',()=>{});
let fail=0;
const t=(m,fn)=>{try{fn();console.log('  ok   '+m);}catch(e){fail++;console.log('  FAIL '+m+'\n       '+e.message);}};
const pane=g=>[...d.querySelectorAll('.subpane[data-group="'+g+'"].active')]
  .map(p=>p.dataset.pane).join(',');

// Land on the pane an import leaves behind, which is where this started.
function seed(stockPane,orePane){
  w.localStorage.setItem('at_v2',JSON.stringify({
    settings:{cashAccounts:['C1'],uiSubTabs:{stock:stockPane,ore:orePane}},
    trades:[],importQueue:[],stockHoldings:{},
    discoveries:[{id:'d1',ticker:'AAA',entry:10,stop:9,target:13,
                  direction:'LONG',shares:10,status:'watch'}]}));
  w.loadState(); w.renderAll();
}

console.log('\nAnalyze goes to Review, whatever was open before');
t('from Add & Import, where an import leaves you',()=>{
  seed('portfolio','add');
  assert.strictEqual(pane('ore'),'add','fixture should start on the wrong pane');
  w.oreAnalyzeDiscovery('d1');
  assert.strictEqual(pane('ore'),'review',
    'the analysis renders into the Review pane; landing anywhere else hides it');
  assert.ok(d.getElementById('screen-ore').classList.contains('active'));
});
t('and the ticker it filled in is on the pane you can see',()=>{
  seed('portfolio','add');
  w.oreAnalyzeDiscovery('d1');
  const el=d.getElementById('ore-ticker');
  assert.strictEqual(el.value,'AAA');
  assert.strictEqual(el.closest('.subpane').dataset.pane,'review');
});
t('from Review it simply stays',()=>{
  seed('portfolio','review');
  w.oreAnalyzeDiscovery('d1');
  assert.strictEqual(pane('ore'),'review');
});

console.log('\nloading the stock form goes to Trade, not Portfolio');
t('a saved plan lands on the form it just filled',()=>{
  seed('portfolio','add');
  assert.strictEqual(pane('stock'),'portfolio');
  w.atGoTo('stock','trade','stock');
  assert.strictEqual(pane('stock'),'trade');
  const f=d.getElementById('s-ticker');
  assert.ok(f&&f.closest('.subpane').dataset.pane==='trade','the form must be visible');
});

console.log('\nthe helper itself');
t('it moves the pane and shows the screen together',()=>{
  seed('portfolio','add');
  w.atGoTo('ore','review','ore');
  assert.strictEqual(pane('ore'),'review');
  assert.ok(d.getElementById('screen-ore').classList.contains('active'));
});
t('the choice sticks, so a later render does not undo it',()=>{
  seed('portfolio','add');
  w.atGoTo('ore','review','ore');
  w.renderAll();
  assert.strictEqual(pane('ore'),'review','a re-render used to snap it back');
});
t('an unknown group still changes screen rather than doing nothing',()=>{
  seed('portfolio','add');
  w.atGoTo('nosuchgroup','x','perf');
  assert.ok(d.getElementById('screen-perf').classList.contains('active'));
});
t('no caller is left using the bare jump into a grouped screen',()=>{
  const bad=(html.match(/showScreen\((['"])(ore|stock|watchlist)\1\)/g)||[]);
  assert.deepStrictEqual(bad,[],
    'these screens live in nav groups, so a bare showScreen opens the last '
    +'pane used instead of the one holding the form: '+bad.join(', '));
});

console.log(fail?'\n'+fail+' failure(s)':'\nall checks passed');
process.exit(fail?1:0);
