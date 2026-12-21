/* Local calendar dates; a training day counts once, even after two sessions. */
(function(root){
  function iso(d){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
  // Both the calendar and the trend charts use the same daily totals.
  function analyse(history,plan,muscles,now=new Date()){
    const date=new Date(now);date.setHours(12,0,0,0);
    date.setDate(date.getDate()-(date.getDay()+6)%7-21);
    const dates=Array.from({length:28},()=>{const d=iso(date);date.setDate(date.getDate()+1);return d});
    const daily=new Map(),groups=new Map(),weights=new Map(),byLift=new Map();
    const volume=[0,0,0,0],sets=[0,0,0,0];
    const data=trends(history,now,weights);
    const index=new Map(dates.map((d,i)=>[d,i]));
    for(const lift of data.exercises){
      for(const point of lift.points){
        const i=index.get(point.date);
        if(i===undefined)continue;
        const week=Math.floor(i/7);
        if(!daily.has(point.date))daily.set(point.date,new Map());
        daily.get(point.date).set(lift.name,point.sets);
        if(!byLift.has(lift.name))byLift.set(lift.name,new Set(muscles(lift.name)));
        for(const group of byLift.get(lift.name)){
          if(!groups.has(group))groups.set(group,[0,0,0,0]);
          groups.get(group)[week]+=point.sets;
        }
      }
    }
    dates.forEach((d,i)=>{
      const totals=data.days.get(d);
      if(!totals)return;
      const week=Math.floor(i/7);
      volume[week]+=totals.volume;sets[week]+=totals.sets;
    });
    const recent=dates.slice(-7),expected=recent.filter((d,i)=>plan.includes((i+1)%7));
    return {daily,weights:[...weights].sort(([a],[b])=>a.localeCompare(b)),today:iso(now),dates,sets,volume,
      days:recent.filter(d=>daily.has(d)).length,matched:expected.filter(d=>daily.has(d)).length,
      planned:expected.length,groups:[...groups],records:data.records,trends:data};
  }
  // Each date is a local calendar day, including across DST changes.
  function trends(history,now=new Date(),weights){
    const today=iso(now),days=new Map(),lifts=new Map();
    for(const h of history){
      const d=h.dateIso;
      if(!/^\d{4}-\d\d-\d\d$/.test(d)||d>today||iso(new Date(d+'T12:00:00'))!==d)continue;
      if(weights&&h.bw){
        const bw=String(h.bw).trim().match(/^([0-9]+(?:[.][0-9]+)?)\s*(?:kg)?$/i);
        if(bw&&Number.isFinite(+bw[1])&&+bw[1]>0)weights.set(d,+bw[1]);
      }
      for(const ex of h.exercises||[]){
        const name=String(ex.name||'').trim().replace(/\s+/g,' ')||'Other';
        const key=name.toLowerCase();
        for(const set of ex.sets||[]){
          if(!set.done||set.type==='w')continue;
          if(!days.has(d))days.set(d,{sets:0,volume:0});
          const day=days.get(d);
          day.sets++;
          if(!lifts.has(key))lifts.set(key,{name,dates:new Map()});
          const lift=lifts.get(key);
          if(!lift.dates.has(d))lift.dates.set(d,{date:d,kg:0,sets:0,reps:0});
          const point=lift.dates.get(d);
          point.sets++;
          const kg=Number(set.wt),reps=Number(set.reps);
          if(!(kg>0&&reps>0&&Number.isFinite(kg*reps)))continue;
          day.volume+=kg*reps;
          if(kg>point.kg||(kg===point.kg&&reps>point.reps))Object.assign(point,{kg,reps});
        }
      }
    }
    const records=[];
    const exercises=Array.from(lifts.values(),({name,dates})=>{
      const points=[...dates.values()].sort((a,b)=>a.date.localeCompare(b.date));
      let best=null;
      for(const p of points){
        if(!p.kg||p.kg<=(best?.kg||0))continue;
        if(best)records.push({name,...p,gain:p.kg-best.kg});
        best=p;
      }
      return {name,points,best};
    }).sort((a,b)=>a.name.localeCompare(b.name));
    records.sort((a,b)=>b.date.localeCompare(a.date));
    function period(size,offset=0){
      const date=new Date(now);date.setHours(12,0,0,0);
      date.setDate(date.getDate()-offset-size+1);
      const result={from:iso(date),days:0,sets:0,volume:0};
      for(let i=0;i<size;i++){
        result.to=iso(date);
        const day=days.get(result.to);
        if(day){result.days++;result.sets+=day.sets;result.volume+=day.volume}
        date.setDate(date.getDate()+1);
      }
      return result;
    }
    function weeks(matched=true){
      const elapsed=(now.getDay()+6)%7+1;
      return Array.from({length:4},(_,i)=>{
        const startOffset=elapsed-1+(3-i)*7;
        const size=matched||i===3?elapsed:7;
        const offset=startOffset-size+1;
        const priorSize=matched?elapsed:7;
        return {...period(size,offset),prior:period(priorSize,startOffset+8-priorSize)};
      });
    }
    return {period,weeks,exercises,records,days};
  }
  root.BNB_PERFORMANCE={analyse,trends};
})(globalThis);
