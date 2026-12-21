(() => {
  const gym=document.getElementById('site-gym');
  const main=gym?.querySelector('.gym-layout > main.wrap');
  if(!main || typeof switchTab!=='function')return;
  const days=['mon','tue','wed','thu','fri','sat','sun'];
  const today=days[(new Date().getDay()+6)%7];
  const prefs=window.bnbManualPrefs;
  const preferred=()=>days.includes(prefs.get().day)?prefs.get().day:today;
  let day=preferred(), topic='overview';
  const panel=id=>document.getElementById('tab-'+id);
  const guide=document.createElement('nav');
  guide.id='manual-guide';
  guide.setAttribute('aria-label','Training manual');
  main.prepend(guide);
  function group(parent,label,items,choose){
    const row=document.createElement('div');
    row.className='manual-row';
    row.setAttribute('role','group');
    row.setAttribute('aria-label',label);
    for(const [key,name] of items){
      const b=document.createElement('button');
      b.type='button';
      b.textContent=name;
      b.value=key;
      b.onclick=()=>choose(key);
      row.append(b);
    }
    parent.append(row);
    return row;
  }
  function mark(row,value){
    for(const b of row.children)b.setAttribute('aria-pressed',String(b.value===value));
  }
  function go(id){
    hideBackPill();
    switchTab(id);
  }
  const primary=group(guide,'Manual sections',[
    ['overview','Overview'],['daily','Daily plan'],['glance','Exercises'],['appendix','Reference']
  ],id=>go(id==='daily'?day:id));
  const week=group(guide,'Training day',days.map(d=>[d,d[0].toUpperCase()+d.slice(1)]),id=>{prefs.save({day:id});go(id)});
  week.children[days.indexOf(today)].setAttribute('aria-current','date');
  const topics=document.createElement('select');
  topics.setAttribute('aria-label','Manual topic');
  guide.append(topics);
  const sections=[...panel('overview').querySelectorAll(':scope > .section-block')];
  const names=new Map([['overview','Training sequence'],['week','Weekly schedule'],['terms','Glossary'],
    ['rest','Rest periods'],['standards','Performance standards'],['horse','Horse stance'],['prep','Movement prep drills']]);
  sections.forEach((el,i)=>el.dataset.manualTopic=[...names.keys()][i]);
  /* Reference: the long Core training system page shows one part at a time, each with its own
     entry in the topic picker. The two audits (normally opened from the footer) share one entry. */
  const coreParts=[...(panel('appendix')?.querySelectorAll?.(':scope > .section-block')||[])];
  const coreNames=[];
  coreParts.forEach((el,i)=>{
    const audit=/^appendix-audit/.test(el.id);
    const key=audit?'appendix-audit':i?'appendix-'+i:'appendix';
    el.dataset.corePart=key;
    if(!coreNames.some(([k])=>k===key))coreNames.push([key,'Core · '+(audit?'Programme audits':
      (el.querySelector('h2')?.firstChild?.textContent||'Part '+(i+1)).trim().replace(/\s*—\s*Quick Reference$/,''))]);
  });
  const refs=new Map([...coreNames,...Array.from(names).slice(2),['log','Revision history'],['credits','Sources and credits']]);
  const corePart=key=>coreNames.some(([k])=>k===key);
  // "Next part" at the end of each part, so reading straight through still works.
  coreNames.forEach(([key],i)=>{
    const next=coreNames[i+1]; if(!next)return;
    const last=coreParts.filter(el=>el.dataset.corePart===key).at(-1);
    const b=document.createElement('button');
    b.type='button'; b.className='manual-next'; b.textContent='Next: '+next[1].replace(/^Core · /,'')+' →';
    b.onclick=()=>{sync('appendix',next[0]);panel('appendix').scrollIntoView({block:'start'})};
    last?.append?.(b);
  });
  const overview=new Map([...names].slice(0,2));
  const plans=new Map();
  for(const id of days){
    const page=panel(id);
    if(!page.querySelector('.phase'))continue;
    const parts=[...page.children].filter(el=>!el.matches('.day-head,.day-focus'));
    for(const el of parts){
      el.dataset.planPart=el.matches('.core')?'Core':el.matches('.phase')?'Preparation':
        el.matches('.perform-h,.perform-render')?'Perform':'Notes';
    }
    const labels=['Preparation','Core','Perform','Notes'].filter(k=>parts.some(el=>el.dataset.planPart===k));
    const select=key=>{
      mark(row,key);
      parts.forEach(el=>el.classList.toggle('manual-away',el.dataset.planPart!==key));
    };
    const row=group(page,'Training section',labels.map(k=>[k,k]),key=>{
      select(key);
      prefs.save({day:id,[id]:key});
    });
    page.querySelector('.day-focus').after(row);
    const start=document.createElement('button');
    start.className='manual-start';
    start.type='button';
    start.onclick=()=>window.bnbManualWorkout.open(id);
    page.querySelector('.day-head').append(start);
    function refresh(){
      start.textContent=window.bnbManualWorkout?.label(id)||'';
      start.hidden=!start.textContent;
    }
    function reset(){
      const key=prefs.get()[id];
      select(labels.includes(key)?key:'Preparation');
      refresh();
    }
    plans.set(id,{select,row,refresh,reset});
    reset();
  }
  function sync(tab,key=tab){
    guide.hidden=![...days,'overview','glance','appendix','log','credits'].includes(tab);
    if(guide.hidden)return;
    topic=key;
    const daily=days.includes(tab);
    if(daily){day=tab;plans.get(day)?.refresh()}
    if(tab==='appendix'&&!corePart(key))key='appendix';
    const ref=refs.has(key);
    mark(primary,daily?'daily':ref?'appendix':tab);
    week.hidden=!daily;
    mark(week,day);
    topics.hidden=daily||tab==='glance';
    if(!topics.hidden){
      topics.replaceChildren(...Array.from(ref?refs:overview,([id,label])=>new Option(label,id)));
      topics.value=key;
    }
    sections.forEach(el=>el.classList.toggle('manual-away',el.dataset.manualTopic!==key));
    coreParts.forEach(el=>el.classList.toggle('manual-away',el.dataset.corePart!==key));
    if(key==='appendix-audit')coreParts.forEach(el=>{if(el.dataset.corePart===key)el.style.display=''});
  }
  topics.onchange=()=>{
    const key=topics.value;
    const tab=names.has(key)?'overview':corePart(key)?'appendix':key;
    go(tab);
    if(getCurrentTab()===tab)sync(tab,key);
  };
  /* Long reference tables (revision log, credits) show a few rows with "Show all". The revision log
     is oldest first, so it keeps its newest rows. Search still finds hidden rows: reveal() opens them. */
  function clip(table,keep,newest){
    const rows=[...table.rows].slice(1);
    if(rows.length<=keep+2)return;
    const hide=newest?rows.slice(0,rows.length-keep):rows.slice(keep);
    hide.forEach(r=>r.classList.add('manual-clipped'));
    const b=document.createElement('button');
    b.type='button';b.className='manual-next manual-more';
    b.textContent='Show all '+rows.length+(newest?' versions':' sources');
    b.onclick=()=>{hide.forEach(r=>r.classList.remove('manual-clipped'));b.remove()};
    table.after(b);
  }
  panel('log')?.querySelectorAll?.('table').forEach(t=>clip(t,3,/version/i.test(t.rows[0]?.textContent||'')));
  panel('credits')?.querySelectorAll?.('table').forEach(t=>clip(t,6,false));
  // Revision notes: each version's write-up folds under its heading (closed until tapped).
  panel('log')?.querySelectorAll?.('.section-block').forEach(block=>{
    for(const h of [...block.querySelectorAll(':scope > h3')]){
      const box=document.createElement('details'),sum=document.createElement('summary');
      box.className='manual-fold';sum.textContent=h.textContent.trim();
      box.append(sum);
      let n=h.nextElementSibling;
      while(n&&!n.matches('h2,h3')){const next=n.nextElementSibling;box.append(n);n=next}
      h.replaceWith(box);
    }
  });
  window.bnbManual={
    refreshWorkouts:()=>plans.forEach(plan=>plan.refresh()),
    sync,
    state:()=>({topic,part:plans.get(day)?.row.querySelector('[aria-pressed=true]')?.value}),
    restore:s=>{
      if(!s)return;
      const tab=getCurrentTab();
      sync(tab,s.topic);
      if(s.part)plans.get(tab)?.select(s.part);
    },
    reveal:el=>{
      window.bnbBlocks?.reveal(el);
      const item=el.closest('[data-manual-topic]');
      if(item)sync('overview',item.dataset.manualTopic);
      const core=el.closest('[data-core-part]');
      if(core)sync('appendix',core.dataset.corePart);
      const part=el.closest('[data-plan-part]');
      if(part)plans.get(getCurrentTab())?.select(part.dataset.planPart);
      for(let p=el;p;p=p.parentElement)if(p.matches('details'))p.open=true;
      el.closest('table')?.querySelectorAll('.manual-clipped').forEach(r=>r.classList.remove('manual-clipped'));
    }
  };
  prefs.subscribe(()=>{
    day=preferred();
    plans.forEach(plan=>plan.reset());
    sync(getCurrentTab());
  });
  sync(getCurrentTab());
  gym.classList.add('manual-ready');
})();
