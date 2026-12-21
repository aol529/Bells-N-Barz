const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(__dirname+'/../js/bells-n-barz-training-core.js','utf8');
const nodes={},getElementById=id=>nodes[id]??={style:{},querySelectorAll:()=>[]};
let records=Array.from({length:11},(_,i)=>({memberId:1,dateIso:String(11+i)}));
const ctx={document:{getElementById},mlsOwner:()=>({id:1}),loadMlsHistory:()=>records,mlsHistoryRowHtml:h=>h.dateIso};
vm.runInNewContext(source.slice(source.indexOf('let historyOwner'),source.indexOf('/* Signed in with workouts still'))+'renderMlsHistoryTable()',ctx);
const body=nodes['mls-history-body'],next=nodes['history-next'];
assert.equal(body.innerHTML,'2120191817');
next.onclick();next.onclick();
assert.equal(body.innerHTML,'11');
assert(next.disabled);
records.shift();ctx.renderMlsHistoryTable();
assert.equal(body.innerHTML,'1615141312');
nodes['history-prev'].onclick();
assert(nodes['history-prev'].disabled);
records=[];ctx.renderMlsHistoryTable();
assert(nodes['history-pages'].hidden);
const views=fs.readFileSync(__dirname+'/../js/workout-views.js','utf8');
for(const matches of [true,false]){
  const controls={},classes=new Set();
  const state={window:{matchMedia:()=>({matches})},$:id=>controls[id]??={},root:{classList:{toggle:(name,on)=>on?classes.add(name):classes.delete(name)}}};
  vm.runInNewContext(views.match(/const initialMode=.*;/)[0]+views.slice(views.indexOf("$('wv-all').onchange"),views.indexOf('function updateSummary')),state);
  const toggle=controls['wv-all'];
  assert.equal(toggle.checked,!matches);
  toggle.checked=true;toggle.onchange();assert(!classes.has('single-set'));
  toggle.checked=false;toggle.onchange();assert(classes.has('single-set'));
}
console.log('History paging and set visibility controls passed');
