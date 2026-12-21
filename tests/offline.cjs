const assert=require('node:assert/strict');
const code=require('node:fs').readFileSync(require.resolve('../js/bells-n-barz-training-core.js'),'utf8');
const DAY_ORDER=['mon','tue','wed','thu','fri','sat','sun'];
function extract(name,end){
 const i=code.indexOf('  function '+name+'(');
 assert.ok(i>0);
 return eval('('+code.slice(i,code.indexOf(end,i))+')');
}
const queue=extract('historyQueue','  async function sendHistory');
const missing=extract('missingDays','  function restoreMissingDays');
const merge=extract('mergeMlsStores','  let mlsSaveStatus');
const disk=new Map();
const store={getItem:k=>disk.get(k),setItem:(k,v)=>disk.set(k,v),removeItem:k=>disk.delete(k)};
const row={memberId:'a',id:'1',day:'mon'},other={memberId:'b',id:'2'};
const noop=()=>{};
(async()=>{
 let q=queue('a',store,async()=>{throw Error('no network')},noop);
 q.stage([], [row,other]);await q.flush();
 assert.equal(q.state().failed,true);assert.equal(q.state().count,1);
 assert.deepEqual(queue('b',store,noop,noop).overlay([]),[]);
 q.close();
 const sends=[];
 const newer={...row,day:'tue'};
 q=queue('a',store,async op=>{sends.push(op.entry);if(sends.length===1)q.stage([row],[newer])},noop);
 assert.deepEqual(q.overlay([]),[row]);
 await Promise.all([q.flush(),q.flush()]);
 assert.deepEqual(sends,[row,newer]);assert.equal(disk.size,0);
 q.stage([newer],[]);assert.deepEqual(q.overlay([newer]),[]);await q.flush();assert.equal(sends.at(-1),null);
 q=queue('a',{...store,setItem(){throw Error('quota')}},noop,noop);
 q.stage([], [row]);assert.equal(q.state().unsafe,true);assert.deepEqual(q.overlay([]),[row]);
 let done;
 q=queue('a',store,()=>new Promise(resolve=>done=resolve),noop);
 q.stage([], [row]);const sending=q.flush();q.close();done();await sending;
 assert.deepEqual(queue('a',store,noop,noop).overlay([]),[row]);
 assert.deepEqual(missing({'mon:mode':'program','tue:0:wt':'50','fri:freeform':'broken','wed:notes':'test'},{'mon:0:done':true}),['tue','wed']);
 assert.deepEqual(missing(null,{}),[]);
 assert.deepEqual(merge(null,{mine:1},{remote:2}),{mine:1,remote:2});
 assert.deepEqual(merge({a:1,b:2},{a:3,b:2},{a:1,b:4}),{a:3,b:4});
 console.log('Offline queue, recovery and merge checks passed');
})().catch(e=>{console.error(e);process.exitCode=1});
const vm=require('node:vm');
const saved=new Map(),label={dataset:{}};
const ctx=vm.createContext({
  localStorage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)},
  navigator:{onLine:false},document:{querySelectorAll:s=>s.includes('state')?[label]:[]},
  mlsSignedInMember:()=>ctx.owner,owner:null,clearTimeout:noop,setTimeout:noop,
  MLS_KEY:'draft',MLS_PENDING_KEY:'pending'
});
const run=s=>vm.runInContext(s,ctx);
run(code.slice(code.indexOf('  const liveOwner='),code.indexOf('  // The prep checklist above Perform')));
run("mlsStore['mon:notes']='demo';saveMlsStore()");
assert.match(label.textContent,/saved locally/);
ctx.owner={id:'member-one'};
run("liveId=liveOwner();mlsStore=loadMlsStore();mlsStore['tue:notes']='abc';saveMlsStore()");
assert.match(label.textContent,/1 pending/);
assert.equal(run("loadMlsStore()['mon:notes']"),undefined);
assert.equal(run("loadMlsStore()['tue:notes']"),'abc');
ctx.owner={id:'member-two'};
assert.equal(run("liveId=liveOwner();loadMlsStore()['tue:notes']"),undefined);
ctx.localStorage.setItem=()=>{throw Error('quota')};
run('mlsStore={};saveMlsStore()');
assert.match(label.textContent,/Storage problem/);
console.log('Live draft isolation and storage warning checks passed');
