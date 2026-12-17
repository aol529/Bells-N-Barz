(()=>{
 const $=id=>document.getElementById(id),me=()=>window.BNB_USERS?.getSelf()?.id;
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const row=(a,b)=>'<div class="mp-line"><b>'+esc(a)+'</b><span>'+esc(b)+'</span></div>';
 function logs(list,id,today){
   return list.filter(h=>h.memberId===id&&h.dateIso&&h.dateIso<=today).map(h=>({...h,
    exercises:(h.exercises||[]).map(e=>({...e,sets:(e.sets||[]).filter(s=>s?.done&&s.type!=='w')})).filter(e=>e.sets.length)
   })).filter(h=>h.exercises.length).sort((a,b)=>b.dateIso.localeCompare(a.dateIso));
 }
 function statement(invoices,payments,id){
   const paid=new Map(),receipts=payments.filter(p=>p.user_id===id);
   for(const p of receipts)paid.set(p.invoice_id,(paid.get(p.invoice_id)||0)+Math.round(p.amount*100));
   return {receipts,bills:invoices.filter(i=>i.user_id===id).map(i=>({...i,due:i.voided?0:Math.max(0,Math.round(i.amount*100)-(paid.get(i.id)||0))}))};
 }
 let owner,refresh;
 document.addEventListener('member-history-ready',()=>refresh?.());
 document.addEventListener('bnb-auth-changed',()=>{
   if(owner&&owner!==me()){refresh=null;owner=null;$('mp-snapshot')?.remove();$('pf-membership')?.remove()}
 });
 function mount(user){
   const id=user.id,host=$('mp-body'),box=$('mp-statement');
   if(!host||!box)return;
   owner=id;
   const valid=()=>host.isConnected&&me()===id;
   host.innerHTML=`<div id="mp-measures">Loading measurements…</div>
    <div class="pf-row-btns"><button class="btn2 small" data-tool="weight">Log measurements</button><button class="btn2 small" data-tool="photos">Private photos</button><button class="btn2 small" id="mp-plan">Membership ↓</button></div>
    <div id="mp-training"></div><p role="status"></p>`;
   $('mp-plan').onclick=()=>$('pf-membership').scrollIntoView({block:'center'});
   host.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>{
     if(!valid())return;
     window.switchSite('gym');window.switchTab('me');
     document.querySelector('[data-me-section="'+b.dataset.tool+'"]')?.click();
   });
   refresh=()=>{
     if(!valid()||!window.BNB_TC)return;
     const tc=window.BNB_TC,h=logs(tc.memberHistory(user),id,tc.localIsoDate());
     const best=window.BNB_LIFT?Object.values(tc.bestsFrom(h)).sort((a,b)=>b.wtDate.localeCompare(a.wtDate)):[];
     const target=$('mp-training');
     target.innerHTML='<details><summary>Personal records · '+best.length+'</summary>'+
       (best.map(x=>row(x.name,x.wt+' kg × '+x.wtReps+' · '+x.wtDate)).join('')||'Complete a weighted set to record a best lift.')+
       '</details><details><summary>Training history · '+h.length+' logs</summary><input type="search" placeholder="Find an exercise or date" aria-label="Filter training history"><div class="mp-scroll"></div></details>';
     const input=target.querySelector('input');
     input.oninput=()=>{
       const q=input.value.toLowerCase().trim();
       target.querySelector('.mp-scroll').innerHTML=h.filter(x=>x.dateIso.includes(q)||x.exercises.some(e=>String(e.name).toLowerCase().includes(q))).map(x=>'<details><summary>'+esc(x.dateIso)+' · '+x.exercises.length+' exercises</summary>'+x.exercises.map(e=>row(e.name,e.sets.map(s=>(s.wt||'BW')+' × '+(s.reps||'—')).join(' / '))).join('')+'</details>').join('')||'<p>No matching completed sets.</p>';
     };
     input.oninput();
   };
   refresh();if(!window.BNB_TC)window.addEventListener('load',refresh,{once:true});
   async function latest(table,key,label,unit){
     try{
       const {data,error}=await bnbClient.from(table).select('date,'+key).eq('user_id',id).not(key,'is',null).order('date',{ascending:false}).limit(1);
       if(!error)return row(label,data[0]?data[0][key]+unit+' · '+data[0].date:'No entry yet');
     }catch{}
     return row(label,'Unavailable');
   }
   Promise.all([latest('weight_log','weight','Weight',' kg'),latest('body_measurements','waist_cm','Waist',' cm')]).then(parts=>{if(valid())$('mp-measures').innerHTML=parts.join('')});
   async function plans(){
     if(!valid())return;
     try{
       await window.bnbLoadModule('shop');if(!valid())return;
       window.switchSite('shop');const panel=$('market-membership');
       if(panel.open)$('market-refresh').click();else panel.open=true;
       setTimeout(()=>panel.scrollIntoView({block:'center'}),300);
     }catch{box.hidden=false;box.textContent='Could not open membership plans. Please try again.'}
   }
   $('mp-renew').onclick=plans;
   if($('pf-pay')){$('pf-pay').textContent='Membership payments';$('pf-pay').onclick=plans}
   $('pf-billing').onclick=async()=>{
     if(!valid())return;
     box.hidden=!box.hidden;if(box.hidden)return;
     box.textContent='Loading statement…';
     try{
       const [a,b]=await Promise.all([bnbClient.from('invoices').select('id,user_id,type,amount,issued_date,voided').eq('user_id',id).order('issued_date',{ascending:false}),bnbClient.from('payments').select('user_id,invoice_id,amount,date,method').eq('user_id',id).order('date',{ascending:false})]);
       if(!valid())return;
       if(a.error||b.error)throw Error();
       const {bills,receipts}=statement(a.data,b.data,id),usd=n=>'USD '+Number(n).toFixed(2);
       box.innerHTML='<h4>Invoices</h4>'+(bills.map(i=>row(i.issued_date+' · '+i.type,usd(i.amount)+' · '+(i.voided?'Void':i.due?usd(i.due/100)+' due':'Paid'))).join('')||'No invoices.')+
       '<h4>Payment history</h4>'+(receipts.map(p=>row(p.date+' · '+(p.method||'Payment'),usd(p.amount))).join('')||'No payments recorded.')+'<p>For other invoice types, contact the front desk.</p>';
     }catch{if(valid())box.textContent='Statement unavailable. Close and reopen to retry.'}
   };
 }
 window.MemberProfile={mount,logs,statement};
})();
