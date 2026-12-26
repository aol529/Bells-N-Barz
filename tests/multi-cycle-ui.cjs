const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const kv=new Map(),env={localStorage:{getItem:k=>kv.get(k)??null,setItem:(k,v)=>kv.set(k,v),removeItem:k=>kv.delete(k)},confirm:()=>true};
env.window=env;
env.FormData=function(){this.get=k=>({start:"2027-02-20",reference:"",goal0:"strength",weeks0:"2"}[k])};
for(const f of ['periodization','recovery-intelligence','cycle-performance','multi-cycle','multi-cycle-ui','periodization-ui'])
 vm.runInNewContext(fs.readFileSync(__dirname+'/../js/'+f+'.js','utf8'),env);
const P=env.BNB_PERIODIZATION,M=env.BNB_MULTI_CYCLE;
P.localDate=()=> '2027-02-20';
const plan=date=>P.create(date,[{goal:'strength',weeks:2}],20);
const row=(dateIso,wt)=>({dateIso,exercises:[{name:'Bench Press',presc:'2 × 8–10',sets:[{done:true,wt,reps:8,rir:2},{done:true,wt,reps:8,rir:2}]}]});
const rows=[row('2026-12-24',80),row('2027-01-02',82.5),row('2027-01-14',85),row('2027-01-24',87.5)];
env.BNB_TRAINING={history:()=>rows};
const previous=plan('2026-12-23'),active=plan('2027-01-13');
assert(P.write(active,P.key()));
const one=M.capture(previous,rows,{},P.localDate());
assert(M.save({schema:M.SCHEMA,version:1,cycles:[one]},M.key(),null));
let html='',nodes={},attrs={};
function el(dataset={}){return {dataset,events:{},addEventListener(k,f){this.events[k]=f},click(){if(this.onclick)this.onclick();else this.events.click?.()},change(value){this.events.change?.({target:{value}})}}}
const body={querySelector:s=>nodes[s.slice(1)]||null,querySelectorAll:s=>attrs[s.slice(1,-1)]||[]};
function show(_,h){html=h;nodes={};attrs={};
 for(const m of h.matchAll(/id="([^"]+)"/g))nodes[m[1]]=el();
 for(const m of h.matchAll(/data-(ma-view|ma-remove|cy-week)="([^"]+)"/g)){
   const name=m[1].replace(/-([a-z])/g,(_,c)=>c.toUpperCase());const arr=attrs['data-'+m[1]]??=[];arr.push(el({[name]:m[2]}));
 }
}
env.BNB_CYCLE_UI.open({show,body});
assert(html.includes('Review results'));
nodes['cy-archive'].click();
assert(html.includes('Archive completed cycle'));
nodes['ma-capture'].click();
assert(html.includes('Completed cycle archived.'));
assert.equal(M.load().data.cycles.length,2);
assert.equal(P.read().start,active.start);
const tab=v=>attrs['data-ma-view'].find(e=>e.dataset.maView===v).click();
tab('compare');assert(html.includes('Compare two archived cycles'));assert(html.includes('Known weighted volume'));
tab('annual');assert(html.includes('Archive-year summary'));nodes['ma-year'].change('2026');assert(html.includes('Logged')===false);assert(html.includes('Recorded training days'));
tab('trends');assert(html.includes('2 archived cycles'));assert(html.includes('87.5'));
tab('archive');nodes['ma-structure'].click();
assert(html.includes('Previous block structure copied to draft'));assert(html.includes('Save cycle'));
assert.equal(P.read().start,active.start);
nodes['cy-archive'].click();
attrs['data-ma-remove'][0].click();
assert.equal(M.load().data.cycles.length,1);
assert.equal(P.read().start,active.start);
env.BNB_CYCLE_UI.open({show,body,view:'review'});
assert(html.includes('Back to plan'));
env.BNB_CYCLE_UI.open({show,body,view:'archive'});
assert(html.includes('Archive completed cycle'));
console.log('Cycle history UI controls: archive, comparison, annual selection, trends, draft copy and removal passed (simulated DOM)');
