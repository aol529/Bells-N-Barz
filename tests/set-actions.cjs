const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(__dirname+'/../js/workout-views.js','utf8');
let changes=0;
const field=value=>({value,dispatchEvent:e=>{assert.equal(e.type,'input');changes++}});
const exercise={matches:()=>true};
const row=(checked,...values)=>({checked,fields:values.map(field),closest:()=>exercise,querySelector:()=>({focus(){}})});
const first=row(true,'62.5','8'),second=row(false,'80','4'),next=row(false,'','10');
const sets=[first,second,next],ctx={
  rows:()=>sets,box:x=>x,all:x=>x.fields,Event,$:()=>({}),mode:'guided',
  groups:[[{node:exercise}]],index:0,last:first,log:{contains:()=>true}
};
vm.runInNewContext(source.slice(source.indexOf('  function copyFields'),source.indexOf('  function addControls')),ctx);
assert.equal(ctx.copyFields(first).length,0);
ctx.copyPrevious(next);
assert.deepEqual(next.fields.map(f=>f.value),['62.5','10']);
assert.equal(changes,1);
assert(!next.checked);
next.fields=[field(''),field('')];
second.checked=true;
ctx.copyPrevious(next);
assert.deepEqual(next.fields.map(f=>f.value),['80','4']);
assert.equal(changes,3);
ctx.copyPrevious(next);
assert.equal(changes,3);
Object.assign(ctx,{pending:()=>sets.find(x=>!x.checked),exerciseName:()=>'Row',
  $:()=>({dataset:{section:'log'},classList:{contains:()=>true}}),all:()=>[exercise]});
vm.runInNewContext(source.slice(source.indexOf('  function restTarget'),source.indexOf('  window.bnbViews=')),ctx);
assert.equal(ctx.restTarget().label,'Set 3 · Row');
next.checked=true;
assert.equal(ctx.restTarget().label,'Session summary');
ctx.last=null;
assert.equal(ctx.restTarget(),null);
console.log('Focus copy, input persistence events and rest destinations passed');
const timer=fs.readFileSync(__dirname+'/../js/bells-n-barz-lift-tools.js','utf8');
let now=0,tick,click,ended=0,jumps=0,cleanup;
const parts={},bar={classList:{add(){},remove(){},toggle(){}},setAttribute(){},
  querySelector:k=>parts[k]??={style:{}},addEventListener:(k,fn)=>click=fn};
const mock={Date:{now:()=>now},setInterval:fn=>tick=fn,clearInterval:()=>tick=null,
  setTimeout:fn=>cleanup=fn,navigator:{},document:{createElement:()=>bar,body:{appendChild(){},classList:bar.classList}},
  window:{bnbHasMembership:()=>true,BNB_SOUNDS:{tick(){},end(){ended++}},bnbViews:{restTarget:()=>({label:'Set 2 · Squat',jump(){jumps++}})}}};
vm.runInNewContext(timer.slice(timer.indexOf('  const REST_KEY'),timer.indexOf('  window.BNB_REST =')),mock);
const press=rest=>click({target:{closest:()=>({dataset:{rest}})}});
mock.start(60,'Squat',true);
assert.equal(parts['.rest-time'].textContent,'1:00');
parts['.rest-target'].onclick();assert.equal(jumps,1);
press('pause');now+=15000;assert(!tick);
press('pause');assert.equal(parts['.rest-time'].textContent,'1:00');
now+=60000;tick();assert.equal(ended,1);cleanup();assert(bar.inert);
mock.start(30,'Walk');assert(parts['.rest-target'].hidden);
press('skip');assert(!tick&&bar.inert);
console.log('Rest shortcut, pause, resume, finish and skip passed');
