const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(__dirname+'/../bells n barz (main file).html','utf8');
const hub=html.match(/<dialog id="advanced-dialog"[\s\S]*?<\/dialog>/)[0];
for(const name of ['plan','review','data']){
 assert(hub.includes('data-advanced-tab="'+name+'"'));
 assert(hub.includes('data-advanced-panel="'+name+'"'));
}
for(const id of ['wf-personal','wf-build','profile-backup','profile-restore','profile-file','workout-prepare','mls-restore-file','mls-backup-btn']){
 assert(hub.includes('id="'+id+'"'),id);
 assert.equal(html.split('id="'+id+'"').length,2);
}
assert(hub.includes('data-cycle="review"')&&hub.includes('data-cycle="archive"'));
assert(html.match(/<div class="day-head"><h2>Workout<\/h2><button[^>]+data-advanced/));
assert(html.match(/<dialog id="quick-menu"[\s\S]*?data-advanced/));
assert(html.match(/class="pe-wrap wf-shortcuts"[\s\S]*?data-advanced/));
const tabs=['plan','review','data'].map(k=>({dataset:{advancedTab:k},setAttribute(_,v){this.pressed=v;}}));
const panels=['plan','review','data'].map(k=>({dataset:{advancedPanel:k}}));
const listeners={},menu={open:false,close(){this.open=false}},advanced={
 open:false,showModal(){this.open=true},close(){this.open=false},
 addEventListener(k,v){listeners['hub:'+k]=v;},
};
let site='',parented=false;
const env={
 $:id=>id==='advanced-dialog'?advanced:null,
 all:(q)=>q.includes('tab')?tabs:panels,
 menu,document:{body:{append(a){assert.equal(a,advanced);parented=true}},addEventListener(k,v){listeners[k]=v}},
 window:{switchSite(s){site=s}},assert
};
const src=fs.readFileSync(__dirname+'/../js/performance.js','utf8');
const start=src.indexOf("  const advanced=$('advanced-dialog');");
const end=src.indexOf("  $('quick-account').onclick",start);
vm.createContext(env);
vm.runInContext(src.slice(start,end)+'\nthis.openAdvanced=openAdvanced;',env);
assert(parented);
menu.open=true;env.openAdvanced('review');
assert(advanced.open&&!menu.open);
assert.deepEqual(tabs.map(t=>t.pressed),['false','true','false']);
assert.deepEqual(panels.map(p=>p.hidden),[true,false,true]);
listeners['hub:click']({target:{closest:q=>q==='[data-advanced-tab]'?tabs[2]:null}});
assert.deepEqual(panels.map(p=>p.hidden),[true,true,false]);
listeners['hub:click']({target:{closest:q=>q==='[data-advanced-launch]'?{id:'wf-build'}:null}});
assert(!advanced.open&&site==='home');
listeners.click({target:{closest:q=>q==='[data-advanced]'?{dataset:{advanced:'data'}}:null}});
assert(advanced.open&&!panels[2].hidden);
env.openAdvanced('invalid');assert(!panels[0].hidden);
console.log('Advanced routes, persistent controls, tab selection and launch handling passed (simulated DOM)');
