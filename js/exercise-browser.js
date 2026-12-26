(()=>{
 'use strict';
 // Keys are lesson numbers, independent of the display order.
 const groups={
 Chest:[1,3,5,7,40,41],Back:[2,4,6,8,22,25,27,29,39,47],Shoulders:[20,22,23,24,26,28,30],
 Biceps:[21,43,45],Triceps:[40,41,42,44],Quads:[9,10,11,12,13,14,32,35,51],
 Hamstrings:[18,31,34,37,39],Glutes:[9,10,11,13,31,32,33,35,36,39,51],
 Hips:[14,15,16,17,36,46],Calves:[19,38],Core:[17,39,48,49],Recovery:[46,47,50]
 };
 const gear={
 Barbell:[1,4,6,11,20,21,22,31,33,51],Dumbbells:[2,3,5,8,9,10,15,21,22,23,24,26,28,29,32,35,42,43,45],
 Cable:[7,16,27,30,42,44,48,49],Machine:[12,13,18,19,34,36,38,39],
 Bench:[1,2,3,5,7,15,17,29,33,43,45],'Pull-up bar':[25,47],'Parallel bars':[41],
 Bodyweight:[14,17,19,32,35,36,37,39,40,41,46,47,50],'No equipment':[14,32,36,40,46,50],
 'Box or step':[19,35],'Anchor or partner':[37],'Weight belt':[25],Landmine:[4,11]
 };
 const patterns={'Squat':[9,10,11,13,14,32,35,46,51],'Hinge':[31,33,39],'Vertical pull':[25,27,47],'Vertical push':[20],'Horizontal push':[1,3,5,40],'Horizontal pull':[2,4,6,8]};
 const methods={Loading:Array.from({length:45},(_,i)=>i+1).filter(i=>i!==17).concat([48,49,51]),Holding:[17,46,47],Explosive:[]};
 const related=[[1,3,5,40],[3,41],[7,5],[2,4,6,8],[9,10,13,51],[11,32,35],[12,13],[14,15,17],[14,46],[18,34,37],[19,38],[20,24],[21,43,45],[23,26],[25,27,29],[28,30],[31,39,33],[33,35],[40,41],[42,44],[17,49]];
 const tags=(table,id)=>Object.keys(table).filter(k=>table[k].includes(id));
 function catalog(guides){
   return guides.map(g=>{
     const id=parseInt(g.clip.split('/').pop(),10);
     const alternatives=[...new Set(related.filter(a=>a.includes(id)).flat())].filter(n=>n!==id);
     return {...g,id,groups:tags(groups,id),gear:tags(gear,id),patterns:tags(patterns,id),methods:tags(methods,id),alternatives};
   });
 }
 const words=s=>String(s||'').toLowerCase().replace(/[-_]/g,' ').trim();
 function filter(list,{q='',group='',equipment='',pattern='',method='',saved=false},stars){
   return list.filter(g=>(!saved||stars.has(g.id))&&(!group||g.groups.includes(group))&&(!equipment||g.gear.includes(equipment))&&(!pattern||g.patterns.includes(pattern))&&(!method||g.methods.includes(method))&&
    words(q).split(/\s+/).every(w=>words([g.name,g.muscles,...g.groups,...g.gear,...g.patterns,...g.methods].join(' ')).includes(w)));
 }
 function records(history,owner,today,key){
   const out=new Map();
   for(const h of history){
     if(h.memberId!==owner||!h.dateIso||h.dateIso>today)continue;
     for(const ex of h.exercises||[]){
       const name=key(ex.name);
       for(const s of ex.sets||[]){
         if(!s?.done||s.type==='w')continue;
         const match=String(s.reps||'').trim().match(/^(\d+)\s*(?:reps?)?$/i);
         if(!match||!Number(match[1]))continue;
         const reps=Number(match[1]),raw=String(s.wt??'').trim().replace(',','.');
         const m=raw.match(/^(?:bw\s*\+\s*)?(\d+(?:\.\d+)?)\s*(kg|lbs?)?$/i);
         if(!m&&!/^(bw|bodyweight)$/i.test(raw))continue;
         const kg=m?Number(m[1])*(/^lb/i.test(m[2])?0.45359237:1):0;
         const kind=kg?(/^bw/i.test(raw)?'added':'load'):'bw';
         const r=out.get(name)||{},old=r[kind];
         if(!old||kg>old.kg||kg===old.kg&&(reps>old.reps||reps===old.reps&&h.dateIso>old.date))r[kind]={kg,reps,date:h.dateIso};
         out.set(name,r);
       }
     }
   }
   return out;
 }
 const owner=()=>window.BNB_USERS?.getSelf()?.id||'guest';
 const storage=id=>'bnb-exercise-stars-v1:'+id;
 window.ExerciseBrowser={catalog,filter,records,storage};
 if(typeof document==='undefined')return;
 const all=catalog(window.BNB_STARTER_GUIDES),byId=new Map(all.map(g=>[g.id,g]));
 const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(cls)n.className=cls;return n};
 const dlg=el('dialog');dlg.id='ex-browser';dlg.setAttribute('aria-labelledby','ex-title');document.body.append(dlg);
 dlg.innerHTML=`<header><button id="ex-back" hidden>← Back</button><h2 id="ex-title">Exercise library</h2><button id="ex-close" aria-label="Close library">×</button></header>
 <div id="ex-index"><div class="ex-filters"><input type="search" id="ex-search" placeholder="Search exercises or muscles" aria-label="Search exercises or muscles">
 <select id="ex-group" aria-label="Muscle group"><option value="">All muscle groups</option></select><select id="ex-gear" aria-label="Equipment"><option value="">All equipment</option></select>
 <select id="ex-pattern" aria-label="Movement pattern"><option value="">All movement patterns</option></select><select id="ex-method" aria-label="Training method"><option value="">All training methods</option></select><button id="ex-starred" aria-pressed="false">★ Favourites</button><button id="ex-reset">Clear</button></div>
 <details class="offline-pack"><summary>Offline lessons</summary><p>Save the site and 51 illustrated lessons on this device (about 13 MB of media). Coach links still need internet.</p><button id="ex-save">Save for offline use</button> <button id="ex-remove">Remove saved lessons</button><p role="status" id="ex-offline"></p></details><p id="ex-count" aria-live="polite"></p><div id="ex-grid"></div></div><div id="ex-detail" hidden></div><p id="ex-msg" role="status"></p>`;
 const $=id=>dlg.querySelector('#ex-'+id);
 for(const [id,map] of [['group',groups],['gear',gear],['pattern',patterns],['method',methods]])for(const k of Object.keys(map).sort())$(id).add(new Option(k,k));
 let stars=new Set(),member='',dispose,trail=[],scroll=0,bests=new Map();
 const plus=window.BNB_PLUS;
 const pack='bnb-lessons-v1';
 async function savePack(remove){
   const info=$('offline');
   if(!window.caches||!navigator.serviceWorker){info.textContent='Use HTTPS or localhost to enable offline lessons.';return}
   if(remove&&!confirm('Remove offline copies of the illustrated lessons from this browser?'))return;
   $('save').disabled=$('remove').disabled=true;
   try{
     if(remove){await caches.delete(pack);info.textContent='Offline lesson copies removed.';return}
     info.textContent='Preparing site files…';
     if(!await window.bnbPrepareOffline?.())throw Error('Site unavailable');
     const cache=await caches.open(pack);
     const queue=[...new Set(all.flatMap(g=>[g.clip,...g.images]))],total=queue.length;
     let n=0;
     for(const file of queue){
       const response=await fetch(file,{cache:'reload'});
       if(response.status!==200||!(/^(video|image)\//.test(response.headers.get('content-type')||'')))throw Error('Missing media');
       await cache.put(file,response);
       info.textContent='Saving media · '+(++n)+' / '+total;
     }
     info.textContent='Saved 51 illustrated lessons for offline use.';
   }catch{info.textContent='Could not finish. Check your connection and available storage, then retry.'}
   finally{$('save').disabled=$('remove').disabled=false}
 }
 $('save').onclick=()=>savePack(false);
 $('remove').onclick=()=>savePack(true);
 function updateRecords(){
   if(!dlg.open||member!==owner())return;
   bests=records(window.BNB_TRAINING?.history()||[],member,window.BNB_TC.localIsoDate(),plus.guideKey);
   if(trail.length)showRecord(byId.get(trail.at(-1)));else draw();
 }
 function favourite(g){
   const b=el('button',null,'ex-star');
   function paint(){
     const on=stars.has(g.id);b.textContent=on?'★':'☆';b.setAttribute('aria-pressed',String(on));
     b.setAttribute('aria-label',(on?'Remove from favourites: ':'Add to favourites: ')+g.name);
   }
   paint();b.onclick=()=>{
     if(owner()!==member)return dlg.close();
     if(stars.has(g.id))stars.delete(g.id);else stars.add(g.id);
     try{localStorage.setItem(storage(member),JSON.stringify([...stars]));$('msg').textContent=''}
     catch{$('msg').textContent='Storage unavailable. Changes last only while this library is open.'}
     paint();
     if(!trail.length&&$('starred').getAttribute('aria-pressed')==='true')draw();
   };return b;
 }
 function draw(){
   const results=filter(all,{q:$('search').value,group:$('group').value,equipment:$('gear').value,pattern:$('pattern').value,method:$('method').value,saved:$('starred').getAttribute('aria-pressed')==='true'},stars);
   $('count').textContent=results.length?results.length+' of '+all.length+' exercises · Favourites stay in this browser.':$('method').value==='Explosive'?'No illustrated lessons for explosive moves yet. The Power goal in the programme builder uses them.':'No matches. Try clearing a filter or adding a favourite.';
   const grid=$('grid');grid.replaceChildren();
   for(const g of results){
     const item=el('article'),b=el('button',null,'ex-open');
     if(g.images.length){
       const img=el('img');img.loading='lazy';img.alt='';img.src=g.images[0];b.append(img);
     }else b.append(el('span',g.groups[0]+' · Illustrated guide','ex-placeholder'));
     b.append(el('b',g.name),el('small',g.groups.join(' · ')),el('small',g.gear.join(' / ')),el('small',g.patterns.join(' / ')||'Accessory / other'),el('small',g.methods.join(' / ')||'Other'));
     if(bests.has(plus.guideKey(g.name)))b.append(el('small','Personal record saved','ex-gold'));
     b.onclick=()=>{scroll=dlg.scrollTop;trail=[g.id];detail(g)};
     item.append(b,favourite(g));grid.append(item);
   }
 }
 function showRecord(g){
   const box=$('record');box.replaceChildren(el('h3','Personal records'));
   const data=bests.get(plus.guideKey(g.name));
   if(!data)box.append(el('p','No matching weighted or bodyweight rep sets yet.'));
   for(const [k,v] of Object.entries(data||{})){
     const load=k==='bw'?'Bodyweight':(k==='added'?'Bodyweight + ':'')+Number(v.kg.toFixed(2))+' kg';
     box.append(el('p',load+' × '+v.reps+' · '+v.date));
   }
 }
 function detail(g){
   dispose?.();$('index').hidden=true;$('detail').hidden=false;$('back').hidden=false;$('title').textContent=g.name;
   const live=plus.liveGuide(g.name),box=$('detail'),media=el('div',null,'em-media'),notes=el('section'),rec=el('section');
   rec.id='ex-record';box.replaceChildren(media,notes);
   dispose=window.BNB_MEDIA.mount(media,g.name,window.BNB_MEDIA.mediaFor(live,g));
   const top=el('div',null,'ex-top');top.append(el('b',live?.muscles||g.muscles),favourite(g));notes.append(top,el('small','Equipment options · '+g.gear.join(' / ')),el('h3','Technique'));
   const cues=el('ol');for(const cue of (live?.cues||g.cues).split('\n').filter(Boolean))cues.append(el('li',cue));
   notes.append(cues,el('h3','Watch out for'),el('p',live?.mistakes||g.mistakes),rec);showRecord(g);
   if(g.alternatives.length){
     notes.append(el('h3','Alternative exercises'));
     for(const n of g.alternatives){
       const alt=byId.get(n);if(!alt)continue;
       const b=el('button',alt.name+' →','ex-alt');b.onclick=()=>{trail.push(n);detail(alt)};notes.append(b);
     }
   }
   dlg.scrollTop=0;$('back').focus({preventScroll:true});
 }
 $('back').onclick=()=>{
   dispose?.();dispose=null;const prior=trail.pop();
   if(trail.length)return detail(byId.get(trail.at(-1)));
   $('detail').replaceChildren();$('detail').hidden=true;$('index').hidden=false;$('back').hidden=true;$('title').textContent='Exercise library';draw();dlg.scrollTop=scroll;
   const b=Array.from($('grid').querySelectorAll('b')).find(n=>n.textContent===byId.get(prior)?.name);
   (b?.parentElement||$('search')).focus({preventScroll:true});
 };
 $('search').oninput=$('gear').onchange=$('group').onchange=$('pattern').onchange=$('method').onchange=draw;
 $('starred').onclick=()=>{$('starred').setAttribute('aria-pressed',String($('starred').getAttribute('aria-pressed')!=='true'));draw()};
 $('reset').onclick=()=>{$('search').value=$('group').value=$('gear').value=$('pattern').value=$('method').value='';$('starred').setAttribute('aria-pressed','false');draw()};
 $('close').onclick=()=>dlg.close();
 dlg.onclose=()=>{dispose?.();dispose=null;trail=[];bests.clear();$('grid').replaceChildren();$('detail').replaceChildren();$('index').hidden=false;$('back').hidden=$('detail').hidden=true;$('title').textContent='Exercise library'};
 document.querySelectorAll('[data-open-exercises]').forEach(b=>b.onclick=()=>{
   member=owner();stars=new Set();$('msg').textContent='';
   try{stars=new Set(JSON.parse(localStorage.getItem(storage(member))||'[]'))}catch{}
   dlg.showModal();$('reset').click();updateRecords();dlg.scrollTop=0;$('search').focus();
   plus.loadGuides()?.catch(()=>{});
 });
 document.addEventListener('member-history-ready',updateRecords);
 document.addEventListener('bnb-auth-changed',()=>{if(dlg.open&&owner()!==member)dlg.close()});
})();
