(()=>{
 const days=['mon','tue','wed','thu','fri','sat','sun'];
 const equipment={db:'Dumbbells',bench:'Bench',bb:'Barbell',cable:'Machines',bar:'Pull-up bar'};
 const user=()=>window.BNB_USERS?.getSelf()?.id||'guest';
 const key=id=>'bnb-training-defaults-v1:'+id,displayKey='bnb-accessibility-v1';
 function clean(p){
   const subset=(arr,options)=>options.filter(k=>Array.isArray(arr)&&arr.includes(k));
   const d=subset(p?.days,days);
   return {days:d.length>=2&&d.length<=5?d:['mon','wed','fri'],gear:subset(p?.gear,Object.keys(equipment)),
     goal:['fitness','strength','muscle'].includes(p?.goal)?p.goal:'muscle',
     level:['new','regular','advanced'].includes(p?.level)?p.level:'new',
     minutes:['45','60','75'].includes(p?.minutes)?p.minutes:'60'};
 }
 function read(k){try{return JSON.parse(localStorage.getItem(k))}catch{return null}}
 function fill(form){
   const raw=read(key(user()));if(!raw)return;
   const p=clean(raw);
   for(const n of ['goal','minutes','level'])if(form.elements[n])form.elements[n].value=p[n];
   for(const input of form.querySelectorAll('input[type=checkbox]')){
     if(input.name==='days')input.checked=p.days.includes(input.value);
     if(['gear','equipment'].includes(input.name))input.checked=p.gear.includes(input.value);
   }
 }
 function localExport(){
   const id=user(),display=read(displayKey),training=read(key(id)),favourites=read(window.ExerciseBrowser.storage(id));
   return {theme:window.BnbThemes.current(),display:{still:display?.still===true,large:display?.large===true,contrast:display?.contrast===true},training:training?clean(training):null,units:window.BNB_MORE.unit(),favourites:Array.isArray(favourites)?favourites.filter(Number.isInteger):[]};
 }
 const skipKey=()=> 'bnb-setup-skipped-v1:'+user();
 const memorySkip=new Set();
 function skip(){
   const k=skipKey();
   memorySkip.add(k);
   try{localStorage.setItem(k,'true')}catch{}
 }
 function current(){
   const p=read(key(user()));
   return p&&typeof p==='object'&&!Array.isArray(p)?clean(p):null;
 }
 function describe(p){
   const goal={fitness:'General fitness',strength:'Strength',muscle:'Build muscle'}[p.goal];
   const level={new:'Beginner',regular:'Intermediate',advanced:'Advanced'}[p.level];
   return [goal,level,p.minutes+' min',p.days.map(d=>d.toUpperCase()).join(' / '),p.gear.map(g=>equipment[g]).join(', ')||'Bodyweight'].join(' · ');
 }
 function latest(history,today){
   let result=null;
   for(const h of history){
     const date=h.dateIso;
     if(!/^\d{4}-\d\d-\d\d$/.test(date)||date>today||date<result?.date)continue;
     const n=(h.exercises||[]).reduce((count,ex)=>count+(ex.sets||[]).filter(s=>s.done&&s.type!=='w').length,0);
     if(n)result={date,sets:n+(result?.date===date?result.sets:0)};
   }
   return result;
 }
 window.BnbSettings={clean,key,fill,localExport,current,describe,latest,skip,
   skipped:()=>memorySkip.has(skipKey())||read(skipKey())===true,setup:()=>open(true)};

 if(typeof document==='undefined')return;
 const html=document.documentElement;
 function appearance(p){
   for(const k of ['still','large','contrast'])html.classList.toggle('ps-'+k,p?.[k]===true);
   document.dispatchEvent(new Event('bnb-display-change'));
 }
 appearance(read(displayKey));
 const dialog=document.createElement('dialog');dialog.id='ps-settings';dialog.setAttribute('aria-labelledby','ps-title');
 document.body.append(dialog);
 const $=id=>dialog.querySelector('#ps-'+id);
 const check=(k,label)=>'<label><input type="checkbox" id="ps-'+k+'"> '+label+'</label>';
 function open(setup=false){
   const id=user(),guest=id==='guest';
   document.getElementById('account-menu')?.classList.remove('open');
   document.getElementById('account-menu-btn')?.setAttribute('aria-expanded','false');
   dialog.innerHTML=`<header><h2 id="ps-title">Settings</h2><button id="ps-close" aria-label="Close settings">×</button></header>
   <nav aria-label="Settings sections"><button data-page="appearance">Appearance</button><button data-page="training">Training</button><button data-page="account">Account &amp; privacy</button></nav>
   <section id="ps-appearance"><h3>Theme</h3><div id="ps-themes"></div>
   <h3>Accessibility</h3><div class="ps-options">${check('large','Larger text')}${check('contrast','Higher contrast')}${check('still','Reduce motion')}</div>
   <p>Display choices apply to this browser. Reduced motion stops animated backgrounds and opens exercise guides on stills when available.</p>
   <button id="ps-wall">${guest?'Sign in to choose a wallpaper':'Choose wallpaper'} →</button></section>
   <section id="ps-training" hidden><form id="ps-form">
   <h3>Workout defaults</h3><p>Used for new workouts in Personalise Today and Programme Builder. Your saved programme stays unchanged.</p>
   <div class="ps-fields"><label>Goal<select name="goal"><option value="muscle">Build muscle</option><option value="strength">Strength</option><option value="fitness">General fitness</option></select></label>
   <label>Experience<select name="level"><option value="new">Beginner</option><option value="regular">Intermediate</option><option value="advanced">Advanced</option></select></label>
   <label>Minutes<select name="minutes"><option>45</option><option>60</option><option>75</option></select></label>
   <label>Workout log units<select name="units"><option>kg</option><option>lb</option></select></label></div>
   <fieldset><legend>Equipment · leave blank for bodyweight</legend>${Object.entries(equipment).map(([k,v])=>'<label><input type="checkbox" name="gear" value="'+k+'"> '+v+'</label>').join('')}</fieldset>
   <fieldset><legend>Programme days · select 2–5</legend>${days.map(d=>'<label><input type="checkbox" name="days" value="'+d+'"> '+d.toUpperCase()+'</label>').join('')}</fieldset>
   <button class="ps-save">Save training defaults</button></form>
   <h3>Automatic rest</h3><div id="ps-rest"></div><p>Rest settings apply immediately on this device.</p></section>
   <section id="ps-account" hidden><h3>${guest?'Guest data':'Manage your account'}</h3>
   ${guest?'<p>Guest workouts are stored in this browser. Back them up before clearing site data.</p><button id="ps-backup">Download guest workout backup</button><button id="ps-login">Sign in for account controls →</button>':
    '<div class="ps-links"><button data-profile="about">Personal information →</button><button data-profile="security">Email, password &amp; security →</button><button data-profile="privacy">Privacy, alerts &amp; account deletion →</button><button data-profile="export">Download my account data</button></div>'}
   <button id="ps-local">Export local preferences</button>
   <p>Local export includes appearance, programme defaults, log units and exercise favourites. Keep downloaded files private.</p>
   <a href="privacy.html" target="_blank" rel="noopener">Privacy policy ↗</a></section>
   <div id="ps-state" role="status"></div>`;
   const state=t=>$('state').textContent=t;
   const pages=dialog.querySelectorAll('[data-page]');
   for(const btn of pages)btn.onclick=()=>{
     for(const b of pages){$(b.dataset.page).hidden=b!==btn;b.setAttribute('aria-pressed',String(b===btn))}
     state('');dialog.scrollTop=0;
   };
   pages[setup?1:0].click();
   if(setup){
     $('title').textContent='Set up training';
     $('close').setAttribute('aria-label','Close without saving');
     dialog.querySelector('nav').hidden=true;
     for(const node of $('training').children)node.hidden=node!==$('form');
     $('form').querySelector('h3').hidden=true;
     $('form').querySelector('p').textContent='These choices prefill new workouts on this browser. Your current programme stays in place.';
     const cancel=document.createElement('button');
     cancel.type='button';cancel.textContent='Cancel';cancel.onclick=()=>dialog.close();
     $('form').append(cancel);
   }
   $('close').onclick=()=>dialog.close();
   const themes=window.BnbThemes;
   const paint=()=>{for(const b of $('themes').children)b.setAttribute('aria-pressed',String(b.dataset.name===themes.current()))};
   for(const name of themes.names){
     const b=document.createElement('button');b.dataset.name=name;b.textContent=name[0].toUpperCase()+name.slice(1);
     b.onclick=()=>{themes.choose(name);paint();state('Theme applied.')};$('themes').append(b);
   }
   paint();
   const flags=['still','large','contrast'];
   for(const k of flags){
     $(k).checked=html.classList.contains('ps-'+k);
     $(k).onchange=()=>{
       const prefs=Object.fromEntries(flags.map(n=>[n,$(n).checked]));
       appearance(prefs);
       try{localStorage.setItem(displayKey,JSON.stringify(prefs));state('Display preferences saved.')}catch{state('Changes apply until reload. Storage unavailable.')}
     };
   }
   const login=()=>{dialog.close();window.bnbEnterGym('login')};
   $('wall').onclick=guest?login:()=>{dialog.close();window.switchSite('gym');window.switchTab('me');document.querySelector('[data-me-section="wallpaper"]').click()};
   const form=$('form');form.elements.minutes.value='60';for(const b of form.querySelectorAll('[name=days]'))b.checked=['mon','wed','fri'].includes(b.value);
   fill(form);form.elements.units.value=window.BNB_MORE.unit();
   form.onsubmit=e=>{
     e.preventDefault();if(user()!==id)return dialog.close();
     const f=new FormData(form),d=f.getAll('days');
     if(d.length<2||d.length>5)return state('Choose between two and five programme days.');
     const prefs=clean({...Object.fromEntries(f),days:d,gear:f.getAll('gear')});
     try{localStorage.setItem(key(id),JSON.stringify(prefs))}catch{return state('Storage unavailable. Defaults were not saved.')}
     if(f.get('units')!==window.BNB_MORE.unit())window.BNB_MORE.setUnit(f.get('units'));
     if(setup)dialog.close();
     else state('Training defaults saved for this browser.');
     document.dispatchEvent(new Event('bnb-training-saved'));
   };
   $('rest').innerHTML=window.BNB_REST.settingsHtml();window.BNB_REST.wireSettings($('rest'));
   if(guest){
     $('login').onclick=login;
     $('backup').onclick=()=>{if(user()===id)document.getElementById('mls-backup-btn').click()};
   }
   for(const b of dialog.querySelectorAll('[data-profile]'))b.onclick=()=>{
     if(id!==user())return dialog.close();
     dialog.close();document.getElementById('account-profile-btn').click();
     const k=b.dataset.profile,target=document.getElementById('pf-'+k);
     if(k==='export')target?.click();
     else{if(k==='about'&&target?.tagName==='DETAILS')target.open=true;requestAnimationFrame(()=>target?.scrollIntoView({block:'start'}))}
   };
   $('local').onclick=()=>{
     if(user()!==id)return dialog.close();
     const data=localExport();
     const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
     a.download='Belles-n-Barz-Preferences.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
   };
   dialog.showModal();dialog.scrollTop=0;
 }
 document.querySelectorAll('[data-settings]').forEach(b=>b.onclick=()=>open());
 document.addEventListener('bnb-auth-changed',()=>{if(dialog.open)dialog.close()});
})();
