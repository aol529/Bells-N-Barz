(()=>{
 const fields='id,kind,title,area,services,rates,phone,status,created_at';
 const db=()=>bnbClient.from('provider_directory');
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const label=k=>k==='gym'?'gym':'trainer';
 const match=(r,q)=>[r.title,r.area,r.services,r.specialisations,r.qualifications].join(' ').toLowerCase().includes(q.trim().toLowerCase());
 // sql/162: trainers' specialisations and qualifications (optional; only once 162 has run).
 const qualFields='id,specialisations,qualifications';
 const extras=r=>(r.specialisations?'<p class="pd-extra"><b>Specialisations</b> · '+esc(r.specialisations)+'</p>':'')+
   (r.qualifications?'<p class="pd-extra"><b>Qualifications</b> · '+esc(r.qualifications)+'</p>':'');
 function card(r){
   return '<article class="pd-card"><small>'+label(r.kind)+' · '+esc(r.area)+'</small><h3>'+esc(r.title)+'</h3><p>'+esc(r.services)+'</p>'+extras(r)+'<p>'+esc(r.rates||'Ask about rates')+'</p><a href="tel:'+esc(r.phone)+'">Call '+esc(r.phone)+'</a></article>';
 }
 const when=x=>new Date(x).toLocaleString('en-KE',{timeZone:'Africa/Nairobi',dateStyle:'medium',timeStyle:'short'})+' EAT';
 const price=v=>v==null?'Ask for pricing':v===0?'Free':'KES '+Number(v).toLocaleString('en-KE');
 const levels='<option>Beginner</option><option>Intermediate</option><option>Advanced</option>';
 const formats='<option>Online</option><option>In person</option>';
 function fits(r,f){
   return (!f.goal||match({services:r.services},f.goal))&&
    (!f.level||r.experience==='All levels'||r.experience===f.level)&&
    (f.budget===''||f.budget==null||(r.fee_kes!=null&&r.fee_kes<=Number(f.budget)))&&
    (!f.mode||r.slots?.some(s=>s.format===f.mode));
 }
 function profile(r,mode,own){
   const slots=(r.slots||[]).filter(s=>!mode||s.format===mode);
   return card(r).replace('</article>',`<div class="tr-info"><b>${r.votes?'★ '+esc(r.rating)+' / 5 · '+esc(r.votes)+' ratings':'No ratings yet'}</b>
    <span>${esc(r.experience||'Ask about experience levels')}</span>
    <strong>${price(r.fee_kes)} · 30 min</strong></div>
    ${own?'Your listing':slots.length?`<details><summary>Book a consultation · ${slots.length} available</summary>
     ${slots.map(s=>`<button type="button" data-slot="${esc(s.id)}">${esc(s.format)} · ${when(s.starts)}</button>`).join('')}</details>`:'Call for availability'}</article>`);
 }
 async function trainers(ctx,rows,meta,own,refresh){
   const {body,modal,who}=ctx,result=body.querySelector('.pd-results'),search=body.querySelector('input[type=search]');
   const filters=document.createElement('form');filters.className='tr-form';
   filters.innerHTML=`<label>Training goal<input name="goal" placeholder="e.g. strength"></label><label>Experience<select name="level"><option value="">Any level</option>${levels}</select></label>
   <label>Max KES / 30 min<input name="budget" type="number" min="0" placeholder="Any budget"></label>
   <label>Available for<select name="mode"><option value="">Either format</option>${formats}</select></label>
   <button type="reset">Clear preferences</button>`;
   result.before(filters);
   function draw(){
     const f=Object.fromEntries(new FormData(filters));
     const hits=rows.filter(r=>match(r,search.value)&&fits(r,f));
     result.innerHTML='<p>'+hits.length+' of '+rows.length+' trainers · times in East Africa Time</p>'+ (hits.map(r=>profile(r,f.mode,own?.id===r.id)).join('')||(rows.length?'No matches. Try a broader goal or budget.':'No independent trainers listed yet.'));
   }
   filters.hidden=!rows.length;filters.onsubmit=e=>e.preventDefault();filters.oninput=search.oninput=draw;
   filters.onreset=()=>{search.value='';setTimeout(draw)};draw();
   const manage=document.createElement('section');manage.className='tr-manage';search.before(manage);
   const login=()=>{modal.close();window.bnbEnterGym('login')};
   async function act(button,args){
     const status=button.parentElement.querySelector('[role=status]')||document.createElement('p');
     status.setAttribute('role','status');button.after(status);status.textContent='Saving…';button.disabled=true;
     try{
       const res=await bnbClient.rpc('consultation_action',args);
       if(res.error||res.data!==true)throw Error();
       if(modal.open&&body.contains(result))await refresh(args.action);
     }catch{status.textContent='Could not save. Check My consultations and refresh availability before retrying.';button.disabled=false}
   }
   result.onclick=e=>{
     const id=e.target.dataset.slot;if(!id)return;
     if(!who())return login();
     const r=rows.find(x=>x.slots?.some(t=>t.id===id)),slot=r.slots.find(t=>t.id===id);
     result.querySelector('.tr-confirm')?.remove();
     const form=document.createElement('form');form.className='tr-confirm';
     form.innerHTML=`<h3>${esc(r.title)}</h3><p>${esc(slot.format)} · ${when(slot.starts)} · 30 min · ${price(r.fee_kes)}</p>
     <label>Your callback number<input name="callback" type="tel" required pattern="[+]?[0-9]{7,15}" placeholder="+254…"></label>
     <p>Confirming shares this number with the trainer to arrange the link or meeting point. Payment is handled directly.</p>
     <button>Confirm booking</button><button type="button">Back</button>`;
     e.target.after(form);form.lastElementChild.onclick=()=>form.remove();form.querySelector('input').focus();
     form.onsubmit=ev=>{ev.preventDefault();act(form.querySelector('button'),{action:'book',target:id,phone_number:form.elements.callback.value})};
   };
   if(!who()){manage.innerHTML='<p>Sign in to reserve a time or see your bookings.</p><button>Sign in</button>';manage.lastChild.onclick=login;return}
   manage.innerHTML='<h3>My consultations</h3><p>Loading…</p>';
   const res=await bnbClient.rpc('my_consultations');
   manage.lastChild.textContent=res.error?'Could not load bookings.':res.data.length?'30 minutes · East Africa Time':'No consultations yet.';
   if(own?.status==='approved'){
     if(meta[own.id]?.fee_kes==null)manage.insertAdjacentHTML('beforeend','<p>A consultation price is required. Reapply with pricing to offer times.</p>');
     else{
       const form=document.createElement('form');form.className='tr-form';
       form.innerHTML=`<label>Offer a time · EAT<input type="datetime-local" required step="1800" name="start"></label><label>Format<select name="format">${formats}</select></label><p>On the hour or half hour, within 90 days.</p><button>Publish slot</button>`;
       manage.append(form);form.onsubmit=e=>{e.preventDefault();act(form.querySelector('button'),{action:'offer',target:own.id,at_time:form.elements.start.value+'+03:00',mode:form.elements.format.value})};
     }
   }
   for(const t of res.data||[]){
     const row=document.createElement('article');row.className='pd-card';
     row.innerHTML=`<small>${t.booked?t.ended?'Past booking':'Booked':'Open slot'} · ${esc(t.format)}</small><h3>${esc(t.title)}</h3>${when(t.starts)} · ${price(t.fee)}
      ${t.contact?'<p><a href="tel:'+esc(t.contact)+'">Call '+esc(t.contact)+'</a></p>':''}`;
     const op=t.owner?(!t.booked?'remove':''):t.future?'cancel':t.ended&&!t.stars?'rate':'';
     if(op){
       if(op==='rate')row.insertAdjacentHTML('beforeend','<label>Rate your consultation<select>'+[5,4,3,2,1].map(n=>'<option value="'+n+'">'+n+' / 5</option>').join('')+'</select></label>');
       const b=document.createElement('button');b.textContent={cancel:'Cancel booking',remove:'Remove slot',rate:'Submit rating'}[op];row.append(b);
       b.onclick=()=>{if(confirm(b.textContent+'?'))act(b,{action:op,target:t.id,score:op==='rate'?Number(row.querySelector('select').value):null})};
     }else if(t.stars)row.append(' · ★ '+t.stars+'/5');
     manage.append(row);
   }
 }

 const gymFields='id,equipment,facilities,hours,roster,photos,lat,lng,day_fee,trial_fee,month_fee';
 const offers={day:'Day pass',trial:'Trial session',month:'Monthly membership'};
 const todayEAT=()=>new Date(Date.now()+10800000).toISOString().slice(0,10);
 const available=r=>Object.keys(offers).filter(k=>r[k+'_fee']!=null);
 const cost=(r,k)=>r[k+'_fee']==null?'Ask gym':price(r[k+'_fee']);
 function km(pos,r){
   if(!pos||r.lat==null||r.lng==null)return Infinity;
   const rad=Math.PI/180;
   const a=Math.sin((pos.latitude-r.lat)*rad/2)**2+Math.cos(pos.latitude*rad)*Math.cos(r.lat*rad)*Math.sin((pos.longitude-r.lng)*rad/2)**2;
   return 12742*Math.asin(Math.sqrt(Math.min(1,a)));
 }
 function gymDetails(r){
   const urls=(r.photos||'').split(/\s+/).filter(x=>/^https:\/\/[^/]/i.test(x)).slice(0,3);
   const dest=r.lat!=null&&r.lng!=null?r.lat+','+r.lng:r.title+', '+r.area;
   return `<div class="gy-images">${urls.map((u,i)=>`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer"><img loading="lazy" referrerpolicy="no-referrer" alt="${esc(r.title)} · photo ${i+1}" src="${esc(u)}"></a>`).join('')}</div>
   <div class="tr-info"><strong>${r.votes?'★ '+esc(r.rating)+' / 5 · '+esc(r.votes)+' ratings':'No ratings yet'}</strong>
   ${Object.keys(offers).map(k=>'<span>'+offers[k]+' · '+cost(r,k)+'</span>').join('')}
   ${[['Equipment',r.equipment],['Facilities',r.facilities],['Opening hours',r.hours],['Trainers',r.roster]].map(([l,v])=>'<span><b>'+l+'</b> · '+esc(v||'Ask gym')+'</span>').join('')}</div>
   <a target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/dir/?api=1&amp;destination=${encodeURIComponent(dest)}">Directions ↗</a>`;
 }
 const gymForm=`<label>Equipment<input name="equipment" maxlength="400" required></label><label>Facilities<input name="facilities" maxlength="400" required></label>
 <label>Opening hours<input name="hours" maxlength="250" required></label><label>Trainers and availability (with permission)<textarea name="roster" maxlength="350"></textarea></label>
 <label>Up to three public HTTPS photo links, one per line<textarea name="photos" maxlength="1800"></textarea></label>
 <p>Optional gym coordinates for distance sorting. Provide both values.</p><div class="tr-form"><label>Latitude<input name="lat" type="number" step="any" min="-90" max="90"></label><label>Longitude<input name="lng" type="number" step="any" min="-180" max="180"></label></div>
 <p>Enter prices in KES. Zero means free. Leave blank to disable requests for an offer.</p>
 ${Object.keys(offers).map(k=>'<label>'+offers[k]+'<input name="'+k+'_fee" type="number" min="0" max="1000000"></label>').join('')}`;
 function compareGyms(rows){
   if(rows.length<2)return '';
   const fields=[...Object.keys(offers).map(k=>[offers[k],r=>cost(r,k)]),['Area',r=>r.area],['Distance',r=>Number.isFinite(r.distance)?r.distance.toFixed(1)+' km':'—'],['Rating',r=>r.votes?r.rating+' / 5':'—'],['Equipment',r=>r.equipment],['Facilities',r=>r.facilities],['Hours',r=>r.hours],['Trainers',r=>r.roster]];
   return '<div class="gy-compare" tabindex="0"><table><caption>Compare gyms</caption><thead><tr><th>Feature</th>'+rows.map(r=>'<th>'+esc(r.title)+'</th>').join('')+'</tr></thead><tbody>'+fields.map(([l,f])=>'<tr><th>'+l+'</th>'+rows.map(r=>'<td>'+esc(f(r)||'Ask gym')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 }
 async function gyms(ctx,rows,own,refresh){
   const {body,modal,who}=ctx,result=body.querySelector('.pd-results'),search=body.querySelector('input[type=search]');
   const tools=document.createElement('div'),manage=document.createElement('section');
   tools.innerHTML=`<div class="tr-form"><label>Pass type<select><option value="">All offers</option>${Object.keys(offers).map(k=>'<option value="'+k+'">'+offers[k]+'</option>').join('')}</select></label><button type="button">Nearest first</button></div><p role="status">Location is optional. Straight-line distances are calculated on this device.</p><p>Select two or three gyms to compare.</p><div class="gy-table"></div>`;
   result.before(tools);search.before(manage);search.placeholder='Gym, area, equipment or trainer';
   const sort=tools.querySelector('button'),status=tools.querySelector('p'),type=tools.querySelector('select'),table=tools.lastElementChild;
   const chosen=new Set();let pos=null;
   function draw(){
     rows.forEach(r=>r.distance=km(pos,r));
     const hits=rows.filter(r=>match({...r,services:[r.services,r.equipment,r.facilities,r.roster].join(' ')},search.value)&&(!type.value||available(r).includes(type.value))).sort((a,b)=>a.distance-b.distance||a.title.localeCompare(b.title));
     result.innerHTML=hits.map(r=>card(r).replace('</article>',()=>`
     <div>${isFinite(r.distance)?r.distance.toFixed(1)+' km away':pos?'Distance unavailable':''}</div>
     <label><input type="checkbox" data-pick="${esc(r.id)}" ${chosen.has(r)?'checked':''}> Compare</label>${gymDetails(r)}
     ${available(r).length&&r.id!==own?.id?'<button data-visit="'+esc(r.id)+'">Request a booking</button>':''}</article>`)).join('')||(rows.length?'No matches. Try another area or offer.':'No independent gyms listed yet.');
     table.innerHTML=compareGyms([...chosen]);
     result.querySelectorAll('[data-pick]').forEach(b=>b.disabled=!b.checked&&chosen.size>=3);
   }
   search.oninput=type.onchange=draw;draw();
   result.onchange=e=>{
     const b=e.target;if(!b.dataset.pick)return;
     const r=rows.find(x=>x.id===b.dataset.pick);
     if(b.checked)chosen.add(r);else chosen.delete(r);
     table.innerHTML=compareGyms([...chosen]);
     result.querySelectorAll('[data-pick]').forEach(n=>n.disabled=!n.checked&&chosen.size>=3);
     if(chosen.size>=2)table.scrollIntoView({block:'nearest'});
   };
   modal.addEventListener('close',()=>{pos=null},{once:true});
   sort.onclick=()=>{
     if(pos){pos=null;sort.textContent='Nearest first';status.textContent='Location cleared.';draw();return}
     const fail=()=>{sort.disabled=false;status.textContent='Location unavailable. Search by town or neighbourhood.'};
     if(!navigator.geolocation)return fail();
     sort.disabled=true;status.textContent='Finding nearby gyms…';
     navigator.geolocation.getCurrentPosition(p=>{if(!modal.open||!body.contains(result))return;pos=p.coords;sort.disabled=false;sort.textContent='Clear location';status.textContent='Closest first · straight-line distance';draw()},fail,{timeout:10000});
   };
   async function save(b,args){
     const msg=document.createElement('p');msg.setAttribute('role','status');b.after(msg);b.disabled=true;msg.textContent='Saving…';
     try{
       const response=await bnbClient.rpc('gym_visit_action',args);
       if(response.error||!response.data)throw Error();
       if(modal.open&&body.contains(result))refresh(args.op);
     }catch{b.disabled=false;msg.textContent='Could not save. Check your bookings for duplicates or changes, then retry.'}
   }
   result.onclick=e=>{
     const id=e.target.dataset.visit;if(!id)return;
     if(!who()){modal.close();window.bnbEnterGym('login');return}
     const r=rows.find(x=>x.id===id),form=document.createElement('form');
     result.querySelector('form')?.remove();form.className='tr-confirm';
     form.innerHTML=`<label>Offer<select name="offer">${available(r).map(k=>'<option value="'+k+'">'+offers[k]+' · '+cost(r,k)+'</option>').join('')}</select></label>
     <label>Visit or start date · EAT<input type="date" required name="visit" min="${todayEAT()}" max="${new Date(Date.now()+10800000+90*86400000).toISOString().slice(0,10)}"></label>
     <label>Callback number<input name="phone" required type="tel" pattern="[+]?[0-9]{7,15}" placeholder="+254…"></label>
     <p>This shares your number with ${esc(r.title)} for approval. Agree on timing, payment and activation directly with the gym.</p>
     <button>Send request</button><button type="button">Back</button>`;
     e.target.after(form);form.lastElementChild.onclick=()=>form.remove();form.elements.offer.value=type.value||available(r)[0];form.scrollIntoView({block:'nearest'});
     form.onsubmit=event=>{event.preventDefault();save(form.querySelector('button'),{op:'request',target:id,offer:form.elements.offer.value,visit_date:form.elements.visit.value,callback_number:form.elements.phone.value})};
   };
   if(!who()){manage.innerHTML='<p>Guests can browse and compare.</p><button>Sign in to book</button>';manage.lastElementChild.onclick=()=>{modal.close();window.bnbEnterGym('login')};return}
   if(own?.status==='approved'&&!available(rows.find(r=>r.id===own.id)||{}).length){
     search.insertAdjacentHTML('beforebegin','<p>Your gym is contact-only. To enable booking, withdraw and reapply with at least one pass price.</p>');
   }
   const {data,error}=await bnbClient.rpc('my_gym_visits');
   if(error){manage.textContent='Booking history unavailable.';return}
   manage.innerHTML='<details '+(data.length?'open':'')+'><summary>My gym bookings · '+data.length+'</summary></details>';
   for(const v of data){
     const row=document.createElement('article');row.className='pd-card';
     row.innerHTML=`<small>${v.owner?'Incoming':'My visit'} · ${esc(v.state)}</small><h3>${esc(v.title)}</h3>${esc(v.day)} · ${esc(offers[v.product])} · ${price(v.amount)}<a href="tel:${esc(v.contact)}">Call ${esc(v.contact)}</a>`;
     function action(op,label){
       const b=document.createElement('button');b.textContent=label;row.append(b);
       b.onclick=()=>{if(confirm(label+'?'))save(b,{op,target:v.id,score:op==='rate'?Number(row.querySelector('select').value):null})};
     }
     if(v.owner){
       if(v.state==='requested'){if(v.day>=todayEAT())action('confirm','Confirm booking');action('decline','Decline')}
       if(v.state==='confirmed'&&v.day<=todayEAT())action('attend','Mark attended');
     }else if(['requested','confirmed'].includes(v.state)&&v.day>=todayEAT())action('cancel','Cancel booking');
     else if(v.state==='attended'&&!v.rated){
       row.insertAdjacentHTML('beforeend','<label>Rate gym<select>'+[5,4,3,2,1].map(n=>'<option value="'+n+'">'+n+' / 5</option>').join('')+'</select></label>');action('rate','Submit rating');
     }
     manage.firstChild.append(row);
   }
 }
 async function open(kind,{show,modal,body,who},notice=''){
   const trainer=kind==='trainer';
   show(trainer?'Find a trainer':'Find a gym',`<section class="pd-feature"><small>Flagship</small><h3>Belle’s n’ Barz</h3><p id="pd-copy"></p><div class="pe-actions"><button id="pd-primary"></button><button id="pd-secondary"></button></div></section>
   <section class="pd-independent"><h3>Independent ${kind}s</h3><input type="search" aria-label="Search listings" placeholder="Name, area or service"><div class="pd-results" aria-live="polite">Loading listings…</div><div class="pd-apply"></div></section>`);
   const find=q=>body.querySelector(q), feature=find('.pd-feature');
   find('#pd-copy').textContent=document.getElementById(trainer?'pe-coaches':'pe-rates').textContent;
   if(!trainer){
     const contact=document.querySelector('.pe-contact').cloneNode(true);
     feature.insertBefore(contact,find('.pe-actions'));
     const visit=document.createElement('a');visit.target='_blank';visit.rel='noopener noreferrer';visit.textContent='Directions ↗';
     visit.href='https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent('Belle’s n’ Barz '+(contact.dataset.address||''));
     contact.after(visit);
     const coaches=document.createElement('button');coaches.textContent='Find a trainer';coaches.onclick=()=>open('trainer',{show,modal,body,who});find('.pe-actions').append(coaches);
   }
   const primary=find('#pd-primary'),secondary=find('#pd-secondary'),canBook=who()&&window.bnbHasMembership();
   primary.textContent=trainer?(canBook?'Book a session':'Contact the gym'):(who()?'Member area':'Join the gym');
   primary.onclick=()=>{modal.close();if(!trainer)return document.getElementById('home-start-btn').click();
     if(canBook){window.switchSite('gym');window.switchTab('schedule')}else window.switchSite('contacts')};
   secondary.textContent=trainer?'Session packages':'Contact the gym';
   secondary.onclick=()=>{modal.close();if(trainer)document.querySelector('#site-home [data-shop-filter]').click();else window.switchSite('contacts')};
   const result=find('.pd-results'),apply=find('.pd-apply'),search=find('input[type=search]');
   let rows=[],meta=null,gymReady=false,qualReady=false;
   if(notice){
     const msg=document.createElement('p');msg.setAttribute('role','status');
     msg.textContent={request:'Request sent. Wait for the gym to confirm.',confirm:'Booking confirmed.',decline:'Request declined.',attend:'Attendance recorded.',offer:'Slot published.',cancel:'Booking cancelled.',remove:'Slot removed.',book:'Booking confirmed. See My consultations for contact details.',rate:'Rating submitted.'}[notice];
     feature.before(msg);
   }
   result.dataset.feedback='busy';
   const fallback=()=>{
     if(!modal.open||!body.contains(result))return;
     result.dataset.feedback='error';
     result.textContent=navigator.onLine?'Independent listings could not be loaded. ':'Reconnect to load independent listings. ';
     const retry=document.createElement('button');
     retry.type='button';retry.textContent='Try again';
     retry.onclick=()=>open(kind,{show,modal,body,who});
     result.append(retry);search.hidden=true;
   };
   try{
     const {data,error}=await db().select(fields).eq('kind',kind).eq('status','approved').order('title');
     if(!modal.open||!body.contains(result))return;
     if(error)return fallback();
     delete result.dataset.feedback;
     rows=data.filter(r=>r.kind===kind&&r.status==='approved');
     search.hidden=!rows.length;
     search.oninput=()=>{result.innerHTML=rows.filter(r=>match(r,search.value)).map(card).join('')||(rows.length?'No matches. Try another area or service.':'No independent '+kind+'s listed yet.')};
     search.oninput();
   }catch{return fallback()}
   const mine=who()?await bnbClient.rpc('my_provider_cards'):{data:[]};
   const row=mine.data?.find(r=>r.kind===kind);
   if(trainer){
     try{
       const q=await db().select(qualFields).eq('kind','trainer').eq('status','approved');
       if(!q.error){qualReady=true;rows.forEach(r=>Object.assign(r,q.data.find(x=>x.id===r.id)||{}));search.oninput()}
     }catch{}
     try{meta=(await bnbClient.rpc('trainer_catalogue')).data}catch{}
     if(!body.contains(result))return;
     if(meta){
       rows.forEach(r=>Object.assign(r,meta[r.id]||{}));
       await trainers({body,modal,who},rows,meta,row,notice=>open(kind,{show,modal,body,who},notice));
     }else{
       search.insertAdjacentHTML('beforebegin','<p>Live matching and booking are unavailable. Call trainers directly.</p>');
     }
   }else{
     const details=await db().select(gymFields).eq('kind','gym').eq('status','approved');
     if(!body.contains(result))return;
     if(!details.error){
       const scores=await bnbClient.rpc('gym_scores');
       if(!body.contains(result))return;
       gymReady=true;
       for(const r of rows)Object.assign(r,details.data.find(x=>x.id===r.id)||{},scores.data?.find(x=>x.gym_id===r.id)||{});
       await gyms({body,modal,who},rows,row,notice=>open(kind,{show,modal,body,who},notice));
     }else search.insertAdjacentHTML('beforebegin','<p>Gym booking is unavailable. Contact each gym directly.</p>');
   }
   if(!who()){
     apply.innerHTML='<button>Sign in to list your '+(trainer?'coaching services':'gym')+'</button>';
     apply.firstChild.onclick=()=>{modal.close();window.bnbEnterGym('login')};return;
   }

   if(mine.error){apply.textContent='Could not load your application status.';return}

   if(row){
     apply.innerHTML='<p>Your listing · '+esc(row.title)+' · '+esc(row.status)+'</p><button>Withdraw listing</button>';
     apply.querySelector('button').onclick=async e=>{
       if(!confirm(trainer?'Withdraw this listing and delete its past consultation records and ratings? Upcoming bookings must finish first.':'Withdraw your gym and delete its booking history and ratings? Resolve upcoming visits first.'))return;
       const b=e.currentTarget;b.disabled=true;
       const {error,data}=await db().delete().eq('id',row.id).select('id');
       if(error||!data?.length){b.disabled=false;b.textContent='Check future bookings and retry';return}
       if(modal.open&&body.contains(apply))open(kind,{show,modal,body,who});
     };return;
   }
   apply.innerHTML=`<details><summary>Apply as an independent ${kind}</summary>
   <form><label>Public name<input name="title" minlength="2" maxlength="80" required></label>
   <label>Town or neighbourhood<input name="area" minlength="2" maxlength="80" required></label>
   <label>${trainer?(qualReady?'Services and training format':'Specialities and training format'):'Equipment, facilities and hours'}<textarea name="services" minlength="5" maxlength="450" required></textarea></label>
   ${trainer&&qualReady?`<label>Specialisations (optional)<input name="specialisations" maxlength="250" placeholder="e.g. strength, weight loss, pre- and post-natal"></label>
   <label>Qualifications (optional)<textarea name="qualifications" maxlength="450" placeholder="Certificates, courses, years coaching"></textarea></label>
   <p>Reviewers check qualifications before approval. List only what you can show proof of.</p>`:''}
   ${meta?`<label>Experience coached<select name="experience"><option>All levels</option>${levels}</select></label>
   <label>30-minute consultation fee · KES<input type="number" name="fee_kes" required min="0" max="1000000" step="1"></label>`:''}
   ${gymReady?gymForm:''}
   <label>Rates (optional)<input name="rates" maxlength="100"></label>
   <label>Public phone<input type="tel" name="phone" required placeholder="+254…" maxlength="24"></label>
   <label><input type="checkbox" required> I have permission to publish these details, including the phone number, after review.</label>
   <button>Submit for review</button><p role="status"></p></form></details>`;
   apply.querySelector('form').onsubmit=async e=>{
     e.preventDefault();const f=e.currentTarget,n=f.querySelector('[role=status]'),b=f.querySelector('button');
     const values=Object.fromEntries(new FormData(f));if(meta)values.fee_kes=Number(values.fee_kes);values.phone=values.phone.replace(/[ ()-]/g,'');
     if(!/^[+]?[0-9]{7,15}$/.test(values.phone)){n.textContent='Enter a phone number with 7 to 15 digits.';return}
     if(gymReady){
       for(const k of ['lat','lng','day_fee','trial_fee','month_fee'])values[k]=values[k]===''?null:Number(values[k]);
       if((values.lat==null)!==(values.lng==null)){n.textContent='Enter both coordinates or leave both blank.';return}
       const photos=values.photos.trim().split(/\s+/).filter(Boolean);
       if(photos.length>3||photos.some(u=>!/^https:\/\/[^/]/i.test(u))){n.textContent='Supply up to three HTTPS photo links.';return}
     }
     b.disabled=true;
     try{
       const {error}=await db().insert({...values,kind,consent:true});
       if(error)throw error;
       apply.textContent='Submitted for review. Reopen this directory to check your status.';
     }catch{n.textContent='Could not submit. Check your details and connection, then try again.';b.disabled=false}
   };
 }
 async function review(){
   const box=document.getElementById('pd-admin');
   if(!box)return;
   box.replaceChildren();
   if(!window.BNB_USERS?.getSelf()?.roles?.includes('admin'))return;
   const panel=document.createElement('section');box.append(panel);
   panel.innerHTML='<h2>Independent listings</h2><p>Check the provider’s identity and permission to publish before approving.</p><button class="btn2">Refresh</button><div role="status">Loading…</div>';
   panel.querySelector('button').onclick=review;
   const list=panel.lastChild;
   const {data,error}=await db().select(fields).order('created_at',{ascending:false});
   if(error){list.textContent='Directory unavailable. Check the connection and migration 153.';return}
   list.textContent=data.length?'':'No applications yet.';
   const extra=await db().select('id,fee_kes,experience').eq('kind','trainer');
   const gymExtra=await db().select(gymFields).eq('kind','gym');
   const qualExtra=await db().select(qualFields).eq('kind','trainer');
   for(const r of data){
     if(!qualExtra.error)Object.assign(r,qualExtra.data.find(x=>x.id===r.id)||{});
     const div=document.createElement('div');div.innerHTML=card(r);
     const article=div.firstChild;list.append(article);
     const gymInfo=gymExtra.data?.find(x=>x.id===r.id);
     if(gymInfo)article.insertAdjacentHTML('beforeend',gymDetails({...r,...gymInfo}));
     const info=extra.data?.find(x=>x.id===r.id);
     if(info)article.append(' · '+info.experience+' · '+price(info.fee_kes)+' / 30 min');
     const p=document.createElement('p');p.textContent='Status · '+r.status;article.append(p);
     for(const [to,name] of [['approved','Approve'],['declined',r.status==='approved'?'Unpublish':'Decline']]){
       if(to===r.status)continue;
       const btn=document.createElement('button');btn.className='btn2';btn.textContent=name;article.append(btn);
       btn.onclick=async()=>{
         if(!confirm(name+' '+r.title+'?'))return;
         btn.disabled=true;
         const res=await db().update({status:to}).eq('id',r.id).eq('status',r.status).select('id');
         if(res.error||!res.data?.length){p.textContent='Could not update. Refresh and try again.';btn.disabled=false;return}
         review();
       };
     }
   }
 }
 document.addEventListener('bnb-auth-changed',()=>document.getElementById('pd-admin')?.replaceChildren());
 window.BNB_DIRECTORY={open,review,match,card,fits,profile,km,available,gymDetails,compareGyms};
})();
