const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../bells n barz (main file).html','utf8');
function element(classes=''){
  const set=new Set(classes.split(' '));
  return {dataset:{},children:[],classList:{add:k=>set.add(k),toggle:(k,on)=>on?set.add(k):set.delete(k),contains:k=>set.has(k)},
    matches:s=>s.split(',').some(c=>set.has(c.slice(1))),
    append(x){this.children.push(x)},prepend(x){this.children.unshift(x)},
    after(x){this.row=x},setAttribute(k,v){this[k]=v},
    replaceChildren(...items){this.children=items},
    querySelector(s){return this.children.find(c=>s.includes('aria-pressed')?c['aria-pressed']==='true':c.matches(s))},
    querySelectorAll(){return this.children},
    closest(s){return s==='[data-plan-part]'&&this.dataset.planPart?this:null}};
}
const main=element(),gym=element(),overview=element(),window={};
gym.querySelector=()=>main;
const nodes={'site-gym':gym,'tab-overview':overview};
for(let i=0;i<7;i++)overview.append(element());
for(const d of 'mon tue wed thu fri sat sun'.split(' ')){
  const page=nodes['tab-'+d]=element();
  const src=html.split('id="tab-'+d+'">')[1].split('</section>')[0];
  for(const m of src.matchAll(/^<\w+ class="([^"]+)"/gm))page.append(element(m[1]));
}
let tab='overview';
const data={day:'tue',tue:'Perform'};
window.bnbManualPrefs={get:()=>data,save:p=>Object.assign(data,p),subscribe(){}};
let opened;
window.bnbManualWorkout={label:id=>'Start '+id,open:id=>opened=id};
const switchTab=t=>{tab=t;window.bnbManual.sync(t)};
vm.runInNewContext(fs.readFileSync(__dirname+'/../js/manual.js','utf8'),{
  window,switchTab,getCurrentTab:()=>tab,hideBackPill(){},Option:function(){},
  document:{getElementById:id=>nodes[id],createElement:()=>element()}
});
const guide=main.children[0], [primary,week,topics]=guide.children;
assert.equal(primary.children.length,4);
primary.children[1].onclick();
assert(!week.hidden);
assert.equal(tab,'tue');
assert.equal(window.bnbManual.state().part,'Perform');
nodes['tab-tue'].querySelector('.day-head').children[0].onclick();
assert.equal(opened,'tue');
for(const b of week.children){
  b.onclick();assert.equal(tab,b.value);
  const page=nodes['tab-'+tab],row=page.querySelector('.day-focus').row;
  if(tab==='wed'){assert(!row);continue}
  assert.equal(row.children.length,['mon','tue','thu','fri','sat'].includes(tab)?4:3);
  const prev=window.bnbManual.state();
  const lifts=page.querySelector('.perform-render');
  window.bnbManual.reveal(lifts);
  assert(!lifts.classList.contains('manual-away'));
  window.bnbManual.restore(prev);
  assert.equal(lifts.classList.contains('manual-away'),prev.part!=='Perform');
  for(const btn of row.children){
    btn.onclick();
    assert.equal(window.bnbManual.state().part,btn.value);
  }
}
primary.children[3].onclick();
topics.value='terms';topics.onchange();
assert(!overview.children[2].classList.contains('manual-away'));
assert(overview.children[0].classList.contains('manual-away'));
primary.children[2].onclick();assert.equal(tab,'glance');
switchTab('session');assert(guide.hidden);
console.log('Manual navigation, section visibility, search reveal and restore passed');
