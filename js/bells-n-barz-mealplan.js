(function(){
  /* ============================================================
     MEAL PLANS (sql/45, sql/46)
     Built from the gym's meal-plan guide: the member fills in the
     intake questionnaire, their coach writes the plan, and the member
     checks in every 2-3 weeks so the coach can adjust it. The coach sets
     the daily calorie/macro targets in the plan (content.targets); until
     they do, the member's own Food Log calculator goals (nutrition_goals)
     are shown. Both use the shared formula in js/bells-n-barz-targets.js.
     Food Log (Me) shows today's eating against the same targets, and the
     coach sees the member's last two weeks of Food Log in Check-ins.

     Also brought over from the Meal Plan Sandbox: the How it works page,
     Try a diet (+ Coach > My diets), uploading the filled-in questionnaire
     PDF, Download PDF, and the Suggested plan (worked out by
     js/bells-n-barz-plan-program.js, no AI). Data goes through MP_STORE
     (js/bells-n-barz-mealplan-store.js); who sees what is enforced by
     RLS: the member, their assigned coach, and admins only.
     ============================================================ */
  const memberBody = document.getElementById('mealplan-body');
  const coachBody = document.getElementById('coach-mealplans-body');
  if (!memberBody && !coachBody) return;

  function esc(s){ return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  const S = window.MP_STORE;
  function self(){ return S.me(); }
  function nameOf(id){ const u = S.user(id); return u ? u.fullName : 'Member'; }
  function toast(msg){
    const t = document.getElementById('t-toast');
    if (!t) return;
    t.textContent = msg; t.classList.add('show');
    clearTimeout(t._mpTimer); t._mpTimer = setTimeout(()=> t.classList.remove('show'), 2600);
  }
  function fmtDate(iso){
    return new Date(iso).toLocaleDateString(undefined, { day:'numeric', month:'short', year:'numeric' });
  }
  function daysSince(iso){ return Math.floor((Date.now() - new Date(iso).getTime()) / 86400000); }

  /* ---------------- QUESTIONNAIRE (from Meal_Plan_Guide) ---------------- */
  const TYPICAL_DAY_ROWS = ['Breakfast', 'Mid-morning snack', 'Lunch', 'Afternoon snack', 'Dinner', 'Late-night snack', 'Drinks through the day'];
  const QUESTIONS = [
    { section: 'A. About you' },
    { id:'age', label:'Age', type:'number', min:10, max:100 },
    { id:'sex', label:'Sex', type:'radio', options:['Female','Male'] },
    { id:'height_cm', label:'Height (cm)', type:'number', min:100, max:250 },
    { id:'weight_kg', label:'Current weight (kg)', type:'number', min:20, max:400 },
    { id:'job', label:'What is your job, and what does a typical workday look like?', type:'text' },
    { section: 'B. Your goals' },
    { id:'goals', label:'What is your main goal? (tick all that apply)', type:'checks', options:['Lose fat','Build muscle','Maintain weight','More energy','Sports performance','Manage a health condition','Other'] },
    { id:'target', label:'Do you have a specific target or timeframe in mind?', type:'text' },
    { section: 'C. Activity' },
    { id:'job_activity', label:'How active is your job?', type:'radio', options:['Mostly sitting','On my feet some of the day','Physically demanding'] },
    { id:'exercise', label:'What exercise do you do? (type, days per week, how long each session)', type:'text' },
    { section: 'D. Health', note: 'Only your coach and the gym admin can see your answers.' },
    { id:'conditions', label:'Do you have any medical conditions (e.g. diabetes, high blood pressure, kidney or thyroid problems)?', type:'text' },
    { id:'medications', label:'Do you take any medications or supplements?', type:'text' },
    { id:'pregnant', label:'Are you pregnant or breastfeeding?', type:'radio', options:['Yes','No'] },
    { id:'allergies', label:'Do you have any food allergies or intolerances?', type:'text' },
    { id:'digestion', label:'Do you have any regular digestive issues (bloating, reflux, constipation)?', type:'text' },
    { id:'eating_disorder', label:'Have you ever had a difficult relationship with food or been treated for an eating disorder?', type:'radio', options:['Yes','No','Prefer to discuss in person'] },
    { section: 'E. Food preferences' },
    { id:'diet', label:'Do you follow any particular way of eating?', type:'radio', options:['No restrictions','Vegetarian','Vegan','Pescatarian','Halal','Kosher','Other'] },
    { id:'loves', label:'Which foods do you love and would like to keep in your plan?', type:'text' },
    { id:'dislikes', label:"Which foods do you dislike or won't eat?", type:'text' },
    { id:'drinks', label:'What do you usually drink? (water, tea, coffee, soda, juice, alcohol, and how much)', type:'text' },
    { section: 'F. Lifestyle' },
    { id:'meals_per_day', label:'How many meals do you usually eat a day?', type:'radio', options:['1','2','3','4 or more'] },
    { id:'cooking_skill', label:'How would you rate your cooking skills?', type:'radio', options:['Beginner','Comfortable','Confident'] },
    { id:'cook_time', label:'How much time can you spend cooking on a weekday?', type:'radio', options:['Under 15 min','15–30 min','30–60 min','Over an hour'] },
    { id:'meal_prep', label:'Would you be willing to meal-prep (cook in batches ahead of time)?', type:'radio', options:['Yes','No','Maybe'] },
    { id:'budget', label:'Roughly what is your weekly food budget?', type:'line' },
    { id:'household', label:'Who else do you cook or eat with at home?', type:'line' },
    { id:'eat_out', label:'How often do you eat out or order takeaway?', type:'radio', options:['Rarely','1–2 times a week','3–5 times a week','Most days'] },
    { section: 'G. A typical day of eating', note: 'Describe what you eat on a normal day right now. Be honest; there are no wrong answers.' },
    { id:'typical_day', type:'day' },
    { section: 'H. Anything else' },
    { id:'anything_else', label:'Is there anything else you would like your coach to know?', type:'text' }
  ];

  // The guide's "when to refer out" rule, applied to the answers. All
  // flags show to the coach; only the clear-cut ones (strong) also show
  // the member a gentle note. Medication only flags for the coach to
  // judge — the guide refers out for medication *affected by diet*,
  // which a plain "takes an iron supplement" answer doesn't establish.
  function referralFlags(a){
    const flags = [];
    if (/diabet|kidney|renal/i.test(a.conditions || '')) flags.push({ text: 'Mentions diabetes or kidney disease', strong: true });
    if (a.pregnant === 'Yes') flags.push({ text: 'Pregnant or breastfeeding', strong: true });
    if (a.eating_disorder === 'Yes') flags.push({ text: 'History of a difficult relationship with food', strong: true });
    if (a.eating_disorder === 'Prefer to discuss in person') flags.push({ text: 'Wants to discuss eating history in person', strong: false });
    if ((a.medications || '').trim()) flags.push({ text: 'Takes medication/supplements — check whether any are affected by diet', strong: false });
    return flags;
  }
  const REFER_NOTE = 'Based on your answers, it’s a good idea to also work with a registered dietitian. Your coach can still help with general healthy-eating structure.';

  function questionnaireFormHtml(a){
    let n = 0;
    let html = '<form class="mp-form" id="mp-intake-form" autocomplete="off">';
    QUESTIONS.forEach(q=>{
      if (q.section){
        html += '<div class="mp-section-head">' + esc(q.section) + '</div>';
        if (q.note) html += '<div class="field-hint mp-section-note">' + esc(q.note) + '</div>';
        return;
      }
      if (q.type === 'day'){
        const day = a.typical_day || {};
        html += '<div class="mp-day-grid"><div class="mp-day-h">Meal</div><div class="mp-day-h">Time</div><div class="mp-day-h">What you usually eat and drink</div>';
        TYPICAL_DAY_ROWS.forEach((row, i)=>{
          const v = day[row] || {};
          html += '<div class="mp-day-label">' + esc(row) + '</div>' +
            '<input type="text" class="mp-input" data-day-row="' + i + '" data-day-part="time" value="' + esc(v.time) + '" placeholder="e.g. 7:30" aria-label="' + esc(row) + ' time">' +
            '<input type="text" class="mp-input" data-day-row="' + i + '" data-day-part="what" value="' + esc(v.what) + '" aria-label="' + esc(row) + ' — what you eat">';
        });
        html += '</div>';
        return;
      }
      n++;
      html += '<div class="mp-q"><label class="mp-q-label" for="mp-q-' + q.id + '">' + n + '. ' + esc(q.label) + '</label>';
      if (q.type === 'text'){
        html += '<textarea class="mp-input" id="mp-q-' + q.id + '" name="' + q.id + '" rows="2">' + esc(a[q.id]) + '</textarea>';
      } else if (q.type === 'line'){
        html += '<input type="text" class="mp-input" id="mp-q-' + q.id + '" name="' + q.id + '" value="' + esc(a[q.id]) + '">';
      } else if (q.type === 'number'){
        html += '<input type="number" class="mp-input mp-num" id="mp-q-' + q.id + '" name="' + q.id + '" min="' + q.min + '" max="' + q.max + '" step="any" value="' + esc(a[q.id]) + '">';
      } else {
        const multi = q.type === 'checks';
        const chosen = multi ? (a[q.id] || []) : [a[q.id]];
        html += '<div class="mp-choices" role="group" aria-label="' + esc(q.label) + '">';
        q.options.forEach(opt=>{
          html += '<label class="mp-choice"><input type="' + (multi ? 'checkbox' : 'radio') + '" name="' + q.id + '" value="' + esc(opt) + '"' +
            (chosen.indexOf(opt) !== -1 ? ' checked' : '') + '> ' + esc(opt) + '</label>';
        });
        html += '</div>';
      }
      html += '</div>';
    });
    html += '<div class="mp-actions"><button type="submit" class="btn2 primary">Send to my coach</button></div></form>';
    return html;
  }

  function readQuestionnaire(form){
    const a = {};
    QUESTIONS.forEach(q=>{
      if (!q.id) return;
      if (q.type === 'day'){
        const day = {};
        TYPICAL_DAY_ROWS.forEach((row, i)=>{
          const time = form.querySelector('[data-day-row="' + i + '"][data-day-part="time"]').value.trim();
          const what = form.querySelector('[data-day-row="' + i + '"][data-day-part="what"]').value.trim();
          if (time || what) day[row] = { time, what };
        });
        a.typical_day = day;
      } else if (q.type === 'checks'){
        a[q.id] = Array.from(form.querySelectorAll('input[name="' + q.id + '"]:checked')).map(x=>x.value);
      } else if (q.type === 'radio'){
        const c = form.querySelector('input[name="' + q.id + '"]:checked');
        a[q.id] = c ? c.value : '';
      } else {
        a[q.id] = form.querySelector('[name="' + q.id + '"]').value.trim();
      }
    });
    return a;
  }

  /* ---------------- UPLOAD A FILLED QUESTIONNAIRE ----------------
     Brought over from the Meal Plan Sandbox. The printable PDF
     (docs/Meal_Plan_Questionnaire.pdf) is a fillable form: a copy filled
     in on a phone or computer is read right here in the browser (pdf.js)
     and its field names map to the questions. The sandbox can also read
     handwriting with AI; that needs its server, so it's left out here.
     The answers only go into the form — nothing is saved until the
     member checks them and presses Send. */
  const PDF_FIELDS = { age:'basics_1', height_cm:'basics_2', weight_kg:'basics_3', sex:'q2', job:'q3', goals:'q4', target:'q5',
    job_activity:'q6', exercise:'q7', conditions:'q8', medications:'q9', pregnant:'q10', allergies:'q11', digestion:'q12',
    eating_disorder:'q13', diet:'q14', loves:'q15', dislikes:'q16', drinks:'q17', meals_per_day:'q18', cooking_skill:'q19',
    cook_time:'q20', meal_prep:'q21', budget:'q22', household:'q23', eat_out:'q24', anything_else:'q25' };
  const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  let pdfjsLoading = null;
  function loadPdfJs(){
    if (!pdfjsLoading) pdfjsLoading = new Promise((resolve, reject)=>{
      const s = document.createElement('script');
      // Checked against its hash (subresource integrity): a tampered copy is refused.
      s.integrity = 'sha384-/1qUCSGwTur9vjf/z9lmu/eCUYbpOTgSjmpbMQZ1/CtX2v/WcAIKqRv+U1DUCG6e'; s.crossOrigin = 'anonymous';
      s.src = PDFJS + 'pdf.min.js';
      s.onload = ()=>{ window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js'; resolve(window.pdfjsLib); };
      s.onerror = ()=>{ pdfjsLoading = null; reject(new Error('Couldn’t load the PDF reader — check your internet connection.')); };
      document.head.appendChild(s);
    });
    return pdfjsLoading;
  }
  const fieldOrder = (a, b)=> parseInt(a.split('_')[1], 10) - parseInt(b.split('_')[1], 10);

  // The answers typed into the fillable PDF. found = how many questions had one.
  async function pdfFormAnswers(file){
    const lib = await loadPdfJs();
    const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const fields = (await doc.getFieldObjects()) || {};
    const names = Object.keys(fields);
    const val = name => { const f = name && fields[name]; return f && f[0] && f[0].value != null ? String(f[0].value).trim() : ''; };
    const ticked = name => { const v = val(name); return v !== '' && v !== 'Off' && v !== 'false'; };
    const a = {};
    let found = 0;
    QUESTIONS.forEach(q=>{
      const key = q.id && PDF_FIELDS[q.id];
      if (!key) return;
      if (q.type === 'checks' || q.type === 'radio'){
        // One tick box per option (q4_6, q4_7…), in the same order as q.options.
        const boxes = names.filter(n=> n.indexOf(key + '_') === 0).sort(fieldOrder);
        const chosen = q.options.filter((opt, i)=> ticked(boxes[i]));
        if (chosen.length){ a[q.id] = q.type === 'checks' ? chosen : chosen[0]; found++; }
      } else {
        let v = val(key);
        if (q.type === 'number') v = parseFloat(v.replace(',', '.')) || '';
        if (v !== ''){ a[q.id] = v; found++; }
      }
    });
    // A typical day: time_46 + food_47, time_48 + food_49… one pair per meal, in order.
    const times = names.filter(n=> /^time_\d+$/.test(n)).sort(fieldOrder);
    const foods = names.filter(n=> /^food_\d+$/.test(n)).sort(fieldOrder);
    const day = {};
    TYPICAL_DAY_ROWS.forEach((row, i)=>{
      const time = val(times[i]), what = val(foods[i]);
      if (time || what) day[row] = { time, what };
    });
    if (Object.keys(day).length){ a.typical_day = day; found++; }
    return { answers: a, found, isForm: names.length > 0 };
  }

  // Replaces the form with the uploaded questionnaire and marks what it
  // filled in. A question left blank in the file is cleared, so nothing
  // from earlier answers (or someone else's) is mixed in.
  function fillQuestionnaire(form, a){
    form.querySelectorAll('.mp-imported').forEach(el=> el.classList.remove('mp-imported'));
    QUESTIONS.forEach(q=>{
      if (!q.id) return;
      if (q.type === 'day'){
        const day = a.typical_day || {};
        TYPICAL_DAY_ROWS.forEach((row, i)=>{
          const v = day[row] || {};
          ['time', 'what'].forEach(part=>{
            const el = form.querySelector('[data-day-row="' + i + '"][data-day-part="' + part + '"]');
            el.value = v[part] || '';
            if (v[part]) el.classList.add('mp-imported');
          });
        });
        return;
      }
      const field = form.querySelector('[name="' + q.id + '"]');
      const has = q.id in a;
      if (q.type === 'checks' || q.type === 'radio'){
        const chosen = !has ? [] : q.type === 'checks' ? a[q.id] : [a[q.id]];
        form.querySelectorAll('input[name="' + q.id + '"]').forEach(el=>{ el.checked = chosen.indexOf(el.value) !== -1; });
      } else field.value = has ? a[q.id] : '';
      if (has) field.closest('.mp-q').classList.add('mp-imported');
    });
  }

  function importBoxHtml(){
    return '<div class="mp-import">' +
      '<div class="mp-import-text"><b>Filled in the questionnaire PDF already?</b> Upload it and your answers drop into the form below.</div>' +
      '<label class="btn2 mp-import-btn">Upload the PDF<input type="file" id="mp-import-file" accept="application/pdf" hidden></label>' +
      '<div class="mp-import-status" id="mp-import-status" aria-live="polite"></div></div>';
  }

  function wireImport(form){
    const input = document.getElementById('mp-import-file'), status = document.getElementById('mp-import-status');
    const say = (html, tone)=>{ status.className = 'mp-import-status' + (tone ? ' ' + tone : ''); status.innerHTML = html; };
    input.addEventListener('change', async ()=>{
      const file = input.files && input.files[0];
      input.value = '';
      if (!file) return;
      if (file.type !== 'application/pdf'){ say('That isn\u2019t a PDF — upload the filled-in questionnaire PDF.', 'warn'); return; }
      say('Reading ' + esc(file.name) + '…');
      try {
        const r = await pdfFormAnswers(file);
        if (!r.found){
          say(r.isForm ? 'This PDF has no typed answers in it. Filled in by hand? Type the answers in below.'
            : 'This PDF is a scan, not the fillable questionnaire — type the answers in below.', 'warn');
          return;
        }
        fillQuestionnaire(form, r.answers);
        say('Filled in <b>' + r.found + '</b> answer' + (r.found === 1 ? '' : 's') + ' from ' + esc(file.name) + '. Check them — they\u2019re marked in the form — then press <b>Send to my coach</b>.', 'ok');
      } catch (err){ say(esc(err.message || 'Couldn\u2019t open that PDF.'), 'warn'); }
    });
  }

  // Read-only answers, for the coach (and the member's own "your answers").
  function answersHtml(a){
    let n = 0, html = '<div class="mp-answers">';
    QUESTIONS.forEach(q=>{
      if (q.section){ html += '<div class="mp-section-head">' + esc(q.section) + '</div>'; return; }
      if (q.type === 'day'){
        const day = a.typical_day || {};
        const rows = TYPICAL_DAY_ROWS.filter(r=> day[r]);
        html += rows.length
          ? '<table class="admin-table mp-day-table"><tr><th>Meal</th><th>Time</th><th>What</th></tr>' +
            rows.map(r=> '<tr><td>' + esc(r) + '</td><td>' + esc(day[r].time) + '</td><td>' + esc(day[r].what) + '</td></tr>').join('') + '</table>'
          : '<div class="mp-a-val mp-empty">Not filled in</div>';
        return;
      }
      n++;
      const v = Array.isArray(a[q.id]) ? a[q.id].join(', ') : a[q.id];
      html += '<div class="mp-a"><div class="mp-a-q">' + n + '. ' + esc(q.label) + '</div>' +
        '<div class="mp-a-val' + (v ? '' : ' mp-empty') + '">' + (v ? esc(v) : 'Not answered') + '</div></div>';
    });
    return html + '</div>';
  }

  /* ---------------- PLAN CONTENT ---------------- */
  // Plain-text fields, one item per line — quick for a coach to write and
  // easy for a member to read on a phone. The grocery list takes one
  // "Category: item, item" line per category, per the guide's "grocery
  // list grouped by category".
  const PLAN_FIELDS = [
    { id:'pattern', label:'Meal pattern', hint:'e.g. 3 meals + 1 snack, breakfast before 8, last meal by 8pm', rows:2 },
    { id:'breakfasts', label:'Breakfast options', hint:'2–3 options, one per line', rows:3, list:true },
    { id:'lunches', label:'Lunch options', hint:'3–4 options, one per line', rows:4, list:true },
    { id:'dinners', label:'Dinner options', hint:'4–5 options, one per line — plan leftovers on purpose (cook once, eat twice)', rows:5, list:true },
    { id:'snacks', label:'Snacks', hint:'A few options, one per line', rows:3, list:true },
    { id:'swaps', label:'Easy swaps', hint:'e.g. chicken ↔ fish ↔ beans, rice ↔ potatoes — one per line', rows:3, list:true },
    { id:'eating_out', label:'Eating out', hint:'What to order or look for when eating out', rows:2 },
    { id:'grocery', label:'Grocery list', hint:'One line per category, e.g. "Protein: eggs, chicken, beans"', rows:5, grocery:true },
    { id:'notes', label:'Notes from your coach', hint:'Anything else — portions, timing, foods to keep enjoying', rows:3 }
  ];

  function lines(s){ return String(s || '').split('\n').map(x=>x.trim()).filter(Boolean); }

  /* ---------------- DOWNLOAD AS PDF ----------------
     A clean, light copy of a plan for the browser's print box, where
     "Save as PDF" downloads it (phones too). Only #mp-print shows while
     printing (see "Download as PDF" in css/bells-n-barz.css); the page
     title becomes the PDF's file name. Brought over from the sandbox;
     targets here are { calories, protein_g, carbs_g, fat_g }. */
  function printPlan(o){
    let box = document.getElementById('mp-print');
    if (!box){ box = document.createElement('div'); box.id = 'mp-print'; document.body.appendChild(box); }
    const t = o.targets, labels = o.labels || {};
    let html = '<div class="pp-head"><div class="pp-brand">Meal Plan</div><h1>' + esc(o.who) + '</h1>' +
      '<div class="pp-sub">' + esc(o.kind) + ' · ' + esc(o.date) + '</div></div>';
    if (o.referral) html += '<div class="pp-note">' + esc(o.referral) + '</div>';
    const g = v => v != null && v !== '' ? v + ' g' : '—';
    if (t && t.calories) html += '<div class="pp-targets">' +
      [[t.calories, 'kcal a day'], [g(t.protein_g), 'protein'], [g(t.carbs_g), 'carbs'], [g(t.fat_g), 'fat']]
        .map(x=> '<div><b>' + esc(x[0]) + '</b><span>' + x[1] + '</span></div>').join('') + '</div>';
    PLAN_FIELDS.forEach(f=>{
      const v = (o.content || {})[f.id];
      if (!v || !String(v).trim()) return;
      html += '<section class="pp-block"><h2>' + esc(labels[f.id] || f.label) + '</h2>';
      if (f.list) html += '<ul>' + lines(v).map(x=> '<li>' + esc(x) + '</li>').join('') + '</ul>';
      else if (f.grocery) html += lines(v).map(line=>{
        const i = line.indexOf(':');
        return '<p>' + (i > 0 ? '<b>' + esc(line.slice(0, i)) + ':</b> ' + esc(line.slice(i + 1).trim()) : esc(line)) + '</p>';
      }).join('');
      else html += '<p>' + esc(v).replace(/\n/g, '<br>') + '</p>';
      html += '</section>';
    });
    if (o.rationale) html += '<section class="pp-block"><h2>How it was worked out</h2><p>' + esc(o.rationale) + '</p></section>';
    html += '<div class="pp-foot">Printed ' + fmtDate(new Date().toISOString()) + '</div>';
    box.innerHTML = html;
    const title = document.title;
    document.title = 'Meal plan - ' + o.who + ' - ' + o.date;
    document.body.classList.add('mp-printing');
    const done = ()=>{ document.body.classList.remove('mp-printing'); document.title = title; window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    window.print();
  }

  // opts.collapsible: each block becomes a <details>, closed by default,
  // whose summary shows the title, item count and a one-line preview —
  // used on the AI page, where the plan is long and is mostly skimmed.
  function planViewHtml(plan, opts){
    const collapsible = !!(opts && opts.collapsible);
    const labels = (opts && opts.labels) || {};
    const c = plan.content || {};
    let html = '';
    PLAN_FIELDS.forEach(f=>{
      const v = c[f.id];
      if (!v || !String(v).trim()) return;
      if (collapsible){
        const items = lines(v);
        const count = (f.list || f.grocery) ? ' <span class="mp-count">' + items.length + '</span>' : '';
        html += '<details class="mp-plan-block mp-fold"><summary><span class="mp-fold-title">' + esc(labels[f.id] || f.label) + count + '</span>' +
          '<span class="mp-fold-preview">' + esc(items[0] || '') + '</span></summary>';
      } else {
        html += '<div class="mp-plan-block"><h4>' + esc(labels[f.id] || f.label) + '</h4>';
      }
      if (f.list){
        html += '<ul>' + lines(v).map(x=> '<li>' + esc(x) + '</li>').join('') + '</ul>';
      } else if (f.grocery){
        html += '<div class="mp-grocery">' + lines(v).map(line=>{
          const i = line.indexOf(':');
          return i > 0
            ? '<div><b>' + esc(line.slice(0, i)) + '</b> ' + esc(line.slice(i + 1).trim()) + '</div>'
            : '<div>' + esc(line) + '</div>';
        }).join('') + '</div>';
      } else {
        html += '<p>' + esc(v).replace(/\n/g, '<br>') + '</p>';
      }
      html += collapsible ? '</details>' : '</div>';
    });
    return html ? '<div class="mp-plan-grid">' + html + '</div>' : '<div class="empty-msg">Your coach hasn’t added anything to the plan yet.</div>';
  }

  // The daily targets in force: the coach's (saved with the plan), else
  // the member's own Food Log calculator goals, else none.
  function planTargets(d){
    const t = d.plan && d.plan.content && d.plan.content.targets;
    if (t && t.calories) return Object.assign({ source: 'coach' }, t);
    if (d.goals) return { source: 'calc', calories: d.goals.target_calories, protein_g: d.goals.target_protein_g, carbs_g: d.goals.target_carbs_g, fat_g: d.goals.target_fat_g };
    return null;
  }
  function targetsHtml(d, forCoach){
    const t = planTargets(d);
    if (!t){
      return '<div class="mp-targets mp-targets-empty">' + (forCoach
        ? 'No calorie/macro targets yet — set them below.'
        : 'No daily targets yet. Your coach sets them with your plan; until then you can use the calculator in Me → Food Log, or just use the plate method: half vegetables, a quarter protein, a quarter starch, plus a little healthy fat.') + '</div>';
    }
    const cell = (v, unit, lbl) => '<div><span class="mp-t-num">' + (v != null && v !== '' ? esc(v) + unit : '—') + '</span><span class="mp-t-lbl">' + lbl + '</span></div>';
    return '<div class="mp-targets">' + cell(t.calories, '', 'kcal / day') + cell(t.protein_g, 'g', 'protein') + cell(t.carbs_g, 'g', 'carbs') + cell(t.fat_g, 'g', 'fat') + '</div>' +
      '<div class="field-hint mp-targets-src">' + (t.source === 'coach'
        ? (forCoach ? 'Set by the coach with this plan.' : 'Set by your coach. Food Log shows each day against these.')
        : (forCoach ? 'From the member\u2019s own Food Log calculator — set your own below to replace them.' : 'From your own Food Log calculator — your coach can replace them.')) + '</div>';
  }

  const TARGET_FIELDS = [
    { id:'calories', label:'Calories (kcal/day)', max:10000 },
    { id:'protein_g', label:'Protein (g)', max:1000 },
    { id:'carbs_g', label:'Carbs (g)', max:2000 },
    { id:'fat_g', label:'Fat (g)', max:1000 }
  ];
  const targetsLine = t => t.calories.toLocaleString() + ' kcal · ' + t.protein_g + ' g protein · ' + t.carbs_g + ' g carbs · ' + t.fat_g + ' g fat';

  /* ---------------- FOOD LOG (coach view) ----------------
     The member's own Me > Food Log entries for the last two weeks, next
     to their check-ins, so the coach can compare the plan with what they
     actually ate. Read-only; RLS allows the member's coach and admins. */
  function foodLogHtml(rows, t){
    const days = S.FOOD_LOG_DAYS;
    let html = '<div class="mp-sub-head" style="margin-top:0;">Food Log · last ' + days + ' days</div>';
    if (!rows.length) return html + '<div class="empty-msg">Nothing logged in Me \u2192 Food Log in the last ' + days + ' days.</div>';
    const avg = key => {
      const v = rows.map(r=> r[key]).filter(x=> x != null).map(Number);
      return v.length ? Math.round(v.reduce((a, b)=> a + b, 0) / v.length) : null;
    };
    const vs = (key, tKey, unit) => {
      const a = avg(key);
      if (a == null) return '—';
      return a.toLocaleString() + unit + (t && t[tKey] ? ' <span class="field-hint">/ ' + Number(t[tKey]).toLocaleString() + unit + '</span>' : '');
    };
    html += '<div class="field-hint" style="margin:-4px 0 10px;">Logged ' + rows.length + ' of ' + days + ' days. Averages on logged days' + (t ? ', against the targets' : '') + ':</div>' +
      '<div class="mp-targets mp-foodlog-avg">' +
      '<div><span class="mp-t-num">' + vs('calories', 'calories', '') + '</span><span class="mp-t-lbl">kcal / day</span></div>' +
      '<div><span class="mp-t-num">' + vs('protein_g', 'protein_g', 'g') + '</span><span class="mp-t-lbl">protein</span></div>' +
      '<div><span class="mp-t-num">' + vs('carbs_g', 'carbs_g', 'g') + '</span><span class="mp-t-lbl">carbs</span></div>' +
      '<div><span class="mp-t-num">' + vs('fat_g', 'fat_g', 'g') + '</span><span class="mp-t-lbl">fat</span></div></div>';
    const cell = (v, unit) => v != null ? esc(Number(v).toLocaleString()) + unit : '—';
    html += '<details class="mp-details"><summary>Each day</summary><table class="admin-table"><tr><th>Date</th><th>Calories</th><th>Protein</th><th>Carbs</th><th>Fat</th><th>Water</th><th>Notes</th></tr>' +
      rows.map(r=> '<tr><td>' + fmtDate(r.date + 'T12:00:00') + '</td><td>' + cell(r.calories, '') + '</td><td>' + cell(r.protein_g, 'g') + '</td><td>' + cell(r.carbs_g, 'g') + '</td><td>' +
        cell(r.fat_g, 'g') + '</td><td>' + cell(r.water_ml, ' ml') + '</td><td>' + (r.notes ? esc(r.notes) : '—') + '</td></tr>').join('') + '</table></details>';
    return html;
  }

  /* ---------------- CHECK-INS ---------------- */
  const CHECKIN_SCALES = [
    { id:'energy', label:'Energy', low:'Very low', high:'Great' },
    { id:'hunger', label:'Hunger', low:'Always hungry', high:'Satisfied' },
    { id:'digestion', label:'Digestion', low:'Poor', high:'Great' },
    { id:'ease', label:'How easy is the plan to follow?', low:'Very hard', high:'Very easy' }
  ];
  function checkinListHtml(rows){
    if (!rows.length) return '<div class="empty-msg">No check-ins yet.</div>';
    return '<table class="admin-table"><tr><th>Date</th><th>Weight</th>' +
      CHECKIN_SCALES.map(s=> '<th>' + esc(s.id === 'ease' ? 'Ease' : s.label) + '</th>').join('') + '<th>Diet</th><th>Notes</th></tr>' +
      rows.map(r=> '<tr><td>' + fmtDate(r.created_at) + '</td><td>' + (r.weight_kg != null ? esc(r.weight_kg) + ' kg' : '—') + '</td>' +
        CHECKIN_SCALES.map(s=> '<td>' + r[s.id] + '/5</td>').join('') +
        '<td>' + (r.diet ? esc(r.diet) : 'Coach\u2019s plan') + '</td><td>' + (r.notes ? esc(r.notes) : '—') + '</td></tr>').join('') + '</table>';
  }
  function checkinFormHtml(){
    let html = '<form class="mp-form" id="mp-checkin-form"><div class="mp-q"><label class="mp-q-label" for="mp-ci-weight">Current weight (kg, optional)</label>' +
      '<input type="number" class="mp-input mp-num" id="mp-ci-weight" min="20" max="400" step="any"></div>';
    CHECKIN_SCALES.forEach(s=>{
      html += '<div class="mp-q"><div class="mp-q-label">' + esc(s.label) + '</div><div class="mp-choices mp-scale" role="group" aria-label="' + esc(s.label) + '">' +
        '<span class="field-hint">' + esc(s.low) + '</span>';
      for (let i = 1; i <= 5; i++) html += '<label class="mp-choice"><input type="radio" name="ci-' + s.id + '" value="' + i + '"> ' + i + '</label>';
      html += '<span class="field-hint">' + esc(s.high) + '</span></div></div>';
    });
    html += '<div class="mp-q"><label class="mp-q-label" for="mp-ci-notes">Anything to tell your coach? (optional)</label><textarea class="mp-input" id="mp-ci-notes" rows="2" maxlength="1000"></textarea></div>' +
      '<div class="mp-actions"><button type="submit" class="btn2 primary">Send check-in</button></div></form>';
    return html;
  }

  /* ---------------- DATA ---------------- */
  async function loadFor(memberId){
    const ok = await S.loadMember(memberId);
    return {
      intake: S.getIntake(memberId),
      plan: S.getPlan(memberId),
      checkins: S.getCheckins(memberId),
      goals: S.getGoals(memberId),
      error: ok ? null : 'load failed'
    };
  }

  // The guide's steps 2-3 from the questionnaire answers, using the
  // app's shared formula (js/bells-n-barz-targets.js — the same one as
  // the Food Log calculator). A starting point for the coach to tweak,
  // not a final number — "her real-world results over 2-3 weeks matter
  // more than the formula."
  function suggestTargets(a){
    const t = window.BNB_TARGETS.fromAnswers(a);
    return t && { calories: t.calories, protein_g: t.protein_g, carbs_g: t.carbs_g, fat_g: t.fat_g, note: t.note };
  }

  /* ============================================================
     SUGGESTED PLAN
     A second page next to the coach's plan, worked out in the browser by
     js/bells-n-barz-plan-program.js from the questionnaire and check-in
     weights (no AI, nothing saved — it's worked out again each time, so
     new answers and check-ins show at once). The coach's plan stays the
     one the member follows; the coach can copy this into the editor as a
     starting point. From the Meal Plan Sandbox.
     ============================================================ */
  function suggestedPlan(d){
    const strong = referralFlags(d.intake.answers).some(f=> f.strong);
    return window.MP_PROGRAM.plan(d.intake.answers, d.checkins, { refer: strong ? REFER_NOTE : '' }).plan;
  }
  // The program's lists -> the plan editor's plain-text content shape.
  function suggestedContent(p){
    const join = a => (a || []).join('\n');
    return {
      pattern: p.pattern || '',
      breakfasts: join(p.breakfasts), lunches: join(p.lunches), dinners: join(p.dinners),
      snacks: join(p.snacks), swaps: join(p.swaps),
      eating_out: p.eating_out || '',
      grocery: (p.grocery || []).map(g=> g.category + ': ' + (g.items || []).join(', ')).join('\n'),
      notes: p.notes || ''
    };
  }

  function suggestedPageHtml(d, forCoach){
    let p;
    try { p = suggestedPlan(d); }
    catch (err){ console.error(err); return '<div class="empty-msg">Couldn’t work out a suggested plan from these answers.</div>'; }
    let html = '<div class="admin-notice mp-ai-note">' + (forCoach
      ? 'Worked out by the app from this member’s questionnaire' + (d.checkins.length ? ' and check-ins' : '') + ', following the gym’s meal-plan guide (no AI). A starting point — <b>Copy into my plan</b> loads it into your editor so you can change anything before sending.'
      : 'A suggested plan the app works out from your answers with the gym’s guide. <b>Your coach’s plan is the one to follow</b> — if something here looks useful, mention it to your coach.') + '</div>';
    html += '<div class="day-focus">Suggested plan · from ' + (forCoach ? 'their' : 'your') + ' answers of ' + fmtDate(d.intake.updated_at) + '</div>';
    html += '<div class="mp-actions mp-ai-top-actions">' + (forCoach ? '<button type="button" class="btn2 primary" data-sug-copy>Copy into my plan</button>' : '') +
      '<button type="button" class="btn2" data-sug-pdf>Download PDF</button>' +
      (forCoach ? '' : '<button type="button" class="btn2" data-mp-retake>Take quiz again</button>') + '</div>';
    if (p.referral_note) html += '<div class="admin-notice mp-refer">' + esc(p.referral_note) + '</div>';
    const t = p.targets;
    const cell = (v, unit, lbl) => '<div><span class="mp-t-num">' + esc(v) + unit + '</span><span class="mp-t-lbl">' + lbl + '</span></div>';
    html += '<div class="mp-sub-head">Daily targets</div><div class="mp-targets">' + cell(t.calories, '', 'kcal / day') + cell(t.protein_g, 'g', 'protein') +
      cell(t.carbs_g, 'g', 'carbs') + cell(t.fat_g, 'g', 'fat') + '</div>' +
      '<div class="mp-fold-bar"><button type="button" class="btn2" data-fold-all>Expand all</button></div>' +
      planViewHtml({ content: suggestedContent(p) }, { collapsible: true, labels: { notes: 'Notes' } });
    if (p.rationale) html += '<details class="mp-plan-block mp-fold mp-rationale"><summary><span class="mp-fold-title">How it was worked out</span>' +
      '<span class="mp-fold-preview">' + esc(p.rationale) + '</span></summary><p>' + esc(p.rationale) + '</p></details>';
    return html;
  }

  // Wires Expand all / Download PDF / Copy inside a rendered suggested page.
  function wireSuggested(container, memberId, d, onCopy){
    const foldAll = container.querySelector('[data-fold-all]');
    if (foldAll){
      const folds = () => container.querySelectorAll('details.mp-fold');
      const sync = () => { foldAll.textContent = [...folds()].every(x=> x.open) ? 'Collapse all' : 'Expand all'; };
      foldAll.addEventListener('click', ()=>{
        const open = foldAll.textContent === 'Expand all';
        folds().forEach(x=> x.open = open);
        sync();
      });
      folds().forEach(x=> x.addEventListener('toggle', sync));
    }
    const pdf = container.querySelector('[data-sug-pdf]');
    if (pdf) pdf.addEventListener('click', ()=>{
      const p = suggestedPlan(d);
      printPlan({ who: nameOf(memberId), kind: 'Suggested plan', date: fmtDate(new Date().toISOString()), targets: p.targets,
        content: suggestedContent(p), labels: { notes: 'Notes' }, referral: p.referral_note, rationale: onCopy ? p.rationale : '' });
    });
    const copy = container.querySelector('[data-sug-copy]');
    if (copy && onCopy) copy.addEventListener('click', ()=> onCopy(suggestedPlan(d)));
  }

  /* ============================================================
     HOW IT WORKS (member-facing explanation)
     The gym's meal-plan guide (lappy/prof-meal-plan-Ndombii/
     Meal_Plan_Guide(1).docx) is written for coaches; this is the same
     seven steps reworded for the member, so they know what happens to
     their answers and why the plan looks the way it does. Where their
     questionnaire has the numbers, step 2 shows their own calculation.
     ============================================================ */
  function yourNumbersHtml(a){
    const t = a && suggestTargets(a);
    if (!t) return '';
    const age = Number(a.age), h = Number(a.height_cm), w = Number(a.weight_kg);
    const bmr = Math.round(window.BNB_TARGETS.bmr(a.sex === 'Male' ? 'male' : 'female', w, h, age));
    return '<div class="mp-plan-block mp-your-numbers"><h4>With your answers</h4><p>' +
      esc(a.sex) + ', ' + esc(age) + ', ' + esc(h) + ' cm, ' + esc(w) + ' kg → about <b>' + bmr.toLocaleString() + ' kcal</b> a day at rest. ' +
      'With your activity and goal, a starting point of roughly <b>' + t.calories.toLocaleString() + ' kcal</b>: ' +
      t.protein_g + ' g protein, ' + t.carbs_g + ' g carbs, ' + t.fat_g + ' g fat. ' + (t.note ? esc(t.note) + ' ' : '') +
      'Your coach may set it differently — they know you, the formula doesn\u2019t.</p></div>';
  }

  function howItWorksHtml(answers){
    const step = (n, title, body) => '<div class="mp-how-step"><div class="mp-how-num">' + n + '</div><div><h3>' + title + '</h3>' + body + '</div></div>';
    return '<div class="day-focus">How your meal plan works</div>' +
      '<p class="mp-how-lede">Your plan isn\u2019t a generic diet sheet. Your coach builds it around you in seven steps, then adjusts it as you go. Here\u2019s what happens, and why.</p>' +

      step(1, 'You tell us about you',
        '<p>The questionnaire covers your goals, how active you are, your health, the foods you love and won\u2019t eat, your budget, cooking time, and who you eat with. ' +
        'The most useful part is <b>what you eat on a normal day right now</b> — the best plan usually adjusts the habits you already have rather than replacing them, so be honest; there are no wrong answers.</p>' +
        '<p>Only your coach and the gym admin can see your answers. Prefer paper? <a href="docs/Meal_Plan_Questionnaire.pdf" target="_blank" rel="noopener">Download the printable questionnaire</a>.</p>') +

      step(2, 'We estimate how much energy you need',
        '<p>Your coach starts from a standard formula (Mifflin-St Jeor) that uses your weight, height, age and sex to estimate what your body burns at rest, then multiplies it by how active you are — from 1.2 if you mostly sit, up to 1.9 if you train most days and have a physical job.</p>' +
        '<p>Then it\u2019s adjusted for your goal: about 300–500 kcal less a day for gradual fat loss, or 200–300 kcal more for building muscle. ' +
        'These are estimates. <b>How your body actually responds over 2–3 weeks matters more than the formula</b>, which is why step 7 exists.</p>' +
        yourNumbersHtml(answers)) +

      step(3, 'We balance protein, fat and carbs',
        '<ul><li><b>Protein</b> — about 1.6–2.2 g per kg of body weight if you train, or about 1.2 g/kg if you\u2019re less active. It keeps you full and protects muscle.</li>' +
        '<li><b>Fat</b> — about a quarter to a third of your calories.</li>' +
        '<li><b>Carbs</b> — the rest, mostly from whole grains, fruit, vegetables, beans and starchy staples.</li></ul>' +
        '<p>Don\u2019t want to count anything? You don\u2019t have to. Use the <b>plate method</b>: half the plate vegetables, a quarter protein, a quarter starch, plus a little healthy fat.</p>' +
        '<div class="mp-plate" role="img" aria-label="Plate method: half vegetables, a quarter protein, a quarter starch">' +
          '<svg viewBox="0 0 120 120" width="120" height="120" aria-hidden="true"><circle cx="60" cy="60" r="56" fill="var(--surface-2)" stroke="var(--line)" stroke-width="2"/>' +
          '<path d="M60 60 L60 4 A56 56 0 0 0 60 116 Z" fill="rgba(var(--accent-3-rgb),.55)"/>' +
          '<path d="M60 60 L60 4 A56 56 0 0 1 116 60 Z" fill="rgba(var(--accent-rgb),.6)"/>' +
          '<path d="M60 60 L116 60 A56 56 0 0 1 60 116 Z" fill="rgba(var(--accent-rgb),.28)"/></svg>' +
          '<ul class="mp-plate-key"><li><span class="k veg"></span>½ vegetables</li><li><span class="k pro"></span>¼ protein</li><li><span class="k sta"></span>¼ starch</li><li>+ a little healthy fat</li></ul></div>') +

      step(4, 'We build your meals',
        '<p>First, a meal pattern that fits your day — for example 3 meals and 1 snack. Then every meal is built from four parts:</p>' +
        '<ul><li><b>A protein</b> — eggs, chicken, fish, beans, lentils, yoghurt, beef</li>' +
        '<li><b>A carb or starch</b> — rice, potatoes, oats, bread, whole grains</li>' +
        '<li><b>Vegetables and/or fruit</b></li>' +
        '<li><b>A bit of fat</b> — oil, avocado, nuts, seeds</li></ul>') +

      step(5, 'A week that repeats',
        '<p>You won\u2019t get 21 different meals to cook — people stick with plans that repeat. Expect 2–3 breakfast options, 3–4 lunches, 4–5 dinners and a few snacks, rotated through the week. ' +
        'Leftovers are planned on purpose (cook once, eat twice), and you get a grocery list grouped by category.</p>') +

      step(6, 'Room to be flexible',
        '<p>A rigid plan tends to fail by week two, so yours includes simple swaps (chicken ↔ fish ↔ beans, rice ↔ potatoes), a plan for eating out, and room for the foods you enjoy.</p>') +

      step(7, 'Check in, then adjust',
        '<p>Every 2–3 weeks you send a quick check-in: your weight, energy, hunger, digestion, and how easy the plan is to follow. ' +
        'Your coach uses it to adjust portions or calories in small steps — so the plan keeps fitting you, not the formula.</p>') +

      '<div class="admin-notice mp-refer"><b>When a dietitian helps too.</b> If you have diabetes or kidney disease, are pregnant or breastfeeding, have had a difficult relationship with food, or take medication that diet can affect, your coach will suggest also working with a registered dietitian. ' +
      'You can still get help with general healthy-eating structure here — it\u2019s about getting you the right support, not turning you away.</div>' +

      '<div class="mp-plan-block"><h4>Your two pages</h4><p><b>Coach\u2019s plan</b> is the one to follow — written by your coach from these steps. ' +
      '<b>Suggested plan</b> is a second opinion the app works out from the same answers with the same guide. If something there looks useful, mention it to your coach.</p></div>';
  }

  /* ============================================================
     SHOPPING (sql/47)
     The member's own shopping list: starts from their coach's plan
     grocery list (or the diet they're trying), they tick items off and
     note what each cost, and the week's total is shown against their
     weekly food budget. Their coach can read it, not change it.
     ============================================================ */
  const kes = n => 'KES ' + Math.round(Number(n) || 0).toLocaleString();
  // "KES 3,000", "3000", "3k", "Ksh 2,500 a week" -> a number, or null.
  function parseBudget(text){
    const m = String(text || '').replace(/,/g, '').match(/(\d+(?:\.\d+)?)\s*(k)?/i);
    if (!m) return null;
    return Math.round(Number(m[1]) * (m[2] ? 1000 : 1));
  }
  // "Protein: eggs, beans\nFruit: bananas" -> [{ name, category }]
  function parseGroceries(text){
    const out = [];
    String(text || '').split('\n').map(l=> l.trim()).filter(Boolean).forEach(line=>{
      const i = line.indexOf(':');
      const category = i > 0 ? line.slice(0, i).trim() : 'Other';
      (i > 0 ? line.slice(i + 1) : line).split(/[,;·]/).map(x=> x.trim()).filter(Boolean)
        .forEach(name=> out.push({ name, category }));
    });
    return out;
  }
  function newId(){ return (crypto.randomUUID && crypto.randomUUID()) || ('i' + Date.now() + Math.random().toString(16).slice(2)); }
  function todayIso(){ const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function shoppingTotals(list){
    const items = list.items || [];
    const spent = items.reduce((t, i)=> t + (Number(i.price) || 0), 0);
    return { spent, ticked: items.filter(i=> i.checked).length, count: items.length };
  }
  function budgetBarHtml(list){
    const t = shoppingTotals(list), b = Number(list.budget_kes) || 0;
    if (!b) return '<div class="shop-budget-line">' + kes(t.spent) + ' spent this week · <span class="field-hint">set a weekly budget to track it</span></div>';
    const pct = Math.min(100, Math.round(t.spent / b * 100)), over = t.spent > b;
    return '<div class="shop-budget-line' + (over ? ' over' : '') + '"><b>' + kes(t.spent) + '</b> of ' + kes(b) + ' — ' +
      (over ? '<b>' + kes(t.spent - b) + ' over budget</b>' : kes(b - t.spent) + ' left') + '</div>' +
      '<div class="shop-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><span style="width:' + pct + '%"></span></div>';
  }

  function shoppingHtml(list, sources){
    const items = list.items || [];
    const cats = [];
    items.forEach(i=>{ if (!cats.includes(i.category)) cats.push(i.category); });
    const t = shoppingTotals(list);
    let html = '<div class="day-focus">This week’s shopping · since ' + fmtDate(list.week_start || todayIso()) + '</div>' +
      '<div class="shop-budget"><label class="shop-budget-input" for="shop-budget">Weekly food budget (KES)' +
      '<input type="number" class="mp-input" id="shop-budget" min="0" step="50" value="' + esc(list.budget_kes == null ? '' : list.budget_kes) + '" placeholder="e.g. 3000"></label>' +
      '<div id="shop-totals">' + budgetBarHtml(list) + '</div></div>';
    if (sources.length){
      html += '<div class="mp-actions shop-sources">' + sources.map(src=>
        '<button type="button" class="btn2" data-shop-add-from="' + esc(src.key) + '">+ Add from ' + esc(src.label) + '</button>').join('') + '</div>';
    }
    if (!items.length){
      html += '<div class="empty-msg">Your list is empty. ' + (sources.length ? 'Add your coach’s grocery list above, or' : '') + ' add items below.</div>';
    } else {
      html += '<div class="field-hint shop-count">' + t.ticked + ' of ' + t.count + ' ticked off · type what each item cost as you buy it</div>';
      html += cats.map(cat=> '<div class="shop-cat"><h4>' + esc(cat) + '</h4>' + items.filter(i=> i.category === cat).map(i=>
        '<div class="shop-item' + (i.checked ? ' done' : '') + '">' +
          '<label class="shop-check"><input type="checkbox" data-shop-check="' + esc(i.id) + '"' + (i.checked ? ' checked' : '') + '> <span>' + esc(i.name) + '</span></label>' +
          '<input type="number" class="mp-input shop-price" min="0" step="10" inputmode="numeric" placeholder="KES" aria-label="Price of ' + esc(i.name) + ' (KES)" data-shop-price="' + esc(i.id) + '" value="' + esc(i.price == null ? '' : i.price) + '">' +
          '<button type="button" class="btn2 shop-del" data-shop-del="' + esc(i.id) + '" aria-label="Remove ' + esc(i.name) + '">✕</button>' +
        '</div>').join('') + '</div>').join('');
    }
    const catOptions = Array.from(new Set(cats.concat(['Protein', 'Whole grains & starch', 'Vegetables', 'Fruit', 'Other'])));
    html += '<form class="shop-add" id="shop-add-form"><input type="text" class="mp-input" id="shop-add-name" placeholder="Add an item, e.g. tomatoes" maxlength="80" aria-label="Item to add">' +
      '<select class="mp-input" id="shop-add-cat" aria-label="Group">' + catOptions.map(c=> '<option>' + esc(c) + '</option>').join('') + '</select>' +
      '<button type="submit" class="btn2 primary">Add</button></form>';
    html += '<div class="mp-actions"><button type="button" class="btn2" id="shop-new-week">Start a new week</button>' +
      '<span class="field-hint">Clears the ticks and prices, keeps the list.</span></div>';
    html += '<div class="field-hint">Your coach can see your list and spending, so they can adjust your plan if it costs more than you can afford.</div>';
    return html;
  }

  /* ============================================================
     MEMBER VIEW
     ============================================================ */
  let memberPage = 'coach'; // 'coach' | 'ai' | 'how' | 'shop' | 'diets' — which page ('ai' = Suggested plan)
  let dietOpenId = null, dietVariantId = null; // Try a diet: which diet / option is open
  let memberViewerId = null;
  let memberMode = null; // null = auto, 'edit' = editing the questionnaire

  async function renderMember(){
    if (!memberBody) return;
    const me = self();
    if (!me){ memberBody.innerHTML = '<div class="empty-msg">Sign in to start your meal plan.</div>'; return; }
    // A different person opened the page (View as): start them on their
    // own plan/questionnaire, not on whatever page the last person left open.
    if (memberViewerId !== me.id){ memberViewerId = me.id; memberPage = 'coach'; memberMode = null; dietOpenId = null; dietVariantId = null; }
    memberBody.innerHTML = '<div class="empty-msg">Loading…</div>';
    const d = await loadFor(me.id);
    if (d.error){ memberBody.innerHTML = '<div class="empty-msg">Couldn’t load your meal plan — check your connection and try again.</div>'; return; }

    const head = '<div class="day-head"><h2>Meal Plan</h2></div>';
    // Private draft page: only exists for the owner's account, and only
    // if the git-ignored js/coach-ka-draft.js is present.
    // "Try a diet" tab only when this viewer can see at least one diet
    // (drafts are visible to their owner only — see js/diets.js).
    await S.loadDiets();
    const showDiets = !!(window.MP_DIETS && window.MP_DIETS.visibleTo(me).length);
    if (memberPage === 'diets' && !showDiets) memberPage = 'coach';
    if (memberPage === 'ai' && !d.intake) memberPage = 'coach';
    const pageTabs = '<div class="sched-sub mp-page-tabs">' +
      '<button type="button" data-mp-page="coach" class="' + (memberPage === 'coach' ? 'active' : '') + '">' + (d.intake ? 'Coach\u2019s plan' : 'Questionnaire') + '</button>' +
      (d.intake ? '<button type="button" data-mp-page="ai" class="' + (memberPage === 'ai' ? 'active' : '') + '">Suggested plan</button>' : '') +
      '<button type="button" data-mp-page="how" class="' + (memberPage === 'how' ? 'active' : '') + '">How it works</button>' +
      '<button type="button" data-mp-page="shop" class="' + (memberPage === 'shop' ? 'active' : '') + '">Shopping</button>' +
      (showDiets ? '<button type="button" data-mp-page="diets" class="' + (memberPage === 'diets' ? 'active' : '') + '">Try a diet</button>' : '') + '</div>';
    const wirePageTabs = ()=> memberBody.querySelectorAll('[data-mp-page]').forEach(b=> b.addEventListener('click', ()=>{
      memberPage = b.getAttribute('data-mp-page'); memberMode = null; renderMember(); window.scrollTo({ top: 0, behavior: 'smooth' });
    }));

    if (memberPage === 'diets'){
      const answers = d.intake ? d.intake.answers : null;
      const trial = S.getTrial(me.id);
      const diet = dietOpenId && window.MP_DIETS.visibleTo(me).find(x=> x.id === dietOpenId);
      memberBody.innerHTML = head + pageTabs + (diet
        ? window.MP_DIETS.detailHtml(diet, me, answers, trial, dietVariantId)
        : window.MP_DIETS.listHtml(me, trial));
      wirePageTabs();
      const rerender = ()=>{ renderMember(); };
      memberBody.querySelectorAll('[data-diet-open]').forEach(b=> b.addEventListener('click', ()=>{
        dietOpenId = b.getAttribute('data-diet-open'); dietVariantId = null; rerender(); window.scrollTo({ top: 0, behavior: 'smooth' });
      }));
      const editOwn = memberBody.querySelector('[data-diet-edit-own]');
      if (editOwn) editOwn.addEventListener('click', ()=>{
        window.MP_DIETS.startEditing(editOwn.getAttribute('data-diet-edit-own'));
        coachSection = 'diets';
        if (typeof window.switchTab === 'function') window.switchTab('coach');
        const tile = document.querySelector('#coach-section-switch [data-coach-section="mealplans"]');
        if (tile) tile.click();
      });
      const back = memberBody.querySelector('[data-diet-back]');
      if (back) back.addEventListener('click', ()=>{ dietOpenId = null; dietVariantId = null; rerender(); });
      memberBody.querySelectorAll('[data-diet-variant]').forEach(b=> b.addEventListener('click', ()=>{
        dietVariantId = b.getAttribute('data-diet-variant'); rerender();
      }));
      const start = memberBody.querySelector('[data-diet-start]');
      if (start) start.addEventListener('click', async ()=>{
        const shown = memberBody.querySelector('[data-diet-variant].active');
        const variant = diet.variants.find(v=> v.id === (shown && shown.getAttribute('data-diet-variant')));
        try { await S.startTrial(diet, variant); } catch (err){ toast(err.message); return; }
        dietVariantId = null;
        toast('You\u2019re trying ' + diet.name + (variant ? ' — ' + variant.label : '') + '. Your coach has been told.');
        rerender();
      });
      const stop = memberBody.querySelector('[data-diet-stop]');
      if (stop) stop.addEventListener('click', async ()=>{
        if (!confirm('Stop trying ' + diet.name + '?')) return;
        try { await S.stopTrial(); } catch (err){ toast(err.message); return; }
        toast('Stopped. Your coach has been told.'); rerender();
      });
      return;
    }

    if (memberPage === 'shop'){
      const answers = d.intake ? d.intake.answers : {};
      const saved = S.getShopping(me.id);
      const list = saved ? JSON.parse(JSON.stringify(saved))
        : { items: [], budget_kes: parseBudget(answers.budget), week_start: todayIso() };
      const trial = S.getTrial(me.id);
      const diet = trial && window.MP_DIETS && window.MP_DIETS.get(trial.diet_id);
      const sources = [];
      if (d.plan && d.plan.content && d.plan.content.grocery) sources.push({ key: 'plan', label: 'your coach’s plan', text: d.plan.content.grocery });
      if (diet && diet.groceries) sources.push({ key: 'diet', label: diet.name, text: diet.groceries });
      memberBody.innerHTML = head + pageTabs + shoppingHtml(list, sources);
      wirePageTabs();
      const save = ()=> S.saveShopping(list).catch(err=> toast(err.message));
      const find = id => list.items.find(i=> i.id === id);
      const refreshTotals = ()=>{ document.getElementById('shop-totals').innerHTML = budgetBarHtml(list); };
      memberBody.querySelectorAll('[data-shop-add-from]').forEach(b=> b.addEventListener('click', ()=>{
        const src = sources.find(x=> x.key === b.getAttribute('data-shop-add-from'));
        const have = new Set(list.items.map(i=> i.name.toLowerCase()));
        const added = parseGroceries(src.text).filter(g=> !have.has(g.name.toLowerCase()));
        added.forEach(g=> list.items.push({ id: newId(), name: g.name, category: g.category, checked: false, price: null }));
        save(); toast(added.length ? 'Added ' + added.length + ' item' + (added.length === 1 ? '' : 's') + '.' : 'Everything from ' + src.label + ' is already on your list.');
        renderMember();
      }));
      memberBody.querySelectorAll('[data-shop-check]').forEach(cb=> cb.addEventListener('change', ()=>{
        const it = find(cb.getAttribute('data-shop-check')); it.checked = cb.checked;
        cb.closest('.shop-item').classList.toggle('done', cb.checked);
        const t = shoppingTotals(list); const c = memberBody.querySelector('.shop-count');
        if (c) c.textContent = t.ticked + ' of ' + t.count + ' ticked off · type what each item cost as you buy it';
        save();
      }));
      memberBody.querySelectorAll('[data-shop-price]').forEach(inp=> inp.addEventListener('input', ()=>{
        const it = find(inp.getAttribute('data-shop-price'));
        it.price = inp.value === '' ? null : Math.max(0, Number(inp.value));
        if (it.price != null && !it.checked){ it.checked = true; const cb = memberBody.querySelector('[data-shop-check="' + it.id + '"]'); if (cb){ cb.checked = true; cb.closest('.shop-item').classList.add('done'); } }
        refreshTotals(); save();
      }));
      memberBody.querySelectorAll('[data-shop-del]').forEach(b=> b.addEventListener('click', ()=>{
        list.items = list.items.filter(i=> i.id !== b.getAttribute('data-shop-del')); save(); renderMember();
      }));
      document.getElementById('shop-budget').addEventListener('input', e=>{
        list.budget_kes = e.target.value === '' ? null : Math.max(0, Math.round(Number(e.target.value))); refreshTotals(); save();
      });
      document.getElementById('shop-add-form').addEventListener('submit', e=>{
        e.preventDefault();
        const name = document.getElementById('shop-add-name').value.trim();
        if (!name) return;
        list.items.push({ id: newId(), name, category: document.getElementById('shop-add-cat').value, checked: false, price: null });
        save(); renderMember();
      });
      document.getElementById('shop-new-week').addEventListener('click', ()=>{
        if (!confirm('Start a new week? This clears your ticks and prices but keeps the items.')) return;
        list.items.forEach(i=>{ i.checked = false; i.price = null; });
        list.week_start = todayIso();
        save(); toast('New week started.'); renderMember();
      });
      return;
    }

    if (memberPage === 'how'){
      memberBody.innerHTML = head + pageTabs + howItWorksHtml(d.intake ? d.intake.answers : null) +
        (d.intake ? '' : '<div class="mp-actions"><button type="button" class="btn2 primary" id="mp-start-questionnaire">Start the questionnaire</button></div>');
      wirePageTabs();
      const start = document.getElementById('mp-start-questionnaire');
      if (start) start.addEventListener('click', ()=>{ memberPage = 'coach'; renderMember(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
      return;
    }

    // 'edit' and 'retake' both reopen the form with the saved answers filled in.
    if (!d.intake || memberMode === 'edit' || memberMode === 'retake'){
      const prefill = d.intake ? d.intake.answers : {
        sex: d.goals ? (d.goals.sex === 'female' ? 'Female' : 'Male') : '',
        age: d.goals ? d.goals.age : '',
        height_cm: (d.goals && d.goals.height_cm) || me.height || '',
        weight_kg: (d.goals && d.goals.weight_kg) || me.weight || ''
      };
      memberBody.innerHTML = head + pageTabs +
        '<div class="day-focus">' + (d.intake ? (memberMode === 'retake' ? 'Take the questionnaire again' : d.plan ? 'Update your answers' : 'Step 1 — change your answers') : 'Step 1 — tell your coach about you') + '</div>' +
        '<div class="admin-notice">Fill in as much as you can. Your answers help your coach build a plan that fits your goals, tastes and daily routine. Only your coach and the gym admin can see them.' +
        (me.trainerId ? ' Your coach: <b>' + esc(nameOf(me.trainerId)) + '</b>.' : ' <b>You don’t have a coach assigned yet</b> — until then it goes to the admin.') + '</div>' +
        importBoxHtml() + questionnaireFormHtml(prefill) +
        (d.intake ? '<div class="mp-actions"><button type="button" class="btn2" id="mp-cancel-edit">Cancel</button></div>' : '');
      wirePageTabs();
      const form = document.getElementById('mp-intake-form');
      wireImport(form);
      form.addEventListener('submit', async (e)=>{
        e.preventDefault();
        const btn = form.querySelector('button[type=submit]');
        btn.disabled = true;
        const answers = readQuestionnaire(form);
        try { await S.saveIntake(answers); }
        catch (err){ btn.disabled = false; toast(err.message); return; }
        btn.disabled = false;
        memberMode = null;
        toast(d.intake ? 'Answers updated — your coach has been told.' : 'Sent to your coach!');
        renderMember();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
      const cancel = document.getElementById('mp-cancel-edit');
      if (cancel) cancel.addEventListener('click', ()=>{ memberMode = null; renderMember(); });
      return;
    }

    let html = head;
    if (referralFlags(d.intake.answers).some(f=> f.strong)) html += '<div class="admin-notice mp-refer">' + REFER_NOTE + '</div>';
    html += pageTabs;

    if (memberPage === 'ai'){
      html += suggestedPageHtml(d, false);
    } else if (!d.plan){
      html += '<div class="day-focus">Step 2 — your coach is building your plan</div>' +
        '<div class="empty-msg">Your answers are with your coach (sent ' + fmtDate(d.intake.submitted_at) + '). You’ll get a notification when your plan is ready.' +
        '<div class="mp-actions" style="justify-content:center;"><button type="button" class="btn2" id="mp-back-step1">← Back to step 1: change my answers</button>' +
        '<button type="button" class="btn2" data-mp-retake>Take quiz again</button></div></div>';
    } else {
      html += '<div class="day-focus">Your plan · updated ' + fmtDate(d.plan.updated_at) + (d.plan.coach_id ? ' by ' + esc(nameOf(d.plan.coach_id)) : '') + '</div>' +
        '<div class="mp-actions mp-ai-top-actions"><button type="button" class="btn2" id="mp-plan-pdf">Download PDF</button>' +
        '<button type="button" class="btn2" data-mp-retake>Take quiz again</button></div>' +
        '<div class="mp-sub-head">Daily targets</div>' + targetsHtml(d, false) +
        planViewHtml(d.plan);

      const last = d.checkins[0];
      const due = !last || daysSince(last.created_at) >= 14;
      html += '<div class="mp-sub-head">Check in</div>' +
        '<div class="field-hint" style="margin:-4px 0 12px;">Every 2–3 weeks, tell your coach how it’s going so they can adjust portions or calories in small steps.' +
        (last ? ' Last check-in: ' + fmtDate(last.created_at) + '.' : '') + '</div>';
      html += due ? checkinFormHtml()
        : '<details class="mp-details"><summary>Send a check-in early</summary>' + checkinFormHtml() + '</details>';
      if (d.checkins.length) html += '<details class="mp-details"><summary>Past check-ins (' + d.checkins.length + ')</summary>' + checkinListHtml(d.checkins) + '</details>';
    }
    html += '<details class="mp-details"><summary>Your questionnaire answers</summary>' + answersHtml(d.intake.answers) +
      '<div class="mp-actions"><button type="button" class="btn2" id="mp-edit-intake">Update my answers</button></div></details>';
    memberBody.innerHTML = html;

    wirePageTabs();
    wireSuggested(memberBody, me.id, d);
    // Scoped lookups: Me and Coach are both on the page, each can have one.
    const planPdf = memberBody.querySelector('#mp-plan-pdf');
    if (planPdf && d.plan) planPdf.addEventListener('click', ()=> printPlan({ who: nameOf(me.id),
      kind: 'Coach\u2019s plan' + (d.plan.coach_id ? ' by ' + nameOf(d.plan.coach_id) : ''), date: fmtDate(d.plan.updated_at), targets: planTargets(d), content: d.plan.content }));
    const toStep1 = ()=>{ memberMode = 'edit'; renderMember(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
    document.getElementById('mp-edit-intake').addEventListener('click', toStep1);
    const back = document.getElementById('mp-back-step1');
    if (back) back.addEventListener('click', toStep1);
    memberBody.querySelectorAll('[data-mp-retake]').forEach(b=> b.addEventListener('click', ()=>{
      memberPage = 'coach'; memberMode = 'retake'; renderMember(); window.scrollTo({ top: 0, behavior: 'smooth' });
    }));
    const ciForm = document.getElementById('mp-checkin-form');
    if (ciForm) ciForm.addEventListener('submit', async (e)=>{
      e.preventDefault();
      const row = { member_id: me.id };
      for (const s of CHECKIN_SCALES){
        const c = ciForm.querySelector('input[name="ci-' + s.id + '"]:checked');
        if (!c){ toast('Rate all four questions first.'); return; }
        row[s.id] = Number(c.value);
      }
      const w = document.getElementById('mp-ci-weight').value;
      row.weight_kg = w ? Number(w) : null;
      row.notes = document.getElementById('mp-ci-notes').value.trim() || null;
      const btn = ciForm.querySelector('button[type=submit]');
      btn.disabled = true;
      try { delete row.member_id; await S.addCheckin(row); }
      catch (err){ btn.disabled = false; toast(err.message); return; }
      btn.disabled = false;
      toast('Check-in sent to your coach.');
      renderMember();
    });
  }

  /* ============================================================
     COACH VIEW
     ============================================================ */
  let coachSelected = null;
  let coachSection = 'clients'; // 'clients' | 'diets' (My diets — only for coaches who wrote one)
  let coachTab = 'answers'; // 'answers' | 'ai' | 'plan' | 'checkins' ('ai' = Suggested plan)
  let pendingDraft = {};    // memberId -> { content, targets } copied from the suggested plan, not saved yet

  let coachRender=0;
  async function renderCoach(request){
    const seq=++coachRender;
    if (!coachBody) return;
    const me = self();
    if (!me){ coachBody.innerHTML = ''; return; }
    coachBody.innerHTML = '<div class="empty-msg">Loading…</div>';

    await S.loadDiets();
    if(seq!==coachRender||self()?.id!==me.id)return;
    const wanted=request?.viewer===me.id?request.id:null;
    if(wanted){coachSection='clients';coachSelected=wanted}
    // Coaches who've written a diet also get "My diets" (the editor).
    const ownsDiets = !!(window.MP_DIETS && window.MP_DIETS.ownedBy(me).length);
    if (!ownsDiets) coachSection = 'clients';
    const sectionTabs = ownsDiets ? '<div class="sched-sub mp-coach-sections">' +
      '<button type="button" data-coach-sec="clients" class="' + (coachSection === 'clients' ? 'active' : '') + '">Clients\u2019 meal plans</button>' +
      '<button type="button" data-coach-sec="diets" class="' + (coachSection === 'diets' ? 'active' : '') + '">My diets</button></div>' : '';
    const wireSections = ()=> coachBody.querySelectorAll('[data-coach-sec]').forEach(b=> b.addEventListener('click', ()=>{
      coachSection = b.getAttribute('data-coach-sec'); renderCoach(); window.scrollTo({ top: 0, behavior: 'smooth' });
    }));
    if (coachSection === 'diets'){
      coachBody.innerHTML = sectionTabs + '<div id="mp-diet-editor"></div>';
      wireSections();
      window.MP_DIETS.renderEditor(document.getElementById('mp-diet-editor'), me, toast);
      return;
    }

    // RLS already limits these to the caller's own clients (or everyone,
    // for an admin) — no client-side filtering needed.
    const loaded=await S.loadCoachList();
    if(seq!==coachRender||self()?.id!==me.id)return;
    if (!loaded){ coachBody.innerHTML = sectionTabs + '<div class="empty-msg">Couldn\u2019t load meal plans.</div>'; wireSections(); return; }
    const rows = S.visibleIntakes();
    if(wanted&&!rows.some(r=>r.member_id===wanted)){
      coachBody.innerHTML='<p>No questionnaire is available for this client. Ask them to complete Me → Meal Plan.</p><button>All clients</button>';
      coachBody.querySelector('button').onclick=()=>renderCoach();return;
    }
    const plans = { data: S.coachPlans() };
    const checkins = { data: S.coachCheckins() };
    if (!rows.length){
      coachBody.innerHTML = sectionTabs + '<div class="empty-msg">No questionnaires yet. When one of your clients fills in theirs (Me → Meal Plan), it shows up here and you get a notification.</div>';
      wireSections();
      return;
    }
    const planAt = {}; (plans.data || []).forEach(p=> planAt[p.member_id] = p.updated_at);
    const lastCheckin = {}; (checkins.data || []).forEach(c=>{ if (!lastCheckin[c.member_id]) lastCheckin[c.member_id] = c.created_at; });
    if (!coachSelected || !rows.some(r=> r.member_id === coachSelected)) coachSelected = rows[0].member_id;

    const status = r=>{
      if (!planAt[r.member_id]) return '<span class="mp-pill todo">Needs plan</span>';
      if (lastCheckin[r.member_id] && lastCheckin[r.member_id] > planAt[r.member_id]) return '<span class="mp-pill todo">New check-in</span>';
      if (r.updated_at > planAt[r.member_id]) return '<span class="mp-pill todo">Answers updated</span>';
      return '<span class="mp-pill ok">Plan sent</span>';
    };

    let html = '<div class="mp-coach-layout"><div class="mp-client-list">' + rows.map(r=>
      '<button type="button" class="mp-client' + (r.member_id === coachSelected ? ' active' : '') + '" data-member="' + r.member_id + '">' +
      '<span>' + esc(nameOf(r.member_id)) + (referralFlags(r.answers).some(f=> f.strong) ? ' <span class="mp-flag-dot" title="Consider a dietitian referral">⚑</span>' : '') + '</span>' + status(r) + '</button>'
    ).join('') + '</div><div class="mp-client-detail" id="mp-coach-detail"><div class="empty-msg">Loading…</div></div></div>';
    coachBody.innerHTML = sectionTabs + html;
    wireSections();
    coachBody.querySelectorAll('.mp-client').forEach(b=> b.addEventListener('click', ()=>{
      coachSelected = b.getAttribute('data-member'); renderCoach();
    }));
    renderCoachDetail();
  }

  async function renderCoachDetail(){
    const el = document.getElementById('mp-coach-detail');
    if (!el || !coachSelected) return;
    const memberId = coachSelected;
    const d = await loadFor(memberId);
    if (memberId !== coachSelected) return; // selection changed while loading
    if (!d.intake){ el.innerHTML = '<div class="empty-msg">No questionnaire for this member.</div>'; return; }

    const flags = referralFlags(d.intake.answers);
    let html = '<div class="mp-detail-head"><h3>' + esc(nameOf(memberId)) + '</h3>' +
      '<span class="field-hint">Questionnaire sent ' + fmtDate(d.intake.submitted_at) +
      (d.intake.updated_at !== d.intake.submitted_at ? ', updated ' + fmtDate(d.intake.updated_at) : '') + '</span></div>';
    const shopping = S.getShopping(memberId);
    if (shopping && (shopping.items || []).length){
      const st = shoppingTotals(shopping), b = Number(shopping.budget_kes) || 0;
      html += '<div class="field-hint shop-coach-line">Shopping since ' + fmtDate(shopping.week_start) + ': ' + kes(st.spent) + ' spent' +
        (b ? ' of a ' + kes(b) + ' weekly budget' + (st.spent > b ? ' — <b class="shop-over">over by ' + kes(st.spent - b) + '</b>' : '') : '') +
        ' · ' + st.ticked + ' of ' + st.count + ' items bought</div>';
    }
    const trial = S.getTrial(memberId);
    if (trial) html += '<div class="admin-notice diet-active">Trying <b>' + esc(trial.diet_name) + '</b>' + (trial.variant_label ? ' (' + esc(trial.variant_label) + ')' : '') +
      ' since ' + fmtDate(trial.started_at) + ' — alongside your plan. Their check-ins show which diet they were on.</div>';
    if (flags.length){
      const strong = flags.some(f=> f.strong);
      html += '<div class="admin-notice mp-refer"><b>' + (strong ? 'Consider referring to a registered dietitian:' : 'Worth checking:') + '</b><ul>' +
        flags.map(f=> '<li>' + esc(f.text) + '</li>').join('') +
        '</ul>' + (strong ? 'You can still help with general healthy-eating structure.' : '') + '</div>';
    }
    html += '<div class="sched-sub mp-coach-tabs">' +
      ['answers','ai','plan','checkins'].map(t=> '<button type="button" data-mp-tab="' + t + '" class="' + (t === coachTab ? 'active' : '') + '">' +
        (t === 'answers' ? 'Questionnaire' : t === 'ai' ? 'Suggested Plan' : t === 'plan' ? (d.plan ? 'Edit Plan' : 'Write Plan') : 'Check-ins (' + d.checkins.length + ')') + '</button>').join('') + '</div>';

    if (coachTab === 'answers'){
      html += answersHtml(d.intake.answers);
    } else if (coachTab === 'ai'){
      html += suggestedPageHtml(d, true);
    } else if (coachTab === 'checkins'){
      html += foodLogHtml(S.getFoodLog(memberId), planTargets(d)) +
        '<div class="mp-sub-head">Check-ins</div>' + checkinListHtml(d.checkins);
    } else {
      const draft = pendingDraft[memberId];
      const c = draft ? draft.content : ((d.plan && d.plan.content) || {});
      const t = (draft ? draft.targets : c.targets) || {};
      if (draft) html += '<div class="admin-notice mp-ai-note">Pre-filled from the suggested plan — <b>not saved yet</b>. Edit anything, then send it. <button type="button" class="btn2" id="mp-discard-draft">Discard draft</button></div>';
      // Two starting points the coach can copy in: the formula applied to
      // the questionnaire, and the member's own Food Log calculator.
      const sug = suggestTargets(d.intake.answers);
      const own = d.goals && { calories: d.goals.target_calories, protein_g: d.goals.target_protein_g, carbs_g: d.goals.target_carbs_g, fat_g: d.goals.target_fat_g };
      const refs = [];
      if (sug) refs.push('<div>From their answers: ' + targetsLine(sug) + (sug.note ? ' (' + esc(sug.note) + ')' : '') + ' <button type="button" class="btn2 mp-fill" data-mp-fill="sug">Use these</button></div>');
      if (own) refs.push('<div>Their own Food Log calculator: ' + targetsLine(own) + ' <button type="button" class="btn2 mp-fill" data-mp-fill="own">Use these</button></div>');
      html += '<form class="mp-form" id="mp-plan-form">' +
        '<div class="mp-sub-head" style="margin-top:0;">Daily targets</div>' +
        '<div class="field-hint mp-q-hint">The member sees these in their plan, and Food Log tracks each day against them. Leave calories blank to use the member\u2019s own calculator numbers.</div>' +
        '<div class="mp-target-inputs">' + TARGET_FIELDS.map(f=> '<div class="mp-q"><label class="mp-q-label" for="mp-t-' + f.id + '">' + f.label + '</label>' +
          '<input type="number" class="mp-input mp-num" id="mp-t-' + f.id + '" name="t-' + f.id + '" min="0" max="' + f.max + '" step="1" value="' + esc(t[f.id] != null ? t[f.id] : '') + '"></div>').join('') + '</div>' +
        (refs.length ? '<div class="field-hint mp-target-refs">' + refs.join('') + '</div>' : '') +
        '<div class="mp-sub-head">The plan</div>' +
        '<div class="mp-editor-grid">' + PLAN_FIELDS.map(f=> '<div class="mp-q' + (f.id === 'pattern' ? ' mp-wide' : '') + '"><label class="mp-q-label" for="mp-p-' + f.id + '">' + esc(f.label) + '</label>' +
          '<div class="field-hint mp-q-hint">' + esc(f.hint) + '</div>' +
          '<textarea class="mp-input" id="mp-p-' + f.id + '" name="' + f.id + '" rows="' + f.rows + '">' + esc(c[f.id]) + '</textarea></div>').join('') + '</div>' +
        '<div class="mp-actions"><button type="submit" class="btn2 primary">' + (d.plan ? 'Save & notify member' : 'Send plan to member') + '</button>' +
        '<button type="button" class="btn2" id="mp-plan-pdf">Download PDF</button>' +
        (d.plan ? '<span class="field-hint">Last saved ' + fmtDate(d.plan.updated_at) + '</span>' : '') + '</div></form>';
    }
    el.innerHTML = html;

    el.querySelectorAll('[data-mp-tab]').forEach(b=> b.addEventListener('click', ()=>{
      coachTab = b.getAttribute('data-mp-tab'); renderCoachDetail();
    }));
    wireSuggested(el, memberId, d, p=>{
      pendingDraft[memberId] = { content: suggestedContent(p), targets: p.targets };
      coachTab = 'plan';
      renderCoachDetail();
      toast('Suggested plan loaded into your editor — review it, then send.');
    });
    const discard = el.querySelector('#mp-discard-draft');
    if (discard) discard.addEventListener('click', ()=>{ delete pendingDraft[memberId]; renderCoachDetail(); });
    const form = document.getElementById('mp-plan-form');
    if (form) form.querySelectorAll('[data-mp-fill]').forEach(b=> b.addEventListener('click', ()=>{
      const src = b.getAttribute('data-mp-fill') === 'sug' ? suggestTargets(d.intake.answers)
        : { calories: d.goals.target_calories, protein_g: d.goals.target_protein_g, carbs_g: d.goals.target_carbs_g, fat_g: d.goals.target_fat_g };
      TARGET_FIELDS.forEach(f=>{ form.querySelector('[name="t-' + f.id + '"]').value = src[f.id]; });
    }));
    // Prints the boxes as they are; "draft" when they differ from what was sent.
    const planPdf = el.querySelector('#mp-plan-pdf');
    if (planPdf) planPdf.addEventListener('click', ()=>{
      const content = {}, targets = {};
      PLAN_FIELDS.forEach(f=>{ content[f.id] = form.querySelector('[name="' + f.id + '"]').value.trim(); });
      TARGET_FIELDS.forEach(f=>{ const v = form.querySelector('[name="t-' + f.id + '"]').value; targets[f.id] = v === '' ? null : Math.round(Number(v)); });
      const sent = (d.plan && d.plan.content) || {}, sentT = sent.targets || {};
      const saved = !!d.plan && !pendingDraft[memberId] && PLAN_FIELDS.every(f=> (sent[f.id] || '').trim() === content[f.id]) && TARGET_FIELDS.every(f=> (sentT[f.id] == null ? null : sentT[f.id]) === targets[f.id]);
      const t = targets.calories ? targets : planTargets({ goals: d.goals });
      printPlan({ who: nameOf(memberId), kind: 'Coach\u2019s plan by ' + nameOf(S.me().id) + (saved ? '' : ' (draft, not sent yet)'),
        date: fmtDate(saved ? d.plan.updated_at : new Date().toISOString()), targets: t, content });
    });
    if (form) form.addEventListener('submit', async (e)=>{
      e.preventDefault();
      const content = {};
      PLAN_FIELDS.forEach(f=>{ content[f.id] = form.querySelector('[name="' + f.id + '"]').value.trim(); });
      const targets = {};
      for (const f of TARGET_FIELDS){
        const v = form.querySelector('[name="t-' + f.id + '"]').value;
        const n = v === '' ? null : Math.round(Number(v));
        if (n != null && !(n >= 0 && n <= f.max)){ toast(f.label + ' doesn\u2019t look right.'); return; }
        targets[f.id] = n;
      }
      if (targets.calories) content.targets = targets;
      else if (TARGET_FIELDS.some(f=> targets[f.id] != null)){ toast('Add the calories too, or clear the targets.'); return; }
      const btn = form.querySelector('button[type=submit]');
      btn.disabled = true;
      try { await S.savePlan(memberId, content); }
      catch (err){ btn.disabled = false; toast(err.message); return; }
      delete pendingDraft[memberId];
      btn.disabled = false;
      toast('Plan saved — ' + nameOf(memberId) + ' has been notified.');
      renderCoach();
    });
  }

  window.bnbMealPlanOnTabShown = renderMember;
  window.bnbMealPlanCoachOnShown = renderCoach;
  if (memberBody) renderMember();
})();
