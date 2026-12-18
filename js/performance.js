(() => {
  'use strict';
  const $=id=>document.getElementById(id), all=(q,node=document)=>Array.from(node.querySelectorAll(q));
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const who=()=>window.BNB_USERS?.getSelf();
  const staff=document.body.classList.contains('staff-portal');
  const icon=path=>'<svg viewBox="0 0 24 24" aria-hidden="true" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';
  const glyphs=['M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M8 15l3 3 5-5','M2 10v4m3-8v12m3-10v8m0-4h8m0-4v8m3-10v12m3-8v4','M4 20v-6m6 6V9m6 11V4m5 16H2','M4 3v6q3 5 6 0V3M7 3v18M19 3q-6 4-5 11h5m0-11v18','M3 6h18M3 12h18M3 18h18'];
  all('.home-card-icon').forEach((el,i)=>el.innerHTML=icon(glyphs[i%5]));
  function searchTools(id,bar,title){
    const box=$(id), grid=$(bar); if(!box||!grid)return;
    box.innerHTML='<div class="pe-kicker">Belle’s n’ Barz Staff</div><h2>'+title+'</h2><input type="search" aria-label="Find a tool" placeholder="Find a tool…" /><div role="status"></div>';
    const input=box.querySelector('input');
    function filter(){
      const q=input.value.trim().toLowerCase();
      const buttons=all('button',grid);
      buttons.forEach(b=>b.classList.toggle('pe-filtered',!!q&&!b.textContent.toLowerCase().includes(q)));
      box.lastChild.textContent=q&&!buttons.some(b=>b.getClientRects().length)?'No matching tools. Clear the search to see all.':'';
    }
    input.oninput=filter;
    grid.addEventListener('click',()=>{input.value='';filter()});
    document.addEventListener('bnb-auth-changed',()=>{input.value='';filter()});
  }
  if(staff){
    window.bnbReportFile=(name,report)=>{
      const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
      const link=document.createElement('a');link.download=name+'.json';link.href=url;
      document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
    };
    searchTools('pe-admin','admin-section-switch','Gym operations');
    searchTools('pe-coach','coach-section-switch','Coaching desk');
    return;
  }
  const tc=window.BNB_TC;
  const routes=['member','session','review','nutrition','more'];
  const dock=document.createElement('nav');dock.id='pe-dock';dock.setAttribute('aria-label','Member shortcuts');dock.hidden=true;
  dock.innerHTML=['Today','Train','Progress','Nutrition','More'].map((v,i)=>'<button data-pe="'+routes[i]+'">'+icon(glyphs[i])+v+'</button>').join('');
  document.body.append(dock);
  function syncDock(){
    const panel=$('tab-member');
    dock.hidden=!(who()&&$('site-gym').classList.contains('active')&&panel.classList.contains('active'));
    document.body.classList.toggle('pe-docked',!dock.hidden);
    const key=panel.classList.contains('workout-mode')?(location.hash==='#session'&&document.body.dataset.peView==='review'?'review':'session'):!panel.classList.contains('member-content-mode')?(document.body.dataset.peView==='more'?'more':'member'):panel.classList.contains('me-section-mode')&&$('tab-nutrition').classList.contains('active')?'nutrition':'more';
    all('button',dock).forEach(b=>b.setAttribute('aria-current',b.dataset.pe===key?'page':'false'));
  }
  const observer=new MutationObserver(syncDock);
  ['site-gym','tab-member','tab-nutrition'].forEach(id=>observer.observe($(id),{attributes:true,attributeFilter:['class']}));
  function go(k){
    if(k==='feed'&&!who())return window.bnbEnterGym('login');
    if(k==='join')return $('home-start-btn').click();
    if(k==='more'){
      window.switchTab('member');
      document.body.dataset.peView='more';syncDock();
      return $('member-section-switch').scrollIntoView({block:'center'});
    }
    const inner=['nutrition','mealplan','recipes','fasting','weight','photos','track'].includes(k);
    if(inner&&!who())return window.bnbEnterGym('login');
    document.body.dataset.peView=k;
    window.switchSite('gym');
    window.switchTab(inner?'me':k==='review'?'session':k);
    if(inner)document.querySelector('[data-me-section="'+k+'"]')?.click();
    if(k==='review'){
      document.body.dataset.peView=k;
      stats();
      window.BnbPages?.track('session:review');
      setTimeout(()=>{if(document.body.dataset.peView==='review'&&$('site-gym').classList.contains('active'))$('pe-review').scrollIntoView({block:'start'})},360);
    }
    syncDock();
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-pe]');if(b)go(b.dataset.pe);
  });
  $('release-profile').onclick=()=>$('account-profile-btn').click();
  $('pe-login').onclick=()=>window.bnbEnterGym('login');
  function preview(day){
    if(!tc)return;
    const blocks=tc.programData[day]||[];

    all('.pe-days button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.day===day)));
    $('pe-plan').innerHTML='<h3>'+names[day]+' · '+esc(homeTitle(day))+'</h3><span>'+esc(homeDose(day))+'</span><div class="pe-grid">'+blocks.map(b=>'<article><b>'+esc(b.name)+'</b>'+b.exercises.map(x=>'<p>'+esc(x.name)+'<small>'+esc([x.sets,x.reps].filter(Boolean).join(' × '))+'</small></p>').join('')+'</article>').join('')+'</div><button class="pe-link">Open session →</button>';
    $('pe-plan').querySelector('button').onclick=()=>begin(day);
  }
  const modal=$('wf-modal'),body=$('wf-content'), today=()=>tc.DAY_ORDER[(new Date().getDay()+6)%7];
  const names={mon:'Monday',tue:'Tuesday',wed:'Wednesday',thu:'Thursday',fri:'Friday',sat:'Saturday',sun:'Sunday'};
  const lifts=d=>(tc.programData[d]||[]).flatMap(b=>b.exercises||[]);
  function homeTitle(d){
    if(!lifts(d).length)return 'Rest day';
    if(JSON.stringify(tc.programData[d])===JSON.stringify(tc.DEFAULT_PROGRAM[d]))return tc.DAY_META[d].title.split('—').pop().trim();
    return lifts(d).slice(0,2).map(e=>tc.splitAltFromName(e.name).name).join(' + ');
  }
  function homeDose(d){
    if(!lifts(d).length)return 'Recovery on the schedule. Choose another session if you prefer.';
    const st=tc.workoutStats({exercises:lifts(d)});
    return lifts(d).length+' exercises · '+tc.programData[d].length+' blocks'+(st.minutes?' · ≈ '+st.minutes+' min':'');
  }
  function paintHome(){
    if(!tc)return;
    const d=today();
    $('release-profile').hidden=!who();
    $('pe-login').hidden=!!who();
    $('club-access').textContent=who()?'Welcome, '+(who().fullName||'Member').split(' ')[0]:'Free workout log';
    $('wf-date').textContent=names[d]+' / Today’s workout';
    $('wf-title').textContent=homeTitle(d);$('wf-dose').textContent=homeDose(d);
    $('wf-start').textContent=lifts(d).length?'▶ Start workout':'▶ Start recovery';
    $('wf-note').textContent=who()?'Your programme · '+names[d]:'No account needed. Guest workouts stay in this browser.';
    preview(d);
  }
  window.bnbHomeDay=paintHome;
  function show(title,html){
    $('wf-heading').textContent=title;body.innerHTML=html;
    if(!modal.open)modal.showModal();modal.scrollTop=0;
  }
  function begin(d,custom){
    if(!custom&&!lifts(d).length){
      custom=[{name:'Recovery',exercises:[{name:'Easy walk',sets:'1',reps:'5 min'},{name:'Gentle mobility',sets:'1',reps:'3 min'}]}];
    }
    if(!tc.openHomeDay(d,custom))return;
    modal.close();go('session');
    window.bnbViews?.refresh(true);
    requestAnimationFrame(()=>window.bnbViews?.scroll());
  }
  document.addEventListener('click',e=>{
    if(!e.target.closest('[data-recovery]'))return;
    if(!$('site-home').classList.contains('active')){
      const anchor=modal.nextSibling;
      document.body.append(modal);
      modal.addEventListener('close',()=>{if(!modal.open)$('site-home').insertBefore(modal,anchor)},{once:true});
    }
    window.BNB_RECOVERY.open({modal,body,show,begin,today,homeTitle,esc});
  });
  $('wf-start').onclick=()=>begin(today());
  $('wf-build').onclick=()=>window.BNB_WEEK.open({show,body,modal,begin,today,esc});
  $('wf-browse').onclick=()=>{
    show('Choose a workout',tc.DAY_ORDER.map(d=>'<button class="wf-option" data-pick="'+d+'"><b>'+names[d]+' · '+esc(homeTitle(d))+'</b><small>'+esc(homeDose(d))+'</small></button>').join(''));
    all('[data-pick]',body).forEach(el=>el.onclick=()=>begin(el.dataset.pick));
  };
  for(const kind of ['trainer','gym']){
    $('wf-'+kind).onclick=()=>window.BNB_DIRECTORY.open(kind,{show,modal,body,who});
  }
  $('wf-personal').onclick=()=>{
    show('Personalise today',`<form id="wf-choices">
      <label>Goal<select name="goal"><option value="muscle">Build muscle</option><option value="strength">Strength</option><option value="fitness">General fitness</option></select></label>
      <label>Time<select name="minutes"><option>45</option><option>60</option><option>75</option></select> minutes</label>
      <fieldset><legend>Available equipment · leave blank for bodyweight</legend>
      ${[['db','Dumbbells'],['bench','Bench'],['bb','Barbell'],['cable','Machines'],['bar','Pull-up bar']].map(([k,l])=>'<label><input type="checkbox" name="equipment" value="'+k+'"> '+l+'</label>').join('')}</fieldset>
      <button class="pe-primary">Preview session</button></form><div id="wf-result" aria-live="polite"></div>`);
    window.BnbSettings?.fill($('wf-choices'));
    $('wf-choices').onsubmit=async e=>{
      e.preventDefault();const form=e.currentTarget, data=new FormData(form),result=$('wf-result');
      result.textContent='Building your workout…';
      try{
        await bnbLoadModule('programGenerator');
        const plan=window.bnbBuildProgram({equipment:data.getAll('equipment'),goal:data.get('goal'),minutes:+data.get('minutes'),days:'3',method:'manual',shuffle:0,progress:'auto',pairing:'template',warmup:false,hold:false,recovery:false});
        const blocks=plan.data.mon;
        result.innerHTML=blocks.map(b=>'<h3>'+esc(b.name)+'</h3>'+b.exercises.map(x=>'<p>'+esc(x.name)+' · '+esc(x.sets)+' × '+esc(x.reps)+'</p>').join('')).join('')+'<button class="pe-primary">Start this workout</button>';
        result.querySelector('button').onclick=()=>begin(today(),blocks);
        form.oninput=()=>result.replaceChildren();result.scrollIntoView({block:'nearest'});
      }catch{result.textContent='Could not load the workout builder. Try reconnecting or browse your week.'}
    };
  };
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)paintHome()});

  if(tc){
    tc.DAY_ORDER.forEach(day=>{
      const b=document.createElement('button');b.textContent=day.toUpperCase();b.dataset.day=day;b.onclick=()=>preview(day);document.querySelector('.pe-days').append(b);
    });
    paintHome();
  }
  async function details(){
    if(typeof bnbClient==='undefined')return;
    const {data,error}=await bnbClient.from('app_config').select('key,value').in('key',['gym_address','gym_phone','gym_email','gym_hours','gym_rates','gym_coaches','gym_stories']);
    if(error)throw error;
    const c=Object.fromEntries((data||[]).map(r=>[r.key,r.value.trim()]));
    for(const k of ['coaches','stories'])if(c['gym_'+k])$('pe-'+k).textContent=c['gym_'+k];
    $('pe-rates').prepend((c.gym_rates||'Ask at reception for current rates.')+'\n');
    all('.pe-contact').forEach(el=>{
      el.dataset.address=c.gym_address||'';
      el.textContent=[c.gym_address,c.gym_hours].filter(Boolean).join('\n');
      for(const [prefix,value] of [['tel:',c.gym_phone],['mailto:',c.gym_email]]){
        if(!value)continue;
        const a=document.createElement('a');a.href=prefix+value;a.textContent=value;el.append(a);
      }
      if(!el.textContent)el.textContent='Ask at reception about membership and opening hours.';
    });
  }
  details().catch(()=>all('.pe-contact').forEach(el=>el.textContent='Contact details unavailable. Please check your connection.'));
  async function packages(){
    if(typeof bnbClient==='undefined'||!window.BNB_CURRENCY)return;
    const {data,error}=await bnbClient.from('products').select('name,price,credits').eq('active',true).eq('type','package').eq('status','live').is('retailer_id',null).order('price').limit(3);
    if(!error)$('pe-prices').innerHTML=(data||[]).map(p=>'<p>'+esc(p.name)+' · '+esc(window.BNB_CURRENCY.format(p.price))+'</p>').join('');
  }
  document.addEventListener('bnb-currency-change',()=>{if($('pe-prices').textContent)packages().catch(()=>{})});
  const priceObserver=new IntersectionObserver(entries=>{
    if(entries.some(x=>x.isIntersecting)){priceObserver.disconnect();packages().catch(()=>{})}
  },{rootMargin:'300px'});priceObserver.observe($('pe-rates'));
  function progress(box,s,me,day,unit){
    const panel=document.createElement('div');
    panel.className='pr-panel';
    const label=d=>new Date(d+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric'});
    const last=s.weights.at(-1),before=s.weights.at(-2);
    const change=before?Math.round((last[1]-before[1])*100)/100:0;
    panel.innerHTML=`<div class="pe-actions"><button data-jump="mls-graph-section">Strength &amp; bests ↓</button>
      <button data-jump="mls-history-section">Workout history ↓</button><button data-jump="pr-body">Measurements ↓</button></div>
      <div class="pe-actions"><button data-pe="feed">Community</button><button data-recovery>Recovery &amp; wellness</button><span>${esc(window.BNB_RECOVERY.badge())}</span></div>
      <div class="pr-split"><article><div class="pe-kicker">Consistency · 4 weeks</div>
      <h3>${s.daily.size} active days</h3>
      <div class="pr-grid">${[...'MTWTFSS'].map(x=>'<span>'+x+'</span>').join('')}
      ${s.dates.map(d=>'<button aria-label="'+d+(s.daily.has(d)?' trained':'')+'" data-date="'+d+'" '+(s.daily.has(d)?'':'disabled')+'>'+Number(d.slice(-2))+'</button>').join('')}</div>
      <div class="pr-detail" aria-live="polite">Log a working set to highlight a day.</div></article>
      <article><div class="pe-kicker">Weekly workload</div><div class="pe-actions"><button data-unit="sets">Sets</button><button data-unit="volume">Volume (kg)</button></div><div class="pr-bars" aria-live="polite"></div><p>Weeks start Monday. The current week is still in progress.</p></article></div>
      <article id="pr-body"><div class="pe-kicker">Body measurements</div><h3>${last?last[1]+' kg · '+esc(last[0]):'Track your bodyweight'}</h3>
      <p>${before?(change>0?'+':'')+change+' kg since '+esc(before[0])+' · ':''}Uses the bodyweight field in your workout log.</p>
      ${me?'<div class="pe-actions"><button data-pe="weight">Weigh-ins &amp; tape measurements</button><button data-pe="photos">Photos</button><button data-pe="track">Progression</button></div>':'<p>Guest logs stay in this browser. Sign in for tape measurements and photos.</p><div class="pe-actions"><button data-pe="weight">Sign in</button></div>'}</article>`;
    box.querySelector('.pe-metrics').nextElementSibling.after(panel);
    all('[data-jump]',panel).forEach(b=>b.onclick=()=>$(b.dataset.jump).scrollIntoView({block:'start'}));
    const days=all('[data-date]:enabled',panel);
    days.forEach(b=>b.onclick=()=>{
      days.forEach(n=>n.setAttribute('aria-pressed',String(n===b)));
      const d=b.dataset.date;
      panel.querySelector('.pr-detail').textContent=label(d)+' · '+[...s.daily.get(d)].map(([name,n])=>name+' × '+n+(n===1?' set':' sets')).join(' · ');
    });
    (days.find(b=>b.dataset.date===day)||days.at(-1))?.onclick();
    const units=all('[data-unit]',panel);
    units.forEach(b=>b.onclick=()=>{
      units.forEach(n=>n.setAttribute('aria-pressed',String(n===b)));
      const values=s[b.dataset.unit],max=Math.max(1,...values);
      panel.querySelector('.pr-bars').innerHTML=values.map((v,i)=>'<div><span>'+label(s.dates[i*7])+'</span><i><b style="width:'+100*v/max+'%"></b></i><strong>'+v.toLocaleString(undefined,{maximumFractionDigits:1})+'</strong></div>').join('');
    });
    (units.find(b=>b.dataset.unit===unit)||units[0]).onclick();
  }
  function stats(){
    const t=window.BNB_TRAINING, box=$('pe-review'), week=$('pe-week');
    if(!t||!window.BNB_PERFORMANCE)return;
    const me=who(),s=window.BNB_PERFORMANCE.analyse(t.history()||[],t.plannedDays(),n=>window.BNB_MORE?.musclesOf(n)||['Other']);
    const ring=$('club-ring');
    ring.style.setProperty('--done',Math.min(100,s.matched/Math.max(1,s.planned)*100)+'%');
    ring.textContent=s.matched;
    ring.parentElement.setAttribute('aria-label','My progress. '+s.matched+' of '+s.planned+' planned days completed. '+s.days+' days logged, '+s.sets[3]+' sets this week');
    $('wf-week').textContent=s.days+' days · '+s.sets[3]+' sets this week';
    const metrics='<div class="pe-metrics">'+[[s.days,'Days logged'],[s.matched+' / '+s.planned,'Planned days hit'],[s.sets[3],'Working sets'],[Math.round(s.volume[3]).toLocaleString(),'Volume · kg']].map(([n,l])=>'<div><strong>'+n+'</strong>'+l+'</div>').join('')+'</div>';
    week.innerHTML=me?'<div class="pe-kicker">This week · '+esc(me.mstatus||'Account')+'</div>'+metrics+'<div class="pe-actions"><button data-pe="session">Train</button><button data-pe="review">Progress</button><button data-pe="nutrition">Nutrition</button><button data-pe="schedule">Bookings</button></div>':'';
    const max=Math.max(1,...s.groups.flatMap(x=>x[1]));
    const activeDay=box.querySelector('[data-date][aria-pressed=true]')?.dataset.date;
    const activeUnit=box.querySelector('[data-unit][aria-pressed=true]')?.dataset.unit;
    const selected=box.querySelector('select')?.value, expanded=box.querySelector('details')?.open;
    box.innerHTML='<div class="pe-actions"><h2 style="margin-right:auto">My progress</h2><button data-pe="session">Train now →</button></div><div class="pe-kicker">This week</div>'+metrics+
      '<p>Planned days count logs on scheduled weekdays. Volume uses weight × reps, excluding warm-ups.</p>'+
      (s.groups.length?'<h3>Working sets by muscle</h3><p>Four weeks starting on the dates below. A compound lift can count for several muscles.</p><table><thead><tr><th>Week of</th>'+[0,7,14,21].map(i=>'<th>'+s.dates[i].slice(5)+'</th>').join('')+'</tr></thead><tbody>'+s.groups.map(([g,v])=>'<tr><th>'+esc(g)+'</th>'+v.map(n=>'<td style="background:rgba(211,161,27,'+(.04+.48*n/max)+')">'+n+'</td>').join('')+'</tr>').join('')+'</tbody></table>':'<p>Log a working set to start your four-week chart.</p>')+
      '<h3>New weight records</h3>'+(s.records.slice(0,6).map(r=>'<p>'+esc(r.date)+' · '+esc(r.name)+' <b>'+r.kg+' kg</b></p>').join('')||'<p>Beat a previous weight to see a record here.</p>')+
      '<details><summary>Plan a deload</summary><p>Preview a lighter week. This does not change your programme.</p><label>Reduce planned sets by <select><option>20</option><option>30</option><option>40</option><option>50</option></select> %</label><div class="pe-deload"></div></details>';
    const sel=box.querySelector('select');
    progress(box,s,me,activeDay,activeUnit);
    if(selected)sel.value=selected;
    if(expanded)box.querySelector('details').open=true;
    sel.onchange=()=>{box.querySelector('.pe-deload').innerHTML=tc.DAY_ORDER.map(d=>{
      const nums=(tc.programData[d]||[]).flatMap(b=>b.exercises).map(x=>parseInt(x.sets,10)).filter(n=>n>0);
      const sum=nums.reduce((a,n)=>a+n,0);
      return sum?'<p>'+d.toUpperCase()+' · '+sum+' → '+nums.reduce((a,n)=>a+Math.max(1,Math.round(n*(1-Number(sel.value)/100))),0)+' sets</p>':'';
    }).join('')};sel.onchange();
  }
  window.bnbRefreshPerformance=stats;
  document.addEventListener('bnb-auth-changed',()=>{syncDock();stats();paintHome();if(modal.open)modal.close()});
  window.addEventListener('pageshow',syncDock);
  syncDock();stats();
  const log=$('mls-blocks'),floor=$('pe-floor');
  let focus=false;
  function updateFloor(){
    const sets=all('.ls-set',log),next=sets.find(x=>!x.classList.contains('done'));
    const count=sets.filter(x=>x.classList.contains('done')).length;
    floor.hidden=!sets.length||log.classList.contains('pp-hide');
    $('pe-count').textContent=count+' / '+sets.length+' sets';
    const progress=floor.querySelector('progress');progress.max=sets.length||1;progress.value=count;
    $('pe-next').disabled=!next;
    $('pe-focus').setAttribute('aria-pressed',String(focus));
    $('pe-focus').textContent=focus?'All blocks':'Focus block';
    all('.ls-block',log).forEach(b=>b.hidden=!!(focus&&next&&!b.contains(next)));
    sets.forEach((row,i)=>all('input',row).forEach(input=>{
      if(!input.hasAttribute('aria-label'))input.setAttribute('aria-label','Set '+(i+1)+' '+(input.type==='checkbox'?'complete':input.inputMode==='decimal'?'load':'reps'));
    }));
    return next;
  }
  $('pe-focus').onclick=()=>{focus=!focus;updateFloor()};
  $('pe-next').onclick=()=>{const next=updateFloor();if(next){window.bnbViews?.reveal(next);next.scrollIntoView({block:'center'})}};
  new MutationObserver(updateFloor).observe(log,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
  updateFloor();
})();

