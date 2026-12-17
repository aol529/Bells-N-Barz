/* Local calendar dates; a training day counts once, even after two sessions. */
(function(root){
  function iso(d){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
  function analyse(history,plan,muscles,now=new Date()){
    const date=new Date(now); date.setHours(12,0,0,0);
    date.setDate(date.getDate()-(date.getDay()+6)%7-21);
    const dates=Array.from({length:28},()=>{const d=iso(date);date.setDate(date.getDate()+1);return d});
    const days=new Set(),groups=new Map(),best=new Map(),records=[],volume=[0,0,0,0],sets=[0,0,0,0];
    const today=iso(now), daily=new Map(), weights=new Map();
    for(const h of [...history].filter(h=>h.dateIso && h.dateIso<=today).sort((a,b)=>a.dateIso.localeCompare(b.dateIso))){
      const bw=String(h.bw||'').trim().match(/^([0-9]+(?:[.][0-9]+)?)\s*(?:kg)?$/i);
      if(bw && Number.isFinite(+bw[1]) && +bw[1]>0)weights.set(h.dateIso,+bw[1]);
      const idx=dates.indexOf(h.dateIso),week=Math.floor(idx/7);
      for(const ex of h.exercises||[]){
        const name=(ex.name||'').trim()||'Other';
        for(const set of ex.sets||[]){
          if(!set.done || set.type==='w')continue;
          const kg=Number(set.wt), reps=Number(set.reps);
          if(kg>0 && isFinite(kg) && kg>(best.get(name)||0)){
            if(best.has(name)) records.push({date:h.dateIso,name,kg});
            best.set(name,kg);
          }
          if(idx<0)continue;
          if(!daily.has(h.dateIso))daily.set(h.dateIso,new Map());
          const log=daily.get(h.dateIso);
          log.set(name,(log.get(name)||0)+1);
          sets[week]++;
          if(kg>0 && reps>0 && isFinite(kg*reps))volume[week]+=kg*reps;
          if(week===3)days.add(h.dateIso);
          for(const group of new Set(muscles(name))){
            if(!groups.has(group))groups.set(group,[0,0,0,0]);
            groups.get(group)[week]++;
          }
        }
      }
    }
    const expected=dates.slice(-7).filter((d,i)=>plan.includes((i+1)%7));
    return {daily,weights:[...weights],today,dates,sets,volume,days:days.size,matched:expected.filter(d=>days.has(d)).length,planned:expected.length,groups:[...groups],records:records.reverse()};
  }
  root.BNB_PERFORMANCE={analyse};
})(globalThis);
