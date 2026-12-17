(()=>{
 const preset=(name,work,rest,cycles,sets,restBetweenSets,description,between=true)=>({name,work,rest,cycles,sets,restBetweenSets,description,between,prep:10,cooldown:0});
 const presets={
 swings:preset('Kettlebell swings',20,10,8,5,60,'10s prep · 20s work / 10s rest × 8 · 5 sets · 60s between sets'),
 row:preset('HIIT rower',180,60,4,1,0,'10s prep · 4 × 3 minutes · 60s between efforts'),
 emom:preset('EMOM',60,0,10,1,0,'10s prep · 10 one-minute rounds'),
 hiit:preset('HIIT',40,20,8,1,0,'10s prep · 40s work / 20s rest × 8'),
 tabata:preset('Tabata',20,10,8,1,0,'10s prep · 20s work / 10s rest × 8 including final recovery',false)
 };
 function watch(now){
   let base=0,at=null;
   return {start(){if(at===null)at=now()},elapsed(){return base+(at===null?0:now()-at)},pause(){base=this.elapsed();at=null},reset(){base=0;at=null},running:()=>at!==null};
 }
 function format(ms){
   const t=Math.floor(Math.max(0,ms)/100);
   return String(Math.floor(t/600)).padStart(2,'0')+':'+String(Math.floor(t/10)%60).padStart(2,'0')+'.'+t%10;
 }
 function series(history,id,today){
   const lifts=new Map();
   for(const h of history){
     if(h.memberId!==id||!h.dateIso||h.dateIso>today)continue;
     for(const ex of h.exercises||[]){
       const name=String(ex.name||'').trim();if(!name)continue;
       for(const s of ex.sets||[]){
         if(!s?.done||s.type==='w')continue;
         const load=String(s.wt).trim().replace(',','.').match(/^(\d+(?:\.\d+)?)\s*(kg|lbs?)?$/i);
         const reps=Number(s.reps);
         if(!load||!Number(load[1])||!Number.isInteger(reps)||reps<1)continue;
         const wt=Number(load[1])*(/^lb/i.test(load[2]) ? 0.45359237 : 1);
         if(!lifts.has(name))lifts.set(name,new Map());
         const days=lifts.get(name),old=days.get(h.dateIso);
         if(!old||wt>old.wt||wt===old.wt&&reps>old.reps)days.set(h.dateIso,{date:h.dateIso,wt,reps});
       }
     }
   }
   return new Map([...lifts].map(([k,v])=>[k,[...v.values()].sort((a,b)=>b.date.localeCompare(a.date))]));
 }
 window.TrainingTools={presets,watch,format,series};
 if(typeof document==='undefined')return;
 const $=id=>document.getElementById('tt-'+id);
 const clock=watch(()=>performance.now());
 let done=false,count=0,prev=0,tick;
 const limit=()=>$('mode').value==='Stopwatch'?Infinity:Number($('duration').value)*1000;
 function draw(){
   const t=clock.elapsed(),max=limit();
   if(!done&&clock.running()&&t>=max){
     done=true;clock.pause();clearInterval(tick);window.playTone?.(1200,.4);
   }
   $('time').textContent=format(max===Infinity?t:Math.ceil((max-t)/100)*100);
   $('state').textContent=(done?'Finished':clock.running()?'Running':t?'Paused':'Ready')+($('mode').value==='AMRAP'?' · '+count+' rounds':'');
   $('run').textContent=done?'Finished':clock.running()?'Pause':t?'Resume':'Start';
   $('run').disabled=done;
   $('lap').disabled=!clock.running();
   $('mode').disabled=$('duration').disabled=clock.running()||t>0;
 }
 function reset(){
   clearInterval(tick);clock.reset();count=0;prev=0;done=false;
   $('limit').hidden=$('mode').value==='Stopwatch';
   $('lap').hidden=$('mode').value==='Countdown';
   $('lap').textContent=$('mode').value==='AMRAP'?'+ Round':'Lap';
   $('splits').replaceChildren();draw();
 }
 $('mode').onchange=$('reset').onclick=reset;$('duration').oninput=draw;
 $('run').onclick=()=>{
   if(clock.running()){draw();clock.pause();clearInterval(tick)}
   else{
     if(limit()!==Infinity&&(!$('duration').reportValidity()||limit()<1000))return;
     window.playTone?.(700,.06);clock.start();tick=setInterval(draw,80);
   }
   draw();
 };
 $('lap').onclick=()=>{
   draw();if(!clock.running())return;
   const t=clock.elapsed(),li=document.createElement('li');
   li.textContent=(++count)+' · '+format(t-prev)+' split · '+format(t)+' elapsed';
   $('splits').prepend(li);prev=t;draw();
 };
 reset();
 function estimate(){
   const wt=Number($('load').value),reps=Number($('reps').value);
   const est=wt>0&&Number.isInteger(reps)&&window.BNB_LIFT.e1rm(wt,reps);
   $('estimate').textContent=est?'Estimated 1RM · '+est.toFixed(1)+' '+$('unit').value+' · Epley formula':'Enter a positive load and 1–12 whole reps.';
 }
 for(const k of ['load','unit','reps'])$(k).oninput=estimate;
 estimate();
 let lifts=new Map();
 function trend(){
   const list=lifts.get($('lift').value),root=$('trend');root.replaceChildren();
   const line=t=>{const p=document.createElement('p');p.textContent=t;root.append(p)};
   if(!list)return line('Complete and save a weighted set to see your progression.');
   const lo=Number($('min').value),hi=Number($('max').value);
   if(!Number.isInteger(lo)||!Number.isInteger(hi)||lo<1||hi>99||lo>hi)return line('Choose an ordered rep range from 1 to 99.');
   const last=list[0],next=window.BNB_PLUS.suggest(last,lo+'–'+hi);
   line('Next target · '+Number(next.wt.toFixed(2))+' kg × '+next.reps+' · '+next.why);
   if(list.length>1){
     const d=last.wt-list[1].wt;
     line('Change since previous training day · '+(d>0?'+':'')+Number(d.toFixed(2))+' kg · '+(last.reps-list[1].reps)+' reps');
   }
   line('Heaviest completed working set per day · latest 12 days');
   for(const x of list.slice(0,12)){
     const est=window.BNB_LIFT.e1rm(x.wt,x.reps);
     line(x.date+' · '+Number(x.wt.toFixed(2))+' kg × '+x.reps+(est?' · Est. max '+est.toFixed(1)+' kg':''));
   }
 }
 for(const k of ['lift','min','max'])$(k).oninput=trend;
 function refresh(){
   const old=$('lift').value,uid=window.BNB_USERS?.getSelf()?.id||'guest';
   lifts=series(window.BNB_TRAINING.history()||[],uid,window.BNB_TC.localIsoDate());
   $('lift').replaceChildren();for(const name of [...lifts.keys()].sort())$('lift').add(new Option(name,name));
   if(lifts.has(old))$('lift').value=old;
   trend();
   const rest=$('rest');rest.innerHTML=window.BNB_REST.settingsHtml();window.BNB_REST.wireSettings(rest);
 }
 window.TrainingTools.refresh=refresh;
 document.addEventListener('member-history-ready',refresh);
 document.addEventListener('bnb-auth-changed',()=>{reset();$('load').value='';estimate();refresh()});
 document.querySelectorAll('[data-training-tools]').forEach(b=>b.onclick=()=>{
   window.switchSite('gym');window.switchTab('tools');document.querySelector('[data-tools-page="timers"]').click();
 });
 $('nav').querySelectorAll('[data-tt]').forEach(b=>b.onclick=()=>{
   for(const btn of $('nav').querySelectorAll('[data-tt]')){
     const active=btn===b;btn.setAttribute('aria-pressed',String(active));$(btn.dataset.tt).hidden=!active;
   }
   if(b.dataset.tt==='strength')refresh();
 });
 $('presets').querySelectorAll('button').forEach(b=>b.onclick=()=>window.loadTrainingPreset(presets[b.dataset.preset]));
})();
