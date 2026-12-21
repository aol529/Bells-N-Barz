const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/../js/performance.js','utf8');
const session={dataset:{}},document={body:{dataset:{}}},buttons=['log','progress','strength','history'].map(session=>({
  dataset:{session},setAttribute(name,value){this[name]=value}
}));
const nav={children:buttons,hidden:true},window={
  switchSite(){},switchTab(tab){assert.equal(tab,'session');document.body.dataset.peView='session';window.bnbWorkoutSection('log')}
};
vm.runInNewContext(source.slice(source.indexOf("  const session=$('tab-session')"),source.indexOf("  document.addEventListener('click',e=>{",source.indexOf('  function go(k,'))),{
  window,document,$:id=>id==='tab-session'?session:nav,syncDock(){},stats(){},setTimeout(){}
});
assert.equal(nav.hidden,false);
for(const i of [3,2,1,0,2,0]){
  buttons[i].onclick();
  assert.equal(session.dataset.section,buttons[i].dataset.session);
  assert.equal(document.body.dataset.peView,i?'review':'session');
  assert.deepEqual(buttons.filter(b=>b['aria-pressed']==='true'),[buttons[i]]);
}
const views=fs.readFileSync(__dirname+'/../js/workout-views.js','utf8');
const code=views.slice(views.indexOf("    const jump=$('wv-jump')"),views.indexOf("    $('wv-totals').textContent="));
function shortcut(count,prep,hidden){
  const button={};
  vm.runInNewContext(code,{$:()=>button,total:[1,2],done:Array(count),groups:[[{node:{closest:()=>prep}}]],index:0,
    log:{classList:{contains:()=>hidden}}});
  return button;
}
assert.equal(shortcut(0,true,true).textContent,'First set →');
assert.equal(shortcut(1,true,true).textContent,'Resume sets →');
assert(shortcut(2,true,true).hidden);
assert(shortcut(0,true,false).hidden);
assert(shortcut(1,false,true).hidden);
console.log('Workout sections and next-set shortcuts passed');
