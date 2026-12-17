(()=>{
 const $=id=>document.getElementById(id), self=()=>window.BNB_USERS?.getSelf();
 const staff=()=>document.body.classList.contains('staff-portal');
 function group(t){
   if(/invoice|membership|payment|mpesa|billing/.test(t))return 'Billing';
   if(/message|chat/.test(t))return 'Messages';
   if(/workout|program|milestone|class|session|booking|training|waitlist/.test(t))return 'Training';
   return t==='gym_announcement'?'Gym':'Other';
 }
 function match(n,category,unread,query){
   return (!category||group(n.type)===category)&&(!unread||!n.read)&&n.message.toLowerCase().includes(query.trim().toLowerCase());
 }
 function route(link,type){
   if(staff()&&type==='new_message')return 'coach-inbox';
   if(!staff()&&['profile','billing'].includes(link))return 'profile';
   return link;
 }
 let identity='',rows=[],limit=60,epoch=0;
 function reset(){
   epoch++;identity='';rows=[];limit=60;
   $('nc-tools')?.remove();$('notif-bell-list')?.replaceChildren();
   if($('notif-bell-count'))$('notif-bell-count').style.display='none';
 }
 document.addEventListener('bnb-auth-changed',reset);
 function tools(me,reload){
   if(identity===me.id)return;
   reset();identity=me.id;
   const el=document.createElement('div');el.id='nc-tools';
   $('notif-bell-list').before(el);
   el.innerHTML=`<div class="nc-bar"><select id="nc-filter" aria-label="Notification category"><option value="">All alerts</option>${['Messages','Training','Billing','Gym','Other'].map(x=>'<option>'+x+'</option>').join('')}</select><label><input type="checkbox" id="nc-unread"> Unread</label><button id="nc-reload">Refresh</button></div>
    <input id="nc-search" type="search" placeholder="Search loaded alerts" aria-label="Search loaded alerts">
    <div class="nc-bar"><button id="nc-chat">Messages</button>${staff()?'':'<button id="nc-train">Start workout</button><button id="nc-bills">Membership</button>'}</div>
    ${me.roles?.includes('member')&&!staff()?'<details id="nc-settings"><summary>Training &amp; renewal reminders</summary><div>Loading…</div></details>':''}
    ${staff()&&me.roles?.includes('admin')?'<details><summary>Gym announcement</summary><form id="nc-send"><label>All non-suspended, unarchived member accounts<textarea required maxlength="500" rows="3"></textarea></label><button>Review announcement</button><p role="status"></p></form></details>':''}
    <small id="nc-total" role="status"></small>`;
   $('nc-reload').onclick=reload;
   $('nc-filter').onchange=$('nc-unread').onchange=$('nc-search').oninput=filter;
   $('nc-chat').onclick=()=>navigate(staff()?'coach-inbox':'messages');
   if($('nc-train'))$('nc-train').onclick=()=>navigate('session');
   if($('nc-bills'))$('nc-bills').onclick=()=>navigate('profile',true);
   const settings=$('nc-settings');
   if(settings)settings.ontoggle=()=>{if(settings.open&&!settings.querySelector('form'))prefs(settings,me.id)};
   const send=$('nc-send');
   if(send){
     let key='',last='';
     send.onsubmit=async e=>{
       e.preventDefault();
       const area=send.querySelector('textarea'),body=area.value.trim(),msg=send.querySelector('p'),btn=send.querySelector('button');
       if(!body||self()?.id!==me.id||btn.disabled)return;
       if(!confirm('Send to all non-suspended, unarchived member accounts? This may trigger push notifications.\n\n'+body))return;
       if(last!==body){key=crypto.randomUUID();last=body}
       btn.disabled=true;area.readOnly=true;
       try{
         const {data,error}=await bnbClient.rpc('gym_announcement',{body,request_id:key});
         if(error)throw error;
         msg.textContent=data===-1?'Already submitted.':'Sent to '+data+' accounts.';area.value='';last='';
       }catch{msg.textContent='Delivery unconfirmed. Retry here without changing the text to avoid duplicates.'}
       finally{btn.disabled=false;area.readOnly=false}
     };
   }
 }
 async function prefs(panel,id){
   const box=panel.querySelector('div');
   try{
     const {data,error}=await bnbClient.from('member_alerts').select('*').eq('user_id',id).maybeSingle();
     if(!panel.isConnected||id!==self()?.id)return;
     if(error)throw error;
     const p=data||{weekdays:[],at_hour:7};
     box.innerHTML=`<form><p>Workout days · leave all clear to turn off</p><div class="nc-bar">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((d,i)=>'<label><input type="checkbox" name="day" value="'+(i+1)+'" '+(p.weekdays.includes(i+1)?'checked':'')+'>'+d+'</label>').join('')}</div>
      <label>Nairobi time <select name="hour">${Array.from({length:24},(_,h)=>'<option value="'+h+'" '+(p.at_hour===h?'selected':'')+'>'+String(h).padStart(2,'0')+':00</option>').join('')}</select></label>
      <label><input name="milestones" type="checkbox" ${p.milestones?'checked':''}> Training milestones</label>
      <label><input name="renewals" type="checkbox" ${p.renewals?'checked':''}> Renewal · 7 days, 1 day and same day</label>
      <button>Save reminders</button><span role="status"></span></form>`;
     box.querySelector('form').onsubmit=async e=>{
       e.preventDefault();if(self()?.id!==id)return;
       const f=new FormData(e.currentTarget),msg=box.querySelector('span'),btn=box.querySelector('button');
       btn.disabled=true;
       try{
         const res=await bnbClient.from('member_alerts').upsert({user_id:id,weekdays:f.getAll('day').map(Number),at_hour:Number(f.get('hour')),milestones:f.has('milestones'),renewals:f.has('renewals')});
         if(res.error)throw res.error;msg.textContent=' Reminders saved.';
       }catch{msg.textContent=' Save failed. Please retry.'}finally{btn.disabled=false}
     };
   }catch{box.textContent='Settings unavailable. Check the connection and database update 160.'}
 }
 function navigate(key,billing=false){
   $('notif-bell').classList.remove('open');$('notif-bell-btn').setAttribute('aria-expanded','false');
   if(key==='profile'){
     $('account-profile-btn')?.click();
     if(billing)$('pf-membership')?.scrollIntoView({block:'center'});
   }else{
     window.switchSite('gym');window.switchTab(key==='coach-inbox'?'coach':key);
     if(key==='coach-inbox')document.querySelector('#coach-section-switch [data-coach-section="messages"]')?.click();
   }
 }
 function filter(){
   let hits=0;
   $('notif-bell-list').querySelectorAll('.notif-bell-item').forEach((el,i)=>{
     el.hidden=!match(rows[i],$('nc-filter').value,$('nc-unread').checked,$('nc-search').value);
     if(!el.hidden)hits++;
   });
   $('nc-total').textContent=hits+' of '+rows.length+' loaded alerts';
 }
 async function load(me,reload,wire){
   tools(me,reload);const token=++epoch;
   const list=$('notif-bell-list');
   $('nc-total').textContent='Loading…';
   try{
     const {data,error}=await bnbClient.from('notifications').select('*').eq('user_id',me.id).order('created_at',{ascending:false}).order('id').limit(limit+1);
     if(token!==epoch||self()?.id!==me.id)return;
     if(error)throw error;
     rows=data.slice(0,limit);list.replaceChildren();
     for(const n of rows){
       const el=document.createElement('div');el.className='notif-bell-item'+(n.read?'':' unread');
       el.dataset.id=n.id;el.dataset.link=route(n.link_tab,n.type)||'';
       el.tabIndex=0;el.setAttribute('role','button');
       el.onkeydown=e=>{if(e.target===el&&['Enter',' '].includes(e.key)){e.preventDefault();el.click()}};
       const label=document.createElement('small');label.textContent=group(n.type)+' · '+new Date(n.created_at).toLocaleString()+(n.read?'':' · Unread');
       el.append(label,document.createTextNode(n.message));list.append(el);
     }
     wire();filter();
     if(data.length>limit){
       const more=document.createElement('button');more.textContent='Load older alerts';more.className='nc-more';
       more.onclick=()=>{limit+=60;reload()};list.append(more);
     }
   }catch{if(token===epoch)$('nc-total').textContent='Could not refresh alerts. Try again.'}
 }
 window.NotificationCentre={load,group,match,route,navigate};
})();
