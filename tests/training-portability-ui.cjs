const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const kv=new Map(),els={};
function element(id){return els[id]??={textContent:'',events:{},addEventListener(k,f){this.events[k]=f},click(){this.events.click?.()}}}
const env={localStorage:{getItem:k=>kv.get(k)??null,setItem:(k,v)=>kv.set(k,v),removeItem:k=>kv.delete(k)},document:{getElementById:element},confirm:()=>true};env.window=env;
for(const f of ['periodization','recovery-intelligence','cycle-performance','multi-cycle','training-portability'])vm.runInNewContext(fs.readFileSync(__dirname+'/../js/'+f+'.js','utf8'),env);
const now='2026-12-26';env.BNB_PERIODIZATION.localDate=()=>now;
vm.runInNewContext(`
const DAY_ORDER=['mon','tue','wed','thu','fri','sat','sun'],DAY_META=Object.fromEntries(DAY_ORDER.map(d=>[d,{title:d}]));
const GUEST_PROGRAM_KEY='guest-program',MLS_GUEST_HISTORY_KEY='guest-history',liveKey=()=> 'guest-live',localIsoDate=()=> '${now}';
let liveId='guest',currentProgramOwner=null,liveRevision=0,liveUnsafe=false,mlsStore={},programData=Object.fromEntries(DAY_ORDER.map(d=>[d,[]]));
const liveOwner=()=>liveId,programOwner=()=>null,flushHistoryTimer=()=>{},validWeek=d=>DAY_ORDER.every(day=>Array.isArray(d[day]));
const clone=x=>JSON.parse(JSON.stringify(x));const mlsOwner=()=>({id:'guest'}),memberHistory=()=>[];
const guestProgramData=()=>JSON.parse(localStorage.getItem(GUEST_PROGRAM_KEY)).data;
let downloads=[];const downloadTextFile=(name,content)=>downloads.push({name,content});window.downloads=downloads;
const rerenderProgramViews=()=>{},renderGuestTools=()=>{},renderMlsHistoryTable=()=>{},renderMlsGraphOptions=()=>{},renderMlsGraph=()=>{};
`,env);
const core=fs.readFileSync(__dirname+'/../js/bells-n-barz-training-core.js','utf8');
vm.runInNewContext(core.slice(core.indexOf('  const portableStatus='),core.indexOf('  function backupGuestLog(){')),env);
els['profile-backup'].click();assert.equal(env.downloads.length,1);
const backup=JSON.parse(env.downloads[0].content),V=env.BNB_TRAINING_PORTABILITY;
const incoming=V.normalize({...backup,history:[{id:'new',dateIso:now,day:'mon',mode:'program',exercises:[{name:'Squat',presc:'2 × 8',sets:[{done:true,wt:80,reps:8}]}]}],draft:{'mon:0:0:0:wt':'80','mon:0:0:0:done':true},recovery:{[now]:{check:{ready:4,sleep:8,soreness:1,fatigue:1,stress:1},done:[]}}},now,true).data;
assert(incoming);
async function restore(data){await els['profile-file'].events.change({target:{value:'file',files:[{size:1000,text:async()=>JSON.stringify(data)}]}})}
(async()=>{
 await restore(incoming);
 assert(els['profile-backup-status'].textContent.includes('Restore complete'));
 assert.equal(JSON.parse(kv.get('guest-history')).length,1);
 assert.equal(JSON.parse(kv.get('guest-live')).data['mon:0:0:0:wt'],'80');
 assert.equal(JSON.parse(kv.get('bnb.recovery.v1.guest'))[now].ready,4);
 await restore(incoming);assert(els['profile-backup-status'].textContent.includes('No changes needed'));
 await restore({...incoming,owner:'other'});assert(els['profile-backup-status'].textContent.includes('different profile'));
 assert.equal(JSON.parse(kv.get('guest-history')).length,1);
 console.log('Portable profile UI: actual export/restore wiring, same-day draft, diary conversion, duplicate preview and cross-account guard passed (simulated DOM)');
})().catch(e=>{console.error(e);process.exitCode=1});
