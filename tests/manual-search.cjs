const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../bells n barz (main file).html','utf8');
const fields={},window={},memory=new Map();
let change;
const documentMock={addEventListener:(name,fn)=>change=fn};
vm.runInNewContext(fs.readFileSync(__dirname+'/../js/manual-prefs.js','utf8'),{window,document:documentMock,
  localStorage:{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}});

function getElementById(id){
  return fields[id]??={value:'',setAttribute(){},add(){},focus(){}};
}
const chips=[],groups=[...html.matchAll(/<section class="group" data-group="(.*?)">([\s\S]*?)<\/section>/g)].map(([,group,content])=>{
  const list=[...content.matchAll(/<a class="chip([^"]*)"[^>]*data-muscles="([^"]+)" data-gear="([^"]+)" data-keywords="([^"]+)">([^<]+)/g)]
    .map(([,kind,muscles,gear,keywords,textContent])=>({dataset:{muscles,gear,keywords},textContent,
      closest:()=>({dataset:{group}}),before(w){this.wrap=w},classList:{contains:()=>!!kind},setAttribute(){}}));
  chips.push(...list);
  return {dataset:{group},querySelectorAll:s=>s==='a.chip'?list:[],querySelector:()=>list.find(c=>!c.hidden)};
});
vm.runInNewContext(fs.readFileSync(__dirname+'/../js/manual-search.js','utf8'),{
  window,document:{createElement:()=>({setAttribute(){},append(c,b){this.star=b}}),getElementById,querySelectorAll:()=>groups},Option:function(){},queueMicrotask:f=>f()
});
function results(q='',m='',g=''){
  fields.search.value=q;
  fields['exercise-muscle'].value=m;
  fields['exercise-gear'].value=g;
  fields.search.oninput();
  return chips.filter(c=>!c.hidden);
}
assert.equal(results().length,50);
assert.equal(results('DB rows','Back').length,2);
assert.equal(results('rdl','Hamstrings','Barbell').length,1);
assert.equal(results('','Calves').length,1);
assert.equal(results('','Quads').some(c=>c.textContent.includes('Calf')),false);
assert(decodeURIComponent(results('lunge','Quads','Dumbbells')[0].href).includes('Dumbbells'));
assert.equal(results('','Core','Barbell').length,0);
assert(groups.every(g=>g.hidden));
assert(!fields['glance-empty'].hidden);
for(const f of Object.values(fields))f.value='';
fields['exercise-filters'].onreset();
assert(groups.every(g=>!g.hidden));
assert.equal(fields['exercise-count'].textContent,'50 of 50 results');
console.log('Exercise filters, video links, aliases, no matches and reset passed');

const saved=fields['exercise-saved'];
chips[0].wrap.star.onclick();
saved.onclick();
assert.equal(chips.filter(c=>!c.hidden).length,1);
assert.equal(JSON.parse(memory.get('bnb.manual.v1:guest')).stars.length,1);
window.BNB_USERS={getSelf:()=>({id:'member'})};
change();
assert.equal(saved.textContent,'★ Saved (0)');
window.BNB_USERS=null;change();
assert.equal(chips.filter(c=>!c.hidden).length,1);
chips[0].wrap.star.onclick();
assert.equal(fields['glance-empty'].hidden,false);
console.log('Manual bookmarks, saved filter and account isolation passed');
