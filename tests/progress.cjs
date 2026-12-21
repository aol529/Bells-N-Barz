const a=require('node:assert/strict');
require(process.cwd()+'/js/performance-stats.js');
const now=new Date(2026,2,10,1),set=(wt,reps=5,done=true,type='')=>({wt,reps,done,type});
const h=(dateIso,name,...sets)=>({dateIso,exercises:[{name,sets}]});
const data=[h('2026-03-10','Squat',set(95),set(110),set(120,0),set(125,1,false),set(200,1,true,'w')),h('2026-03-04','squat ',set(90)),h('2026-03-10','Squat',set(110,8)),h('2026-03-10','Chin',set('BW')),h('2026-03-03','Squat',set(80)),h('2026-02-24','Squat',set(70)),h('2026-03-11','Squat',set(210))];
let t=BNB_PERFORMANCE.trends(data,now);
a.deepEqual(t.period(7),{from:'2026-03-04',to:'2026-03-10',days:2,sets:6,volume:2355});
a.deepEqual(t.period(7,7),{from:'2026-02-25',to:'2026-03-03',days:1,sets:1,volume:400});
a.equal(t.records.length,3);a.equal(t.records[0].kg,110);a.equal(t.records[0].gain,20);a.equal(t.records[0].reps,8);a.equal(t.exercises.length,2);a.equal(t.exercises[0].best,null);
a.equal(t.period(28).sets,8);a.equal(t.period(84).from,'2025-12-17');a.equal(BNB_PERFORMANCE.trends([],now).period(7).days,0);
console.log('passed',process.env.TZ);
let calls=0;
const summary=BNB_PERFORMANCE.analyse(data,[1,2,4],()=>{calls++;return ['Legs','Legs']},now);
a.equal(summary.days,1);a.equal(summary.matched,1);a.equal(summary.planned,3);
a.equal(summary.daily.get('2026-03-10').get('Squat'),4);
a.equal(summary.sets[3],5);a.equal(summary.volume[3],1905);
a.equal(summary.groups[0][1][3],5);a.equal(calls,2);
a.deepEqual(summary.records,summary.trends.records);
a.equal(summary.trends.period(28).sets,summary.sets.reduce((sum,n)=>sum+n,0));
console.log('Weekly and rolling totals passed');

{
  const logged=[
    h('2026-03-02','Bench',set(50,5),set(75,5,false),set(20,10,true,'w')),
    h('2026-03-04','Bench',set(30,5)),
    h('2026-03-09','Bench',set(55,5)),
    h('2026-03-10','Pull-up',set('BW',5)),
    h('2026-03-11','Squat',set(90,8))
  ];
  const x=BNB_PERFORMANCE.trends(logged,now);
  const matched=x.weeks(),full=x.weeks(false);
  a.equal(matched.length,4);
  a.deepEqual(matched[3].prior,{from:'2026-03-02',to:'2026-03-03',sets:1,days:1,volume:250});
  a.equal(matched[3].sets,2);a.equal(matched[3].days,2);a.equal(matched[3].volume,275);
  a.equal(full[3].prior.volume,400);
  a.equal(full[3].prior.to,'2026-03-08');a.equal(full[3].to,'2026-03-10');
  a.equal(full[2].from,'2026-03-02');a.equal(full[2].prior.to,'2026-03-01');
  const monday=BNB_PERFORMANCE.trends([],new Date(2026,0,5)).weeks()[3];
  a.equal(monday.from,monday.to);a.equal(monday.prior.from,'2025-12-29');
  a.equal(monday.prior.days,0);
  const sunday=BNB_PERFORMANCE.trends([],new Date(2026,2,8));
  a.deepEqual(sunday.weeks(),sunday.weeks(false));
  console.log('Matched weekday comparisons and calendar boundaries passed');
}
