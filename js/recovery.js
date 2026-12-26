(()=>{
 const dateKey=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 const days=(now=new Date())=>Array.from({length:7},(_,i)=>{const d=new Date(now);d.setDate(d.getDate()-i);return dateKey(d)});
 const labels=['Rest','Recovery only','Lighter session','Ready','Fully ready'];
 const routines={
  Mobility:[['Shoulder circles','Roll your shoulders slowly in both directions.'],['Cat-Cow','On hands and knees, gently round and release your back.'],['Thread the needle · left','Slide your left arm under the right, then return.'],['Thread the needle · right','Slide your right arm under the left, then return.']],
  Stretching:[['Calf · left','Face a wall with your left foot behind you. Keep the heel down.'],['Calf · right','Switch feet. Keep the right heel down.'],['Seated hamstring · left','Extend the left leg, knee soft. Hinge gently at the hips.'],['Seated hamstring · right','Switch sides and keep the movement comfortable.']],
  Breathing:[['Settle','Sit comfortably and let your shoulders relax.'],['Inhale and exhale','Follow your natural rhythm without holding your breath.'],['Notice the breath','Notice each exhale, keeping your jaw relaxed.'],['Finish','Take a few easy breaths at your own pace.']]
 };
 function lighter(blocks){
   let before=0,after=0;
   const plan=blocks.map(b=>{
     const exercises=(b.exercises||[]).filter(e=>e?.name?.trim());
     // Keep heterogeneous blocks intact, including paired strength/conditioning.
     const strength=!/prep|warm|mobil|cardio|condition|hiit|tabata|cool|hold|plyo|power|stretch|ramp|recover|breath|yoga|interval|finisher|emom|amrap|metcon|circuit|activation|movement practice|engine/i.test(b.name||'')&&exercises.every(e=>/^\d+(?:\s*[-–]\s*\d+)?$/.test(String(e.reps||'').trim())&&!/jump|plyo|swing|explosive/i.test(e.name));
     return {...b,exercises:exercises.map(e=>{
       const n=Math.max(1,parseInt(e.sets,10)||3),sets=strength?Math.max(1,n-1):n;
       before+=n;after+=sets;return {...e,sets};
     })};
   });
   return {plan,before,after};
 }
 function summary(log,dates){
   const checked=dates.map(d=>log[d]).filter(window.BNB_RECOVERY_INTEL.valid);
   const avg=k=>checked.length?(checked.reduce((sum,x)=>sum+Number(x[k]),0)/checked.length).toFixed(1):'—';
   return {count:checked.length,sleep:avg('sleep'),ready:avg('ready'),sessions:dates.reduce((n,d)=>n+(log[d]?.done||[]).length,0)};
 }
 const key=()=>window.BNB_RECOVERY_INTEL.key();
 function read(){
   const data=JSON.parse(localStorage.getItem(key())||'{}');
   if(!data||typeof data!=='object'||Array.isArray(data))throw Error();
   return data;
 }
 function badge(){
   try{
     const log=read(),s=summary(log,days()),r=window.BNB_RECOVERY_INTEL.valid(log[dateKey()])?log[dateKey()].ready:null;
     return (r?'Today · '+labels[r-1]+' · ':'')+s.count+'/7 check-ins · '+s.sessions+(s.sessions===1?' routine':' routines');
   }catch{return 'Check-in and guided routines'}
 }
 function open({modal,body,show,begin,today,homeTitle,esc}){
   const account=key(),date=dateKey(),dates=days(),day=today(),blocks=window.BNB_TC.programData[day]||[],light=lighter(blocks);
   const tr=window.BNB_TRAINING,stats=window.BNB_PERFORMANCE.analyse(tr.history()||[],tr.plannedDays(),()=>[]);
   const sets=d=>[...(stats.daily.get(d)?.values()||[])].reduce((a,b)=>a+b,0);
   let log={},timer=0;
   try{log=read()}catch{}
   const prior=log[date]||{};
   const scale=(name,title,opts)=>'<label>'+title+'<select required name="'+name+'"><option value="">Choose</option>'+opts.map((x,i)=>'<option value="'+(i+1)+'" '+(prior[name]===i+1?'selected':'')+'>'+(i+1)+' · '+x+'</option>').join('')+'</select></label>';
   const levels=['None','Low','Moderate','High','Very high'];
   show('Recovery & wellness',`<div id="rc">
    <div class="pe-kicker">${date} · ${sets(date)} working sets today</div>
    <h3>${esc(homeTitle(day))}</h3>
    <p>Check in or go straight to a routine. Your recovery diary stays in this browser ${account.endsWith('.guest')?'and is shared by guests here.':'under your account.'}</p>
    <form id="rc-form"><div class="rc-grid">
    <label>Sleep last night (h)<input name="sleep" type="number" required min="0" max="24" step="0.1" value="${esc(prior.sleep??'')}"></label>
    ${scale('soreness','Soreness',levels)}${scale('fatigue','Fatigue',levels)}${scale('stress','Stress',levels)}</div>
    ${scale('ready','How ready do you feel?',labels)}
    <button class="pe-primary">${prior.ready?'Update':'Save'} check-in</button></form>
    <p role="status" id="rc-status"></p><article id="rc-plan"></article>
    <article><div class="pe-kicker">Guided routines · 2 min each</div><p>Stay within a comfortable range. Stop if you feel pain or dizziness.</p>
    <div class="pe-actions">${Object.keys(routines).map(k=>'<button data-rc="'+k+'">'+k+'</button>').join('')}</div>
    <div id="rc-player"></div></article>
    <article id="rc-history"></article><button id="rc-clear">Clear recovery diary</button>
    </div>`);
   const $=id=>body.querySelector('#rc-'+id),form=$('form'),player=$('player');
   function save(change){
     if(key()!==account||date!==dateKey()){ $('status').textContent='Reopen Recovery for the current day and account.';return false }
     try{
       const next=read();change(next);localStorage.setItem(account,JSON.stringify(next));log=next;
       window.bnbRefreshPerformance?.();return true;
     }catch{$('status').textContent='Unable to save. Check browser storage.';return false}
   }
   function paint(){
     const s=summary(log,dates),intel=window.BNB_RECOVERY_INTEL;
     const decision=intel.review(log,tr.history()||[]),load=decision.load;
     const reminder=decision.reviewOn,reviewDue=decision.reviewDue;
     const lightAllowed=decision.kind!=='rest';
     const canPreview=lightAllowed&&light.after<light.before&&blocks.every(b=>(b.exercises||[]).every(e=>(parseInt(e.sets,10)||3)<=10))&&window.BNB_TC.canStartRecovery?.(day);
     $('plan').innerHTML='<div class="pe-kicker">Recovery-aware training</div><h3>'+esc(decision.title)+'</h3>'+
       '<p>'+esc(decision.why)+'</p>'+
       (decision.reasons.length?'<p>'+esc(decision.reasons.join(' · '))+'</p>':'')+
       '<p>'+decision.flagged+' of '+decision.checks+' recorded check-ins flagged in the last 7 days.</p>'+
       '<div class="rc-line"><span>Logged working sets · last 7 completed days</span><b>'+load.recent+'</b></div>'+
       '<div class="rc-line"><span>Previous 7 days</span><b>'+load.previous+'</b></div>'+
       '<small>'+load.recentDays+' vs '+load.previousDays+' logged training days. Missing records are not proof of rest.'+(load.increased?' Logged set count increased.':'')+'</small>'+
       (decision.deload?'<p>Review whether a lighter training block or deload is appropriate; no programme changes are automatic.</p>':'')+
       (reminder?'<p>'+esc((reviewDue?'Review due: ':'Review planned for: ')+reminder)+'</p><button id="rc-cancel-review">Clear review</button>':decision.deload?'<button id="rc-schedule-review">Plan review tomorrow</button>':'')+
       (light.before&&lightAllowed?'<div class="pe-actions"><button id="rc-full">Open programme</button>'+
       (canPreview?'<button id="rc-preview">Preview fewer sets · '+light.before+' → '+light.after+'</button>':'')+'</div><div id="rc-detail"></div>':!light.before?'<p>No exercises scheduled today.</p>':'');
     if($('schedule-review'))$('schedule-review').onclick=()=>{
       const tomorrow=new Date();tomorrow.setDate(tomorrow.getDate()+1);
       if(save(x=>x.reviewOn=dateKey(tomorrow))){window.BNB_TC.renderMlsDay?.();paint()};
     };
     if($('cancel-review'))$('cancel-review').onclick=()=>{if(save(x=>delete x.reviewOn)){window.BNB_TC.renderMlsDay?.();paint()}};
     if($('full'))$('full').onclick=()=>begin(day);
     if($('preview'))$('preview').onclick=()=>{
       $('detail').innerHTML='<p>One fewer set for eligible ordinary rep-based work, minimum one; other blocks unchanged. Uses the freeform logger; the permanent programme is unchanged.</p>'+light.plan.flatMap(b=>b.exercises.map(e=>'<div class="rc-line"><span>'+esc(e.name)+'</span><b>'+e.sets+(e.sets===1?' set':' sets')+'</b></div>')).join('')+'<button id="rc-start">Start lighter session</button>';
       $('start').onclick=()=>{if(!window.BNB_TC.canStartRecovery?.(day)){ $('status').textContent='A session draft already exists. Review the existing session instead.';return }if(window.BNB_RECOVERY_INTEL.current(tr.history()||[]).kind==='rest'){ $('status').textContent='Recovery changed. Reopen this review.';return }begin(day,light.plan)};
     };
     $('history').innerHTML=`<div class="pe-kicker">Last 7 days</div><h3>${s.count} check-in${s.count===1?'':'s'} · ${s.sessions} routine${s.sessions===1?'':'s'}</h3>
       <p>Average sleep ${s.sleep} h · Readiness ${s.ready} / 5</p>
       ${dates.map(d=>{
         const x=log[d]||{};
         return '<div class="rc-day"><div class="rc-line"><b>'+d.slice(5)+'</b><span>'+sets(d)+' working sets</span><strong>'+(x.ready?esc(x.ready)+'/5':'—')+'</strong></div>'+
          (x.ready?'<small>'+esc(x.sleep)+' h sleep · Soreness '+esc(x.soreness)+' · Fatigue '+esc(x.fatigue)+' · Stress '+esc(x.stress)+'</small>':'')+
          (x.done?.length?'<small>'+esc(x.done.join(' · '))+'</small>':'')+'</div>';
       }).join('')}<button id="rc-progress">View workout progress</button>`;
     $('progress').onclick=()=>{modal.close();document.querySelector('#site-home [data-pe="review"]').click()};
   }
   form.onsubmit=e=>{
     e.preventDefault();const values=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v===''?NaN:Number(v)]));
     if(!window.BNB_RECOVERY_INTEL.valid(values)){ $('status').textContent='Complete each check-in field.';return; }
     if(save(x=>x[date]={...x[date],...values})){
       form.querySelector('button').textContent='Update check-in';$('status').textContent='Check-in saved for today.';window.BNB_TC.renderMlsDay?.();paint();
     }
   };
   const stop=()=>{clearInterval(timer);timer=0};
   const pauseHidden=()=>{if(document.hidden&&timer)$('pause')?.click()};
   document.addEventListener('visibilitychange',pauseHidden);
   function cleanup(){stop();document.removeEventListener('visibilitychange',pauseHidden)}
   modal.addEventListener('close',cleanup,{once:true});
   $('clear').onclick=()=>{
     if(!confirm('Clear all recovery check-ins and routine history for this profile on this device?'))return;
     if(key()!==account)return;
     try{localStorage.removeItem(account)}catch{$('status').textContent='Could not clear diary.';return}
     cleanup();window.BNB_TC.renderMlsDay?.();window.bnbRefreshPerformance?.();open({modal,body,show,begin,today,homeTitle,esc});
   };
   function play(name){
     if(player.querySelector('progress')&&!confirm('Restart with '+name+'?'))return;
     stop();const steps=routines[name];let elapsed=0,start=performance.now(),index=-1;
     player.innerHTML='<h3 aria-live="polite"></h3><p></p><strong></strong><progress max="120" aria-label="Routine elapsed seconds"></progress><div class="pe-actions"><button id="rc-pause">Pause</button><button id="rc-stop">Stop</button></div>';
     const draw=()=>{
       if(!modal.open||!player.isConnected){stop();return}
       if(document.hidden){pauseHidden();return}
       const seconds=(elapsed+performance.now()-start)/1000;
       if(seconds>=120){
         stop();
         const ok=save(x=>{const entry=x[date]||{};x[date]={...entry,done:[...(entry.done||[]),name]}});
         player.textContent=name+' finished.'+(ok?' Saved to your recovery diary.':' Not saved.');paint();return;
       }
       const i=Math.floor(seconds/30);
       if(index!==i){index=i;player.querySelector('h3').textContent=(i+1)+'/4 · '+steps[i][0];player.querySelector('p').textContent=steps[i][1]}
       player.querySelector('strong').textContent=Math.ceil(30-seconds%30)+' s';player.querySelector('progress').value=seconds;
     };
     $('pause').onclick=()=>{if(timer){elapsed+=performance.now()-start;stop();$('pause').textContent='Resume'}else{start=performance.now();timer=setInterval(draw,200);$('pause').textContent='Pause'}};
     $('stop').onclick=()=>{stop();player.replaceChildren()};
     timer=setInterval(draw,200);draw();player.scrollIntoView({block:'nearest'});
   }
   body.querySelectorAll('[data-rc]').forEach(b=>b.onclick=()=>play(b.dataset.rc));
   paint();
 }
 window.BNB_RECOVERY={open,badge,lighter,summary,days};
})();
