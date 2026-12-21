// The fault this session kept hitting, in one place.
//
// A sweep of every importer found that all but one returned a bare list with
// no channel of any kind for rows it refused. A line that does not match the
// expected shape is skipped and vanishes, and the screen reports what it did
// take as though that were everything. Same fault, same form, seven places.
//
// This asks one question after any of them: which symbols are plainly in the
// text and not in the result? It has to be conservative — a false alarm every
// week would be worse than the silence it replaces.
//
// All symbols invented.
const fs=require('fs'),path=require('path'),assert=require('assert');
const {JSDOM,VirtualConsole}=require('jsdom');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,
  url:'https://localhost/',virtualConsole:new VirtualConsole()});
const w=dom.window;
w.HTMLElement.prototype.scrollIntoView=function(){};

let fails=0;
const t=(name,fn)=>{ try{ fn(); console.log('  ok   '+name); }
  catch(e){ fails++; console.log('  FAIL '+name+'\n       '+(e.message||e)); } };
const miss=(text,parsed)=>JSON.parse(w.eval('JSON.stringify(atImportMissed('
  +JSON.stringify(text)+','+JSON.stringify(parsed||[])+'))'));

console.log('— catching the row that vanished');

t('a row the parser did not produce is reported',()=>{
  const m=miss('AAA  entry 10.00\nBBB  entry 20.00\n',[{ticker:'AAA'}]);
  assert.strictEqual(m.length,1);
  assert.strictEqual(m[0].symbol,'BBB');
});

t('the offending line is quoted, so the format can be recognised',()=>{
  const m=miss('BBB  entry 20.00 stop 18.00\n',[]);
  assert.match(m[0].line,/entry 20\.00/);
});

t('nothing is reported when every row came through',()=>{
  const m=miss('AAA 10\nBBB 20\n',[{ticker:'AAA'},{ticker:'BBB'}]);
  assert.strictEqual(m.length,0);
});

t('it reads symbol, ticker or sym, since the parsers disagree',()=>{
  assert.strictEqual(miss('AAA 1\n',[{symbol:'AAA'}]).length,0);
  assert.strictEqual(miss('AAA 1\n',[{sym:'AAA'}]).length,0);
  assert.strictEqual(miss('AAA 1\n',[{ticker:'AAA'}]).length,0);
});

t('case does not matter when matching what came through',()=>{
  assert.strictEqual(miss('AAA 1\n',[{ticker:'aaa'}]).length,0);
});

t('a bulleted row is still a row',()=>{
  assert.strictEqual(miss('- BBB  entry 20.00\n',[])[0].symbol,'BBB');
  assert.strictEqual(miss('\u2022 CCC  entry 30.00\n',[])[0].symbol,'CCC');
});

t('the same missed symbol twice is reported once',()=>{
  assert.strictEqual(miss('BBB 1\nBBB 2\n',[]).length,1);
});

console.log('\u2014 not crying wolf');

t('prose is not mistaken for rows',()=>{
  // The thing that would make this feature worse than useless.
  const m=miss('The market was strong today.\n'
    +'We think it continues into January.\n'
    +'Watch for a pullback before adding.\n',[]);
  assert.strictEqual(m.length,0,'flagged prose: '+JSON.stringify(m));
});

t('words that are not tickers are not flagged',()=>{
  const m=miss('BUY 100 shares\nSELL half\nCALL spread 5.00\nSTOP 9.00\n',[]);
  assert.strictEqual(m.length,0,'flagged: '+JSON.stringify(m));
});

t('a capital mid-sentence is not a row',()=>{
  assert.strictEqual(miss('We added to BBB this week at 20.00\n',[]).length,0);
});

t('a bare symbol with nothing after it is not counted',()=>{
  // A heading or a stray fragment, not a row with data in it.
  assert.strictEqual(miss('BBB\n',[]).length,0);
});

t('something too long or too short to be a ticker is ignored',()=>{
  assert.strictEqual(miss('A 1\nTOOLONGSYM 2\n',[]).length,0);
});

t('an empty or missing paste reports nothing rather than throwing',()=>{
  assert.strictEqual(miss('',[]).length,0);
  assert.strictEqual(JSON.parse(w.eval(
    'JSON.stringify(atImportMissed(null,null))')).length,0);
});

console.log('\u2014 what the screen shows');

t('nothing missed renders nothing at all',()=>{
  assert.strictEqual(String(w.eval('atImportMissedHtml([])')),'');
});

t('the count and the lines are shown',()=>{
  const h=String(w.eval("atImportMissedHtml([{symbol:'BBB',line:'BBB entry 20.00'}])"));
  assert.match(h,/1 line/);
  assert.match(h,/BBB entry 20\.00/);
});

t('a long list is capped and says how many more',()=>{
  const many=[];
  for(let i=0;i<14;i++)many.push({symbol:'S'+i,line:'row '+i});
  const h=String(w.eval('atImportMissedHtml('+JSON.stringify(many)+')'));
  assert.match(h,/and 6 more/);
});

t('a line with markup in it cannot inject into the panel',()=>{
  const h=String(w.eval("atImportMissedHtml([{symbol:'BBB',line:'<img src=x>'}])"));
  assert.ok(!/<img/.test(h),'raw markup reached the page');
  assert.match(h,/&lt;img/);
});

t('the import status actually calls it',()=>{
  // The check existing is worth nothing if the import screen never runs it.
  const src=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
  const at=src.indexOf('ticker${parsed.length!==1');
  const alt=src.indexOf("' ticker'+(parsed.length!==1");
  assert.ok(at>=0||alt>=0,'the import status line was not found');
  const near=src.slice(Math.max(0,(at>=0?at:alt)-400),(at>=0?at:alt)+400);
  assert.match(near,/atImportMissed/,
    'the status line does not report what the parse could not use');
});

console.log(fails?('\n'+fails+' failure(s)'):'\nimport-says-what-it-missed: all green');
process.exit(fails?1:0);
