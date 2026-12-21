(()=>{
  const aliases={db:'dumbbell',bb:'barbell',kb:'kettlebell',bw:'bodyweight',hams:'hamstring',delts:'shoulder',calves:'calf',
    flyes:'fly',flies:'fly',flye:'fly',crunches:'crunch',pushup:'push',pullup:'pull',chinup:'chin',ez:'ez'};
  const normalize=value=>value.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
    .split(/\s+/).map(word=>aliases[word]||word.replace(/(bell|row|curl|raise|press|squat|deadlift|band|extension|hamstring)s$/,'$1')
      .replace(/^(\w{4,}[^s])s$/,'$1')).join(' ');
  const GENERIC=new Set(['standing','seated','lying','laying','single','arm','leg','cable','dumbbell','barbell','machine','weighted',
    'incline','decline','flat','bench','wide','close','grip','static','hold','bar','ez','e','z','landmine','deep','side','reverse','press','band','box']);
  function matches(item,terms,muscle,gear){
    return (!muscle||item.muscles.includes(muscle))&&(!gear||item.gear.includes(gear))&&
      terms.every(term=>item.text.includes(term));
  }
  const form=document.getElementById('exercise-filters');
  if(!form)return;
  const field=id=>document.getElementById(id);
  const search=field('search'),muscle=field('exercise-muscle'),gear=field('exercise-gear');
  const groups=[...document.querySelectorAll('#tab-glance section.group')];
  const items=[];
  for(const section of groups){
    section.id=section.dataset.group;
    for(const chip of section.querySelectorAll('a.chip')){
      const name=chip.textContent.replace('▶','').trim();
      const {muscles,gear:equipment,keywords}=chip.dataset;
      const category=chip.classList.contains('category');
      const text=normalize([name,muscles,equipment,keywords].join(' '));
      items.push({chip,name,category,text,muscles:muscles.split(' '),gear:equipment.split(' ')});
    }
  }
  const label=value=>value.replace('Pull-up-bar','Pull-up bar');
  for(const [select,key] of [[muscle,'muscles'],[gear,'gear']]){
    const values=new Set(items.flatMap(item=>item[key]));
    for(const value of [...values].sort())select.add(new Option(label(value),value));
  }
  const prefs=window.bnbManualPrefs,saved=field('exercise-saved');
  let stars,only;
  function save(){
    const ok=prefs.save({stars:[...stars],only,muscle:muscle.value,gear:gear.value});
    field('bookmark-note').textContent=ok?'':'Changes are available for this visit only.';
  }
  function restore(){
    const data=prefs.get();
    stars=new Set(Array.isArray(data.stars)?data.stars:[]);
    only=data.only===true;
    muscle.value=data.muscle||'';
    gear.value=data.gear||'';
    search.value='';
    field('bookmark-note').textContent='';
    update();
  }
  for(const item of items){
    const {chip,name}=item;
    item.id=chip.closest('section.group').dataset.group+'/'+name;
    const wrap=document.createElement('span'),star=document.createElement('button');
    wrap.className='bookmark-entry';
    star.type='button';
    star.className='bookmark-star';
    star.setAttribute('aria-label','Bookmark '+name);
    chip.before(wrap);
    wrap.append(chip,star);
    item.wrap=wrap;
    item.star=star;
    star.onclick=()=>{
      if(stars.has(item.id))stars.delete(item.id);else stars.add(item.id);
      save();update();
      if(wrap.hidden)saved.focus();
    };
  }
  saved.onclick=()=>{only=!only;save();update()};
  function update(){
    saved.setAttribute('aria-pressed',String(only));
    saved.textContent='★ Saved ('+items.filter(i=>stars.has(i.id)).length+')';
    const terms=normalize(search.value).split(' ').filter(Boolean);
    /* Forgiving search: when no entry has every word (a programme name like "Lying Leg Curls"),
       score entries on whole words, generic words (standing, cable, incline…) counting less,
       and show the best-scoring ones. */
    const strict=item=>matches(item,terms,muscle.value,gear.value);
    let loose=null;
    if(terms.length>1&&!items.some(strict)){
      const weight=t=>GENERIC.has(t)?0.3:1;
      const score=item=>{const words=new Set(item.text.split(' '));return terms.reduce((n,t)=>n+(words.has(t)?weight(t):0),0)};
      const pool=items.filter(i=>(!muscle.value||i.muscles.includes(muscle.value))&&(!gear.value||i.gear.includes(gear.value)));
      const best=Math.max(0,...pool.map(score));
      if(best>0.5)loose=new Set(pool.filter(i=>score(i)===best));
    }
    let count=0;
    for(const item of items){
      const {chip,name,category}=item;
      const marked=stars.has(item.id);
      item.star.textContent=marked?'★':'☆';
      item.star.setAttribute('aria-pressed',String(marked));
      item.wrap.hidden=chip.hidden=(only&&!marked)||!(loose?loose.has(item):strict(item));
      if(chip.hidden)continue;
      count++;
      const variant=gear.value&&!normalize(name).includes(normalize(gear.value))?label(gear.value)+' ':'';
      const query=variant+name+(category?' exercises':' exercise tutorial form');
      chip.href='https://www.youtube.com/results?search_query='+encodeURIComponent(query);
      chip.setAttribute('aria-label',name+' · Search YouTube in a new tab');
    }
    for(const section of groups){
      for(const block of section.querySelectorAll('.subblock')){
        block.hidden=!block.querySelector('a.chip:not([hidden])');
      }
      section.hidden=!section.querySelector('a.chip:not([hidden])');
    }
    field('exercise-count').textContent=count+' of '+items.length+' results'+(loose&&count?' · closest matches':'');
    field('glance-empty').hidden=count>0;
    field('glance-empty').textContent=only&&!stars.size?'Tap Saved to see all exercises, then use ☆ to bookmark one.':'No matches. Try another term or reset the filters.';
  }
  form.onsubmit=e=>e.preventDefault();
  form.onreset=()=>queueMicrotask(()=>{only=false;save();update();search.focus()});
  search.oninput=update;
  muscle.onchange=gear.onchange=()=>{save();update()};
  prefs.subscribe(restore);
  restore();
})();
