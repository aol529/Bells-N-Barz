/* Portable training-profile schema. No account credentials, server mutations or arbitrary preference imports. */
(function(root){
  const SCHEMA='bnb-training-profile',MAX=4000000,DAYS=['mon','tue','wed','thu','fri','sat','sun'];
  const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const j=x=>JSON.stringify(x);
  const canon=x=>Array.isArray(x)?x.map(canon):obj(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])):x;
  const equal=(a,b)=>j(canon(a))===j(canon(b));
  const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
  const scalar=x=>x==null?'':typeof x==='string'||typeof x==='number'||typeof x==='boolean'?String(x):null;
  function str(x,max=240){if(typeof x!=='string'||x.length>max)throw Error('Invalid or oversized text');return x}
  function flag(x){if(typeof x!=='boolean')throw Error('Invalid boolean');return x}
  function list(x,max){if(!Array.isArray(x)||x.length>max)throw Error('Invalid list');return x}
  function tree(x,depth=0){
    if(depth>7)throw Error('Invalid nested data');
    if(x===null||typeof x==='boolean'||typeof x==='number'&&Number.isFinite(x))return x;
    if(typeof x==='string')return str(x,4000);
    if(Array.isArray(x))return list(x,500).map(v=>tree(v,depth+1));
    if(!obj(x)||Object.keys(x).length>200)throw Error('Invalid object');
    const out={};
    for(const [k,v] of Object.entries(x)){if(!/^[\w .:×–-]{1,100}$/.test(k)||['__proto__','constructor','prototype'].includes(k))throw Error('Invalid key');out[k]=tree(v,depth+1)}
    return out;
  }
  function set(s,capture=false){
    if(!obj(s))throw Error('Invalid set');
    const value=k=>str(capture?scalar(s[k]):s[k],100);
    const done=capture?s.done===true:flag(s.done);
    return {done,wt:value('wt'),reps:value('reps'),type:value('type'),rir:value('rir')};
  }
  function exercise(e,capture=false){
    if(!obj(e))throw Error('Invalid exercise');
    const value=k=>str(capture?scalar(e[k]):e[k]??'',240);
    return {name:value('name'),presc:value('presc'),meta:value('meta'),group:value('group'),sets:list(e.sets,300).map(s=>set(s,capture))};
  }
  function prep(p){
    if(p==null)return null;if(!obj(p))throw Error('Invalid phase record');
    const r=tree(p);
    for(const [k,v] of Object.entries(r)){
      if(k==='order'||k==='skipped'){list(v,20).forEach(x=>str(x,40));continue}
      if(k==='hold'){if(!obj(v)||typeof v.secs!=='number'||!Number.isFinite(v.secs)||v.secs<0)throw Error('Invalid hold');continue}
      if(!obj(v)||!Array.isArray(v.items)||v.items.some(x=>!obj(x)||typeof x.name!=='string'))throw Error('Invalid phase items');
    }
    return r;
  }
  function historyRow(h,capture=false){
    if(!obj(h)||!date(h.dateIso)||!DAYS.includes(h.day)||!['program','freeform','coach'].includes(h.mode))throw Error('Invalid workout date, day or mode');
    const value=(k,max)=>str(capture?scalar(h[k]):h[k]??'',max);
    const id=value('id',100);if(!id||!/^[A-Za-z0-9_.:-]+$/.test(id))throw Error('Invalid workout ID');
    return {id,dateIso:h.dateIso,day:h.day,mode:h.mode,bw:value('bw',100),notes:value('notes',16000),displayDate:value('displayDate',100),
      startTime:value('startTime',50),finishedAt:value('finishedAt',100),independent:capture?h.independent===true:flag(h.independent??false),
      finished:capture?h.finished===true||!!h.finishedAt:flag(h.finished??!!h.finishedAt),calendarPlan:value('calendarPlan',100),exercises:list(h.exercises,300).map(e=>exercise(e,capture)),prep:prep(h.prep)};
  }
  function program(p,capture=false){
    if(p===null)return null;if(!obj(p)||!obj(p.data)||!obj(p.titles))throw Error('Invalid programme');
    const data={},titles={};
    for(const d of DAYS){
      titles[d]=str(capture?scalar(p.titles[d]):p.titles[d]??'',240);
      data[d]=list(p.data[d],80).map(b=>{
        if(!obj(b))throw Error('Invalid block');
        const name=str(capture?scalar(b.name):b.name,240);
        const exercises=list(b.exercises,100).map(e=>{
          if(!obj(e))throw Error('Invalid programme exercise');
          const out={};for(const k of ['name','sets','reps','rest','tempo','equipment','alternates','load'])out[k]=str(capture?scalar(e[k]):e[k]??'',240);
          const count=parseInt(out.sets,10);
          if(!out.name.trim()||Number.isFinite(count)&&(count<1||count>30))throw Error('Invalid exercise prescription');
          return out;
        });
        return {name,exercises};
      });
    }
    return {name:str(p.name,240),custom:flag(p.custom),data,titles};
  }
  function recovery(raw,capture=false){
    if(!obj(raw)||Object.keys(raw).length>10000)throw Error('Invalid recovery diary');
    const out={};
    for(const [d,r] of Object.entries(raw)){
      if(d==='reviewOn'){if(!date(r))throw Error('Invalid review date');out[d]=r;continue}
      if(!date(d)||!obj(r))throw Error('Invalid check-in date');
      const ck=capture?r.check??(root.BNB_RECOVERY_INTEL.valid(r)?r:null):r.check;
      const row={done:list(r.done??[],400).map(v=>str(v,240))};
      if(ck!=null){
        if(!root.BNB_RECOVERY_INTEL.valid(ck))throw Error('Invalid recovery check-in');
        row.check=Object.fromEntries(['sleep','ready','soreness','fatigue','stress'].map(k=>[k,Number(ck[k])]));
      }
      out[d]=row;
    }
    return out;
  }
  // Only known live-log fields. Exclude running clocks, sync state, credentials, profile preferences and unknown keys.
  const dayKey=/^(mon|tue|wed|thu|fri|sat|sun):/;
  const placed=/^(mon|tue|wed|thu|fri|sat|sun):\d{1,2}:\d{1,3}:\d{1,2}:(wt|reps|done|type|rir)$/;
  const swap=/^(mon|tue|wed|thu|fri|sat|sun):\d{1,2}:\d{1,3}:swap$/;
  function draft(raw,capture=false){
    if(!obj(raw)||Object.keys(raw).length>60000)throw Error('Invalid live workout');
    const out={};
    for(const [k,v] of Object.entries(raw)){
      if(!dayKey.test(k))continue;
      const suffix=k.slice(4);
      if(placed.test(k)){out[k]=k.endsWith(':done')?flag(v):str(capture?scalar(v):v,100);continue}
      if(swap.test(k)||['notes','meta:date','meta:bw'].includes(suffix)){out[k]=str(capture?scalar(v):v,suffix==='notes'?16000:240);continue}
      if(suffix==='mode'){if(!['program','freeform'].includes(v))throw Error('Invalid live mode');out[k]=v;continue}
      if(suffix==='freeform'){
        const a=list(JSON.parse(str(v,700000)),300).map(e=>{
          const r=exercise(e,true),x={...r};
          for(const f of ['seed','base','baseAlts','label','rest'])x[f]=str(scalar(e[f]),240);
          if(e.builder===true)x.builder=true;
          return x;
        });out[k]=j(a);continue;
      }
      if(suffix==='prep'){
        const q=tree(JSON.parse(str(v,700000)));
        if(!obj(q)||!date(q.date)||!obj(q.stages))throw Error('Invalid live preparation');
        for(const st of Object.values(q.stages)){if(!obj(st)||!Array.isArray(st.items)||st.items.some(i=>!obj(i)||typeof i.name!=='string'))throw Error('Invalid prep stage')}
        out[k]=j(q);
        continue;
      }
      if(!capture)throw Error('Unsupported live-log key');
    }
    return out;
  }
  function normalize(raw,today=root.BNB_PERIODIZATION.localDate(),capture=false){
    try{
      if(!obj(raw)||raw.schema!==SCHEMA||raw.version!==1||!['web','android'].includes(raw.source)||!date(raw.createdOn)||raw.createdOn>today)throw Error('Invalid backup header');
      const owner=str(raw.owner,100);if(!/^[A-Za-z0-9_.:-]{1,100}$/.test(owner))throw Error('Invalid profile');
      const history=list(raw.history,2000).map(h=>historyRow(h,capture)),ids=new Set();
      for(const h of history){if(ids.has(h.id))throw Error('Duplicate workout IDs in backup');ids.add(h.id)}
      const cycle=raw.cycle===null?null:root.BNB_PERIODIZATION.normalize(raw.cycle);
      if(raw.cycle!==null&&!cycle)throw Error('Invalid active cycle');
      const archive=root.BNB_MULTI_CYCLE.normalize(raw.archive,today);if(!archive)throw Error('Invalid archive');
      const data={schema:SCHEMA,version:1,source:raw.source,owner,createdOn:raw.createdOn,program:program(raw.program,capture),history,
        recovery:recovery(raw.recovery,capture),cycle,archive,draft:draft(raw.draft,capture)};
      if(j(data).length>MAX)throw Error('Profile backup exceeds 4 million characters');
      return {data};
    }catch(e){return {error:e.message||'Invalid profile backup'} }
  }
  function parse(text,today){try{if(typeof text!=='string'||text.length>MAX)return {error:'Backup exceeds size limit'};return normalize(JSON.parse(text),today)}catch{return {error:'Invalid JSON backup'}}}
  function mergeHistory(have,incoming){
    const rows=[...have];let added=0,duplicates=0,conflicts=0;
    const same=(a,b)=>{const {id:_,...aa}=a,{id:__,...bb}=b;return equal(aa,bb)};
    for(const h of incoming){
      const id=rows.find(x=>x.id===h.id);
      if(id){if(same(id,h))duplicates++;else conflicts++;continue}
      const slot=rows.filter(x=>x.dateIso===h.dateIso&&x.day===h.day&&(x.mode==='coach')===(h.mode==='coach'));
      if(slot.some(x=>same(x,h))){duplicates++;continue}
      if(!h.independent&&slot.some(x=>!x.independent)){conflicts++;continue}
      if(rows.length>=2000){conflicts++;continue}
      rows.push(h);added++;
    }
    return {rows,added,duplicates,conflicts};
  }
  function merge(current,incoming,today=root.BNB_PERIODIZATION.localDate()){
    const a=normalize(current,today).data,b=normalize(incoming,today).data;if(!a||!b)return {error:'Invalid current or incoming backup'};
    if(a.owner!==b.owner)return {error:'Backup belongs to a different profile. Switch to that profile first.'};
    const guest=a.owner==='guest',next={...a},summary={historyAdded:0,historyDuplicates:0,historyConflicts:0,recoveryAdded:0,recoveryConflicts:0,archiveAdded:0,archiveConflict:false,cycle:'kept',program:'kept',draftDays:0,draftSkipped:false,member:!guest};
    if(guest){
      const h=mergeHistory(a.history,b.history);next.history=h.rows;summary.historyAdded=h.added;summary.historyDuplicates=h.duplicates;summary.historyConflicts=h.conflicts;
      if(b.program&&(!a.program||!a.program.custom&&!Object.keys(a.draft).length)){
        if(!equal(a.program,b.program)){next.program=b.program;summary.program='restored'}
      }else if(b.program&&!equal(a.program?.data,b.program.data))summary.program='conflict';
      const compatible=a.source===b.source&&b.createdOn===today&&equal(next.program?.data,b.program?.data);
      if(compatible){
        next.draft={...a.draft};for(const d of DAYS){const prefix=d+':',keys=Object.keys(b.draft).filter(k=>k.startsWith(prefix));if(!keys.length)continue;
          if(Object.keys(a.draft).some(k=>k.startsWith(prefix))){summary.draftSkipped=true;continue}
          for(const k of keys)next.draft[k]=b.draft[k];summary.draftDays++;
        }
      }else if(Object.keys(b.draft).length)summary.draftSkipped=true;
    }
    next.recovery={...a.recovery};
    for(const [d,row] of Object.entries(b.recovery)){
      if(!(d in next.recovery)){next.recovery[d]=row;summary.recoveryAdded++}
      else if(!equal(next.recovery[d],row))summary.recoveryConflicts++;
    }
    if(b.cycle&&!a.cycle){next.cycle=b.cycle;summary.cycle='restored'}else if(b.cycle&&!equal(a.cycle,b.cycle))summary.cycle='conflict';
    const archive=root.BNB_MULTI_CYCLE.merge(a.archive,b.archive,today);
    if(archive.error)summary.archiveConflict=true;else{next.archive=archive.data;summary.archiveAdded=archive.added}
    const checked=normalize(next,today);if(!checked.data)return checked;
    return {data:checked.data,summary};
  }
  function summaryText(s){return [
    s.member?'Member: programme, server history and live drafts are read-only in this tool.':'Workouts: '+s.historyAdded+' new, '+s.historyDuplicates+' duplicates, '+s.historyConflicts+' conflicting/over-limit kept unchanged.',
    'Programme: '+s.program+' · Active cycle: '+s.cycle,
    'Recovery: '+s.recoveryAdded+' new entries, '+s.recoveryConflicts+' conflicts kept.',
    'Cycle archives: '+s.archiveAdded+' new'+(s.archiveConflict?' · overlapping archive not merged':''),
    'Live workout: '+s.draftDays+' missing days restored'+(s.draftSkipped?' · existing, older, different-platform or incompatible drafts not restored':'')
  ].join('\n')}
  // Conditional batch update with best-effort rollback. Caller supplies only its explicit, allowlisted keys.
  function writeBatch(storage,changes,current){
    if(!current())return {error:'Account changed'};
    try{if(changes.some(c=>storage.getItem(c.key)!==c.before))return {error:'Data changed. Preview again.'}}
    catch{return {error:'Storage unavailable'}}
    const done=[];
    try{for(const c of changes){if(!current()||storage.getItem(c.key)!==c.before)throw Error('Data changed');storage.setItem(c.key,c.after);done.push(c)}return {ok:true}}
    catch{
      let rollback=true;for(const c of done.reverse())try{if(storage.getItem(c.key)!==c.after){rollback=false;continue}if(c.before===null)storage.removeItem(c.key);else storage.setItem(c.key,c.before)}catch{rollback=false}
      return {error:rollback?'Save failed; staged changes rolled back. Keep the backup.':'Save failed and rollback was incomplete. Keep the backup; reopen and inspect storage.'}
    }
  }
  root.BNB_TRAINING_PORTABILITY={SCHEMA,MAX,equal,normalize,parse,merge,mergeHistory,summaryText,writeBatch};
})(globalThis);
