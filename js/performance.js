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
  const routes=['home','session','review','tools','quick'];
  const dock=document.createElement('nav');
  dock.id='pe-dock';
  dock.setAttribute('aria-label','Training navigation');
  glyphs[3]='M12 7a8 8 0 1 0 .01 0M9 3h6M12 3v4M12 15l3-4';
  dock.innerHTML=['Today','Train','Progress','Tools','More'].map((v,i)=>'<button data-pe="'+routes[i]+'">'+icon(glyphs[i])+v+'</button>').join('');
  document.body.append(dock);
  const menu=$('quick-menu');
  function openMenu(){
    $('quick-account').textContent=who()?'Member dashboard':'Member sign in';
    document.body.append(menu);
    menu.showModal();
    menu.scrollTop=0;
  }
  $('open-more').onclick=openMenu;
  const advanced=$('advanced-dialog');
  document.body.append(advanced);
  const selectAdvanced=key=>{
    if(!['plan','review','data'].includes(key))key='plan';
    all('[data-advanced-tab]',advanced).forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.advancedTab===key)));
    all('[data-advanced-panel]',advanced).forEach(p=>p.hidden=p.dataset.advancedPanel!==key);
  };
  function openAdvanced(key){
    selectAdvanced(key);
    if(menu.open)menu.close();
    if(!advanced.open)advanced.showModal();
    advanced.scrollTop=0;
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-advanced]');if(b)openAdvanced(b.dataset.advanced);
  });
  advanced.addEventListener('click',e=>{
    const tab=e.target.closest('[data-advanced-tab]');if(tab){selectAdvanced(tab.dataset.advancedTab);return;}
    const launch=e.target.closest('[data-advanced-launch]');if(!launch)return;
    advanced.close();
    if(launch.id==='wf-personal'||launch.id==='wf-build')window.switchSite('home');
  },true);

  $('quick-account').onclick=()=>who()?go('member'):window.bnbEnterGym('login');
  menu.addEventListener('click',e=>{
    const button=e.target.closest('.quick-grid button');
    if(!button)return;
    menu.close();
    if(button.id.startsWith('wf-'))window.switchSite('home');
  },true);
  function syncDock(){
    const home=$('site-home').classList.contains('active');
    const gym=$('site-gym').classList.contains('active');
    const panel=$('tab-member');
    dock.hidden=!(home||gym);
    document.body.classList.toggle('pe-docked',!dock.hidden);
    const workout=panel.classList.contains('active')&&panel.classList.contains('workout-mode');
    const key=home?'home':$('tab-tools').classList.contains('active')?'tools':
      workout?(document.body.dataset.peView==='review'?'review':'session'):'quick';
    all('button',dock).forEach(b=>b.setAttribute('aria-current',b.dataset.pe===key?'page':'false'));
  }
  const observer=new MutationObserver(syncDock);
  ['site-home','site-gym','tab-member','tab-session','tab-tools','tab-nutrition'].forEach(id=>observer.observe($(id),{attributes:true,attributeFilter:['class']}));
  const session=$('tab-session'),sectionNav=$('session-nav');
  function section(name){
    session.dataset.section=name;
    for(const button of sectionNav.children){
      button.setAttribute('aria-pressed',String(button.dataset.session===name));
    }
  }
  window.bnbWorkoutSection=section;
  section(document.body.dataset.peView==='review'?'progress':'log');
  sectionNav.hidden=false;
  for(const button of sectionNav.children)button.onclick=()=>{
    const name=button.dataset.session;
    if(session.dataset.section===name)return;
    if(name==='log')go('session');
    else if(document.body.dataset.peView==='review')section(name);
    else go('review',name);
  };
  function go(k,report='progress'){
    if(k==='home')return window.switchSite('home');
    if(k==='tools')return $('quick-tools').click();
    if(k==='quick')return openMenu();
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
      section(report);
      stats();
      window.BnbPages?.track('session:review');
      setTimeout(()=>{if(document.body.dataset.peView==='review'&&$('site-gym').classList.contains('active'))sectionNav.scrollIntoView({block:'start'})},360);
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

    all('.pe-days button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.day===day)));
    $('pe-plan').innerHTML='<div><b>'+names[day]+' · '+esc(homeTitle(day))+'</b><small>'+esc(homeDose(day))+'</small></div><button>Preview</button>';
    $('pe-plan').querySelector('button').onclick=()=>showPlan(day);
  }
  function showPlan(day){
    const plan=tc.programData[day]||[];
    const content=lifts(day).length?plan.map(b=>'<article><b>'+esc(b.name)+'</b>'+b.exercises.map(x=>'<p>'+esc(x.name)+'<small>'+esc([x.sets,x.reps].filter(Boolean).join(' × '))+'</small></p>').join('')+'</article>').join(''):'<article>Easy walk · 5 min<br>Gentle mobility · 3 min</article>';
    show(names[day]+' · '+homeTitle(day),'<div class="pe-grid">'+content+'</div><div class="pe-actions"><button class="pe-primary" id="start-plan">'+(lifts(day).length?'Start workout':'Start recovery')+'</button><button id="pick-plan">Other days</button></div>');
    $('start-plan').onclick=()=>begin(day);
    $('pick-plan').onclick=chooseDay;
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
  // Account-specific actions are painted from the current local session only.
  function paintDashboard(history){
    const settings=window.BnbSettings;
    if(!settings)return;
    const me=who(),prefs=settings.current(),skipped=settings.skipped();
    const last=settings.latest(history,tc.localIsoDate());
    const panel=$('home-personal');
    panel.hidden=false;
    $('hp-label').textContent=me?'Member dashboard':last?'Guest training log':'Free guest access';
    $('hp-title').textContent=me?(me.plan||'Your gym account'):last?'Welcome back':'Train at your own pace';
    const status=me?.mstatus?String(me.mstatus).replace(/_/g,' '):'';
    const info=me?[status&&'Membership · '+status,me.trainer&&'Coach · '+me.trainer].filter(Boolean):[];
    if(last){
      const date=new Date(last.date+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
      info.push('Last log · '+date+' · '+last.sets+(last.sets===1?' working set':' working sets'));
    }else if(!me)info.push('Start immediately or tailor new workouts to your routine.');
    $('hp-info').textContent=info.join('  /  ');
    $('hp-info').hidden=!info.length;
    $('hp-guest').hidden=!!me;
    $('hp-member').hidden=!me;
    $('hp-backup').hidden=!last;
    $('hp-summary').textContent=prefs?settings.describe(prefs):skipped?'Set your workout preferences whenever you like.':'Choose your goal, experience, time, equipment and training days.';
    $('hp-setup').textContent=prefs?'Edit preferences':'Set up training';
    $('hp-skip').hidden=!!prefs||skipped;
    $('hp-create').hidden=!prefs;
    $('hp-week').hidden=!prefs;
    $('hp-personal').classList.toggle('hp-compact',skipped&&!prefs);
  }
  $('hp-setup').onclick=()=>window.BnbSettings.setup();
  $('hp-skip').onclick=()=>{
    window.BnbSettings.skip();
    paintDashboard(window.BNB_TRAINING?.history()||[]);
    $('hp-setup').focus({preventScroll:true});
  };
  $('hp-create').onclick=()=>$('wf-personal').click();
  $('hp-week').onclick=()=>$('wf-build').click();
  $('hp-backup').onclick=()=>openAdvanced('data');
  $('hp-signin').onclick=()=>window.bnbEnterGym('login');
  document.addEventListener('bnb-training-saved',()=>{
    paintDashboard(window.BNB_TRAINING?.history()||[]);
    $('hp-message').textContent='Preferences saved in this browser. Your current programme is unchanged.';
  });
  document.addEventListener('bnb-auth-changed',()=>{$('hp-message').textContent=''});
  document.addEventListener('member-history-ready',()=>paintDashboard(window.BNB_TRAINING?.history()||[]));
  function paintHome(){
    if(!tc)return;
    const d=today();
    $('release-profile').hidden=!who();
    $('pe-login').hidden=!!who();
    $('club-access').textContent=who()?'Welcome, '+(who().fullName||'Member').split(' ')[0]:'Free workout log';
    $('wf-date').textContent=names[d]+' / Today’s workout';
    $('wf-title').textContent=homeTitle(d);$('wf-dose').textContent=homeDose(d);
    const active=tc.resumeDay();
    if(active){
      $('wf-date').textContent=names[active]+' / In progress';
      $('wf-title').textContent=tc.isFreeformDay(active)?'Freeform workout':homeTitle(active);
      $('wf-dose').textContent='Your logged sets are saved on this device';
    }
    $('wf-browse').textContent=active?'Preview today':'Preview workout';
    $('wf-start').textContent=active?'▶ Resume '+names[active]:lifts(d).length?'▶ Start workout':'▶ Start recovery';
    $('wf-note').textContent=who()?'Your programme · '+names[active||d]:'No account needed. Guest workouts stay in this browser.';
    preview(d);
    all('.pe-days button').forEach(b=>b.setAttribute('aria-current',b.dataset.day===d?'date':'false'));
  }
  window.bnbHomeDay=paintHome;
  new MutationObserver(()=>{
    if($('site-home').classList.contains('active')){paintHome();scheduleStats()}
  }).observe($('site-home'),{attributes:true,attributeFilter:['class']});
  function show(title,html){
    $('wf-heading').textContent=title;body.innerHTML=html;
    if(!modal.open)modal.showModal();modal.scrollTop=0;
    $('wf-heading').focus({preventScroll:true});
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
    const cycle=e.target.closest('[data-cycle]');
    if(!cycle&&!e.target.closest('[data-recovery]'))return;
    if(!$('site-home').classList.contains('active')){
      const anchor=modal.nextSibling;
      document.body.append(modal);
      modal.addEventListener('close',()=>{if(!modal.open)$('site-home').insertBefore(modal,anchor)},{once:true});
    }
    if(cycle)window.BNB_CYCLE_UI.open({modal,body,show,view:cycle.dataset.cycle});
    else window.BNB_RECOVERY.open({modal,body,show,begin,today,homeTitle,esc});
  });
  window.bnbManualWorkout={
    label(d){
      if(!names[d]||!lifts(d).length)return '';
      return (tc.resumeDay()===d&&!tc.isFreeformDay(d)?'Resume ':'Start ')+names[d]+' workout';
    },
    open(d){
      if(!names[d]||!lifts(d).length)return;
      if(tc.resumeDay()===d&&!tc.isFreeformDay(d)){
        tc.resumeHomeDay(d);
        go('session');
        requestAnimationFrame(()=>window.bnbViews?.resume());
        return;
      }
      if(tc.isFreeformDay(d)&&!confirm('Open the '+names[d]+' programme? Your freeform entries will stay in the Freeform view.'))return;
      begin(d);
    }
  };
  $('wf-start').onclick=()=>{
    const day=tc.resumeDay();
    if(!day)return begin(today());
    tc.resumeHomeDay(day);
    go('session');
    requestAnimationFrame(()=>window.bnbViews?.resume());
  };
  $('wf-build').onclick=()=>window.BNB_WEEK.open({show,body,modal,begin,today,esc});
  $('wf-heading').tabIndex=-1;
  $('wf-browse').onclick=()=>showPlan(today());
  function chooseDay(){
    show('Choose a workout',tc.DAY_ORDER.map(d=>'<button class="wf-option" data-pick="'+d+'"><b>'+names[d]+' · '+esc(homeTitle(d))+'</b><small>'+esc(homeDose(d))+'</small></button>').join(''));
    all('[data-pick]',body).forEach(el=>el.onclick=()=>showPlan(el.dataset.pick));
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
    const controls=window.BnbFeedback.builder($('wf-choices'),modal,$('wf-result'));
    $('wf-choices').onsubmit=e=>{
      e.preventDefault();const form=e.currentTarget, data=new FormData(form),result=$('wf-result');
      controls.run('Building your workout…',()=>{
        const plan=window.bnbBuildProgram({equipment:data.getAll('equipment'),goal:data.get('goal'),minutes:+data.get('minutes'),days:'3',method:'manual',shuffle:0,progress:'auto',pairing:'template',warmup:false,hold:false,recovery:false});
        const blocks=plan.data.mon;
        if(!blocks?.some(b=>b.exercises?.length))throw Error('No exercises match these settings. Adjust the equipment or time and try again.');
        result.innerHTML=blocks.map(b=>'<h3>'+esc(b.name)+'</h3>'+b.exercises.map(x=>'<p>'+esc(x.name)+' · '+esc(x.sets)+' × '+esc(x.reps)+'</p>').join('')).join('')+'<button class="pe-primary">Start this workout</button>';
        result.querySelector('button').onclick=()=>begin(today(),blocks);
        result.dataset.feedback='ready';
        result.scrollIntoView({block:'nearest'});
      });
    };
  };
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)paintHome()});

  if(tc){
    tc.DAY_ORDER.forEach(day=>{
      const b=document.createElement('button');b.textContent=names[day].slice(0,3);b.setAttribute('aria-label',names[day]);b.dataset.day=day;b.onclick=()=>preview(day);document.querySelector('.pe-days').append(b);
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
  function progress(box,s,me,day,unit,previous){
    const panel=document.createElement('div');
    panel.className='pr-panel';
    const label=d=>new Date(d+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric'});
    const last=s.weights.at(-1),before=s.weights.at(-2);
    const change=before?Math.round((last[1]-before[1])*100)/100:0;
    panel.innerHTML=`<div class="pe-actions"><button data-pe="feed">Community</button><button data-advanced="review">Advanced</button><span>${esc(window.BNB_RECOVERY.badge())}</span></div>
      <div class="pr-split"><article><div class="pe-kicker">Consistency · 4 weeks</div>
      <h3>${s.daily.size} active days</h3>
      <div class="pr-grid">${[...'MTWTFSS'].map(x=>'<span>'+x+'</span>').join('')}
      ${s.dates.map(d=>'<button aria-label="'+d+(s.daily.has(d)?' trained':'')+'" data-date="'+d+'" '+(s.daily.has(d)?'':'disabled')+'>'+Number(d.slice(-2))+'</button>').join('')}</div>
      <div class="pr-detail" aria-live="polite">Log a working set to highlight a day.</div></article>
      <article class="weekly-work"><div class="pe-kicker">Weekly workload</div>
      <div class="pe-actions" role="group" aria-label="Weekly measure"><button data-unit="sets">Sets</button><button data-unit="volume">Volume (kg)</button><button data-unit="days">Days</button></div>
      <label class="week-match"><input id="pr-match" type="checkbox"> Compare the same weekdays</label>
      <div class="pr-bars" role="group" aria-label="Select a week starting Monday"></div>
      <p class="week-comparison" role="status"></p><small>Choose a bar to inspect that week. Current totals run through today.</small></article></div>
      <article id="pr-body"><div class="pe-kicker">Body measurements</div><h3>${last?last[1]+' kg · '+esc(last[0]):'Track your bodyweight'}</h3>
      <p>${before?(change>0?'+':'')+change+' kg since '+esc(before[0])+' · ':''}Uses the bodyweight field in your workout log.</p>
      ${me?'<div class="pe-actions"><button data-pe="weight">Weigh-ins &amp; tape measurements</button><button data-pe="photos">Photos</button><button data-pe="track">Progression</button></div>':'<p>Guest logs stay in this browser. Sign in for tape measurements and photos.</p><div class="pe-actions"><button data-pe="weight">Sign in</button></div>'}</article>`;
    box.querySelector('.pe-metrics').nextElementSibling.after(panel);
    box.querySelector('[data-panel=body]').append(panel.querySelector('#pr-body'));

    const days=all('[data-date]:enabled',panel);
    days.forEach(b=>b.onclick=()=>{
      days.forEach(n=>n.setAttribute('aria-pressed',String(n===b)));
      const d=b.dataset.date;
      const totals=s.trends.days.get(d);
      panel.querySelector('.pr-detail').textContent=label(d)+' · '+format(totals.volume)+' kg volume · '+[...s.daily.get(d)].map(([name,n])=>name+' × '+n+(n===1?' set':' sets')).join(' · ');
    });

    const units=all('[data-unit]',panel);
    const mode=panel.querySelector('#pr-match');
    const bars=panel.querySelector('.pr-bars');
    const detail=panel.querySelector('.week-comparison');
    const calendar=all('[data-date]',panel);
    const format=value=>value.toLocaleString(undefined,{maximumFractionDigits:1});
    let selected=previous.week||s.dates[21];
    let metric=unit||'sets';
    mode.checked=previous.match??true;
    const measure=n=>metric==='volume'?'kg volume':metric==='days'?(n===1?'active day':'active days'):(n===1?'working set':'working sets');
    const buttons=s.dates.filter((_,i)=>i%7===0).map(start=>{
      const button=document.createElement('button');
      button.type='button';
      button.dataset.week=start;
      button.innerHTML='<span></span><i aria-hidden="true"><b></b></i><strong></strong>';
      button.onclick=()=>{selected=start;drawWeeks(true)};
      bars.append(button);
      return button;
    });
    function drawWeeks(jump){
      const rows=s.trends.weeks(mode.checked);
      const chosen=rows.find(r=>r.from===selected)||rows[3];
      selected=chosen.from;
      const maximum=Math.max(1,...rows.map(row=>row[metric]));
      const span=r=>r.from===r.to?label(r.from):label(r.from)+' – '+label(r.to);
      units.forEach(b=>b.setAttribute('aria-pressed',String(metric===b.dataset.unit)));
      buttons.forEach((button,i)=>{
        const row=rows[i],value=row[metric];
        button.setAttribute('aria-pressed',String(row===chosen));
        button.setAttribute('aria-label',span(row)+', '+format(value)+' '+measure(value));
        button.querySelector('span').textContent=label(row.from);
        button.querySelector('b').style.width=(value/maximum*100)+'%';
        button.querySelector('strong').textContent=format(value);
      });
      const within=b=>b.dataset.date>=chosen.from&&b.dataset.date<=chosen.to;
      calendar.forEach(b=>b.classList.toggle('week-selected',within(b)));
      if(jump){
        const latest=days.filter(within).at(-1);
        if(latest)latest.onclick();
        else{
          days.forEach(b=>b.setAttribute('aria-pressed','false'));
          panel.querySelector('.pr-detail').textContent='No working sets logged for '+span(chosen)+'.';
        }
      }
      const prior=chosen.prior;
      const diff=chosen[metric]-prior[metric];
      const delta=diff===0?'No change':(diff>0?'+':'−')+format(Math.abs(diff))+' '+measure(Math.abs(diff));
      const percent=prior[metric]&&diff?' ('+(diff>0?'+':'')+format(diff/prior[metric]*100)+'%)':'';
      const comparison=!prior.days?'No logged sets for '+span(prior)+'.':
        delta+percent+' vs '+span(prior)+' ('+format(prior[metric])+').';
      detail.textContent=span(chosen)+' · '+format(chosen[metric])+' '+measure(chosen[metric])+'. '+comparison;
    }
    units.forEach(b=>b.onclick=()=>{metric=b.dataset.unit;drawWeeks(false)});
    mode.onchange=()=>drawWeeks(true);
    const active=days.find(b=>b.dataset.date===day);
    drawWeeks(!active);
    if(active)active.onclick();
  }
  function dashboard(box,data,previous){
    const tabs=box.querySelector('.pa-tabs');
    const num=n=>n.toLocaleString(undefined,{maximumFractionDigits:2});
    const label=d=>new Date(d+'T12:00:00').toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
    const range=box.querySelector('#pa-range'),lift=box.querySelector('#pa-lift'),metric=box.querySelector('#pa-metric');
    const sections=all('[data-panel]',box);
    function activate(key){
      sections.forEach(p=>p.hidden=p.dataset.panel!==key);
      all('button',tabs).forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===key)));
    }
    all('button',tabs).forEach(b=>b.onclick=()=>activate(b.dataset.view));
    activate(previous.view||'week');
    const exercises=data.exercises;
    exercises.forEach(x=>lift.add(new Option(x.name,x.name)));
    if(exercises.some(x=>x.name===previous.lift))lift.value=previous.lift;
    if(previous.range)range.value=previous.range;
    if(previous.metric)metric.value=previous.metric;
    lift.disabled=metric.disabled=!exercises.length;
    function draw(){
      const n=Number(range.value),a=data.period(n),b=data.period(n,n);
      $('pa-dates').textContent=label(a.from)+' – '+label(a.to)+' compared with '+label(b.from)+' – '+label(b.to);
      $('pa-comparison').innerHTML=[['days','Active days'],['sets','Working sets'],['volume','Volume · kg']].map(([k,title])=>{
        const diff=Math.round((a[k]-b[k])*100)/100;
        return '<div>'+title+'<strong>'+num(a[k])+'</strong><small>'+(diff>0?'+':'')+num(diff)+' · previously '+num(b[k])+'</small></div>';
      }).join('');
      const x=exercises[lift.selectedIndex],field=metric.value;
      const points=(x?.points||[]).filter(p=>p.date>=a.from&&p[field]>0);
      const chart=$('pa-chart');
      if(!points.length){
        chart.textContent=!x?'Log a working set to see your exercise history.':field==='kg'?'No weighted sets with reps in this period. Try Working sets or a longer period.':'No working sets in this period. Try a longer period.';
        return;
      }
      const peak=Math.max(...points.map(p=>p[field]));
      chart.innerHTML=points.slice().reverse().map(p=>'<div><time datetime="'+p.date+'">'+esc(label(p.date))+'</time><span aria-hidden="true"><i style="width:'+100*p[field]/peak+'%"></i></span><b>'+num(p[field])+(field==='kg'?' kg × '+num(p.reps):' sets')+'</b></div>').join('');
      chart.scrollTop=0;
    }
    range.onchange=lift.onchange=metric.onchange=draw;draw();
    const row=(name,p)=>'<div><span>'+esc(name)+'<small>'+esc(label(p.date))+'</small></span><b>'+num(p.kg)+' kg × '+num(p.reps)+(p.gain?'<small>+'+num(p.gain)+' kg</small>':'')+'</b></div>';
    $('pa-bests').innerHTML=exercises.filter(x=>x.best).map(x=>row(x.name,x.best)).join('')||'Log a weight and reps to establish your first best.';
    $('pa-records').innerHTML=data.records.slice(0,12).map(p=>row(p.name,p)).join('')||'Beat your previous heaviest load on another day to see an improvement.';
  }
  // Coalesce synchronous updates from navigation, login and logger rendering.
  let pendingStats=false;
  function scheduleStats(){
    if(pendingStats)return;
    pendingStats=true;
    queueMicrotask(()=>{if(pendingStats)stats()});
  }
  function stats(){
    pendingStats=false;
    const t=window.BNB_TRAINING, box=$('pe-review'), week=$('pe-week');
    if(!t||!window.BNB_PERFORMANCE)return;
    const history=t.history()||[],me=who(),s=window.BNB_PERFORMANCE.analyse(history,t.plannedDays(),n=>window.BNB_MORE?.musclesOf(n)||['Other']);
    paintDashboard(history);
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
    const previous={week:box.querySelector('[data-week][aria-pressed=true]')?.dataset.week,
      match:box.querySelector('#pr-match')?.checked,view:box.querySelector('[data-view][aria-pressed=true]')?.dataset.view,range:$('pa-range')?.value,lift:$('pa-lift')?.value,metric:$('pa-metric')?.value};
    const selected=box.querySelector('details select')?.value, expanded=box.querySelector('details')?.open;
    box.innerHTML='<div class="pe-actions"><h2 style="margin-right:auto">My progress</h2><button data-pe="session">Train now →</button></div>'+
      '<div class="pa-tabs" role="group" aria-label="Progress view"><button data-view="week">Week</button><button data-view="trend">Trends</button><button data-view="best">Records</button><button data-view="body">Body</button></div><section data-panel="week"><div class="pe-kicker">This week</div>'+metrics+
      '<p>Planned days count logs on scheduled weekdays. Volume uses weight × reps, excluding warm-ups.</p>'+
      (s.groups.length?'<h3>Working sets by muscle</h3><p>Four weeks starting on the dates below. A compound lift can count for several muscles.</p><table><thead><tr><th>Week of</th>'+[0,7,14,21].map(i=>'<th>'+s.dates[i].slice(5)+'</th>').join('')+'</tr></thead><tbody>'+s.groups.map(([g,v])=>'<tr><th>'+esc(g)+'</th>'+v.map(n=>'<td style="background:rgba(211,161,27,'+(.04+.48*n/max)+')">'+n+'</td>').join('')+'</tr>').join('')+'</tbody></table>':'<p>Log a working set to start your four-week chart.</p>')+
      '<details><summary>Plan a deload</summary><p>Preview a lighter week. This does not change your programme.</p><label>Reduce planned sets by <select><option>20</option><option>30</option><option>40</option><option>50</option></select> %</label><div class="pe-deload"></div></details></section>';
    box.querySelector('[data-panel=week]').insertAdjacentHTML('afterend',`
      <section data-panel="trend" hidden>
        <label>Compare periods<select id="pa-range"><option value="7">Last 7 days</option><option value="28" selected>Last 28 days</option><option value="84">Last 84 days</option></select></label>
        <p id="pa-dates"></p><div id="pa-comparison" aria-live="polite"></div>
        <p>Each active day counts once. Volume uses kg × reps. Warm-ups are excluded.</p>
        <h3>Exercise history</h3>
        <div class="pa-filter"><label>Exercise<select id="pa-lift"></select></label><label>Measure<select id="pa-metric"><option value="kg">Heaviest load</option><option value="sets">Working sets</option></select></label></div>
        <p>Latest training day first. The longest bar marks the highest value in the selected period.</p>
        <div id="pa-chart" role="region" aria-label="Daily exercise results" aria-live="polite" tabindex="0"></div>
      </section>
      <section data-panel="best" hidden>
        <h3>Recent weight records</h3><p>Up to 12 improvements over earlier training days. Only completed working sets with a positive weight and reps qualify.</p>
        <div class="pa-list" id="pa-records"></div><h3>Best loads in saved history</h3><div class="pa-list" id="pa-bests"></div>
      </section>
      <section class="pr-panel" data-panel="body" hidden></section>`);
    const sel=box.querySelector('details select');
    progress(box,s,me,activeDay,activeUnit,previous);
    dashboard(box,s.trends,previous);
    if(selected)sel.value=selected;
    if(expanded)box.querySelector('details').open=true;
    sel.onchange=()=>{box.querySelector('.pe-deload').innerHTML=tc.DAY_ORDER.map(d=>{
      const nums=(tc.programData[d]||[]).flatMap(b=>b.exercises).map(x=>parseInt(x.sets,10)).filter(n=>n>0);
      const sum=nums.reduce((a,n)=>a+n,0);
      return sum?'<p>'+d.toUpperCase()+' · '+sum+' → '+nums.reduce((a,n)=>a+Math.max(1,Math.round(n*(1-Number(sel.value)/100))),0)+' sets</p>':'';
    }).join('')};sel.onchange();
  }
  window.bnbRefreshPerformance=scheduleStats;
  document.addEventListener('bnb-auth-changed',()=>{syncDock();scheduleStats();paintHome();if(menu.open)menu.close();if(modal.open)modal.close()});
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

