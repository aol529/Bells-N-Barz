const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync(__dirname+'/../js/manual-blocks.js','utf8');
const store=new Map();
function element(){
  const classes=new Set();
  return {children:[],dataset:{},setAttribute(k,v){this[k]=v},
    append(...items){this.children.push(...items)},
    classList:{toggle(k,v){if(v)classes.add(k);else classes.delete(k)},contains:k=>classes.has(k)}};
}
function run(){
  const window={},root=element();
  root.dataset.day='mon';
  root.querySelectorAll=()=>root.tables;
  root.insertBefore=(node,ref)=>{
    root.children.splice(root.children.indexOf(ref),0,node);
    node.parentElement=root;
  };
  root.tables=['A','B','C'].map(textContent=>Object.assign(element(),{
    caption:{textContent},rows:[{},{}],contains(el){return this===el},
    closest:s=>s==='.perform-render'?root:null
  }));
  root.children=root.tables.slice();
  vm.runInNewContext(src,{window,document:{querySelectorAll:()=>[root],createElement:element},
    queueMicrotask,localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}});
  return {root,api:window.bnbBlocks};
}
const {root,api}=run(),[controls,first,,second]=root.children;
const [compact,detailed,all]=controls.children;
assert.equal(first['aria-expanded'],'true');
assert.equal(second['aria-expanded'],'false');
second.onclick();assert(!root.tables[1].classList.contains('manual-folded'));
all.onclick();assert.equal(all.textContent,'Collapse all');
all.onclick();assert(root.tables.every(t=>t.classList.contains('manual-folded')));
api.reveal(root.tables[2]);assert(!root.tables[2].classList.contains('manual-folded'));
assert.equal(compact['aria-pressed'],'true');
detailed.onclick();assert.equal(run().root.children[0].children[1]['aria-pressed'],'true');
compact.onclick();assert(run().root.classList.contains('manual-compact'));
api.mount(root);assert.equal(root.children.length,7);
console.log('Manual block controls, search reveal and preference reload passed');
