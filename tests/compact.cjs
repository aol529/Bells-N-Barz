const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../js/compact-tables.js'),'utf8');
function table(labels,parentElement={}){
 const fields={};
 return {parentElement,fields,rows:[{classList:{add(){}},cells:labels.map(textContent=>({textContent,tagName:'TH'}))}],
   classList:{toggle(name,state){fields[name]=state}},style:{setProperty(key,v){fields[key]=JSON.parse(v)}},setAttribute(){}};
}
const board={clientWidth:335,querySelectorAll:()=>[record]};
const log=table(['Date','Day','Mode','Exercises','Notes','']);
const meals=table(['Date','Calories','Protein','Carbs','Fat','Water','Notes','']);
const steps=table(['Date','Steps','Goal','']);
const record=table(['Exercise','Heaviest set','Best est. 1RM'],board);
const root={querySelectorAll:()=>[log,meals,steps]};
const document={getElementById:id=>id==='site-gym'?root:board};
let resize,redraw;
class ResizeObserver{constructor(cb){resize=cb} observe(){}}
class MutationObserver{constructor(cb){redraw=cb} observe(){}}
vm.runInNewContext(source,{document,ResizeObserver,MutationObserver});
const width=(t,w)=>resize([{target:t.parentElement,contentRect:{width:w}}]);
for(const t of [log,meals,steps]){
 for(const n of [280,320,360,390,430,540]){width(t,n);assert.equal(t.fields['compact-rows'],true)}
 width(t,0);assert.equal(t.fields['compact-rows'],true);
 width(t,1100);assert.equal(t.fields['compact-rows'],false);
}
width(log,760);assert.ok(log.fields['compact-rows']);
width(steps,760);assert.equal(steps.fields['compact-rows'],false);
assert.equal(log.fields['--field-4'],'Exercises');
assert.equal(log.fields['--field-6'],'Actions');
assert.equal(meals.fields['--field-8'],'Actions');
redraw();assert.ok(record.fields['compact-rows']);width(record,720);assert.equal(record.fields['compact-rows'],false);
console.log('Compact table labels, dynamic records and simulated resize checks passed');
