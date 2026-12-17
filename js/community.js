(()=>{
 const $=id=>document.getElementById(id),self=()=>window.BNB_USERS?.getSelf();
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function summaries(history){
   const days=new Map();
   for(const h of history||[]){
     if(!/^\d{4}-\d\d-\d\d$/.test(h.dateIso))continue;
     for(const ex of h.exercises||[]){
       const n=(ex.sets||[]).filter(s=>s.done&&s.type!=='w').length;
       if(!n)continue;
       const row=days.get(h.dateIso)||{sets:0,moves:0};
       row.sets+=n;row.moves++;days.set(h.dateIso,row);
     }
   }
   return [...days].sort(([a],[b])=>b.localeCompare(a)).map(([d,r])=>d+' · '+r.moves+' exercises · '+r.sets+' working sets');
 }
 function relationship(l){
   if(l.accepted)return 'partner';
   if(!l.claimed)return 'code';
   return l.host?'approve':'waiting';
 }
 const button=(op,id,text)=>'<button type="button" data-action="'+op+'" data-id="'+esc(id)+'">'+text+'</button>';
 function linkCard(l){
   const state=relationship(l),id=l.id;
   return '<article><b>'+esc(l.name||'Your invitation')+'</b>'+
     (state==='code'?'<p>Share privately. Single use, expires '+esc(new Date(l.expires).toLocaleString())+'.</p><input aria-label="Invitation code" readonly value="'+esc(id)+'">':
      state==='approve'?'<p>Confirm this is the person you invited.</p>'+button('accept',id,'Accept partner'):
      state==='waiting'?'<p>Waiting for approval</p>':'<p>Training partner</p>')+
     button('remove',id,state==='partner'?'Disconnect':state==='approve'?'Decline':'Cancel invitation')+'</article>';
 }
 function noteCard(n){
   return '<article><div class="pe-kicker">'+(n.trainer?'Trainer feedback':'Partner update')+'</div><b>'+
    (n.mine?'To ':'From ')+esc(n.name)+'</b> · '+esc(new Date(n.created).toLocaleDateString())+
    '<p>'+esc(n.body)+'</p>'+(n.reply?'<blockquote>'+esc(n.reply)+'</blockquote>':n.mine?'<small>Awaiting reply</small>':
    '<form data-op="reply" data-id="'+esc(n.id)+'"><textarea required maxlength="600" aria-label="Reply"></textarea><button>Send reply</button></form>')+
    (n.mine?button('delete',n.id,'Delete thread'):'')+'</article>';
 }
 let revision=0;
 async function load(box,staff=false,notice=''){
   const token=++revision,member=self();
   box.replaceChildren();
   if(!member||!window.bnbHasMembership?.()){box.textContent='Active membership is required for partners, posts and feedback.';return}
   const live=()=>token===revision&&self()?.id===member.id;
   box.textContent='Loading your circle…';
   const {data,error}=await bnbClient.rpc('my_circle');
   if(!live())return;
   if(error){box.textContent='Partner tools unavailable. Check your connection and database update 156.';return}
   const partners=data.links.filter(l=>l.accepted);
   const options=partners.map(l=>'<option value="'+esc(l.id)+'">Partner · '+esc(l.name)+'</option>').join('')+
     (member.trainerId?'<option value="coach">My assigned trainer · '+esc(window.BNB_USERS.getName?.(member.trainerId)||'Feedback')+'</option>':'');
   const list=data.notes.filter(n=>!staff||(n.trainer&&!n.mine));
   box.innerHTML='<div class="pe-actions"><button data-refresh>Refresh</button><span role="status">'+esc(notice)+'</span></div>'+
    (staff?'':`<details><summary>Training partners · ${partners.length}</summary>
    <p>Create a private code for a friend. They enter the code here, then you approve their first name. Verify their identity separately before accepting.</p>
    ${data.links.map(linkCard).join('')}
    ${data.links.some(l=>!l.claimed)?'':button('invite','','Create invitation')}
    <form data-op="join"><label>Invitation from a friend<input name="code" autocomplete="off" required maxlength="36"></label><button>Request connection</button></form></details>
    <details><summary>Share a workout or ask for feedback</summary>
    ${options?`<form data-op="send"><label>Only share with<select name="recipient" required><option value="">Choose one person</option>${options}</select></label>
    <label>Attach a summary<select name="workout"><option value="">Text only</option>${summaries(window.BNB_TRAINING?.history()).slice(0,30).map(s=>'<option>'+esc(s)+'</option>').join('')}</select></label>
    <label>Message<textarea maxlength="480" placeholder="What went well? What would you like feedback on?"></textarea></label>
    <p>Only the selected summary and what you type will be sent. No automatic weight, diary or recovery details.</p><button>Send privately</button></form>`:'<p>Connect a partner or choose a trainer in your member profile first.</p>'}</details>`)+
    '<h3>'+(staff?'Client feedback requests':'Private updates')+'</h3>'+(list.map(noteCard).join('')||'<p>No updates yet.</p>');
   const status=box.querySelector('[role=status]');
   let busy=false;
   async function act(op,target=null,content=null){
     if(!live()||busy)return;
     if(op==='remove'&&!confirm('Remove this invitation or connection? All private threads in this connection will be deleted for both people.'))return;
     if(op==='delete'&&!confirm('Delete this thread and its reply for both people?'))return;
     if(['partner','coach','reply'].includes(op)&&!confirm('Send this private message?\n\n'+content))return;
     busy=true;status.textContent='Saving…';
     try{
       const res=await bnbClient.rpc('circle_action',{op,target:target||null,content});
       if(!live())return;
       if(res.error||!res.data)throw Error();
       await load(box,staff,op==='invite'?'Open Training partners to see your code.':'Updated.');
     }catch{status.textContent='Could not save. Check the invitation, connection or membership and try again.'}finally{busy=false}
   }
   box.onclick=e=>{
     const b=e.target.closest('button');if(!b||!live()||busy)return;
     if(b.hasAttribute('data-refresh'))load(box,staff);
     if(b.dataset.action)act(b.dataset.action,b.dataset.id);
   };
   box.onsubmit=e=>{
     e.preventDefault();if(!live()||busy)return;const f=e.target,op=f.dataset.op;
     if(op==='join'){
       const code=f.elements.code.value.trim();
       if(!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(code)){status.textContent='Enter the complete invitation code.';return}
       if(confirm('Share your first name with the inviter and request a connection?'))act('join',code);
       return;
     }
     const text=[f.elements.workout?.value,f.querySelector('textarea').value.trim()].filter(Boolean).join('\n');
     if(!text){status.textContent='Write a message or select a workout.';return}
     if(op==='reply')return act('reply',f.dataset.id,text);
     const recipient=f.elements.recipient.value;
     if(recipient==='coach')act('coach',member.trainerId,text);else act('partner',recipient,text);
   };
 }
 async function visibility(pref,field){
   if(pref&&typeof pref[field]==="boolean")return !pref[field];
   const {data,error}=await bnbClient.rpc("circle_private_defaults");
   if(error)return error.code==="PGRST202"?true:null;
   return data===true?false:null;
 }
 window.BNB_CIRCLE={summaries,relationship,noteCard,visibility};
 const memberBox=$('circle-body'),staffBox=$('circle-staff');
 if(!memberBox&&!staffBox)return;
 function refresh(){
   revision++;const box=memberBox||staffBox;box.replaceChildren();
   if(memberBox&&$('tab-feed').classList.contains('active'))load(box);
   if(staffBox&&staffBox.parentElement.open)load(box,true);
 }
 if(memberBox)new MutationObserver(refresh).observe($('tab-feed'),{attributes:true,attributeFilter:['class']});
 if(staffBox)staffBox.parentElement.ontoggle=refresh;
 document.addEventListener('bnb-auth-changed',refresh);
 refresh();
})();
