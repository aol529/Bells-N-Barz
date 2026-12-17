(function(){
// Nutrition planner uses existing targets. No nutrient values are assigned to dish names.
const BNB_KITCHEN=(()=>{
 function week(date){
   return Array.from({length:7},(_,i)=>{
     const d=new Date(date+'T12:00:00');d.setDate(d.getDate()+i);
     return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
   });
 }
 function add(old,date,meal){
   const row={...old,date};
   for(const key of ['calories','proteinG','carbsG','fatG','waterMl']){
     if(meal[key]!=null&&meal[key]!=='')row[key]=Math.max(0,Math.round(((Number(old?.[key])||0)+Number(meal[key]))*10)/10);
   }
   if(meal.dish)row.notes=[row.notes,meal.dish.trim()+' ('+meal.calories+' kcal)'].filter(Boolean).join(' · ');
   return row;
 }
 function menu(day,diet,training,change,targets){
   const mains=['Githeri with avocado and cabbage','Ndengu, rice and sukuma wiki','Matoke with beans and managu','Ugali, kunde and tomato stew','Chapati with lentils and spinach'];
   if(diet!=='plant')mains.push('Tilapia, ugali and sukuma wiki','Omena, rice and kachumbari');
   if(diet==='mixed')mains.push('Chicken stew, mukimo and greens','Beef stew with matoke and cabbage');
   const breakfast=['Millet uji with banana and groundnuts','Sweet potato, avocado and fruit','Arrowroot with bean stew'];
   if(diet==='mixed')breakfast.push('Eggs, chapati and tomato');
   const snack=['Mango and groundnuts','Roasted maize and avocado','Banana and cashew nuts','Pawpaw and pumpkin seeds'];
   const seed=Math.floor(Date.parse(day)/86400000);
   const shares=training?[25,30,15,30]:[25,35,10,30];
   return [breakfast,mains,snack,mains].map((list,i)=>{
     const at=(seed+(i===3?3:0)+(change[i]||0))%list.length;
     const values=[targets?.calories,targets?.protein,targets?.carbs,targets?.fat].map(v=>v==null?null:Math.round(v*shares[i]/100));
     return {name:['Breakfast','Lunch','Snack','Dinner'][i],dish:list[at],values};
   });
 }
 return {week,add,menu};
})();

  const dateInput = document.getElementById('nutrition-date');
  const caloriesInput = document.getElementById('nutrition-calories');
  const proteinInput = document.getElementById('nutrition-protein');
  const carbsInput = document.getElementById('nutrition-carbs');
  const fatInput = document.getElementById('nutrition-fat');
  const waterInput = document.getElementById('nutrition-water');
  const notesInput = document.getElementById('nutrition-notes');
  const submitBtn = document.getElementById('nutrition-submit');
  const statsBox = document.getElementById('nutrition-stats');
  const statCalories = document.getElementById('nutrition-stat-calories');
  const statProtein = document.getElementById('nutrition-stat-protein');
  const statCarbs = document.getElementById('nutrition-stat-carbs');
  const statFat = document.getElementById('nutrition-stat-fat');
  const chartEmpty = document.getElementById('nutrition-chart-empty');
  const chartSvg = document.getElementById('nutrition-chart-svg');
  const chartLegend = document.getElementById('nutrition-chart-legend');
  const historyTable = document.getElementById('nutrition-history-table');
  const historyBody = document.getElementById('nutrition-history-body');
  const historyEmpty = document.getElementById('nutrition-history-empty');
  const clearBtn = document.getElementById('nutrition-clear-btn');
  const goalSummaryBox = document.getElementById('nutrition-goal-summary');
  const goalEmptyHint = document.getElementById('nutrition-goal-empty');
  const ngsCalories = document.getElementById('ngs-calories');
  const ngsProtein = document.getElementById('ngs-protein');
  const ngsCarbs = document.getElementById('ngs-carbs');
  const ngsFat = document.getElementById('ngs-fat');
  const ccSexSelect = document.getElementById('cc-sex');
  const ccAgeInput = document.getElementById('cc-age');
  const ccHeightInput = document.getElementById('cc-height');
  const ccWeightInput = document.getElementById('cc-weight');
  const ccWeightUnitLabel = document.getElementById('cc-weight-unit-label');
  const ccActivitySelect = document.getElementById('cc-activity');
  const ccGoalSelect = document.getElementById('cc-goal');
  const ccCalculateBtn = document.getElementById('cc-calculate');
  const ccResultsBox = document.getElementById('cc-results');
  const ccResultCalories = document.getElementById('cc-result-calories');
  const ccResultProtein = document.getElementById('cc-result-protein');
  const ccResultCarbs = document.getElementById('cc-result-carbs');
  const ccResultFat = document.getElementById('cc-result-fat');

  if (!dateInput) return; // Nutrition tab not present on this page

  function esc(s){ return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
  function escAttr(s){ return String(s||'').replace(/"/g,'&quot;'); }

  /* ---------------- CALORIE & MACRO CALCULATOR ----------------
     Mifflin-St Jeor BMR -> TDEE (activity multiplier) -> calorie
     target (+/- for goal) -> protein by bodyweight -> fat by % of
     calories -> carbs fill whatever's left. Reuses the Weight
     tracker's own kg/lb preference (bnb-weight-unit) so this doesn't
     need a second unit toggle, and — via window.BNB_WEIGHT, exposed
     by js/bells-n-barz-weight.js, already loaded before this module
     since "Me" defaults to Weight/BMI — pre-fills weight from the
     member's most recent logged entry when they haven't set goals yet. */
  const KG_PER_LB = 0.45359237;
  function getWeightUnit(){
    try { return localStorage.getItem('bnb-weight-unit') || 'lb'; } catch(e){ return 'lb'; }
  }
  function displayWeightToKg(v){ return getWeightUnit() === 'kg' ? v : v * KG_PER_LB; }
  function kgToDisplayWeight(kg){ return getWeightUnit() === 'kg' ? kg : kg / KG_PER_LB; }

  // The shared formula (js/bells-n-barz-targets.js) — Meal Plan uses
  // the same one, so both show the same numbers for the same person.
  function calcGoals(sex, weightKg, heightCm, age, activityMultiplier, goal){
    const t = window.BNB_TARGETS.calc({ sex: sex, age: age, heightCm: heightCm, weightKg: weightKg, factor: activityMultiplier, goal: goal });
    return { calories: t.calories, proteinG: t.protein_g, fatG: t.fat_g, carbsG: t.carbs_g, note: t.note };
  }

  let goalsCache = null; // populated by refreshGoalsFromSupabase; null until goals are set
  // Targets the member's coach set in their Meal Plan (meal_plans.content
  // .targets). When present they win over the calculator's own numbers.
  let coachTargets = null;
  const goalSource = document.getElementById('nutrition-goal-source');
  const ccCoachNote = document.getElementById('cc-coach-note');
  const ccNote = document.getElementById('cc-note');

  function showResults(cal, protein, carbs, fat, note){
    ccNote.style.display = note ? '' : 'none';
    ccNote.textContent = note || '';
    ccResultsBox.style.display = 'grid';
    ccResultCalories.textContent = cal + ' kcal';
    ccResultProtein.textContent = protein + 'g';
    ccResultCarbs.textContent = carbs + 'g';
    ccResultFat.textContent = fat + 'g';
  }
  function populateCalculatorForm(g){
    ccSexSelect.value = g.sex;
    ccAgeInput.value = g.age;
    ccHeightInput.value = g.height_cm;
    ccWeightInput.value = kgToDisplayWeight(g.weight_kg).toFixed(1);
    ccActivitySelect.value = String(g.activity_multiplier);
    ccGoalSelect.value = g.goal;
    showResults(g.target_calories, g.target_protein_g, g.target_carbs_g, g.target_fat_g);
  }
  function prefillWeightFromTracker(){
    // Only a convenience default before any goals are saved — never
    // overwrites a value the member already typed or already saved.
    if (goalsCache || ccWeightInput.value) return;
    const entries=weights.filter(w=>w.date<=todayIso()).slice().reverse().map(x=>({kg:Number(x.weight)}));
    if (entries.length){
      ccWeightInput.value = kgToDisplayWeight(entries[entries.length - 1].kg).toFixed(1);
    }
  }
  async function refreshGoalsFromSupabase(){
    const me = window.BNB_USERS && window.BNB_USERS.getSelf && window.BNB_USERS.getSelf();
    if (!me) return;
    const [{ data, error }, plan] = await Promise.all([
      bnbClient.from('nutrition_goals').select('*').eq('user_id', me.id).maybeSingle(),
      bnbClient.from('meal_plans').select('content, coach_id, updated_at').eq('member_id', me.id).maybeSingle()
    ]);
    if(me.id!==owner())return;
    if (error) { console.error('Supabase load nutrition_goals failed:', error); return; }
    goalsCache = data || null;
    const t = plan && !plan.error && plan.data && plan.data.content && plan.data.content.targets;
    coachTargets = t && t.calories ? Object.assign({ coachId: plan.data.coach_id }, t) : null;
    if (goalsCache) populateCalculatorForm(goalsCache);
    else prefillWeightFromTracker();
    renderGoalSummary();
  }
  async function saveGoals(row){
    const me = window.BNB_USERS && window.BNB_USERS.getSelf && window.BNB_USERS.getSelf();
    if (!me) return;
    const payload = Object.assign({ user_id: me.id, updated_at: new Date().toISOString() }, row);
    const { error } = await bnbClient.from('nutrition_goals').upsert([payload], { onConflict: 'user_id' });
    if(me.id!==owner())return;
    if (error) { console.error('Supabase save nutrition_goals failed:', error); return; }
    goalsCache = payload;
    renderGoalSummary();
  }
  // Today's progress against the active targets: the coach's (from the
  // Meal Plan) if they set some, otherwise the calculator's.
  function activeTargets(){
    if (coachTargets) return { calories: coachTargets.calories, protein: coachTargets.protein_g, carbs: coachTargets.carbs_g, fat: coachTargets.fat_g };
    if (goalsCache) return { calories: goalsCache.target_calories, protein: goalsCache.target_protein_g, carbs: goalsCache.target_carbs_g, fat: goalsCache.target_fat_g };
    return null;
  }
  function renderGoalSummary(){
    overview();
    const coachName = coachTargets && window.BNB_USERS && window.BNB_USERS.getName ? (window.BNB_USERS.getName(coachTargets.coachId) || 'your coach') : 'your coach';
    goalSource.style.display = coachTargets ? '' : 'none';
    goalSource.textContent = coachTargets ? 'Targets set by ' + coachName + ' in your Meal Plan.' : '';
    ccCoachNote.style.display = coachTargets ? '' : 'none';
    ccCoachNote.textContent = coachTargets ? coachName + ' has set your targets in your Meal Plan, so those are used above. The calculator below is just for reference — it won\u2019t change them.' : '';
    const t = activeTargets();
    const box = document.getElementById('pe-food');
    if (box){
      const logs = loadEntries();
      const days = new Set();
      for(let i=0;i<7;i++){
        const d=new Date(); d.setDate(d.getDate()-i);
        days.add([d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'));
      }
      const entries = new Set(logs.filter(x=>days.has(x.date)).map(x=>x.date));
      box.textContent = entries.size + ' of the last 7 days logged';
    }
    if (!t){
      goalSummaryBox.style.display = 'none';
      goalEmptyHint.style.display = '';
      return;
    }
    goalSummaryBox.style.display = 'grid';
    goalEmptyHint.style.display = 'none';
    const today = loadEntries().find(e => e.date === todayIso());
    ngsCalories.textContent = (today && today.calories != null ? today.calories : 0) + ' / ' + t.calories + ' kcal';
    ngsProtein.textContent = (today && today.proteinG != null ? today.proteinG : 0) + ' / ' + (t.protein != null ? t.protein : '—') + 'g';
    ngsCarbs.textContent = (today && today.carbsG != null ? today.carbsG : 0) + ' / ' + (t.carbs != null ? t.carbs : '—') + 'g';
    ngsFat.textContent = (today && today.fatG != null ? today.fatG : 0) + ' / ' + (t.fat != null ? t.fat : '—') + 'g';
    for (const [node,amount,goal,label] of [[ngsCalories,today?.calories,t.calories,'Calories'],[ngsProtein,today?.proteinG,t.protein,'Protein'],[ngsCarbs,today?.carbsG,t.carbs,'Carbs'],[ngsFat,today?.fatG,t.fat,'Fat']]){
      node.parentElement.querySelector('progress')?.remove();
      if (!(Number(goal)>0)) continue;
      const bar=document.createElement('progress');
      bar.max=Number(goal); bar.value=Number(amount)||0; bar.setAttribute('aria-label',label);
      node.after(bar);
    }
  }
  ccWeightUnitLabel.textContent = getWeightUnit();
  ccCalculateBtn.addEventListener('click', () => {
    const weightDisplay = Number(ccWeightInput.value);
    if (!ccWeightInput.value || !(weightDisplay > 0)){
      const t = document.getElementById('t-toast');
      if (t){ t.textContent = 'Enter your weight first.'; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 3000); }
      ccWeightInput.focus();
      return;
    }
    const sex = ccSexSelect.value;
    const age = Math.max(10, Math.min(100, Math.round(Number(ccAgeInput.value)) || 30));
    const heightCm = Math.max(100, Math.min(250, Number(ccHeightInput.value) || 170));
    const weightKg = displayWeightToKg(weightDisplay);
    const activityMultiplier = Number(ccActivitySelect.value);
    const goal = ccGoalSelect.value;
    const targets = calcGoals(sex, weightKg, heightCm, age, activityMultiplier, goal);
    showResults(targets.calories, targets.proteinG, targets.carbsG, targets.fatG, targets.note);
    saveGoals({
      sex: sex, age: age, height_cm: heightCm, weight_kg: weightKg, activity_multiplier: activityMultiplier, goal: goal,
      target_calories: targets.calories, target_protein_g: targets.proteinG, target_carbs_g: targets.carbsG, target_fat_g: targets.fatG
    });
  });

  let entriesCache = null; // populated by refreshEntriesFromSupabase

  function num(v){ return v === '' || v == null ? null : Number(v); }

  function nutritionRowToEntry(r){
    return {
      id: r.id, date: r.date, calories: r.calories, proteinG: r.protein_g, carbsG: r.carbs_g,
      fatG: r.fat_g, waterMl: r.water_ml, notes: r.notes || ''
    };
  }
  function entryToNutritionRow(e, userId){
    return {
      id: e.id, user_id: userId, date: e.date, calories: e.calories, protein_g: e.proteinG,
      carbs_g: e.carbsG, fat_g: e.fatG, water_ml: e.waterMl, notes: e.notes || null
    };
  }
  let writes=Promise.resolve();
  let sync = bnbTableSync('nutrition_log');

  function loadEntries(){
    // Instant read from cache; starts empty until the first Supabase
    // fetch resolves (see refreshEntriesFromSupabase below).
    const arr = entriesCache || [];
    return arr.slice().sort((a,b) => a.date.localeCompare(b.date));
  }
  async function refreshEntriesFromSupabase(){
    const me = window.BNB_USERS && window.BNB_USERS.getSelf && window.BNB_USERS.getSelf();
    if (!me) return; // nobody logged in yet — nothing to fetch
    const { data, error } = await bnbClient.from('nutrition_log').select('*').eq('user_id', me.id);
    if(me.id!==owner())return;
    if(error){message('Food log unavailable. Reopen Nutrition to retry.');return}
    ready=true;
    entriesCache = (data || []).map(nutritionRowToEntry);
    sync.reset(entriesCache.map(e => entryToNutritionRow(e, me.id)));
    if (typeof render === 'function') render();
  }
  function saveEntries(entries){
    entriesCache = entries;
    const me = window.BNB_USERS && window.BNB_USERS.getSelf && window.BNB_USERS.getSelf();
    if (!me) return; // guest / nobody logged in — local-only for this session
    // Row-by-row via bnbTableSync (main HTML), same as Weight/Period: only
    // new/changed days are written and only removed ones deleted. This used
    // to delete all of the member's rows and re-insert them, so a dropped
    // connection in between wiped their whole food history.
    entries.forEach(e => { if (!e.id) e.id = window.BNB_UUID(); });
    const batch=entries.map(e=>entryToNutritionRow(e,me.id)),writer=sync;
    writes=writes.then(()=>owner()===me.id&&writer===sync?writer.save(batch):false).catch(()=>{if(owner()===me.id)message('Could not save. Check your connection.')});
  }

  function todayIso(){
    const d = new Date();
    const tz = d.getTimezoneOffset() * 60000;
    return new Date(d - tz).toISOString().slice(0,10);
  }
  function fmtDate(iso){
    const d = new Date(iso + 'T00:00:00');
    return d.toLocaleDateString(undefined, {month:'short', day:'numeric'});
  }

  function upsertEntry(entry){
    const entries = loadEntries();
    const idx = entries.findIndex(e => e.date === entry.date);
    if (idx >= 0) entries[idx] = Object.assign({}, entry, { id: entries[idx].id }); else entries.push(entry);
    entries.sort((a,b) => a.date.localeCompare(b.date));
    saveEntries(entries);
  }
  function deleteEntry(date){
    const entries = loadEntries().filter(e => e.date !== date);
    saveEntries(entries);
  }

  function buildChart(points){
    const W = bnbChartWidth(chartSvg), H = 230, padL = 44, padR = 20, padT = 20, padB = 36;
    chartSvg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    const innerW = W - padL - padR, innerH = H - padT - padB;

    const dates = points.map(p => new Date(p.date + 'T00:00:00').getTime());
    const values = points.map(p => p.value);
    let minD = Math.min(...dates), maxD = Math.max(...dates);
    if (minD === maxD) { minD -= 86400000; maxD += 86400000; }
    let minV = Math.min(...values), maxV = Math.max(...values);
    if (minV === maxV) { minV -= 2; maxV += 2; }
    const pad = (maxV - minV) * 0.15 || 2;
    minV -= pad; maxV += pad;

    const x = t => padL + ((t - minD) / (maxD - minD)) * innerW;
    const y = v => padT + innerH - ((v - minV) / (maxV - minV)) * innerH;

    let svg = '';
    const bands = 4;
    for (let i = 0; i <= bands; i++){
      const v = minV + (maxV - minV) * (i / bands);
      const yy = y(v);
      svg += `<line class="grid-line" x1="${padL}" y1="${yy}" x2="${W-padR}" y2="${yy}"/>`;
      svg += `<text class="axis-label" x="${padL-8}" y="${yy+3}" text-anchor="end">${v.toFixed(0)}</text>`;
    }
    const labelIdxs = points.length > 2 ? [0, Math.floor((points.length-1)/2), points.length-1] : points.map((_,i)=>i);
    labelIdxs.forEach(i => {
      const p = points[i];
      const xx = x(new Date(p.date + 'T00:00:00').getTime());
      svg += `<text class="axis-label" x="${xx}" y="${H-padB+18}" text-anchor="middle">${fmtDate(p.date)}</text>`;
    });

    if (points.length > 1){
      let dataPath = '';
      points.forEach((p, i) => {
        const xx = x(new Date(p.date + 'T00:00:00').getTime());
        const yy = y(values[i]);
        dataPath += (i === 0 ? 'M' : 'L') + xx.toFixed(1) + ',' + yy.toFixed(1) + ' ';
      });
      svg += `<path class="data-line" d="${dataPath}"/>`;
    }

    points.forEach((p, i) => {
      const xx = x(new Date(p.date + 'T00:00:00').getTime());
      const yy = y(values[i]);
      svg += `<circle class="data-dot" cx="${xx.toFixed(1)}" cy="${yy.toFixed(1)}" r="3.5"><title>${fmtDate(p.date)}: ${values[i]} cal</title></circle>`;
    });

    chartSvg.innerHTML = svg;
  }

  function avg(nums){
    const vals = nums.filter(n => n != null && !isNaN(n));
    if (!vals.length) return null;
    return Math.round(vals.reduce((a,b)=>a+b,0) / vals.length);
  }

  function render(){
    const entries = loadEntries();
    const cutoff=new Date(todayIso()+'T12:00:00');cutoff.setDate(cutoff.getDate()-6);
    const last7=entries.filter(e=>e.date<=todayIso()&&new Date(e.date+'T12:00:00')>=cutoff);

    // ---- 7-day average stats ----
    if (!last7.length){
      statsBox.style.display = 'none';
    } else {
      statsBox.style.display = 'grid';
      statCalories.textContent = avg(last7.map(e=>e.calories)) ?? '—';
      statProtein.textContent = (avg(last7.map(e=>e.proteinG)) ?? '—') + (last7.some(e=>e.proteinG!=null) ? 'g' : '');
      statCarbs.textContent = (avg(last7.map(e=>e.carbsG)) ?? '—') + (last7.some(e=>e.carbsG!=null) ? 'g' : '');
      statFat.textContent = (avg(last7.map(e=>e.fatG)) ?? '—') + (last7.some(e=>e.fatG!=null) ? 'g' : '');
    }

    // ---- calories trend chart ----
    const caloriePoints = entries.filter(e => e.calories != null).map(e => ({ date: e.date, value: e.calories }));
    if (caloriePoints.length < 2){
      chartEmpty.style.display = 'block';
      chartSvg.style.display = 'none';
      chartLegend.style.display = 'none';
    } else {
      chartEmpty.style.display = 'none';
      chartSvg.style.display = 'block';
      chartLegend.style.display = 'flex';
      buildChart(caloriePoints);
    }

    // ---- day log (most recent first) ----
    if (entries.length === 0){
      historyBody.replaceChildren();
      historyTable.style.display = 'none';
      historyEmpty.style.display = 'block';
    } else {
      historyTable.style.display = 'table';
      historyEmpty.style.display = 'none';
      historyBody.innerHTML = entries.slice().reverse().map(e => `<tr>
        <td>${fmtDate(e.date)}</td>
        <td class="mono">${e.calories ?? '—'}</td>
        <td class="mono">${e.proteinG ?? '—'}</td>
        <td class="mono">${e.carbsG ?? '—'}</td>
        <td class="mono">${e.fatG ?? '—'}</td>
        <td class="mono">${e.waterMl ?? '—'}</td>
        <td>${esc(e.notes) || '—'}</td>
        <td><button type="button" class="weight-del-btn nutrition-del-btn" data-date="${escAttr(e.date)}" aria-label="Delete entry">✕</button></td>
      </tr>`).join('');
      historyBody.querySelectorAll('.nutrition-del-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          deleteEntry(btn.getAttribute('data-date'));
          render();
        });
      });
    }

    renderGoalSummary();
  }

  submitBtn.addEventListener('click', () => {
    if(!ready||!uid||uid!==owner())return alert('Wait for your food log to load.');
    if(![dateInput,caloriesInput,proteinInput,carbsInput,fatInput,waterInput].every(n=>n.reportValidity()))return;
    const date = dateInput.value || todayIso();
    if(loadEntries().some(e=>e.date===date)&&!confirm('Replace all totals, water and notes for '+date+'? Blank fields will be cleared.'))return;
    upsertEntry({
      date,
      calories: num(caloriesInput.value),
      proteinG: num(proteinInput.value),
      carbsG: num(carbsInput.value),
      fatG: num(fatInput.value),
      waterMl: num(waterInput.value),
      notes: notesInput.value.trim()
    });
    caloriesInput.value = '';
    proteinInput.value = '';
    carbsInput.value = '';
    fatInput.value = '';
    waterInput.value = '';
    notesInput.value = '';
    render();
  });
  notesInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') submitBtn.click(); });

  clearBtn.addEventListener('click', () => {
    if (loadEntries().length === 0) return;
    if (confirm('Clear all logged nutrition entries? This can\'t be undone.')){
      saveEntries([]);
      render();
    }
  });

  const nf=id=>document.getElementById('nf-'+id),root=document.getElementById('nf');
  const owner=()=>window.BNB_USERS?.getSelf()?.id;
  const meal=nf('meal').querySelector('form'),supp=nf('supp');
  let uid,preferences,weights=[],ready=false,serial=0;
  const message=s=>nf('status').textContent=s;
  function storePrefs(){
    if(!uid||uid!==owner())return false;
    try{localStorage.setItem('bnb.kitchen.'+uid,JSON.stringify(preferences));return true}
    catch{message('Browser storage unavailable. Changes cannot be saved on this device.');return false}
  }
  function diary(){
    nf('list').replaceChildren();
    for(const item of [...preferences.items].sort((a,b)=>(b.day+b.clock).localeCompare(a.day+a.clock))){
      const row=document.createElement('div'),btn=document.createElement('button');
      row.className='nf-row';row.append([item.day,item.clock,item.item,item.amount].join(' · '));
      btn.textContent='Remove';btn.onclick=()=>{
        if(!confirm('Remove this supplement entry?'))return;
        const old=preferences.items;preferences.items=old.filter(x=>x!==item);
        if(!storePrefs())preferences.items=old;diary();
      };row.append(btn);nf('list').append(row);
    }
  }
  function plan(){
    if(!uid||uid!==owner())return;
    const day=nf('day').value,goal=activeTargets(),training=window.BNB_TRAINING?.plannedDays().includes(new Date(day+'T12:00:00').getDay());
    const choices=preferences.swaps[day]||[0,0,0,0];
    nf('plan-label').textContent=(training?'Scheduled training day':'Rest day')+' · '+(goal?'Approximate meal budgets from '+(coachTargets?'your coach':'your calculator'):'Set goals to see meal budgets');
    nf('menu').replaceChildren();
    BNB_KITCHEN.menu(day,preferences.diet,training,choices,goal).forEach(({name,dish,values},i)=>{
      const row=document.createElement('div'),info=document.createElement('div'),label=document.createElement('b'),detail=document.createElement('small');
      row.className='nf-row';label.textContent=name;
      detail.textContent=values.map((v,j)=>v==null?'':v+[' kcal',' g protein',' g carbs',' g fat'][j]).filter(Boolean).join(' · ');
      info.append(label,document.createTextNode(dish),detail);row.append(info);
      function button(text,fn){const b=document.createElement('button');b.textContent=text;b.onclick=fn;row.append(b)}
      button('Swap',()=>{choices[i]++;preferences.swaps[day]=choices;storePrefs();plan()});
      if(day===todayIso())button('Log',()=>{if(meal.elements.dish.value&&!confirm('Replace the unfinished meal?'))return;meal.reset();nf('meal').open=true;meal.elements.dish.value=dish;meal.elements.dish.focus()});
      nf('menu').append(row);
    });
  }
  function overview(){
    if(!uid||uid!==owner())return;
    const today=todayIso(),work=window.BNB_TRAINING?.today(),water=loadEntries().find(x=>x.date===today)?.waterMl||0;
    nf('title').textContent=work?.exercises.length?work.title||'Training day':'Rest day';
    nf('context').textContent=(coachTargets?'Coach targets':goalsCache?({lose:'Lose weight',gain:'Gain muscle',maintain:'Maintain weight'}[goalsCache.goal]||'My targets'):'Set your nutrition goals')+' · '+(work?.exercises.length||0)+' exercises planned';
    nf('water').textContent=water.toLocaleString()+' ml'+(preferences.target?' / '+preferences.target+' ml':'');
    nf('bar').hidden=!preferences.target;nf('bar').max=preferences.target||1;nf('bar').value=water;
    const logs=window.BNB_TRAINING?.history()||[];
    const byDay=new Map(logs.filter(x=>x.dateIso&&x.dateIso<=today&&/^\d+(\.\d+)?\s*(kg)?$/i.test(String(x.bw).trim())).map(x=>[x.dateIso,parseFloat(x.bw)]));
    for(const x of weights)if(x.date<=today&&x.weight>0)byDay.set(x.date,Number(x.weight));
    const points=[...byDay].sort(([a],[b])=>a.localeCompare(b)),last=points.at(-1),prior=points.at(-2);
    nf('weight').textContent=last?'Bodyweight · '+last[1]+' kg on '+last[0]+(prior?' · '+(last[1]-prior[1]).toFixed(1)+' kg since '+prior[0]:''):'Log a weigh-in to see your trend.';
    plan();
  }
  async function context(){
    if(!uid||uid!==owner())return;
    const token=++serial;
    const [w,f]=await Promise.all([bnbClient.from('weight_log').select('date,weight').eq('user_id',uid).order('date',{ascending:false}).limit(10),
      bnbClient.from('fasting_log').select('fast_start').eq('user_id',uid).is('fast_end',null).order('fast_start',{ascending:false}).limit(1)]);
    if(token!==serial||uid!==owner())return;
    weights=w.data||[];prefillWeightFromTracker();
    nf('fast').textContent=f.error?'Fasting status unavailable':f.data?.length?'Started '+new Date(f.data[0].fast_start).toLocaleString():'No active fast';
    overview();
  }
  function resetKitchen(){
    ccGoalSelect.value='maintain';ccSexSelect.selectedIndex=0;ccActivitySelect.selectedIndex=0;
    ccResultsBox.style.display='none';ccNote.style.display='none';uid=owner();ready=false;serial++;weights=[];entriesCache=null;goalsCache=null;coachTargets=null;sync=bnbTableSync('nutrition_log');
    root.hidden=!uid;meal.reset();supp.reset();message('');nf('list').replaceChildren();nf('menu').replaceChildren();
    for(const input of [caloriesInput,proteinInput,carbsInput,fatInput,waterInput,notesInput,ccWeightInput,ccHeightInput,ccAgeInput])input.value='';
    dateInput.value=dateInput.max=todayIso();
    if(!uid){render();return}
    let saved;
    try{saved=JSON.parse(localStorage.getItem('bnb.kitchen.'+uid))}catch{}
    preferences={items:[],diet:'mixed',swaps:{},target:null,...saved};
    nf('target').value=preferences.target||'';nf('diet').value=preferences.diet;
    nf('day').replaceChildren(...BNB_KITCHEN.week(todayIso()).map(d=>new Option(fmtDate(d),d)));
    supp.elements.day.value=supp.elements.day.max=todayIso();
    supp.elements.clock.value=new Date().toTimeString().slice(0,5);
    nf('fast').textContent='Checking fasting log…';diary();render();context();refreshEntriesFromSupabase();refreshGoalsFromSupabase();
  }
  nf('goal').onclick=()=>document.getElementById('calorie-counter-card').scrollIntoView({block:'center'});
  nf('day').onchange=plan;
  nf('diet').onchange=()=>{preferences.diet=nf('diet').value;storePrefs();plan()};
  nf('target').onchange=()=>{if(nf('target').reportValidity()){preferences.target=Number(nf('target').value)||null;storePrefs();overview()}};
  supp.onsubmit=e=>{
    e.preventDefault();if(!uid||uid!==owner())return;
    const item=Object.fromEntries(new FormData(supp));
    if(!item.item.trim()||!item.amount.trim())return;
    preferences.items.push(item);if(!storePrefs()){preferences.items.pop();return}
    supp.elements.namedItem("item").value=supp.elements.amount.value='';diary();
  };
  function quick(values){
    if(todayIso()!==dateInput.max){resetKitchen();message('New day started. Please try again.');return false}
    if(!ready||!uid||uid!==owner()){message('Wait for the food log to load or reopen Nutrition.');return false}
    const date=todayIso(),old=loadEntries().find(x=>x.date===date);
    if(values.waterMl<0&&!old?.waterMl)return false;
    upsertEntry(BNB_KITCHEN.add(old,date,values));render();message('Today’s totals updated.');return true;
  }
  root.querySelectorAll('[data-ml]').forEach(b=>b.onclick=()=>quick({waterMl:Number(b.dataset.ml)}));
  meal.onsubmit=e=>{e.preventDefault();if(meal.elements.dish.value.trim()&&quick(Object.fromEntries(new FormData(meal))))meal.reset()};
  document.addEventListener('bnb-auth-changed',()=>{if(uid!==owner())resetKitchen()});
  new MutationObserver(()=>{if(document.getElementById('tab-nutrition').classList.contains('active')){
    if(uid!==owner()||dateInput.max!==todayIso())resetKitchen();else{context();refreshGoalsFromSupabase();if(!ready)refreshEntriesFromSupabase()}
  }}).observe(document.getElementById('tab-nutrition'),{attributes:true,attributeFilter:['class']});
  resetKitchen();

})();
