(()=>{
 const days=['mon','tue','wed','thu','fri','sat','sun'];
 const blank=()=>Object.fromEntries(days.map(d=>[d,[]]));
 const key=()=> 'bnb.week.v1.'+(window.BNB_USERS?.getSelf()?.id||'guest');
 const size=blocks=>blocks.reduce((n,b)=>n+b.exercises.length,0);
 const seconds=rest=>Math.min(900,Math.max(1,window.BNB_LIFT.parseRest(rest)||60));
 function generate(settings,selected){
   if(selected.length<2||selected.length>5)throw Error('Choose 2 to 5 weekdays.');
   const data=window.bnbBuildProgram({...settings,days:String(selected.length),method:'manual',progress:'double',pairing:'onepct',warmup:false,recovery:false,hold:false,shuffle:0}).data;
   const week=blank(),source=days.filter(d=>size(data[d]));
   if(source.length!==selected.length)throw Error('Try a different equipment selection.');
   selected.forEach((d,i)=>{
     week[d]=data[source[i]].map((b,j)=>({name:'Block '+String.fromCharCode(65+j),exercises:b.exercises.map(e=>{
       const n=parseInt(e.sets,10)||3;
       return {name:e.name,sets:settings.level==='new'?Math.min(2,n):settings.level==='advanced'&&j===0?n+1:n,
         reps:String(e.reps).split(' · ')[0],rest:seconds(e.rest)+' sec'};
     })}));
   });
   return week;
 }
 function next(ex,history,now){
   const range=String(ex.reps).trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
   if(!range||!ex.name.trim())return null;
   const low=+range[1],high=+(range[2]||range[1]);
   if(!low||high<low)return null;
   const name=n=>String(n||'').trim().toLowerCase();
   for(const h of history.filter(x=>x.dateIso&&x.dateIso<=now).sort((a,b)=>b.dateIso.localeCompare(a.dateIso))){
     const found=(h.exercises||[]).find(x=>name(x.name)===name(ex.name));
     const work=(found?.sets||[]).filter(s=>s.type!=='w'&&s.type!=='d');
     if(!work.length)continue;
     const sets=work.slice(0,+ex.sets);
     if(sets.length!==+ex.sets||!sets.every(s=>s.done&&Number.isInteger(+s.reps)&&+s.reps>=low))return null;
     const min=Math.min(...sets.map(s=>Number(s.reps)));
     if(min>=high)return {date:h.dateIso,top:true};
     return {date:h.dateIso,reps:Math.min(high,min+1)};
   }
   return null;
 }
 function launchBlocks(blocks){
   return blocks.map((b,i)=>({name:(b.paired&&b.exercises.length>1?'Superset ':'Block ')+String.fromCharCode(65+i),
     exercises:b.exercises.map(x=>({...x,name:x.name.trim(),builder:true}))}));
 }
 function open({show,body,modal,begin,today,esc}){
   const owner=key(),tc=window.BNB_TC;
   let week=blank(),day=today(),saved=false,dirty=false;
   try{const data=JSON.parse(localStorage.getItem(owner));if(data&&days.every(d=>Array.isArray(data[d]))){week=data;saved=true}}catch{}
   show('Programme builder',`<div id="wb">
    <div class="pe-kicker">Belle’s n’ Barz · My week</div>
    <p>Build a repeating week. Save one plan in this browser ${owner.endsWith('.guest')?'shared by guests':'for this account'}. Your assigned programme stays intact.</p>
    <details id="wb-gen" ${saved?'':'open'}><summary>Generate a week</summary>
    <form><div class="wb-grid">
    <label>Goal<select name="goal"><option value="muscle">Build muscle</option><option value="strength">Strength</option><option value="fitness">Fitness</option></select></label>
    <label>Experience<select name="level"><option value="new">Beginner</option><option value="regular">Intermediate</option><option value="advanced">Advanced</option></select></label>
    <label>Time available<select name="minutes"><option>45</option><option selected>60</option><option>75</option></select> min</label></div>
    <small>Beginners get up to two sets per exercise. Advanced adds a set to the first block. Times are approximate.</small>
    <fieldset><legend>Equipment · leave blank for bodyweight</legend>${[['db','Dumbbells'],['bench','Bench'],['bb','Barbell'],['cable','Machines'],['bar','Pull-up bar']].map(([k,v])=>'<label><input type="checkbox" name="gear" value="'+k+'"> '+v+'</label>').join('')}</fieldset>
    <fieldset><legend>Choose 2–5 training days</legend>${days.map(d=>'<label><input type="checkbox" name="days" value="'+d+'" '+(['mon','wed','fri'].includes(d)?'checked':'')+'> '+d.toUpperCase()+'</label>').join('')}</fieldset>
    <button class="pe-primary">Generate draft</button><p role="status"></p></form></details>
    <div class="pe-actions"><button id="wb-empty">Build from scratch</button><button id="wb-original">Copy my programme</button><button id="wb-free">Quick freeform</button></div>
    <div id="wb-days"></div><div id="wb-stage"></div>
    <datalist id="wb-names">${(window.BNB_STARTER_GUIDES||[]).map(g=>'<option value="'+esc(g.name)+'"></option>').join('')}</datalist>
    <div class="pe-actions"><button id="wb-add">+ Block</button><button id="wb-save">Save week</button><button class="pe-primary" id="wb-start"></button></div>
    <p id="wb-note" role="status"></p>
    <details><summary>Progressive overload</summary><p>For numeric rep ranges, the last logged session for each exercise sets the next optional rep target. All planned working sets must reach the lower bound. At the upper bound, review your load. Timed exercises and warm-ups are excluded. No load is changed automatically.</p></details>
   </div>`);
   const $=id=>body.querySelector('#wb-'+id),stage=$('stage'),form=$('gen').querySelector('form');
   const feedback=window.BnbFeedback.builder(form,modal,form.querySelector('p'));
   window.BnbSettings?.fill(form);
   const history=window.BNB_TRAINING.history()||[];
   const fresh=()=>({name:'',sets:3,reps:'8–10',rest:'60 sec'});
   const note=(t,kind='info')=>{
     $('note').dataset.feedback=kind;
     $('note').textContent=t;
   };
   function tabs(){
     $('days').innerHTML=days.map(d=>'<button data-weekday="'+d+'" aria-pressed="'+(day===d)+'">'+d.toUpperCase()+'<small>'+(size(week[d])||'–')+'</small></button>').join('');
     $('start').textContent='Start '+day.toUpperCase();$('start').disabled=!size(week[day]);
   }
   function mark(){feedback.invalidate();dirty=true;note('Draft · save to keep changes');tabs()}
   function valid(){
     const bad=[...stage.querySelectorAll('input')].find(x=>!x.checkValidity()||!x.value.trim());
     if(bad){bad.focus();bad.reportValidity();note('Complete the exercise fields or remove the row.','error');return false}
     return true;
   }
   function draw(){
     tabs();
     const stages=window.BNB_RAMP.builderStages(tc.programData,day);
     stage.innerHTML='<div class="wb-prep"><b>Six-phase preparation</b><small>'+stages.map(k=>window.BNB_RAMP.names[k]).join(' → ')+'</small></div>';
     if(!week[day].length)stage.insertAdjacentHTML('beforeend','<p>Rest day. Add a block to schedule training.</p>');
     week[day].forEach((b,i)=>{
       const box=document.createElement('article');
       box.innerHTML='<div class="wb-row"><b>Block '+String.fromCharCode(65+i)+'</b><label><input type="checkbox" '+(b.paired?'checked':'')+'> Superset</label></div>';
       box.querySelector('input').onchange=e=>{if(!valid()){e.target.checked=!!b.paired;return}b.paired=e.target.checked;if(b.paired&&b.exercises.length===1)b.exercises.push(fresh());mark();draw()};
       b.exercises.forEach((ex,j)=>{
         const line=document.createElement('div');line.className='wb-lift';
         line.innerHTML=`<label>Exercise ${j+1}<input list="wb-names" maxlength="120" required placeholder="Type or choose a movement" value="${esc(ex.name)}"></label>
          <div class="wb-dose"><label>Sets<input type="number" min="1" max="10" required value="${esc(ex.sets)}"></label>
          <label>Reps / time<input required maxlength="90" value="${esc(ex.reps)}"></label>
          <label>Rest (s)<input type="number" required min="1" max="900" value="${seconds(ex.rest)}"></label></div>
          <div class="wb-row"><small></small><button>Remove</button></div>`;
         const hint=()=>{
           const n=next(ex,history,dateLocal());
           line.querySelector('small').textContent=n?n.date+' · '+(n.top?'Target met. Review load.':'Next target · '+n.reps+' reps per set'):'';

         };
         line.querySelectorAll('input').forEach((input,k)=>input.oninput=()=>{ex[['name','sets','reps','rest'][k]]=k===3?input.value+' sec':input.value;mark();hint()});
         line.querySelector('button').onclick=()=>{b.exercises.splice(j,1);if(b.exercises.length<2)b.paired=false;if(!b.exercises.length)week[day].splice(i,1);mark();draw()};
         hint();box.append(line);
       });
       const plus=document.createElement('button');plus.textContent='+ Exercise';plus.onclick=()=>{if(!valid())return;b.exercises.push(fresh());mark();draw()};box.append(plus);
       stage.append(box);
     });
   }
   const dateLocal=()=>{const t=new Date();return new Date(+t-t.getTimezoneOffset()*60000).toISOString().slice(0,10)};
   const replace=()=>!days.some(d=>week[d].length)||confirm('Replace the current draft? Your saved week stays unchanged until you save again.');
   function use(data){
     week=data;day=size(week[today()])?today():days.find(d=>size(week[d]))||today();
     $('gen').open=false;mark();draw();$('days').scrollIntoView({block:'nearest'});
   }
   $('days').onclick=e=>{const d=e.target.closest('button')?.dataset.weekday;if(d&&valid()){day=d;draw()}};
   $('empty').onclick=()=>{if(replace()){use(blank());$('add').click()}};
   $('original').onclick=()=>{
     if(!replace())return;
     const data=blank();
     for(const d of days)data[d]=(tc.programData[d]||[]).map(b=>({paired:window.BNB_MORE?.isSuperset(b.name)||false,exercises:b.exercises.map(e=>({name:e.name,sets:Math.min(10,parseInt(e.sets,10)||3),reps:e.reps||'8–10',rest:seconds(e.rest)+' sec'}))})).filter(b=>b.exercises.length);
     use(data);
   };
   $('add').onclick=()=>{if(!valid())return;week[day].push({exercises:[fresh()]});mark();draw();stage.lastElementChild.querySelector('[list]').focus()};
   function persist(){
     if(!valid()||owner!==key())return false;
     try{localStorage.setItem(owner,JSON.stringify(week));dirty=false;note('Week saved on this device.','success');return true}
     catch{note('Could not save. Check browser storage.','error');return false}
   }
   $('save').onclick=persist;
   const leave=()=>!dirty||confirm('Leave without saving this draft?');
   $('free').onclick=()=>{if(leave())begin(today(),[])};
   $('start').onclick=()=>{if(valid()&&owner===key()&&(!dirty||persist())){
     const blocks=launchBlocks(week[day]);
     for(const ex of blocks.flatMap(b=>b.exercises)){
       const suggestion=next(ex,history,dateLocal());
       if(suggestion)ex.target=suggestion.top?'Target met · review load':'Next target · '+suggestion.reps+' reps';
     }
     begin(day,blocks);
   }};
   form.onsubmit=e=>{
     e.preventDefault();
     const data=new FormData(form),chosen=data.getAll('days');
     if(chosen.length<2||chosen.length>5){
       const msg=form.querySelector('p');
       msg.dataset.feedback='error';msg.textContent='Choose 2 to 5 training days.';
       return;
     }
     if(!replace())return;
     feedback.run('Preparing your week…',()=>{
       if(owner!==key())return;
       use(generate({goal:data.get('goal'),level:data.get('level'),minutes:+data.get('minutes'),equipment:data.getAll('gear')},chosen));
       note('Draft ready. Review each day, then save your week.','success');
     });
   };
   const close=modal.querySelector('.wf-close'),guard=e=>{if(!leave())e.preventDefault()};
   close.addEventListener('click',guard);modal.addEventListener('cancel',guard);
   modal.addEventListener('close',()=>{close.removeEventListener('click',guard);modal.removeEventListener('cancel',guard)},{once:true});
   draw();if(saved)note('Saved week · choose a day to edit or start.');
 }
 window.BNB_WEEK={generate,next,launchBlocks,open};
})();
