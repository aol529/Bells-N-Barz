(()=>{
 const self=()=>window.BNB_USERS?.getSelf()?.id;
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function weekly(first,slots,add){
   const ids=[first.id];
   for(let i=1;i<8;i++){
     const slot=slots.find(s=>s.status==='open'&&s.trainerId===first.trainerId&&s.date===add(first.date,i*7)&&s.startTime===first.startTime&&s.duration===first.duration);
     if(!slot)break;
     ids.push(slot.id);
   }
   return ids;
 }
 function status(p,today){return p.done?'Completed':p.day<today?'Missed':p.day===today?'Today':'Upcoming'}
 function items(rows,id,from,to){
   return rows.filter(p=>p.user_id===id&&p.day>=from&&p.day<=to).map(p=>({kind:p.kind,date:p.day,time:p.starts.slice(0,5),plan:p,sl:{duration:p.minutes}}));
 }
 let rows=[],user='',version=0,state='',hours='',dialog;
 function reset(){version++;rows=[];user='';state='';dialog?.close();dialog?.remove();dialog=null}
 document.addEventListener('bnb-auth-changed',()=>{if(self()!==user){reset();document.querySelectorAll('[data-personal],.pc-wrap').forEach(el=>el.remove())}});
 async function load(render){
   const id=self();if(!id)return;
   if(user!==id)reset();
   user=id;const token=++version;state='Loading personal plans…';
   try{
     const [plans,gym]=await Promise.all([bnbClient.from('calendar_plans').select('*').eq('user_id',id).order('day',{ascending:false}),bnbClient.from('app_config').select('value').eq('key','gym_hours').maybeSingle()]);
     if(token!==version||id!==self())return;
     hours=gym.data?.value||'Ask reception for opening hours.';
     if(plans.error)throw plans.error;
     rows=plans.data;state='';
   }catch{if(token!==version)return;state='Could not refresh personal plans. Check connection and database update 161.'}
   render();
 }
 function card(it,today){
   const p=it.plan;
   return '<article class="cal-item pc-'+p.kind+'" data-personal="'+p.id+'" draggable="'+!p.done+'"><div class="cal-time">'+it.time+' · '+p.minutes+' min</div><div class="cal-title">'+esc(p.title)+'</div><div class="cal-meta">'+(p.kind==='recovery'?'Recovery':'Workout')+' · '+status(p,today)+'</div><div class="cal-actions"><button class="btn2" data-plan-edit="'+p.id+'">Edit / move</button><button class="btn2" data-plan-done="'+p.id+'">'+(p.done?'Undo':'Complete')+'</button>'+(p.kind==='workout'&&!p.done?'<button class="btn2" data-plan-start>Start workout</button>':'')+'</div></article>';
 }
 function header(){
   return '<div class="pc-wrap"><div class="pc-tools"><button class="btn2 primary" data-plan-add>+ Plan a day</button><button class="btn2" data-plan-refresh>Refresh</button><span class="pc-workout">Workout</span><span class="pc-recovery">Recovery</span></div><details><summary>Gym hours</summary><p>'+esc(hours||'Loading…')+'</p></details><div role="status">'+esc(state)+'</div></div>';
 }
 function wire(root,{today,render,show,toast,range}){
   const id=self();if(!id)return;
   if(user!==id)load(render);
   let busy=false;
   async function save(p,data,remove=false){
     if(id!==self()||busy)return;
     busy=true;
     try{
       const db=bnbClient.from('calendar_plans');
       const q=p?(remove?db.delete():db.update(data)).eq('user_id',id).eq('id',p.id):db.insert({...data,user_id:id});
       const result=await q.select('id').single();
       if(result.error)throw result.error;
       if(id!==self())return;
       dialog?.close();if(data.day)show(data.day);
       await load(render);
     }catch{
       if(dialog?.open)dialog.querySelector('output').textContent='Save unconfirmed. Refresh the calendar before retrying.';
       else toast('Could not confirm the change. Refresh and try again.');
     }finally{busy=false}
   }
   function edit(p){
     dialog?.remove();dialog=document.createElement('dialog');dialog.className='pc-modal';
     const date=p?.day||(range.from<=today&&today<=range.to?today:range.start);
     dialog.innerHTML=`<form><h2>${p?'Edit plan':'Plan a day'}</h2>
      <label>Type<select name="kind"><option value="workout">Workout</option><option value="recovery">Recovery</option></select></label>
      <label>Title<input name="title" required maxlength="80" placeholder="Leg day, mobility or rest"></label>
      <label>Date<input name="day" type="date" required value="${date}"></label>
      <label>Start time<input type="time" name="starts" required value="${p?.starts.slice(0,5)||'07:00'}"></label>
      <label>Minutes<input type="number" name="minutes" required min="5" max="480" value="${p?.minutes||45}"></label>
      <output></output><div class="pc-tools"><button class="btn2 primary">Save</button><button class="btn2" type="button" data-close>Cancel</button>${p?'<button type="button" class="btn2" data-remove>Delete</button>':''}</div></form>`;
     document.body.append(dialog);const form=dialog.querySelector('form');
     if(p){
       form.elements.kind.value=p.kind;form.elements.title.value=p.title;
       form.querySelector('[data-remove]').onclick=()=>{if(confirm('Delete this personal plan?'))save(p,{},true)};
     }
     form.querySelector('[data-close]').onclick=()=>dialog.close();
     form.onsubmit=e=>{
       e.preventDefault();const data=Object.fromEntries(new FormData(form));data.title=data.title.trim();
       if(!data.title){dialog.querySelector('output').textContent='Enter a title.';return}
       if(p?.done&&data.day>today)data.done=false;
       save(p,data);
     };
     dialog.showModal();
   }
   root.querySelector('[data-plan-add]').onclick=()=>edit();
   root.querySelector('[data-plan-refresh]').onclick=()=>load(render);
   root.querySelectorAll('[data-plan-start]').forEach(b=>b.onclick=()=>window.switchTab('session'));
   root.querySelectorAll('[data-plan-edit]').forEach(b=>b.onclick=()=>edit(rows.find(p=>p.id===b.dataset.planEdit)));
   root.querySelectorAll('[data-plan-done]').forEach(b=>b.onclick=()=>{
     const p=rows.find(x=>x.id===b.dataset.planDone);if(p)save(p,{done:!p.done});
   });
   let drag;
   root.querySelectorAll('[data-personal]').forEach(el=>{
     el.ondragstart=e=>{drag=rows.find(p=>p.id===el.dataset.personal&&!p.done);if(drag)e.dataTransfer.setData('text/plain',drag.id)};
     el.ondragend=()=>{drag=null};
   });
   root.querySelectorAll('[data-cal-day]').forEach(day=>{
     day.addEventListener('dragover',e=>{if(drag)e.preventDefault()});
     day.addEventListener('drop',e=>{
       if(!drag)return;e.preventDefault();
       const data={day:day.dataset.calDay};if(day.dataset.calHour)data.starts=day.dataset.calHour+':00';
       save(drag,data);drag=null;
     });
   });
 }
 window.MemberCalendar={weekly,status,items,header,card,wire,load,entries:(from,to)=>items(rows,self(),from,to)};
})();
