/* =========================================================================
   BELLE'S N' BARZ — WORKOUT MORE
   The Live Session's lifter tools, matching the Android app (8.8):
     - Set types: tap a set's label to mark it Warm-up (W), Drop set (D)
       or To failure (F). Warm-ups don't count for records, volume,
       "last time" or suggestions.
     - Effort: reps left in the tank (RIR) for each set.
     - Notes that stick to an exercise ("seat on 4") and show next time.
     - Supersets: blocks or Freeform groups named "Superset …" (or
       "Circuit …") rest only after the last exercise of the round.
     - Warm-up ramp from the working weight.
     - Routines: save Freeform as a routine, start from one, or repeat
       the last workout.
     - kg or lb: weights are always stored in kg, so history, records and
       the coach's view stay the same; lb only changes what's shown and typed.
     - Progress: this week against a weekly goal, the streak of weeks it
       was met, a five-week calendar, and hard sets per muscle group.
   Everything lives in the member's Live Session store (mls_live_store), the
   same one the app reads, so nothing needs a new table:
     day:b:e:s:type / :rir (program sets), set.type / set.rir (Freeform),
     xnote:<lift>, routines (JSON), pref:unit, pref:goal.
   training-core.js calls BNB_MORE.init({...}) once it has its store.
   ========================================================================= */
(function(){
  const LB = 2.20462;
  let api = null;
  const st = () => (api ? api.store() : {}) || {};
  const esc = s => String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const r1 = n => Math.round(n * 10) / 10;
  const PURE = /^\s*\d+([.,]\d+)?\s*$/;
  const num = s => parseFloat(String(s).replace(',', '.'));

  /* ---------------- kg / lb ---------------- */
  function unit(){ return st()['pref:unit'] === 'lb' ? 'lb' : 'kg'; }
  function setUnit(u){ st()['pref:unit'] = u === 'lb' ? 'lb' : 'kg'; api.save(); api.rerender(); }
  // A stored weight (kg text) as the box shows it, and back.
  function toInput(s){ s = String(s == null ? '' : s); return unit() === 'lb' && PURE.test(s) ? String(r1(num(s) * LB)) : s; }
  function fromInput(s){ return unit() === 'lb' && PURE.test(s) ? String(Math.round(num(s) / LB * 100) / 100) : s; }
  function placeholder(){ return unit() + ' or BW'; }

  /* ---------------- Set type and effort ---------------- */
  const TYPES = ['', 'w', 'd', 'f'];
  const TYPE_LABEL = { w: 'W', d: 'D', f: 'F' };
  const TYPE_NAME = { '': 'Working set', w: 'Warm-up', d: 'Drop set', f: 'To failure' };
  const isWarm = s => !!s && s.type === 'w';
  // get(k)/put(k, v) read and write this set's 'type' and 'rir'.
  function decorateSet(setDiv, index, get, put){
    const old = setDiv.querySelector('.ls-set-label');
    if (!old) return;
    const t = get('type') || '';
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ls-set-label wm-type' + (t ? ' wm-type-' + t : '');
    b.textContent = TYPE_LABEL[t] || ('S' + (index + 1));
    b.title = TYPE_NAME[t] + '. Tap for warm-up, drop set or to failure';
    b.setAttribute('aria-label', 'Set ' + (index + 1) + ': ' + TYPE_NAME[t] + '. Tap to change');
    b.onclick = () => {
      const next = TYPES[(TYPES.indexOf(get('type') || '') + 1) % TYPES.length];
      put('type', next || null);
      b.className = 'ls-set-label wm-type' + (next ? ' wm-type-' + next : '');
      b.textContent = TYPE_LABEL[next] || ('S' + (index + 1));
      b.title = TYPE_NAME[next] + '. Tap for warm-up, drop set or to failure';
      setDiv.classList.toggle('wm-warm', next === 'w');
    };
    old.replaceWith(b);
    setDiv.classList.toggle('wm-warm', t === 'w');
    const sel = document.createElement('select');
    sel.className = 'wm-rir';
    sel.title = 'How many more reps could you have done?';
    sel.setAttribute('aria-label', 'Reps left in the tank');
    const cur = get('rir');
    sel.innerHTML = [['', 'RIR'], ['0', '0 · none left'], ['1', '1 left'], ['2', '2 left'], ['3', '3 left'], ['4', '4+ left']]
      .map(([v, l]) => '<option value="' + v + '"' + (String(cur == null ? '' : cur) === v ? ' selected' : '') + '>' + l + '</option>').join('');
    sel.onchange = () => put('rir', sel.value === '' ? null : sel.value);
    const rm = setDiv.querySelector('.cs-freeform-remove-set');
    setDiv.insertBefore(sel, rm || null);
  }

  /* ---------------- Notes that stick to an exercise ---------------- */
  function noteKey(name){ return 'xnote:' + (api ? api.liftKey(name || '') : String(name || '').toLowerCase().trim()); }
  function noteRow(exDiv, name){
    if (!String(name || '').trim()) return;
    const key = noteKey(name), text = st()[key] || '';
    const row = document.createElement('div');
    row.className = 'wm-note' + (text ? ' has-note' : '');
    const show = () => {
      row.innerHTML = text0() ? '<span class="wm-note-text">📝 ' + esc(text0()) + '</span><button type="button" class="wm-link">Edit</button>'
                              : '<button type="button" class="wm-link">📝 Add a note for next time</button>';
      row.querySelector('button').onclick = edit;
    };
    const text0 = () => st()[key] || '';
    const edit = () => {
      row.innerHTML = '<input type="text" class="wm-note-input" maxlength="200" placeholder="e.g. seat on 4, narrow grip">' +
        '<button type="button" class="btn2 primary">Save</button>';
      const inp = row.querySelector('input');
      inp.value = text0(); inp.focus();
      const save = () => {
        const v = inp.value.trim();
        if (v) st()[key] = v; else delete st()[key];
        api.save(); row.classList.toggle('has-note', !!v); show();
      };
      row.querySelector('button').onclick = save;
      inp.onkeydown = e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') show(); };
    };
    show();
    exDiv.appendChild(row);
  }

  /* ---------------- Warm-up ramp ---------------- */
  const BAR = /barbell|bench press|squat|deadlift|overhead press|military press|bent.over row|hip thrust|\bRDL\b/i;
  const NOT_BAR = /dumbbell|\bDB\b|goblet|kettlebell|\bKB\b|machine|smith|cable|band|split squat|landmine|bodyweight|jump/i;
  const round25 = n => Math.round(n / 2.5) * 2.5;
  // [{wt, reps}] in kg, lightest first; empty when there's nothing worth warming up for.
  function warmups(name, work){
    if (!(work >= 20)) return [];
    const bar = BAR.test(name || '') && !NOT_BAR.test(name || '');
    const steps = bar ? [[0, 10], [0.5, 5], [0.7, 3], [0.85, 1]] : [[0.5, 10], [0.75, 5]];
    const out = [];
    steps.forEach(([pct, reps]) => {
      const w = pct === 0 ? 20 : round25(work * pct);
      if (w < (bar ? 20 : 2.5) || w >= work || out.some(o => o.wt === w)) return;
      out.push({ wt: w, reps });
    });
    return out;
  }
  // "Warm-up: 20 × 10 · 40 × 5 …", plus "Add them" when onAdd is given (Freeform).
  function warmupRow(exDiv, name, work, onAdd){
    const ramp = warmups(name, work);
    if (!ramp.length) return;
    const row = document.createElement('div');
    row.className = 'wm-warmup';
    row.innerHTML = '<span>Warm-up: ' + ramp.map(w => esc(fmtNum(w.wt)) + ' × ' + w.reps).join(' · ') + ' ' + unit() + '</span>' +
      (onAdd ? '<button type="button" class="wm-link">Add them</button>' : '');
    if (onAdd) row.querySelector('button').onclick = () => onAdd(ramp);
    exDiv.appendChild(row);
  }
  function fmtNum(kg){ return unit() === 'lb' ? String(Math.round(kg * LB)) : String(r1(kg)); }

  /* ---------------- Supersets ---------------- */
  const SUPER = /superset|super set|circuit|giant set|tri.?set/i;
  function isSuperset(groupName){ return SUPER.test(String(groupName || '')); }
  // After a ticked set in a superset: rest only after the round's last exercise.
  // Otherwise point at the next exercise's same set.
  function afterTick(names, index, setIndex, scrollTo){
    if (index >= names.length - 1) return false;
    const next = names[index + 1] || 'the next exercise';
    if (window.BNB_UI) window.BNB_UI.toast('Superset: straight on to ' + next + (setIndex != null ? ', set ' + (setIndex + 1) : ''), 2500);
    if (scrollTo) scrollTo();
    return true; // handled: no rest yet
  }
  // Freeform: link this exercise with the next one, or unlink it.
  function toggleLink(list, i){
    const ex = list[i], nxt = list[i + 1];
    if (isSuperset(ex.group) && nxt && nxt.group === ex.group){
      const g = ex.group;
      ex.group = '';
      // A group left with one exercise isn't a superset any more.
      const left = list.filter(e => e.group === g);
      if (left.length < 2) left.forEach(e => { e.group = ''; });
      return;
    }
    if (!nxt) return;
    const used = new Set(list.map(e => e.group).filter(isSuperset));
    const g = isSuperset(ex.group) ? ex.group : isSuperset(nxt.group) ? nxt.group : (() => { let n = 1; while (used.has('Superset ' + n)) n++; return 'Superset ' + n; })();
    ex.group = g; nxt.group = g;
  }

  /* ---------------- Routines ---------------- */
  function routines(){ try { const r = JSON.parse(st().routines || '[]'); return Array.isArray(r) ? r : []; } catch(e){ return []; } }
  function saveRoutines(list){ st().routines = JSON.stringify(list.slice(0, 30)); api.save(); }
  // Freeform exercises from a routine or a past session: names, set counts and set types, nothing typed.
  function freshList(exercises){
    return (exercises || []).filter(e => String(e.name || '').trim()).map(e => ({
      name: e.name, seed: e.name, group: e.group || '',
      sets: (e.sets && e.sets.length ? e.sets : [{}]).slice(0, 12).map(s => {
        const o = { wt: '', reps: '', done: false };
        if (s && s.type) o.type = s.type;
        return o;
      })
    }));
  }
  function routinesBar(wrap, list, apply){
    const bar = document.createElement('div');
    bar.className = 'wm-routines';
    const saved = routines();
    const last = api.lastSession();
    bar.innerHTML = '<select class="wm-routine-pick" aria-label="Start from a routine"><option value="">Start from…</option>' +
      (last ? '<option value="last">↻ Repeat last workout (' + esc(last.label) + ')</option>' : '') +
      saved.map((r, i) => '<option value="' + i + '">' + esc(r.name) + ' (' + (r.exercises || []).length + ')</option>').join('') + '</select>' +
      '<button type="button" class="btn2 wm-routine-save">Save as routine</button>' +
      (saved.length ? '<button type="button" class="btn2 wm-routine-del" title="Delete a saved routine">Delete…</button>' : '');
    const pick = bar.querySelector('.wm-routine-pick');
    pick.onchange = () => {
      const v = pick.value; pick.value = '';
      if (!v) return;
      const src = v === 'last' ? last.exercises : (saved[+v] || {}).exercises;
      const typed = list.some(e => (e.sets || []).some(s => s.done || String(s.wt || '').trim() || String(s.reps || '').trim()));
      if (typed && !confirm('Replace what\'s in Freeform now? Sets you\'ve logged today stay in your history.')) return;
      apply(freshList(src));
    };
    bar.querySelector('.wm-routine-save').onclick = () => {
      const named = list.filter(e => String(e.name || '').trim());
      if (!named.length){ window.BNB_UI && window.BNB_UI.toast('Add some exercises first.'); return; }
      const name = (prompt('Name this routine (e.g. Push day):') || '').trim().slice(0, 40);
      if (!name) return;
      const rs = routines().filter(r => r.name.toLowerCase() !== name.toLowerCase());
      rs.unshift({ name, exercises: named.map(e => ({ name: e.name, group: e.group || '', sets: (e.sets || []).map(s => s.type ? { type: s.type } : {}) })) });
      saveRoutines(rs);
      window.BNB_UI && window.BNB_UI.toast('Saved "' + name + '". Pick it from "Start from…" any day.');
      api.rerender();
    };
    const del = bar.querySelector('.wm-routine-del');
    if (del) del.onclick = () => {
      const names = routines().map((r, i) => (i + 1) + '. ' + r.name).join('\n');
      const n = parseInt(prompt('Delete which routine? Type its number:\n' + names) || '', 10);
      const rs = routines();
      if (!(n >= 1 && n <= rs.length)) return;
      const [gone] = rs.splice(n - 1, 1);
      saveRoutines(rs);
      window.BNB_UI && window.BNB_UI.toast('Deleted "' + gone.name + '".');
      api.rerender();
    };
    wrap.appendChild(bar);
  }

  /* ---------------- Progress: week goal, streak, calendar, muscles ---------------- */
  const MUSCLES = [
    ['Chest', /bench|chest|press.?up|push.?up|fly|flye|dip|pec/i],
    ['Back', /row|pull.?up|chin|pulldown|pull.?down|lat\b|deadlift|rack pull|shrug|face pull|back ext/i],
    ['Shoulders', /overhead|shoulder|military|lateral|front raise|rear delt|arnold|upright|landmine press|pike/i],
    ['Legs', /squat|lunge|leg|rdl|romanian|hip thrust|glute|calf|step.?up|hamstring|bridge|split|cossack|good morning|sled/i],
    ['Arms', /curl|tricep|skull|extension|pushdown|kickback|close.?grip|hammer/i],
    ['Core', /plank|crunch|\bab\b|abs|sit.?up|hollow|dead bug|pallof|carry|leg raise|russian|v.?up|hold|mountain/i],
  ];
  // Core drills whose names would otherwise read as legs or nothing ("Leg Drops", "Bird Dog").
  const CORE_ONLY = /leg drop|bird.?dog|flutter|side plank|dead.?bug|heel tap|toe touch|scissor|bicycle|superman|ab wheel|roll.?out/i;
  function musclesOf(name){
    const n = String(name || '');
    if (CORE_ONLY.test(n)) return ['Core'];
    const hit = MUSCLES.filter(([, re]) => re.test(n)).map(([m]) => m);
    // Deadlifts and RDLs work both; leg curls and extensions are legs, not arms.
    if (/leg (curl|extension)/i.test(n)) return ['Legs'];
    return hit.length ? hit : ['Other'];
  }
  const isoDay = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  function monday(d){ const x = new Date(d); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
  function goal(){ const g = parseInt(st()['pref:goal'], 10); return g >= 1 && g <= 7 ? g : 3; }
  // A session that counts: anything ticked, or typed in.
  const counts = h => (h.exercises || []).some(e => (e.sets || []).some(s => s.done || String(s.wt || '').trim() || String(s.reps || '').trim()));
  function weekly(history){
    const days = new Set(history.filter(counts).map(h => h.dateIso));
    const thisMon = monday(new Date());
    const inWeek = mon => { let n = 0; for (let i = 0; i < 7; i++){ const d = new Date(mon); d.setDate(d.getDate() + i); if (days.has(isoDay(d))) n++; } return n; };
    const thisWeek = inWeek(thisMon);
    // Weeks in a row that met the goal, counting this week once it's met.
    let streak = thisWeek >= goal() ? 1 : 0;
    const m = new Date(thisMon);
    for (let i = 0; i < 104; i++){ m.setDate(m.getDate() - 7); if (inWeek(m) >= goal()) streak++; else break; }
    return { days, thisWeek, streak, thisMon };
  }
  function muscleSets(history, fromIso, toIso){
    const out = {};
    history.forEach(h => {
      if (h.dateIso < fromIso || h.dateIso > toIso) return;
      (h.exercises || []).forEach(e => (e.sets || []).forEach(s => {
        if (isWarm(s) || !(s.done || String(s.reps || '').trim())) return;
        musclesOf(e.name).forEach(m => { out[m] = (out[m] || 0) + 1; });
      }));
      // Each drill ticked in the Core stage counts as one set for Core.
      const core = (((h.prep || {}).core || {}).items || []).length;
      if (core) out.Core = (out.Core || 0) + core;
    });
    return out;
  }

  // Coverage uses explicit completed sets only; name-based estimates, not intensity measurements.
  const patterns = [["Squat", "\\bsquat|lunge|leg press|step[ -]?up"], ["Hinge", "deadlift|\\brdl\\b|good morning|hip thrust|glute bridge|kettlebell swing|\\bkb swing"], ["Vertical push", "overhead press|military press|shoulder press|push press|arnold press|pike push"], ["Vertical pull", "pull[ -]?up|chin[ -]?up|lat pull|pulldown"], ["Horizontal push", "bench press|\\bbench\\b|push[ -]?up|chest press"], ["Horizontal pull", "\\brow\\b|\\brows\\b"]] .map(([label,rx])=>[label,new RegExp(rx,"i")]);
  const coreFunctions = [["Flexion", "crunch|sit[ -]?up"], ["Anti-extension", "dead[ -]?bug|ab wheel|roll[ -]?out|front plank|hollow|^plank$"], ["Extension", "superman|back extension"], ["Anti-flexion", "good morning hold"], ["Lateral flexion", "side bend"], ["Anti-lateral flexion", "side plank|suitcase carry|copenhagen"], ["Rotation", "russian twist|torso rotation|woodchop"], ["Anti-rotation", "bird[ -]?dog|pallof"]] .map(([label,rx])=>[label,new RegExp(rx,"i")]);
  const methods = [["Explosive", "jump|explosive|\\bplyo|\\bfast\\b|ball slam|kettlebell swing|\\bkb swing|push press"], ["Holding", "\\bhold\\b|\\bhang\\b|wall sit|plank|isometric"], ["Loading", "bench|squat|deadlift|\\brdl\\b|press|\\brow\\b|\\brows\\b|curl|lunge|pull[ -]?up|chin[ -]?up|pulldown|hip thrust|leg extension|push[ -]?up"]] .map(([label,rx])=>[label,new RegExp(rx,"i")]);
  function coverage(history, from, to){
    const groups=[patterns,coreFunctions,methods], out=groups.map(g=>Object.fromEntries(g.map(([k])=>[k,0]))); let other=0;
    const hit=(name,g,i)=>{const m=g.find(([,rx])=>rx.test(name||'')); if(m)out[i][m[0]]++; return !!m;};
    for(const h of history){if(!h.dateIso||h.dateIso<from||h.dateIso>to)continue;
      for(const e of h.exercises||[])for(const s of e.sets||[]){if(!s.done||isWarm(s))continue; if(!hit(e.name,patterns,0))other++; hit(e.name,coreFunctions,1);hit(e.name,methods,2);}
      for(const item of h.prep?.core?.items||[])hit(item.name,coreFunctions,1);
    } return {groups:out,other};
  }
  // Advisory only: use two complete weeks, never treat an empty log as a deficit.
  function adaptiveReview(history, mon){
    const start=new Date(mon), end=new Date(mon); start.setDate(start.getDate()-14); end.setDate(end.getDate()-1);
    const from=isoDay(start), to=isoDay(end);
    const days=new Set(history.filter(h=>h.dateIso>=from && h.dateIso<=to && (h.exercises||[]).some(e=>(e.sets||[]).some(s=>s.done&&!isWarm(s)))).map(h=>h.dateIso));
    const c=coverage(history,from,to);
    if(days.size<3) return {days:days.size, suggestions:[]};
    const suggestions=c.groups.flatMap((g,i)=>Object.keys(g).filter(k=>g[k]===0).map(k=>({group:i,name:k}))).slice(0,4);
    return {days:days.size,suggestions};
  }
  function adaptiveHtml(history,mon){
    const r=adaptiveReview(history,mon);
    return '<details><summary class="wm-sub">Next session · training review</summary><p class="field-hint">Previous two full weeks · '+r.days+' recorded training days. Review only; no programme changes are automatic.</p>'+ (r.days<3?'Log at least three training days before reviewing coverage.':r.suggestions.length?r.suggestions.map(x=>'<p><b>'+esc(x.name)+'</b> — not recorded. '+['Consider a suitable exercise in your next planned session.','Consider a brief core drill if appropriate.','Review whether this method supports your goal.'][x.group]+'</p>').join(''):'All tracked categories were recorded.')+'<p class="field-hint">Check your goal, equipment, soreness and recovery before adding work. Missing records do not prove undertraining.</p></details>';
  }
  function coverageHtml(history,mon,today){
    const prev=new Date(mon);prev.setDate(prev.getDate()-7);const end=new Date(mon);end.setDate(end.getDate()-1);
    const now=coverage(history,isoDay(mon),today), before=coverage(history,isoDay(prev),isoDay(end));
    return '<details><summary class="wm-sub">Movement coverage · this week</summary><p class="field-hint">Completed sets and ticked core drills only. Name-based estimates; zero means not recorded, not necessarily a deficiency. Prior full week shown for context.</p>'+now.groups.map((g,i)=>'<h4 class="wm-sub">'+['Movement patterns','Core functions','Perform methods'][i]+'</h4><div class="wm-muscles">'+Object.keys(g).map(k=>'<div class="wm-m"><span>'+k+'</span><div class="wm-bar"><i class="wm-now" style="width:'+ (100*g[k]/Math.max(1,...Object.values(g)))+'%"></i></div><b>'+g[k]+' / '+before.groups[i][k]+'</b></div>').join('')+'</div>').join('')+'<p class="field-hint">Current / prior week · '+now.other+' completed sets outside recognized movement patterns. Methods are inferred from names, not measured effort.</p></details>';
  }
  function renderProgress(el, history){
    if (!el) return;
    if (!history){ el.innerHTML = ''; el.style.display = 'none'; return; }
    el.style.display = '';
    const w = weekly(history), g = goal();
    const mon = w.thisMon, lastMon = new Date(mon); lastMon.setDate(lastMon.getDate() - 7);
    const sun = new Date(mon); sun.setDate(sun.getDate() + 6);
    const lastSun = new Date(mon); lastSun.setDate(lastSun.getDate() - 1);
    const now = muscleSets(history, isoDay(mon), isoDay(sun)), before = muscleSets(history, isoDay(lastMon), isoDay(lastSun));
    const names = MUSCLES.map(([m]) => m).concat(['Other']).filter(m => now[m] || before[m] || m !== 'Other');
    const max = Math.max(10, ...names.map(m => Math.max(now[m] || 0, before[m] || 0)));
    // Five weeks, Monday first, today ringed.
    const start = new Date(mon); start.setDate(start.getDate() - 28);
    const todayIso = isoDay(new Date());
    let cal = '<div class="wm-cal" role="img" aria-label="Training days over the last five weeks">' + ['M','T','W','T','F','S','S'].map(d => '<span class="wm-cal-h">' + d + '</span>').join('');
    for (let i = 0; i < 35; i++){
      const d = new Date(start); d.setDate(d.getDate() + i);
      const iso = isoDay(d);
      cal += '<span class="wm-cal-d' + (w.days.has(iso) ? ' on' : '') + (iso === todayIso ? ' today' : '') + (iso > todayIso ? ' future' : '') + '" title="' + esc(d.toDateString()) + '">' + d.getDate() + '</span>';
    }
    cal += '</div>';
    el.innerHTML =
      '<h3 class="pr-head">Your training</h3>' +
      '<div class="wm-goal"><div class="wm-goal-big"><b>' + w.thisWeek + '</b> of ' + g + '</div><div>sessions this week' +
        (w.thisWeek >= g ? ' — goal met 💪' : ' — ' + (g - w.thisWeek) + ' to go') + '<br><span class="field-hint">' +
        (w.streak ? '🔥 ' + w.streak + ' week' + (w.streak === 1 ? '' : 's') + ' in a row at your goal' : 'Meet your goal this week to start a streak') + '</span></div>' +
        '<label class="wm-goal-set">Weekly goal <select aria-label="Sessions a week">' + [1,2,3,4,5,6,7].map(n => '<option' + (n === g ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label></div>' +
      cal +
      '<h4 class="wm-sub">Hard sets per muscle group <span class="field-hint">this week, last week faded · warm-ups not counted</span></h4>' +
      '<div class="wm-muscles">' + names.map(m => '<div class="wm-m"><span>' + m + '</span><div class="wm-bar"><i class="wm-last" style="width:' + ((before[m] || 0) / max * 100) + '%"></i><i class="wm-now" style="width:' + ((now[m] || 0) / max * 100) + '%"></i></div><b>' + (now[m] || 0) + '</b></div>').join('') + '</div>' +
      '<div class="field-hint">About 10–20 hard sets a week per muscle suits most people building muscle. Groups come from the exercise name, so a lift can count for two. Each drill ticked in the Core stage counts as a Core set.</div>' +
      adaptiveHtml(history,mon) + coverageHtml(history,mon,todayIso) +
      '<div class="wm-unit">Weights in <button type="button" class="cs-mode-btn' + (unit() === 'kg' ? ' active' : '') + '" data-u="kg">kg</button><button type="button" class="cs-mode-btn' + (unit() === 'lb' ? ' active' : '') + '" data-u="lb">lb</button></div>';
    el.querySelector('.wm-goal-set select').onchange = e => { st()['pref:goal'] = e.target.value; api.save(); renderProgress(el, history); };
    el.querySelectorAll('[data-u]').forEach(b => b.onclick = () => setUnit(b.dataset.u));
  }

  /* ---------------- Streak strip (Strava-style): this week's 7 days + streak ----------------
     One small row for the top of Today and Workout: a flame with the weeks in a
     row at the weekly goal, then Monday to Sunday as dots — filled on a training
     day, ringed for today, faint for days still to come. Same week, goal and
     streak as Progress below, so the numbers always agree. */
  function stripHtml(history){
    if (!history) return '';
    const w = weekly(history), g = goal();
    const todayIso = isoDay(new Date());
    let dots = '';
    for (let i = 0; i < 7; i++){
      const d = new Date(w.thisMon); d.setDate(d.getDate() + i);
      const iso = isoDay(d);
      const on = w.days.has(iso);
      dots += '<span class="sk-day"><span class="sk-h">' + 'MTWTFSS'[i] + '</span><span class="sk-dot' + (on ? ' on' : '') +
        (iso === todayIso ? ' today' : '') + (iso > todayIso ? ' future' : '') + '" title="' + esc(d.toDateString()) + (on ? ' · trained' : '') + '">' +
        (on ? '✓' : d.getDate()) + '</span></span>';
    }
    const left = g - w.thisWeek;
    return '<div class="sk-strip" role="group" aria-label="Your streak: ' + w.streak + ' weeks, ' + w.thisWeek + ' of ' + g + ' sessions this week">' +
      '<div class="sk-flame' + (w.streak ? ' lit' : '') + '"><span class="sk-fire" aria-hidden="true">🔥</span><b>' + w.streak + '</b><small>week' + (w.streak === 1 ? '' : 's') + '</small></div>' +
      '<div class="sk-days">' + dots + '</div>' +
      '<div class="sk-note">' + (left <= 0 ? 'Goal met this week 💪' : w.thisWeek + ' of ' + g + ' · ' + left + ' to go') + '</div></div>';
  }
  function renderStrip(el, history){
    if (!el) return;
    const html = stripHtml(history);
    el.innerHTML = html;
    el.style.display = html ? '' : 'none';
  }

  window.BNB_MORE = {
    init(a){ api = a; },
    unit, setUnit, toInput, fromInput, placeholder, fmtNum,
    decorateSet, isWarm, noteRow, warmups, warmupRow,
    isSuperset, afterTick, toggleLink, routinesBar, freshList,
    musclesOf, weekly, coverage, adaptiveReview, renderProgress, stripHtml, renderStrip
  };
})();
