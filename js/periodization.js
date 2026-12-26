/* Date-driven advisory macrocycle planner. No programme or history writes. */
(function(root){
  const goals={strength:'Strength',hypertrophy:'Hypertrophy',power:'Power',endurance:'Endurance'};
  const cues={strength:'Prioritise controlled strength practice; use only the existing exercise-specific progression rules.',hypertrophy:'Prioritise controlled repetitions and consistent working sets, without chasing fatigue.',power:'Prioritise movement quality and speed; review explosive prescriptions manually.',endurance:'Prioritise repeatable, comfortable effort and review duration targets separately.'};
  const phases={foundation:{name:'Foundation',factor:85,cue:'Re-establish technique and comfortable repeatable effort.'},accumulation:{name:'Accumulation',factor:100,cue:'Build consistency within your established workload; do not add sets merely to hit a number.'},intensification:{name:'Intensification',factor:85,cue:'Prioritise the block goal and quality over extra volume. Load increases still require the existing progression rules.'},deload:{name:'Deload',factor:60,cue:'Review a lighter week. Do not chase records or increase targets; keep recovery activities comfortable.'}};
  const own=(obj,k)=>Object.prototype.hasOwnProperty.call(obj,k);
  const localDate=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  const dayNumber=s=>{
    if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;
    const n=Date.parse(s+'T00:00:00Z');
    return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===s?n/86400000:null;
  };
  const iso=n=>new Date(n*86400000).toISOString().slice(0,10);
  function normalize(raw){
    if(!raw||raw.version!==1||dayNumber(raw.start)===null||raw.start<'2000-01-01'||raw.start>'2100-12-31'||!Array.isArray(raw.blocks)||raw.blocks.length<1||raw.blocks.length>4)return null;
    const blocks=[];
    for(const b of raw.blocks){if(!b||!own(goals,b.goal)||!Number.isInteger(b.weeks)||b.weeks<2||b.weeks>6)return null;blocks.push({goal:b.goal,weeks:b.weeks})}
    if(raw.reference!==null&&(!Number.isInteger(raw.reference)||raw.reference<1||raw.reference>500))return null;
    if(!Array.isArray(raw.approved)||!raw.approved.includes(0)||raw.approved.some(i=>!Number.isInteger(i)||i<0||i>=blocks.length))return null;
    return {version:1,start:raw.start,blocks,reference:raw.reference,approved:[...new Set(raw.approved)]};
  }
  function create(start,blocks,reference=null){return normalize({version:1,start,blocks,reference,approved:[0]})}
  function schedule(plan){
    const p=normalize(plan); if(!p)return [];
    const start=dayNumber(p.start),out=[];
    p.blocks.forEach((b,block)=>{for(let w=0;w<=b.weeks;w++){
      const phase=w===b.weeks?'deload':w===0?'foundation':w===b.weeks-1?'intensification':'accumulation';
      const from=start+out.length*7,def=phases[phase];
      out.push({week:out.length+1,block,blockWeek:w+1,goal:b.goal,phase,from:iso(from),to:iso(from+6),factor:def.factor,target:p.reference===null?null:Math.max(1,Math.floor(p.reference*def.factor/100))});
    }});
    return out;
  }
  function totals(history,week,today){
    const end=week.to<today?week.to:today,dates=new Set();let sets=0;
    if(end<week.from)return {sets,days:0};
    for(const row of Array.isArray(history)?history:[]){
      if(dayNumber(row?.dateIso)===null||row.dateIso<week.from||row.dateIso>end)continue;
      let n=0;
      for(const e of Array.isArray(row.exercises)?row.exercises:[])for(const s of Array.isArray(e?.sets)?e.sets:[])if(s?.done===true&&s.type!=='w')n++;
      if(n){dates.add(row.dateIso);sets+=n}
    }
    return {sets,days:dates.size};
  }
  function state(plan,today=localDate()){
    if(plan===null)return {kind:'none',title:'No training cycle',blocked:false};
    const p=normalize(plan),weeks=schedule(plan);
    if(!p||dayNumber(today)===null)return {kind:'invalid',title:'Review stored training cycle',blocked:true};
    if(today<p.start)return {kind:'upcoming',title:'Cycle starts '+p.start,blocked:false,weeks};
    if(today>weeks.at(-1).to)return {kind:'complete',title:'Cycle ended · review before progressing',blocked:true,weeks};
    const week=weeks.find(w=>today>=w.from&&today<=w.to);
    const kind=week.phase==='deload'?'deload':!p.approved.includes(week.block)?'transition':'active';
    return {kind,title:'Week '+week.week+' / '+weeks.length+' · '+goals[week.goal]+' · '+phases[week.phase].name,blocked:kind!=='active',week,weeks};
  }
  function approve(plan,today,recovery){
    const p=normalize(plan),s=state(plan,today);
    if(!p||s.kind!=='transition'||recovery?.kind!=='ready')return null;
    return {...p,approved:[...new Set([...p.approved,s.week.block])]};
  }
  function gate(decision,s){
    if(!s.blocked||!['load','reps','duration'].includes(decision.kind))return decision;
    const text={deload:'Deload week: go lighter, no increases.',transition:'New training block: approve it in Training cycles before adding more.',complete:'Your training cycle has ended. Review it before adding more.',invalid:'Your saved training cycle can’t be read. Fix or clear it.'};
    return {kind:'maintain',why:text[s.kind]||'Review the training cycle before progressing.',...decision.keep};
  }
  const key=()=> 'bnb.periodization.v1.'+(root.BNB_USERS?.getSelf()?.id||'guest');
  function read(){try{const raw=root.localStorage.getItem(key());return raw===null?null:normalize(JSON.parse(raw))||{invalid:true}}catch{return {invalid:true}}}
  function current(){return state(read())}
  function write(plan,expected){if(key()!==expected)return false;try{if(plan===null)root.localStorage.removeItem(expected);else{const p=normalize(plan);if(!p)return false;root.localStorage.setItem(expected,JSON.stringify(p))}return true}catch{return false}}
  root.BNB_PERIODIZATION={goals,cues,phases,localDate,normalize,create,schedule,totals,state,approve,gate,key,read,current,write};
})(globalThis);
