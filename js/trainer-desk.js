(()=>{
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const $=id=>document.getElementById(id),self=()=>window.BNB_USERS?.getSelf();
 const money=cents=>'KES '+(cents/100).toLocaleString('en-KE',{maximumFractionDigits:2});
 function totals(rows,month){
   let earned=0,paid=0,balance=0;
   for(const x of rows){
     if(x.voided)continue;
     const n=Math.round(Number(x.amount)*100);
     if(!Number.isSafeInteger(n)||n<=0||!['earned','paid'].includes(x.kind))continue;
     balance+=x.kind==='earned'?n:-n;
     if(x.day.slice(0,7)===month){if(x.kind==='earned')earned+=n;else paid+=n}
   }
   return {earned,paid,balance};
 }
 function profile(u,visits,assessments,today,end){
   return {...u,visits,assessment:assessments[0]?.date||'',quiet:visits===0,expiring:!!u.contractEnd&&u.contractEnd>=today&&u.contractEnd<=end,
    expired:!!u.contractEnd&&u.contractEnd<today,unassessed:!assessments.length};
 }
 function workouts(history,id,today){
   return history.filter(h=>h.memberId===id&&h.dateIso&&h.dateIso<=today).map(h=>{
     const lifts=(h.exercises||[]).map(e=>({name:e.name,sets:(e.sets||[]).filter(s=>s.done&&s.type!=='w')})).filter(e=>e.sets.length);
     return {day:h.dateIso,lifts,count:lifts.reduce((n,e)=>n+e.sets.length,0)};
   }).filter(h=>h.count).sort((a,b)=>b.day.localeCompare(a.day));
 }
 const metrics=values=>'<div class="td-metrics">'+values.map(([n,label])=>'<div><b>'+esc(n)+'</b><small>'+esc(label)+'</small></div>').join('')+'</div>';
 let view='',selected='',generation=0;
 function mount(ctx){
   const root=$('trainer-desk'),me=self();
   if(!root)return;
   if(!me||me.status==='suspended'||me.archivedAt||!ctx.trainer||!(me.roles||[]).some(x=>['admin','trainer'].includes(x))){reset();return}
   const trainer=ctx.trainer,admin=me.roles.includes('admin');
   if(me.roles.includes('trainer')&&!admin&&trainer!==me.id){reset();return}
   const identity=me.id+'/'+trainer;
   if(identity!==view){
     reset();view=identity;
     root.innerHTML=`<div class="pe-kicker">Trainer dashboard · ${esc(ctx.name)}</div>
       <div class="pe-actions">${[['roster','Appointments'],['session','Live session'],['messages','Messages'],['feedback','Feedback']].map(([k,l])=>'<button data-desk="'+k+'">'+l+'</button>').join('')}</div>
       <details id="td-book"><summary>Next seven days</summary><div id="td-agenda"></div></details>
       <details id="td-pay" ${admin||trainer===me.id?'':'hidden'}><summary>Earnings &amp; payouts</summary><label>Statement month<input type="month" id="td-month" value="${ctx.today.slice(0,7)}"></label><button id="td-refresh">Refresh statement</button><div id="td-ledger"></div></details>
       <div id="td-summary"></div>
       <div class="td-controls"><input id="td-find" type="search" placeholder="Find a client" aria-label="Client name">
       <select id="td-filter" aria-label="Follow-up filter"><option value="">All clients</option><option value="quiet">No visits · 7 days</option><option value="expiring">Renewal within 14 days</option><option value="expired">Contract ended</option><option value="unassessed">No assessment</option></select></div>
       <div id="td-results"></div><div id="td-client"></div>`;
     if(admin||trainer===me.id){
       const showPay=()=>ledger($('td-person')?.value||trainer,admin,ctx.today);
       if(admin){
         const picker=document.createElement('select');picker.id='td-person';picker.setAttribute('aria-label','Statement trainer');
         for(const t of window.BNB_USERS.getTrainers())picker.add(new Option(t.fullName||t.name||t.id,t.id,false,t.id===trainer));
         $('td-month').parentElement.before(picker);picker.onchange=showPay;
       }
       $('td-pay').ontoggle=()=>{if(view===identity&&$('td-pay')?.open)showPay()};
       $('td-refresh').onclick=showPay;$('td-month').onchange=showPay;
     }
   }
   const U=window.BNB_USERS;
   const clients=U.getMembers().filter(u=>ctx.ids.includes(u.id)&&u.id!==trainer).map(u=>profile(u,U.getWeeklyVisitCounts(u.id,1)[0],U.getAssessments(u.id),ctx.today,ctx.until)).sort((a,b)=>a.fullName.localeCompare(b.fullName));
   $('td-agenda').innerHTML=ctx.agenda.map(x=>'<div class="td-line"><b>'+esc(x.date.slice(5))+' · '+esc(x.time)+'</b> '+esc(x.label)+' · '+esc(x.meta)+'</div>').join('')||'<p>No scheduled appointments or classes.</p>';
   $('td-summary').innerHTML=metrics([[clients.length,'Clients'],[clients.filter(u=>u.quiet).length,'No visits · 7d'],[clients.filter(u=>u.expiring).length,'Renewal · 14d'],[clients.filter(u=>u.unassessed).length,'No assessment']]);
   function list(){
     const query=$('td-find').value.toLowerCase().trim(),flag=$('td-filter').value;
     const matches=clients.filter(u=>(!flag||u[flag])&&u.fullName.toLowerCase().includes(query));
     $('td-results').innerHTML=matches.map(u=>'<button data-client-id="'+esc(u.id)+'" aria-pressed="'+(selected===u.id)+'"><b>'+esc(u.fullName)+'</b><small>'+u.visits+' visits · '+esc(u.mstatus||'No status')+' · '+esc(u.contractEnd||'No end date')+'</small></button>').join('')||'<p>No clients match.</p>';
   }
   function detail(){
     const u=clients.find(c=>c.id===selected),box=$('td-client');
     if(!u){selected='';box.replaceChildren();return}
     const sessions=workouts(window.BNB_TC?.memberHistory(u)||[],u.id,ctx.today);
     const recent=sessions.filter(h=>h.day>=ctx.since);
     box.innerHTML=`<article><h3>${esc(u.fullName)}</h3>
      <p>${esc(u.plan||'No membership plan')} · ${esc(u.mstatus)} · Ends ${esc(u.contractEnd||'—')}<br>Latest assessment · ${esc(u.assessment||'None recorded')}</p>
      ${metrics([[new Set(recent.map(h=>h.day)).size,'Workout days · 28d'],[recent.reduce((a,h)=>a+h.count,0),'Work sets · 28d'],[u.visits,'Gym visits · 7d']])}
      <div class="pe-actions">${[['charts','Performance'],['assess','Assessments'],['program','Workout plan'],['mealplans','Nutrition'],['message','Message'],['roster','Appointments']].map(([k,l])=>'<button data-desk="'+k+'">'+l+'</button>').join('')}</div>
      <details><summary>Workout history · ${sessions.length} logs</summary>${sessions.map(h=>'<details><summary>'+esc(h.day)+' · '+h.count+' sets</summary>'+h.lifts.map(e=>'<p><b>'+esc(e.name)+'</b> · '+e.sets.map(s=>esc(s.wt||'BW')+' × '+esc(s.reps||'—')).join(' / ')+'</p>').join('')+'</details>').join('')||'<p>No working sets logged.</p>'}</details>
      </article>`;
   }
   $('td-find').oninput=$('td-filter').onchange=()=>{selected='';list();detail()};
   root.onclick=e=>{
     const b=e.target.closest('button');if(!b||view!==identity||self()?.id!==me.id)return;
     if(b.dataset.clientId){selected=b.dataset.clientId;list();detail();$('td-client').scrollIntoView({block:'nearest'});return}
     if(!b.dataset.desk)return;
     ctx.action(b.dataset.desk,selected);
   };
   list();detail();
 }
 async function ledger(person,admin,today){
   const box=$('td-ledger'),month=$('td-month').value,token=++generation;
   box.textContent='Loading statement…';
   if(!/^\d{4}-\d{2}$/.test(month)){box.textContent='Choose a month.';return}
   let res;
   try{res=await bnbClient.rpc('trainer_statement',{person})}
   catch{if(token===generation)box.textContent='Could not load the statement. Reconnect and refresh.';return}
   if(token!==generation||!box.isConnected)return;
   if(res.error){box.textContent='Statement unavailable. Check access, connection and migration 158.';return}
   const rows=res.data||[],n=totals(rows,month);
   box.innerHTML=metrics([[money(n.earned),'Earned this month'],[money(n.paid),'Paid this month'],[money(n.balance),'All-time balance']])+
     '<p>Amounts entered by an administrator. Appointments alone do not count as earnings.</p>'+
     (admin?`<form id="td-entry"><label>Entry<select name="category"><option value="earned">Earnings</option><option value="paid">Payout already made</option></select></label>
      <label>Date<input name="work_day" type="date" value="${today}" max="${today}" required></label>
      <label>KES<input name="kes" type="number" min="0.01" step="0.01" max="9999999999.99" required></label>
      <label>Unique reference<input name="ref" minlength="2" maxlength="90" required></label><button>Record entry</button></form>`:'')+
     '<p role="status"></p>'+rows.filter(x=>x.day.startsWith(month+'-')).map(x=>'<div class="td-line">'+esc(x.day)+' · '+esc(x.reference)+' · '+esc(x.kind)+' · '+money(Math.round(x.amount*100))+(x.voided?' · Voided':admin?'<button data-void="'+esc(x.id)+'">Void</button>':'')+'</div>').join('');
   const download=document.createElement('button');
   download.textContent='Download monthly statement';
   download.onclick=()=>{
     if(token!==generation || !self() || self().status==='suspended' || !(self().id===person || self().roles.includes('admin')))return;
     window.bnbReportFile('trainer-'+month,{month,currency:'KES',earned:n.earned/100,paid:n.paid/100,
       outstandingAllTime:n.balance/100,entries:rows.filter(x=>x.day.startsWith(month+'-')).map(({day,kind,reference,amount,voided})=>({day,kind,reference,amount,voided}))});
   };
   box.prepend(download);
   async function save(fn,args,b){
     if(token!==generation||!admin||b.disabled||!self()?.roles?.includes('admin')||self().status==='suspended')return;
     b.disabled=true;
     let r;
     try{r=await bnbClient.rpc(fn,args)}
     catch{if(token===generation)box.querySelector('[role=status]').textContent='Save unconfirmed. Refresh and check the reference before retrying.';return}
     if(token!==generation)return;
     if(r.error||!r.data){b.disabled=false;box.querySelector('[role=status]').textContent='Entry not saved. Check reference, date and permissions.';return}
     if(args.work_day)$('td-month').value=args.work_day.slice(0,7);
     ledger(person,admin,today);
   }
   if(!admin)return;
   $('td-entry').onsubmit=e=>{
     e.preventDefault();const f=e.currentTarget,args=Object.fromEntries(new FormData(f));
     if(confirm('Record '+args.category+' · KES '+args.kes+' for '+window.BNB_USERS.getName(person)+'? No money will be transferred.'))save('record_trainer_entry',{person,...args},f.querySelector('button'));
   };
   box.querySelectorAll('[data-void]').forEach(b=>b.onclick=()=>{if(confirm('Void this entry? It will remain in the history.'))save('void_trainer_entry',{entry:b.dataset.void},b)});
 }
 function reset(){generation++;view='';selected='';$('trainer-desk')?.replaceChildren()}
 document.addEventListener('bnb-auth-changed',reset);
 window.BNB_DESK={mount,totals,workouts,profile};
})();
