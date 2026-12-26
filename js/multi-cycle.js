/* Local, immutable completed-cycle snapshots. Shared JSON schema with Android. */
(function(root){
  const P=root.BNB_PERIODIZATION,C=root.BNB_CYCLE_PERFORMANCE;
  const SCHEMA='bnb-cycle-archive',MAX=1500000,LIMIT=40;
  const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
  const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const arr=x=>Array.isArray(x)?x:[];
  const text=(x,max)=>typeof x==='string'&&x.length<=max;
  const scalar=x=>x==null?'':typeof x==='string'||typeof x==='number'||typeof x==='boolean'?String(x):'invalid';
  const range=p=>({from:p.start,to:P.schedule(p).at(-1).to});
  const empty=()=>({schema:SCHEMA,version:1,cycles:[]});
  const key=()=>P.key().replace('bnb.periodization.v1.','bnb.cycle-archive.v1.');
  function normalEntry(raw,today){
    const p=P.normalize(raw?.plan);if(!p||!date(raw.capturedOn)||raw.capturedOn>today)return null;
    const {from,to}=range(p);
    if(raw.capturedOn<=to||!Array.isArray(raw.rows)||!Array.isArray(raw.checks)||raw.rows.length>5000||raw.checks.length>196)return null;
    const rows=[];
    for(const r of raw.rows){
      if(!obj(r)||!date(r.dateIso)||r.dateIso<from||r.dateIso>to||!Array.isArray(r.exercises)||r.exercises.length>300)return null;
      const exercises=[];
      for(const e of r.exercises){
        if(!obj(e)||!text(e.name,240)||!text(e.presc,240)||!Array.isArray(e.sets)||e.sets.length>300)return null;
        const sets=[];
        for(const s of e.sets){
          if(s===null){sets.push(null);continue}
          if(!obj(s)||typeof s.done!=='boolean'||!['type','wt','reps','rir'].every(k=>text(s[k],100)))return null;
          sets.push({done:s.done,type:s.type,wt:s.wt,reps:s.reps,rir:s.rir});
        }
        exercises.push({name:e.name,presc:e.presc,sets});
      }
      rows.push({dateIso:r.dateIso,exercises});
    }
    const checks=[],seen=new Set();
    for(const c of raw.checks){
      if(!obj(c)||!date(c.date)||c.date<from||c.date>to||typeof c.flagged!=='boolean'||seen.has(c.date))return null;
      seen.add(c.date);checks.push({date:c.date,flagged:c.flagged});
    }
    p.approved.sort((a,b)=>a-b);
    return {plan:p,capturedOn:raw.capturedOn,rows,checks:checks.sort((a,b)=>a.date.localeCompare(b.date))};
  }
  function normalize(raw,today=P.localDate()){
    if(!obj(raw)||raw.schema!==SCHEMA||raw.version!==1||!date(today)||!Array.isArray(raw.cycles)||raw.cycles.length>LIMIT)return null;
    const cycles=raw.cycles.map(e=>normalEntry(e,today));
    if(cycles.some(e=>!e))return null;
    cycles.sort((a,b)=>a.plan.start.localeCompare(b.plan.start));
    if(cycles.some((e,i)=>i>0&&e.plan.start<=range(cycles[i-1].plan).to))return null;
    const out={schema:SCHEMA,version:1,cycles};
    return JSON.stringify(out).length<=MAX?out:null;
  }
  function parse(str,today=P.localDate()){try{return typeof str==='string'&&str.length<=MAX?normalize(JSON.parse(str),today):null}catch{return null}}
  function capture(plan,history,diary,today=P.localDate()){
    const p=P.normalize(plan);if(!p||!date(today)||today<=range(p).to)return null;
    const {from,to}=range(p);
    const rows=arr(history).filter(r=>date(r?.dateIso)&&r.dateIso>=from&&r.dateIso<=to).map(r=>({
      dateIso:r.dateIso,exercises:arr(r.exercises).filter(obj).map(e=>({
        name:scalar(e.name),presc:scalar(e.presc),sets:arr(e.sets).map(s=>obj(s)?{done:s.done===true,type:scalar(s.type),wt:scalar(s.wt),reps:scalar(s.reps),rir:scalar(s.rir)}:null)
      }))
    }));
    const R=root.BNB_RECOVERY_INTEL,checks=Object.entries(diary||{}).filter(([d,v])=>date(d)&&d>=from&&d<=to&&R?.valid(v)).map(([d,v])=>({date:d,flagged:R.signals(v).length>0}));
    return normalize({schema:SCHEMA,version:1,cycles:[{plan:p,capturedOn:today,rows,checks}]},today)?.cycles[0]||null;
  }
  // Merge by immutable date range. Exact duplicates are skipped; conflicting or overlapping snapshots are rejected atomically.
  function merge(old,incoming,today=P.localDate()){
    const a=normalize(old,today),b=normalize(incoming,today);if(!a||!b)return {error:'Archive or backup is invalid.'};
    const cycles=[...a.cycles];let added=0,duplicates=0;
    for(const e of b.cycles){
      const r=range(e.plan),existing=cycles.find(v=>v.plan.start<=r.to&&range(v.plan).to>=r.from);
      if(existing){
        if(JSON.stringify(existing)===JSON.stringify(e)){duplicates++;continue}
        return {error:'An existing snapshot overlaps these dates. Remove the conflicting archive explicitly before importing.'};
      }
      cycles.push(e);added++;
    }
    const data=normalize({schema:SCHEMA,version:1,cycles},today);
    return data?{data,added,duplicates}:{error:'Archive limit reached (40 cycles or 1.5 million characters). Export first and remove an old snapshot.'};
  }
  function load(){try{const raw=root.localStorage.getItem(key());return raw===null?{raw:null,data:empty()}: {raw,data:parse(raw)}}catch{return {raw:null,data:null}}}
  function save(data,expected,raw){
    if(key()!==expected||!normalize(data))return false;
    try{if(root.localStorage.getItem(expected)!==raw)return false;root.localStorage.setItem(expected,JSON.stringify(data));return true}catch{return false}
  }
  function report(entry,year=null){
    const rows=year===null?entry.rows:entry.rows.filter(r=>r.dateIso.startsWith(year+'-'));
    const r=C.review(entry.plan,rows,{},entry.capturedOn);
    const checks=year===null?entry.checks:entry.checks.filter(c=>c.date.startsWith(year+'-'));
    r.summary.checks=checks.length;r.summary.flags=checks.filter(c=>c.flagged).length;
    return r;
  }
  function years(data){return [...new Set(data.cycles.flatMap(e=>{const r=range(e.plan);return Array.from({length:+r.to.slice(0,4)-+r.from.slice(0,4)+1},(_,i)=>+r.from.slice(0,4)+i)}))].sort((a,b)=>b-a)}
  function annual(data,year){
    const cycles=data.cycles.filter(e=>{const r=range(e.plan);return r.from<=year+'-12-31'&&r.to>=year+'-01-01'});
    const result={cycles:cycles.length,sets:0,days:0,kgReps:0,weightedSets:0,holdSeconds:0,checks:0,flags:0};
    for(const e of cycles){const m=report(e,year).summary;for(const k of Object.keys(result))if(k!=='cycles')result[k]+=m[k]}
    result.kgReps=Math.round(result.kgReps*100)/100;return result;
  }
  function trends(data,today=P.localDate()){
    const weeks=[],rows=[];let offset=0;
    data.cycles.forEach((e,i)=>{weeks.push(...P.schedule(e.plan).map(w=>({...w,block:w.block+offset,cycle:i})));offset+=e.plan.blocks.length;rows.push(...e.rows)});
    return C.crossCycleTrends(rows,weeks,today);
  }
  function guidance(entry){
    const r=report(entry);
    if(!r.summary.sets)return 'No completed working-set records in the latest archive. Review missing logs before using it for planning.';
    if(r.summary.flags>=3)return 'Review the flagged recovery check-ins and current recovery before selecting the next block.';
    if(r.trends.some(t=>t.metric!=='hold'&&(t.flat||t.delta<0)))return 'Review unchanged or lower matched benchmarks, technique and workload before selecting the next block.';
    if(r.trends.some(t=>t.metric!=='hold'&&t.delta>0))return 'Some comparable recorded benchmarks improved. Review your goal and current recovery before reusing the structure.';
    return 'Review the previous structure and available evidence. No automatic increase or change is recommended.';
  }
  root.BNB_MULTI_CYCLE={SCHEMA,MAX,empty,key,range,normalize,parse,capture,merge,load,save,report,years,annual,trends,guidance};
})(globalThis);
