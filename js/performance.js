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
      stats();
      setTimeout(()=>$('pe-review').scrollIntoView({block:'start'}),360);
    }
    syncDock();
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-pe]');if(b)go(b.dataset.pe);
  });
  $('pe-login').onclick=()=>window.bnbEnterGym('login');
  function preview(day){
    if(!tc)return;
    const blocks=tc.DEFAULT_PROGRAM[day]||[];
    const meta=tc.DAY_META[day];
    all('.pe-days button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.day===day)));
    $('pe-plan').innerHTML='<h3>'+esc(meta.title)+'</h3><span>'+esc(meta.duration)+'</span><div class="pe-grid">'+blocks.map(b=>'<article><b>'+esc(b.name)+'</b>'+b.exercises.map(x=>'<p>'+esc(x.name)+'<small>'+esc([x.sets,x.reps].filter(Boolean).join(' × '))+'</small></p>').join('')+'</article>').join('')+'</div><button class="pe-link">Open manual →</button>';
    $('pe-plan').querySelector('button').onclick=()=>go(day);
  }
  if(tc){
    tc.DAY_ORDER.forEach(day=>{
      const b=document.createElement('button');b.textContent=day.toUpperCase();b.dataset.day=day;b.onclick=()=>preview(day);document.querySelector('.pe-days').append(b);
    });
    preview(tc.DAY_ORDER[(new Date().getDay()+6)%7]);
  }
  async function details(){
    if(typeof bnbClient==='undefined')return;
    const {data,error}=await bnbClient.from('app_config').select('key,value').in('key',['gym_address','gym_phone','gym_email','gym_hours','gym_rates','gym_coaches','gym_stories']);
    if(error)throw error;
    const c=Object.fromEntries((data||[]).map(r=>[r.key,r.value.trim()]));
    for(const k of ['coaches','stories'])if(c['gym_'+k])$('pe-'+k).textContent=c['gym_'+k];
    $('pe-rates').prepend((c.gym_rates||'Ask at reception for current rates.')+'\n');
    all('.pe-contact').forEach(el=>{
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
  function stats(){
    const t=window.BNB_TRAINING, box=$('pe-review'), week=$('pe-week');
    if(!t||!window.BNB_PERFORMANCE)return;
    const me=who(),s=window.BNB_PERFORMANCE.analyse(t.history()||[],t.plannedDays(),n=>window.BNB_MORE?.musclesOf(n)||['Other']);
    const metrics='<div class="pe-metrics">'+[[s.days,'Days logged'],[s.matched+' / '+s.planned,'Planned days hit'],[s.sets[3],'Working sets'],[Math.round(s.volume[3]).toLocaleString(),'Volume · kg']].map(([n,l])=>'<div><strong>'+n+'</strong>'+l+'</div>').join('')+'</div>';
    week.innerHTML=me?'<div class="pe-kicker">This week · '+esc(me.mstatus||'Account')+'</div>'+metrics+'<div class="pe-actions"><button data-pe="session">Train</button><button data-pe="review">Progress</button><button data-pe="nutrition">Nutrition</button><button data-pe="schedule">Bookings</button></div>':'';
    const max=Math.max(1,...s.groups.flatMap(x=>x[1]));
    const selected=box.querySelector('select')?.value, expanded=box.querySelector('details')?.open;
    box.innerHTML='<div class="pe-kicker">Training review / This week</div>'+metrics+
      '<p>Planned days count logs on scheduled weekdays. Volume uses weight × reps, excluding warm-ups.</p>'+
      (me?'<div class="pe-actions"><button data-pe="weight">Body metrics</button><button data-pe="track">Progression</button><button data-pe="photos">Photos</button></div>':'')+
      (s.groups.length?'<h3>Working sets by muscle</h3><p>Four weeks starting on the dates below. A compound lift can count for several muscles.</p><table><thead><tr><th>Week of</th>'+[0,7,14,21].map(i=>'<th>'+s.dates[i].slice(5)+'</th>').join('')+'</tr></thead><tbody>'+s.groups.map(([g,v])=>'<tr><th>'+esc(g)+'</th>'+v.map(n=>'<td style="background:rgba(211,161,27,'+(.04+.48*n/max)+')">'+n+'</td>').join('')+'</tr>').join('')+'</tbody></table>':'<p>Log a working set to start your four-week chart.</p>')+
      '<h3>New weight records</h3>'+(s.records.slice(0,6).map(r=>'<p>'+esc(r.date)+' · '+esc(r.name)+' <b>'+r.kg+' kg</b></p>').join('')||'<p>Beat a previous weight to see a record here.</p>')+
      '<details><summary>Plan a deload</summary><p>Preview a lighter week. This does not change your programme.</p><label>Reduce planned sets by <select><option>20</option><option>30</option><option>40</option><option>50</option></select> %</label><div class="pe-deload"></div></details>';
    const sel=box.querySelector('select');
    if(selected)sel.value=selected;
    if(expanded)box.querySelector('details').open=true;
    sel.onchange=()=>{box.querySelector('.pe-deload').innerHTML=tc.DAY_ORDER.map(d=>{
      const nums=(tc.programData[d]||[]).flatMap(b=>b.exercises).map(x=>parseInt(x.sets,10)).filter(n=>n>0);
      const sum=nums.reduce((a,n)=>a+n,0);
      return sum?'<p>'+d.toUpperCase()+' · '+sum+' → '+nums.reduce((a,n)=>a+Math.max(1,Math.round(n*(1-Number(sel.value)/100))),0)+' sets</p>':'';
    }).join('')};sel.onchange();
  }
  window.bnbRefreshPerformance=stats;
  document.addEventListener('bnb-auth-changed',()=>{syncDock();stats()});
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
  $('pe-next').onclick=()=>updateFloor()?.scrollIntoView({block:'center'});
  new MutationObserver(updateFloor).observe(log,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
  updateFloor();
})();
