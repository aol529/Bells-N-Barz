const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const values=new Map();let user={id:'alpha'};
const env={BNB_USERS:{getSelf:()=>user},localStorage:{getItem:k=>values.get(k)}};
vm.runInNewContext(fs.readFileSync(__dirname+'/../js/recovery-intelligence.js','utf8'),env);
const R=env.BNB_RECOVERY_INTEL, today=new Date(2026,11,26,12);
const entry=(x={})=>({sleep:7.5,ready:4,fatigue:2,soreness:2,stress:2,...x});
const diary=(x={})=>({'2026-12-26':entry(x)});
const review=(d,h=[])=>R.review(d,h,today);
const gate=(d,h=[])=>R.gate({kind:'load',wt:82.5,reps:8,why:'Increase'},review(d,h));
assert.equal(review({}).kind,'unknown');
assert.equal(review({'2026-12-25':entry()}).kind,'unknown');
assert.equal(review(diary({sleep:''})).kind,'unknown');
assert.equal(review(diary({sleep:null})).kind,'unknown');
assert.equal(review(diary({ready:4.5})).kind,'unknown');
assert.equal(review(diary({soreness:true})).kind,'unknown');
assert.equal(review(diary()).kind,'ready');
assert.equal(gate(diary()).wt,82.5);
for(const x of [{ready:3},{fatigue:4},{soreness:4},{stress:4},{sleep:5.9}]){
 assert.equal(review(diary(x)).kind,'lighter');assert.equal(gate(diary(x)).kind,'maintain');assert.equal(gate(diary(x)).wt,undefined);
}
for(const x of [{ready:1},{ready:2},{fatigue:5},{soreness:5}])assert.equal(review(diary(x)).kind,'rest');
const pattern={...diary(),'2026-12-25':entry({ready:2}),'2026-12-24':entry({fatigue:4}),'2026-12-20':entry({sleep:4}),'2026-12-19':entry({ready:1}),'2026-12-27':entry({ready:1})};
assert.equal(review(pattern).kind,'review');
assert.equal(review(pattern).checks,4);
assert.equal(review(pattern).flagged,3);
assert.equal(review(pattern).deload,true);
assert.equal(gate(pattern).kind,'maintain');
assert.equal(R.gate({kind:'reps',reps:9},review({})).kind,'reps');
assert.equal(R.gate({kind:'duration'},review({})).kind,'duration');
assert.equal(R.gate({kind:'deload'},review({})).kind,'deload');
const row=(dateIso,n)=>({dateIso,exercises:[{sets:[...Array.from({length:n},()=>({done:true})),{done:true,type:'w'},{done:false},{done:'true'}]}]});
const h=[row('2026-12-25',8),row('2026-12-20',8),row('2026-12-19',4),row('2026-12-18',5),row('2026-12-12',5),row('2026-12-26',99),row('2026-12-11',99),row('2026-12-27',99)];
const load=review(diary({fatigue:4}),h).load;
assert.equal(load.recent,20);assert.equal(load.previous,10);assert.equal(load.recentDays,3);assert.equal(load.previousDays,2);assert.equal(load.increased,true);
assert.equal(review(diary(),h).kind,'ready'); // workload alone is not fatigue
assert.equal(review(diary(),[row('2026-12-25',99)]).load.comparable,false);
values.set(R.key(),JSON.stringify(diary()));
assert.equal(R.current([],today).kind,'ready');
user={id:'beta'};assert.equal(R.current([],today).kind,'unknown');
values.set(R.key(),'{broken');assert.equal(R.current([],today).kind,'unknown');
user=null;assert.equal(R.current([],today).kind,'unknown');
assert.equal(review({...diary(),reviewOn:'2026-12-26'}).reviewDue,true);
assert.equal(review({...diary(),reviewOn:'2026-12-27'}).reviewDue,false);
env.window=env;
vm.runInNewContext(fs.readFileSync(__dirname+'/../js/recovery.js','utf8'),env);
const blocks=[{name:'Block A',exercises:[{name:'Bench',sets:4,reps:'8–10'},{name:'Row',sets:4,reps:'8'}]},
 {name:'Block B',exercises:[{name:'Squat',sets:4,reps:'8'},{name:'Wall sit',sets:4,reps:'30 sec'}]},
 {name:'Conditioning',exercises:[{name:'Swings',sets:8,reps:'20'}]}];
const light=env.BNB_RECOVERY.lighter(blocks);
assert.equal(light.before,24);assert.equal(light.after,22);
assert.equal(light.plan[1].exercises[0].sets,4);
assert.equal(blocks[0].exercises[0].sets,4);
console.log('Recovery gate, recent workload, missing/invalid data and account isolation passed');
