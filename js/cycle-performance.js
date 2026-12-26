/* Read-only review of the periodization schedule and available logs.
   Metrics are logged observations, not measurements of hypertrophy, power or physiological load. */
(function(root){
  const strictDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
  const clean=v=>String(v??'').trim().replace(/\s+/g,' ');
  const norm=v=>clean(v).toLowerCase();
  const power=/jump|plyometric|explosive|\bfast\b|speed work|push press|\bswings?\b/i;
  const holds=/\b(?:holds?|hangs?|wall sit|horse stance|planks?)\b/i;
  const other=/\b(?:cardio|sprint|run|running|jog|walk|rower|cycling|bike|rowing machine|mobility|stretch|burpee|ball slam)\b/i;
  const repPresc=/^(?:\d+\s*[×x]\s*)?\d+(?:\s*[-–]\s*\d+)?$/i;
  const holdPresc=/^(?:\d+\s*[×x]\s*)?\d+(?:\s*[-–]\s*\d+)?\s*(?:s|sec|secs|seconds)$/i;
  const ordinary=s=>s!=null&&s.type!=='w'&&clean(s.type)==='';
  const complete=s=>s?.done===true&&s.type!=='w';
  const qty=(v,max)=>{const t=clean(v);if(!/^\d+$/.test(t))return null;const n=Number(t);return Number.isSafeInteger(n)&&n>=1&&n<=max?n:null};
  function weight(v,hold=false){
    const t=clean(v);if(/^(?:bw|bodyweight)$/i.test(t)||hold&&t==='')return 0;
    if(!/^\d+(?:[.,]\d+)?(?:\s*kg)?$/i.test(t))return null;
    const n=Number(t.replace(/\s*kg$/i,'').replace(',','.'));return Number.isFinite(n)&&n>=0&&n<=10000?n:null;
  }
  function kind(ex){
    const n=clean(ex?.name),p=clean(ex?.presc);
    if(!n)return 'other';
    if(power.test(n))return 'power';
    if(holds.test(n)&&holdPresc.test(p))return 'hold';
    if(!holds.test(n)&&!other.test(n)&&repPresc.test(p))return 'rep';
    return 'other';
  }
  function empty(){return {sets:0,days:0,repSets:0,weightedSets:0,kgReps:0,holdSets:0,holdSeconds:0,powerSets:0,checks:0,flags:0}}
  const array=x=>Array.isArray(x)?x:[];
  function records(history,from,to){
    return array(history).filter(h=>strictDate(h?.dateIso)&&h.dateIso>=from&&h.dateIso<=to);
  }
  function summarize(rows,diary,from,to,recovery){
    const m=empty(),days=new Set();
    if(to<from)return m;
    for(const row of rows){
      for(const ex of array(row.exercises)){
        const k=kind(ex);
        for(const s of array(ex?.sets)){
          if(!complete(s))continue;
          m.sets++;days.add(row.dateIso);
          if(k==='power')m.powerSets++;
          if(!ordinary(s))continue;
          if(k==='rep'){
            const n=qty(s.reps,100),w=weight(s.wt);
            if(n!==null){m.repSets++;if(w!==null&&w>0){m.weightedSets++;m.kgReps+=w*n}}
          }
          if(k==='hold'){
            const n=qty(s.reps,3600);if(n!==null){m.holdSets++;m.holdSeconds+=n}
          }
        }
      }
    }
    m.days=days.size;
    m.kgReps=Math.round(m.kgReps*100)/100;
    if(recovery)for(const [d,r] of Object.entries(diary||{})){
      if(strictDate(d)&&d>=from&&d<=to&&recovery.valid(r)){m.checks++;if(recovery.signals(r).length)m.flags++}
    }
    return m;
  }
  function session(ex,date){
    const k=kind(ex);if(k!=='rep'&&k!=='hold')return [];
    if(!Array.isArray(ex.sets)||ex.sets.some(s=>!s||typeof s!=='object'||Array.isArray(s)))return [];
    const raw=ex.sets.filter(s=>s.type!=='w');
    if(!raw.length||raw.length>30||raw.some(s=>!complete(s)||!ordinary(s)))return [];
    const vals=raw.map(s=>({n:qty(s.reps,k==='hold'?3600:100),w:weight(s.wt,k==='hold'),r:/^[0-4]$/.test(clean(s.rir))?Number(clean(s.rir)):null}));
    if(vals.some(s=>s.n===null||s.w===null||s.w!==vals[0].w))return [];
    const name=clean(ex.name),base=[norm(name),norm(ex.presc).replace(/\s*[×x]\s*/g,'×'),raw.length];
    const w=vals[0].w,low=Math.min(...vals.map(s=>s.n)),out=[];
    const context={prescription:clean(ex.presc),count:raw.length};
    // Hold time is only a recorded duration, not effort-matched endurance.
    if(k==='hold')return [{key:JSON.stringify([...base,'hold',w]),name,metric:'hold',date,value:low,weight:w,...context,rir:null,matchedReps:null}];
    if(vals.some(s=>s.r===null))return [];
    const rir=vals.map(s=>s.r);
    if(w>0)out.push({key:JSON.stringify([...base,'strength',vals.map(s=>s.n),rir]),name,metric:'strength',date,value:w,weight:null,...context,rir,matchedReps:vals.map(s=>s.n)});
    out.push({key:JSON.stringify([...base,'reps',w,rir]),name,metric:'reps',date,value:low,weight:w,...context,rir,matchedReps:null});
    return out;
  }
  function trends(rows,weeks,today,crossCycles=false){
    // Exclude planned deload dates and reject any date with multiple records for the same exercise.
    const loading=weeks.filter(w=>w.phase!=='deload'),byDay=new Map();
    for(const row of rows){
      if(row.dateIso>today||!loading.some(w=>row.dateIso>=w.from&&row.dateIso<=w.to))continue;
      for(const ex of array(row.exercises)){
        const name=norm(ex?.name);if(!name||!array(ex.sets).some(s=>s&&s.type!=='w'))continue;
        const key=JSON.stringify([row.dateIso,name]);const entries=byDay.get(key)||[];entries.push({ex,date:row.dateIso});byDay.set(key,entries);
      }
    }
    const groups=new Map();
    for(const list of byDay.values()){
      if(list.length!==1)continue;
      for(const s of session(list[0].ex,list[0].date)){
        const g=groups.get(s.key)||[];g.push(s);groups.set(s.key,g);
      }
    }
    // Keep the most recently observed comparable series per exercise/metric, never mix conditions.
    const best=new Map();
    for(const group of groups.values()){
      if(group.length<2)continue;
      group.sort((a,b)=>a.date.localeCompare(b.date));
      const first=group[0],last=group.at(-1),delta=Math.round((last.value-first.value)*100)/100;
      const flat=group.length>=3&&last.metric!=='hold'&&group.slice(-3).every(s=>s.value===last.value);
      const blocks=new Set(group.map(s=>loading.find(w=>s.date>=w.from&&s.date<=w.to)?.block)).size;
      const cycles=new Set(group.map(s=>loading.find(w=>s.date>=w.from&&s.date<=w.to)?.cycle)).size;
      if(crossCycles&&cycles<2)continue;
      const result={name:first.name,metric:first.metric,weight:first.weight,first:first.value,last:last.value,from:first.date,to:last.date,days:group.length,delta,flat,blocks,prescription:first.prescription,count:first.count,rir:first.rir,matchedReps:first.matchedReps};
      if(crossCycles)result.cycles=cycles;
      const k=JSON.stringify([norm(first.name),first.metric]),old=best.get(k);
      if(!old||result.to>old.to||result.to===old.to&&result.days>old.days)best.set(k,result);
    }
    return [...best.values()].sort((a,b)=>a.name.localeCompare(b.name)||a.metric.localeCompare(b.metric));
  }
  function advice(report,currentRecovery){
    if(report.elapsed===0)return {kind:'upcoming',text:'Cycle has not started. Establish a repeatable benchmark before training.'};
    if(report.summary.sets===0)return {kind:'insufficient',text:'No completed working sets are available for this period. Review your records before making a training decision.'};
    if(!report.complete)return {kind:'inprogress',text:'This period is still in progress. Review the actual logs and avoid treating an unfinished week as a missed target.'};
    if(report.summary.flags>=3||currentRecovery&&['rest','lighter','review'].includes(currentRecovery.kind))return {kind:'recovery',text:'Review recovery and workload before planning another block. Resolve caution flags rather than increasing effort automatically.'};
    if(report.trends.some(t=>t.metric!=='hold'&&(t.flat||t.delta<0)))return {kind:'review',text:'Review repeated unchanged or lower matched benchmarks, technique and programme consistency. They are review signals, not a diagnosis of a plateau.'};
    if(!report.trends.length)return {kind:'insufficient',text:'No matched benchmark trend is available. Record a repeatable exercise, prescription, resistance and effort; power and muscle growth need separate outcome measures.'};
    if(report.trends.some(t=>t.metric!=='hold'&&t.delta>0))return {kind:'review',text:'Some matched logged benchmarks improved. Review your goal and recovery before retaining the approach; no increase is automatic.'};
    if(report.trends.every(t=>t.metric==='hold'))return {kind:'review',text:'Recorded hold durations are available. Review effort and movement quality before interpreting endurance progress.'};
    return {kind:'review',text:'Review the matched benchmarks and your goal before selecting the next block. Keep the workload context and recovery checks in view.'};
  }
  function review(plan,history,diary={},today=root.BNB_PERIODIZATION.localDate(),block=null,currentRecovery=null){
    const P=root.BNB_PERIODIZATION,p=P.normalize(plan);
    if(!p||!strictDate(today)||block!==null&&(!Number.isInteger(block)||block<0||block>=p.blocks.length))return null;
    const weeks=P.schedule(p).filter(w=>block===null||w.block===block),from=weeks[0].from,to=weeks.at(-1).to,end=today<to?today:to;
    const rows=records(history,from,end),recovery=root.BNB_RECOVERY_INTEL;
    const summary=summarize(rows,diary,from,end,recovery),weekly=weeks.map(w=>{
      const through=today<w.to?today:w.to,status=today<w.from?'future':today<=w.to?'partial':'closed';
      const actual=summarize(records(rows,w.from,through),diary,w.from,through,recovery);
      return {...w,status,actual};
    });
    const closed=weekly.filter(w=>w.status==='closed'),elapsed=weekly.filter(w=>w.status!=='future').length;
    const withLogs=closed.filter(w=>w.actual.sets>0).length,comp=closed.filter(w=>w.target!==null);
    const reference=comp.length?{weeks:comp.length,guide:comp.reduce((n,w)=>n+w.target,0),recorded:comp.reduce((n,w)=>n+w.actual.sets,0)}:null;
    let ts=trends(rows,weeks,today);
    const goal=block===null?null:p.blocks[block].goal;
    if(goal==='strength')ts=ts.filter(t=>t.metric==='strength');
    if(goal==='hypertrophy')ts=ts.filter(t=>t.metric==='reps');
    if(goal==='endurance')ts=ts.filter(t=>t.metric==='reps'||t.metric==='hold');
    if(goal==='power')ts=[];
    const report={from,to,goal,block,summary,weekly,elapsed,closed:closed.length,withLogs,reference,trends:ts,complete:today>to};
    report.advice=advice(report,currentRecovery);
    return report;
  }
  function diary(){try{return JSON.parse(root.localStorage.getItem(root.BNB_RECOVERY_INTEL.key())||'{}')||{}}catch{return {}}}
  root.BNB_CYCLE_PERFORMANCE={review,kind,diary,crossCycleTrends:(rows,weeks,today)=>trends(rows,weeks,today,true)};
})(globalThis);
