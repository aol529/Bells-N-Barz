const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const env={};for(const p of ['periodization','recovery-intelligence','cycle-performance'])vm.runInNewContext(fs.readFileSync(__dirname+'/../js/'+p+'.js','utf8'),env);
const P=env.BNB_PERIODIZATION,C=env.BNB_CYCLE_PERFORMANCE;
const plan=P.create('2026-12-01',[{goal:'strength',weeks:3},{goal:'endurance',weeks:3}],40);
const s=(wt,reps,rir=2,done=true,type='')=>({wt,reps,rir,done,type});
const ex=(name,presc,sets)=>({name,presc,sets});
const row=(dateIso,...exercises)=>({dateIso,exercises});
const bench=(date,wt,rir=2,presc='2 × 8–10')=>row(date,ex('Bench Press',presc,[s(40,10,2,true,'w'),s(wt,8,rir),s(wt,8,rir)]));
const hold=(date,sec)=>row(date,ex('Wall sit','2 × 15–30 sec',[s('',sec,''),s('',sec,'')]));
const bw=(date,n)=>row(date,ex('Push-up','2 × 8–15',[s('BW',n),s('BW',n)]));
const rows=[
 bench('2026-11-30',999),bench('2026-12-01',80),bench('2026-12-07',82.5),bench('2026-12-14',82.5),bench('2026-12-15',82.5),
 bench('2026-12-18',100),bench('2026-12-18',105),bench('2026-12-20',120,''),bench('2026-12-21',130,2,'2 × 6–8'),
 bench('2026-12-22',150), // deload excluded from trends
 row('2026-12-23',ex('Kettlebell swings','5 × 20',[s(16,20)]),ex('Row','2 × 30 sec',[s(50,30)]),ex('Bench Press','',[s(100,10)]),ex('Row','2 × 10',[s('75 lb',10),s(50,10,2,false),s(50,10,2,true,'d'),s(50,10,2,'true')])),
 hold('2026-12-29',20),hold('2027-01-05',25),bw('2026-12-29',10),bw('2027-01-05',12),
 bench('2027-01-07',85),bench('2027-01-20',90), // 20 Jan deload
 bench('2027-02-01',999),bench('2026-12-32',999)
];
const calm={sleep:8,ready:4,soreness:1,fatigue:1,stress:1};
const diary={'2026-12-01':calm,'2026-12-07':{...calm,fatigue:4},'2026-12-14':{...calm,sleep:5},'2026-12-21':{...calm,ready:3},'2026-12-25':{...calm,ready:null}};
const strength=C.review(plan,rows,diary,'2026-12-29',0,{kind:'ready'});
assert.equal(strength.complete,true);
assert.equal(strength.closed,4);
assert.equal(strength.withLogs,4);
assert.equal(strength.reference.guide,34+40+34+24);
assert.equal(strength.summary.sets,18+5); // 9 bench sessions × 2 sets + power, timed row, untyped, lb, drop
assert.equal(strength.summary.weightedSets,18);
assert.equal(strength.summary.repSets,19);
assert.equal(strength.summary.powerSets,1);
assert.equal(strength.summary.holdSets,0);
assert.equal(strength.summary.checks,4);assert.equal(strength.summary.flags,3);
assert.equal(strength.advice.kind,'recovery');
const t=strength.trends.find(t=>t.name==='Bench Press');
assert.equal(t.metric,'strength');assert.equal(t.first,80);assert.equal(t.last,82.5);assert.equal(t.days,4);assert.equal(t.delta,2.5);assert.equal(t.flat,true);assert.equal(t.blocks,1);
assert.deepEqual(Array.from(t.matchedReps),[8,8]);assert.deepEqual(Array.from(t.rir),[2,2]);
const whole=C.review(plan,rows,{},'2027-01-26');
assert.equal(whole.complete,true);
const cross=whole.trends.find(t=>t.name==='Bench Press'&&t.metric==='strength');
assert.equal(cross.last,85);assert.equal(cross.days,5);assert.equal(cross.blocks,2);assert.equal(cross.flat,false);
assert.equal(whole.weekly.length,8);
const endurance=C.review(plan,rows,{},'2027-01-05',1);
assert.equal(endurance.complete,false);assert.equal(endurance.advice.kind,'inprogress');
assert.equal(endurance.weekly[1].status,'partial');assert.equal(endurance.weekly[2].status,'future');
assert.equal(endurance.reference.weeks,1);assert.equal(endurance.reference.guide,34);
assert.equal(endurance.summary.holdSeconds,90);
const held=endurance.trends.find(t=>t.metric==='hold');assert.equal(held.first,20);assert.equal(held.last,25);assert.equal(held.flat,false);
const push=endurance.trends.find(t=>t.name==='Push-up');assert.equal(push.metric,'reps');assert.equal(push.first,10);assert.equal(push.last,12);
assert.equal(C.review(plan,rows,{},'2026-11-30').advice.kind,'upcoming');
assert.equal(C.review(plan,[],{},'2027-01-26').advice.kind,'insufficient');
assert.equal(C.review(plan,rows,{},'2026-02-30'),null);
assert.equal(C.review(plan,rows,{},'2026-12-29',9),null);
const power=P.create('2026-12-01',[{goal:'power',weeks:3}],null);
const powerReview=C.review(power,rows,{},'2026-12-29',0);
assert.equal(powerReview.trends.length,0);assert.equal(powerReview.summary.powerSets,1);assert.equal(powerReview.reference,null);
assert.equal(powerReview.advice.kind,'insufficient');
assert.equal(C.review(plan,[bench('2026-12-01',80),bench('2026-12-02',90,3)],{},'2026-12-29',0).trends.length,0);
assert.equal(C.review(plan,[bench('2026-12-01',80),row('2026-12-02',ex('Bench Press','2 × 8–10',[s(90,8),s(90,8,2,false)]))],{},'2026-12-29',0).trends.length,0);
const core=fs.readFileSync(__dirname+'/../js/bells-n-barz-training-core.js','utf8');
vm.runInNewContext(core.slice(core.indexOf('  function freeformHistoryPrescription('),core.indexOf('  function snapshotMlsDay(')),env);
assert.equal(env.freeformHistoryPrescription({name:'Bench Press',seed:'bench press',presc:'2 × 8–10'}),'2 × 8–10');
assert.equal(env.freeformHistoryPrescription({name:'Push-up',seed:'Bench Press',presc:'2 × 8–10'}),'');
assert.equal(env.freeformHistoryPrescription({name:'Freeform',presc:'2 × 10'}),'');
console.log('Cycle reviews: full/partial weeks, actual-guide totals, goal benchmarks, cross-block trends, plateau signals and incomplete data passed');
