(()=>{
 'use strict';
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const cash=n=>'USD '+(n/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
 const cents=n=>Math.round(Number(n)*100);
 function summary(data,today){
   const received=cents(data.received),spent=data.costs.reduce((a,c)=>a+(c.voided?0:cents(c.usd)),0);
   const attention=data.assets.filter(a=>a.state!=='Retired'&&(a.state!=='Available'||(a.due&&a.due<=today)));
   return {received,spent,net:received-spent,attention};
 }
 function directory(users,today){
   const limit=new Date(today+'T00:00:00Z');limit.setUTCDate(limit.getUTCDate()+14);
   const end=limit.toISOString().slice(0,10);
   const people=users.filter(u=>!u.archivedAt&&u.roles);
   const members=people.filter(u=>u.roles.includes('member'));
   const team=people.filter(u=>u.roles.some(r=>['admin','trainer','staff'].includes(r)));
   const active=members.filter(u=>u.mstatus==='active'&&u.status!=='suspended'&&(!u.contractEnd||u.contractEnd>=today));
   return {members,team,active,renewals:active.filter(u=>u.contractEnd&&u.contractEnd<=end),expired:members.filter(u=>u.contractEnd&&u.contractEnd<today)};
 }
 window.GymOwner={summary,directory};
 const $=id=>document.getElementById(id),root=$('gym-owner'),body=$('go-body');
 if(!root)return;
 const admin=()=>{const u=window.BNB_USERS?.getSelf();return u?.roles?.includes('admin')&&u.status!=='suspended'&&!u.archivedAt?u.id:null};
 const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Nairobi'}).format(new Date());
 const cards=rows=>'<div class="go-grid">'+rows.map(([k,v])=>'<div><small>'+esc(k)+'</small><strong>'+esc(v)+'</strong></div>').join('')+'</div>';
 const options=xs=>xs.map(x=>'<option>'+esc(x)+'</option>').join('');
 let generation=0,viewer;
 function sync(){
   const id=admin();
   if(id!==viewer||!id){generation++;root.open=false;body.replaceChildren();viewer=id}
   root.hidden=!id;
   if(id && window.location?.hash==='#admin')root.open=true;
 }
 document.addEventListener('bnb-auth-changed',sync);
 document.addEventListener('bnb-owner-refresh',()=>{sync();if(root.open)people()});
 window.addEventListener('load',sync);sync();
 root.ontoggle=()=>{
   if(!root.open||!admin()||viewer!==admin())return;
   if(!body.childElementCount){
     body.innerHTML=`<div class="go-actions"><button id="go-new">+ Add account</button>
      <button data-page="users">Users &amp; freezes</button><button data-page="billing">Billing</button><button data-page="sessions">Staff schedules</button><button data-page="reports">Reports</button></div>
      <h3>Memberships &amp; team</h3><div id="go-counts"></div>
      <div class="go-actions"><select id="go-filter" aria-label="View accounts"><option value="members">All members</option><option value="active">Active subscriptions</option><option value="renewals">Renewal within 14 days</option><option value="expired">Contract ended</option><option value="team">Staff &amp; trainers</option></select>
      <input type="search" id="go-name" placeholder="Find by name" aria-label="Find by name"></div><div id="go-list"></div>
      <h3>Collections &amp; attendance</h3><div class="go-actions"><input type="month" aria-label="Reporting month" id="go-month" value="${today().slice(0,7)}"><button id="go-refresh">Refresh</button></div>
      <div id="go-report"></div>`;
     $('go-new').onclick=()=>window.BNB_USERS.ownerEdit(null,false);
     body.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>window.switchTab(b.dataset.page));
     $('go-filter').onchange=$('go-name').oninput=people;
     $('go-month').onchange=$('go-refresh').onclick=()=>{people();report()};
     report();
   }
   people();
 };
 function people(){
   if(!admin()||viewer!==admin())return;
   const d=directory(window.BNB_USERS.getAll(),today()),key=$('go-filter').value,q=$('go-name').value.trim().toLowerCase();
   $('go-counts').innerHTML=cards([['Active plans',d.active.length],['Renewals · 14d',d.renewals.length],['Ended',d.expired.length],['Team accounts',d.team.length]]);
   const team=key==='team';
   const matches=d[key].filter(u=>(u.fullName||'').toLowerCase().includes(q));
   $('go-list').innerHTML=matches.map(u=>{
     const meta=team?[u.roles.join(', '),u.status,u.roles.includes('trainer')?d.active.filter(m=>m.trainerId===u.id).length+' active clients':'']:
      [u.plan||'No plan',u.mstatus,u.contractEnd||'No end date',u.autoRenew?'Auto-renew on':'Manual renewal',u.status==='suspended'?'Suspended':''];
     return '<button data-person="'+esc(u.id)+'"><b>'+esc(u.fullName)+'</b><small>'+esc(meta.filter(Boolean).join(' · '))+'</small></button>';
   }).join('')||'<p>No matching accounts.</p>';
   $('go-list').onclick=e=>{const b=e.target.closest('[data-person]');if(b)window.BNB_USERS.ownerEdit(b.dataset.person,!team)};
 }
 async function report(section){
   const token=++generation,month=$('go-month').value,box=$('go-report');
   const valid=()=>token===generation&&viewer&&viewer===admin();
   if(!valid())return;
   if(!/^\d{4}-\d{2}$/.test(month)){box.textContent='Choose a month.';return}
   box.textContent='Loading gym records…';
   try{
     const {data,error}=await bnbClient.rpc('gym_overview',{first_day:month+'-01'});
     if(!valid())return;
     if(error||!data)throw error;
     const day=today(),n=summary(data,day);
     box.innerHTML=cards([['Payments received',cash(n.received)],['Expenses',cash(n.spent)],['Cash difference',cash(n.net)],['Check-ins',data.visits],['Unique visitors',data.visitors]])+
     `<p>USD payments less recorded expenses. Record payroll separately from the KES trainer ledger.</p>
      <details id="go-cost"><summary>Expenses · ${data.costs.filter(c=>!c.voided).length}</summary>
       <form><label>Date<input name="spent" type="date" required max="${day}" value="${day}"></label><label>Category<select name="category">${options(['Rent','Payroll','Utilities','Maintenance','Supplies','Other'])}</select></label>
       <label>Receipt or reference<input name="reference" required minlength="2" maxlength="80"></label><label>USD<input name="usd" required type="number" step=".01" min=".01" max="9999999999.99"></label><button>Add expense</button></form>
       <p role="status"></p>${data.costs.map(c=>'<div class="go-row">'+esc(c.spent+' · '+c.category+' · '+c.reference+' · '+cash(cents(c.usd)))+(c.voided?' · Voided':' <button data-void="'+esc(c.id)+'">Void</button>')+'</div>').join('')||'No expenses this month.'}</details>
      <details id="go-asset"><summary>Equipment today · ${data.assets.length} items · ${n.attention.length} need attention</summary>
       <form><label>Asset tag<input name="tag" required maxlength="40"></label><label>Equipment<input name="label" required maxlength="100"></label>
       <label>Status<select name="state">${options(['Available','Service','Out of order','Retired'])}</select></label><label>Next service<input type="date" name="due"></label>
       <label>Maintenance notes<input name="notes" maxlength="300"></label><button id="go-save">Add equipment</button><button type="reset">Clear</button></form><p role="status"></p>
       ${data.assets.map(a=>'<div class="go-row">'+(n.attention.includes(a)?'<b>Needs attention · </b>':'')+esc([a.tag,a.label,a.state,a.due?'Service '+a.due:'',a.notes].filter(Boolean).join(' · '))+' <button data-edit="'+esc(a.id)+'">Edit</button></div>').join('')||'No equipment recorded.'}</details>`;
     const download=document.createElement('button');
     download.textContent='Download monthly summary';
     download.onclick=()=>{
       if(!valid())return;
       window.bnbReportFile('gym-'+month,{month,currency:'USD',received:n.received/100,
         expenses:n.spent/100,difference:n.net/100,checkIns:data.visits,uniqueVisitors:data.visitors,
         costs:data.costs.map(({spent,category,reference,usd,voided})=>({spent,category,reference,usd,voided}))});
     };
     box.prepend(download);
     if(typeof section==='string'&&$(section))$(section).open=true;
     let busy=false,editing=null;
     async function write(area,request,date){
       if(busy||!valid())return;
       busy=true;const msg=$(area).querySelector('[role=status]');msg.textContent='Saving…';
       try{
         const result=await request.select('id').single();
         if(!valid())return;
         if(result.error||!result.data)throw result.error;
         if(date)$('go-month').value=date.slice(0,7);
         report(area);
       }catch{if(valid())msg.textContent='Save unconfirmed. Refresh and check the reference or tag before retrying.'}
       finally{busy=false}
     }
     const cost=$('go-cost').querySelector('form'),asset=$('go-asset').querySelector('form');
     cost.onsubmit=e=>{e.preventDefault();const c=Object.fromEntries(new FormData(cost));c.reference=c.reference.trim();write('go-cost',bnbClient.from('gym_costs').insert(c),c.spent)};
     box.querySelectorAll('[data-void]').forEach(b=>b.onclick=()=>{
       if(confirm('Void this expense and retain its history?'))write('go-cost',bnbClient.from('gym_costs').update({voided:true}).eq('id',b.dataset.void));
     });
     asset.onreset=()=>{editing=null;asset.elements.tag.readOnly=false;$('go-save').textContent='Add equipment'};
     box.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{
       editing=data.assets.find(a=>a.id===b.dataset.edit);
       for(const key of ['tag','label','state','due','notes'])asset.elements[key].value=editing[key]||'';
       asset.elements.tag.readOnly=true;$('go-save').textContent='Save changes';asset.elements.label.focus();
     });
     asset.onsubmit=e=>{
       e.preventDefault();const a=Object.fromEntries(new FormData(asset));a.due=a.due||null;a.tag=a.tag.trim().toUpperCase();
       const db=bnbClient.from('gym_assets');
       if(editing){delete a.tag;write('go-asset',db.update(a).eq('id',editing.id))}
       else write('go-asset',db.insert(a));
     };
   }catch{if(valid())box.textContent='Records unavailable. Check the connection, admin access and database migration 159, then refresh.'}
 }
})();
