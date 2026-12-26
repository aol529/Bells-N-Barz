/* Advisory recovery rules. Uses local calendar dates, never rewrites a programme. */
(function(root){
  const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  const offset=(today,n)=>{const d=new Date(today);d.setDate(d.getDate()-n);return iso(d)};
  const numeric=v=>(typeof v==='number'||(typeof v==='string'&&v.trim()!==''))?Number(v):NaN;
  const fields=['ready','soreness','fatigue','stress'];
  function valid(r){return !!r&&Number.isFinite(numeric(r.sleep))&&numeric(r.sleep)>=0&&numeric(r.sleep)<=24&&fields.every(k=>Number.isInteger(numeric(r[k]))&&numeric(r[k])>=1&&numeric(r[k])<=5)}
  function signals(r){
    if(!valid(r))return [];
    const a=[];
    if(+r.ready<=3)a.push('Readiness '+r.ready+'/5');
    if(+r.sleep<6)a.push('Sleep below 6 h');
    for(const k of ['fatigue','soreness','stress'])if(+r[k]>=4)a.push(k[0].toUpperCase()+k.slice(1)+' '+r[k]+'/5');
    return a;
  }
  function workload(history,today){
    const recent=new Set(Array.from({length:7},(_,i)=>offset(today,i+1)));
    const previous=new Set(Array.from({length:7},(_,i)=>offset(today,i+8)));
    const now=new Map(),old=new Map();
    for(const row of Array.isArray(history)?history:[]){
      const map=recent.has(row?.dateIso)?now:previous.has(row?.dateIso)?old:null;
      if(!map)continue;
      let n=0;
      for(const ex of Array.isArray(row.exercises)?row.exercises:[])for(const s of Array.isArray(ex?.sets)?ex.sets:[])if(s?.done===true&&s.type!=='w')n++;
      if(n)map.set(row.dateIso,(map.get(row.dateIso)||0)+n);
    }
    const sum=m=>[...m.values()].reduce((a,b)=>a+b,0),a=sum(now),b=sum(old);
    const comparable=now.size>=2&&old.size>=2&&b>=5;
    return {recent:a,previous:b,recentDays:now.size,previousDays:old.size,comparable,increased:comparable&&a-b>=5&&a>=1.25*b};
  }
  function review(diary,history,today=new Date()){
    const dates=Array.from({length:7},(_,i)=>offset(today,i));
    const checks=dates.map(d=>diary?.[d]).filter(valid),flagged=checks.filter(r=>signals(r).length>0).length;
    const row=diary?.[dates[0]],reasons=signals(row),load=workload(history,today);
    const deload=flagged>=3;
    let kind='unknown',title='Check in before progressing',why='No complete check-in for today. Review recovery before increasing load, reps or duration.';
    if(valid(row)){
      if(+row.ready<=2||+row.fatigue===5||+row.soreness===5){
        kind='rest';title='Rest or recovery review';why='Consider postponing demanding training. Choose comfortable recovery activities if appropriate.';
      }else if(reasons.length){
        kind='lighter';title='Lighter session review';why='Consider fewer working sets or easier effort today. Do not increase your targets based on history alone.';
      }else if(deload){
        kind='review';title='Review the next training block';why='Several recent check-ins raised caution. Review the need for a lighter session or deload before progressing.';
      }else{
        kind='ready';title='Progression eligible';why='Today’s check-in has no caution flags. Use the exercise history and your judgement; this is not a readiness guarantee.';
      }
    }
    if(load.increased&&reasons.length)why+=' Logged working sets also increased; review the recent workload.';
    const reviewOn=typeof diary?.reviewOn==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(diary.reviewOn)?diary.reviewOn:null;
    return {kind,title,why,reasons,checks:checks.length,flagged,deload,load,reviewOn,reviewDue:!!reviewOn&&reviewOn<=dates[0]};
  }
  function gate(decision,recovery){
    if(!['load','reps','duration'].includes(decision.kind)||recovery.kind==='ready'||recovery.kind==='unknown')return decision; // no check-in is not a warning
    return {kind:'maintain',why:'Your check-in says take it easier. Repeat last time.',...decision.keep};
  }
  const key=()=> 'bnb.recovery.v1.'+(root.BNB_USERS?.getSelf()?.id||'guest');
  function current(history,today=new Date()){
    let diary={};try{diary=JSON.parse(root.localStorage.getItem(key())||'{}')}catch{}
    return review(diary,history,today);
  }
  root.BNB_RECOVERY_INTEL={review,gate,current,valid,signals,workload,key};
})(globalThis);
