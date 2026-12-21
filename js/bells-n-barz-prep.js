/* =========================================================================
   BELLE'S N' BARZ — MOVEMENT PREP CHECKLIST + SESSION SHEET
   The manual's prep before Perform, logged as it's done:
     ① Pulse · ② Mobilize · ◆ Core (Mon/Thu/Sat) · ③ Activate · ④ Potentiate
   then ⑤ Perform (the Live Session as before) and the ★ Signature Hold.
   - Phones: each stage is a tab on a tap strip (no swiping: Workout already
     swipes), with "Next →" at the bottom. Opens on the first stage not yet
     marked, or Perform once prep is done or sets are ticked.
   - Wide screens: the stages sit side by side above Perform.
   - Tick what you did; a stage left with nothing ticked counts as skipped.
     "All" ticks the day's list, "Same as last <day>" copies last time,
     "+ Add another drill" logs anything not on the list.
   - Pulse: ticking opens work, rest and rounds, filled from the manual.
   - Core: ticking opens reps and time (both optional), shown on the session sheet.
   - Finish workout opens a session sheet in the manual's order, to print,
     save as PDF or share. History rows open the same sheet.
   Data: js/bells-n-barz-prep-data.js (generated from the manual by
   tools/extract-prep.py). Saved in the Live Session store as day:prep
   ({date, stages:{k:{items, seen}}, hold}) and day:prepLast; each saved
   session keeps it in mls_history.prep (sql/144).
   ========================================================================= */
(function(){
  const D = window.BNB_PREP_DATA || { days: {}, index: [] };
  const ramp=window.BNB_RAMP, SHORT=ramp.names;
  const label=(k,order)=> (order.indexOf(k)+1)+'. '+SHORT[k];
  const DAYNAME = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
  const esc = s => String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  let api = null;
  const signatures={};
  const tabs = {};          // day -> current tab
  const holdTimers = {};    // day -> start time while the hold is running
  const holdPaused = {};    // day -> ms held so far while paused (members' pause button)

  const built=day=>window.BNB_TC?.getMlsMode(day)==='freeform'&&window.BNB_TC.getMlsFreeformExercises(day).some(e=>e.builder);
  const plan = day => built(day)?ramp.builderPlan(day):D.days[day] || null;
  const stagesOf = day => built(day)?ramp.builderStages(window.BNB_TC.programData,day):ramp.forDay(window.BNB_TC?.programData,day);
  const planned = (day, k) => { const p = plan(day); return p && p[k] ? p[k].groups.flatMap(g => g.drills) : []; };
  const st = () => api.store();
  const parse = s => { try { return JSON.parse(s || 'null'); } catch(e){ return null; } };
  const hasAny = o => !!o && (Object.values(o.stages || {}).some(s => (s.items || []).length || s.seen) || (o.hold && o.hold.secs));

  /* ---------------- state ---------------- */
  function load(day){
    const o = parse(st()[day + ':prep']);
    return o && o.date === api.today() ? o : { date: api.today(), stages: {}, hold: {} };
  }
  function write(day, o){
    const old = parse(st()[day + ':prep']);
    // A new day's first tick: the earlier one becomes "last time".
    if (old && old.date !== o.date && hasAny(old)) st()[day + ':prepLast'] = JSON.stringify(old);
    st()[day + ':prep'] = JSON.stringify(o);
    // A Prep drill ticked (or a hold timed) starts the session's clock: "Started at" (training-core.js).
    const ticked = Object.values(o.stages || {}).some(s => (s.items || []).length) || (o.hold && o.hold.secs);
    if (ticked && window.bnbMlsAutoStart) window.bnbMlsAutoStart(day);
    api.save();
  }
  function last(day){
    const o = parse(st()[day + ':prep']);
    if (o && o.date !== api.today() && hasAny(o)) return o;
    const l = parse(st()[day + ':prepLast']);
    return hasAny(l) ? l : null;
  }
  const stage = (o, k) => o.stages[k] || (o.stages[k] = { items: [], seen: false });
  function status(day, o, k){
    const s = o.stages[k];
    if (s && s.items && s.items.length){
      const names = new Set(s.items.map(i => i.name));
      return planned(day, k).filter(d => !(k === 'pulse')).every(d => names.has(d.name)) && k !== 'pulse' ? 'all' : 'done';
    }
    return s && s.seen ? 'skipped' : 'open';
  }
  function defaultTab(day, o){
    if (api.performStarted(day)) return 'perform';
    return stagesOf(day).find(k => status(day, o, k) === 'open') || 'perform';
  }

  /* Pulse: "4 × 180 sec, 60 sec rest" -> rounds 4, work 3:00, rest 1:00. */
  function mmss(sec){ return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
  function pulseDefaults(presc){
    const out = {};
    const r = String(presc || '').match(/(\d+)\s*[×x]\s*(\d+)\s*(sec|s|min)/i);
    if (r){ out.rounds = r[1]; out.work = mmss(+r[2] * (/min/i.test(r[3]) ? 60 : 1)); }
    const rest = String(presc || '').match(/(\d+)\s*(sec|s|min)\w*\s*rest/i);
    if (rest) out.rest = mmss(+rest[1] * (/min/i.test(rest[2]) ? 60 : 1));
    return out;
  }

  /* ---------------- drawing ---------------- */
  function render(box, day){
    if (!box) return;
    const ks = stagesOf(day);
    if (!ks.length){ box.innerHTML = ''; api.showPerform(true); return; }
    const o = load(day);
    const signature=ks.join(',');
    if(signatures[day]!==signature){delete tabs[day];signatures[day]=signature}
    let cur = tabs[day];
    if (!cur || (cur !== 'perform' && !ks.includes(cur))) cur = tabs[day] = defaultTab(day, o);
    api.showPerform(cur === 'perform');
    const prev = last(day);
    const icon = s => s === 'all' || s === 'done' ? '✓' : s === 'skipped' ? '–' : '';
    let h = '<div class="pp" data-tab="' + cur + '">';
    if (prev && !ks.some(k => (o.stages[k] || {}).items && o.stages[k].items.length))
      h += '<button type="button" class="btn2 pp-same-all">↻ Same prep as last ' + esc(DAYNAME[day] || day) + '</button>';
    h += '<div class="pp-strip" role="tablist" aria-label="Session stages">' +
      ks.map(k => { const s = status(day, o, k); return '<button type="button" role="tab" class="pp-tab pp-' + s + (cur === k ? ' on' : '') + '" data-pp-tab="' + k + '" aria-selected="' + (cur === k) + '">' +
        '<span>' + String(ks.indexOf(k)+1) + (icon(s) ? ' ' + icon(s) : '') + '</span><small>' + SHORT[k] + '</small></button>'; }).join('') +
      '<button type="button" role="tab" class="pp-tab pp-perform' + (cur === 'perform' ? ' on' : '') + '" data-pp-tab="perform" aria-selected="' + (cur === 'perform') + '"><span>'+(ks.length+1)+'</span><small>Perform</small></button></div>';
    h += '<div class="pp-stages">' + ks.map((k, i) => panel(day, o, k, ks[i + 1], prev, cur === k)).join('') + '</div>';
    h += '<datalist id="pp-index">' + (D.index || []).map(n => '<option value="' + esc(n) + '">').join('') + '</datalist></div>';
    box.innerHTML = h;
    wire(box, day);
  }

  function panel(day, o, k, next, prev, on){
    const p = plan(day)[k], s = o.stages[k] || { items: [] };
    const ticked = new Map((s.items || []).map(i => [i.name, i]));
    const inPlan = new Set();
    const row = (d, isAlt) => {
      const name = isAlt ? d.alt : d.name;
      inPlan.add(name);
      const it = ticked.get(name);
      let x = '<label class="pp-item' + (it ? ' on' : '') + '"><input type="checkbox" data-pp-name="' + esc(name) + '"' + (it ? ' checked' : '') + '>' +
        '<span>' + esc(name) + (isAlt ? ' <i>(alt)</i>' : '') + (d.presc && !isAlt ? ' <i>' + esc(d.presc) + '</i>' : '') + '</span></label>';
      if (it && k === 'pulse') x += pulseFields(it);
      if (it && k === 'core') x += coreFields(it);
      return x;
    };
    let h = '<section class="pp-panel' + (on ? ' on' : '') + '" data-pp-stage="' + k + '" role="tabpanel">' +
      '<div class="pp-head"><b>' + label(k,stagesOf(day)) + '</b>' + (p.presc ? '<span class="pp-presc">' + esc(p.presc) + '</span>' : '') + '<span class="pp-acts">' +
      (prev && prev.stages && prev.stages[k] && (prev.stages[k].items || []).length ? '<button type="button" class="wm-link" data-pp-same="' + k + '">↻ Same as last ' + esc((DAYNAME[day] || '').slice(0, 3)) + '</button>' : '') +
      (k !== 'pulse' ? '<button type="button" class="wm-link" data-pp-all="' + k + '">All</button>' : '') + '</span></div>';
    p.groups.forEach(g => {
      h += '<div class="pp-group">' + (g.region ? '<div class="pp-region">' + esc(g.region) + '</div>' : '') + '<div class="pp-items">' +
        g.drills.map(d => row(d) + (d.alt ? row(d, true) : '')).join('') + '</div></div>';
    });
    const extras = (s.items || []).filter(i => !inPlan.has(i.name));
    if (extras.length) h += '<div class="pp-group"><div class="pp-region">Added</div><div class="pp-items">' + extras.map(i =>
      '<label class="pp-item on"><input type="checkbox" checked data-pp-name="' + esc(i.name) + '"><span>' + esc(i.name) + '</span></label>' + (k === 'pulse' ? pulseFields(i) : k === 'core' ? coreFields(i) : '')).join('') + '</div></div>';
    h += '<div class="pp-add"><input type="text" list="pp-index" maxlength="60" placeholder="+ Add another drill" aria-label="Add another drill to ' + SHORT[k] + '"><button type="button" class="btn2">Add</button></div>';
    h += '<button type="button" class="btn2 primary pp-next" data-pp-next="' + (next || 'perform') + '">Next: ' + (next ? SHORT[next] : 'Perform') + ' →</button></section>';
    return h;
  }
  function pulseFields(it){
    const f = (key, label, ph) => '<label class="pp-f">' + label + '<input type="text" inputmode="numeric" data-pp-field="' + key + '" data-pp-of="' + esc(it.name) + '" value="' + esc(it[key] || '') + '" placeholder="' + ph + '"></label>';
    return '<div class="pp-fields">' + f('work', 'Work', '3:00') + f('rest', 'Rest', '1:00') + f('rounds', 'Rounds', '4') + '</div>';
  }

  /* Core: how many reps, or how long the hold, both optional ("45" or "0:45"). */
  function coreFields(it){
    const f = (key, label, ph, mode) => '<label class="pp-f">' + label + '<input type="text" inputmode="' + mode + '" data-pp-field="' + key + '" data-pp-of="' + esc(it.name) + '" value="' + esc(it[key] || '') + '" placeholder="' + ph + '"></label>';
    return '<div class="pp-fields">' + f('reps', 'Reps', '3×12', 'text') + f('time', 'Time', '0:45', 'numeric') + '</div>';
  }
  /* "45" -> "0:45", "90" -> "1:30"; "1:05" stays. */
  function timeText(t){
    t = String(t || '').trim();
    if (/^\d+$/.test(t)){ const n = +t; return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0'); }
    return t;
  }
  function coreBits(i){ return [i.reps ? (/^\d+$/.test(i.reps) ? i.reps + ' reps' : i.reps) : '', i.time ? timeText(i.time) : ''].filter(Boolean).join(', '); }

  function wire(box, day){
    const redraw = () => render(box, day);
    const edit = fn => { const o = load(day); fn(o); write(day, o); redraw(); };
    box.querySelectorAll('[data-pp-tab]').forEach(b => b.onclick = () => go(box, day, b.dataset.ppTab));
    box.querySelectorAll('[data-pp-next]').forEach(b => b.onclick = () => { go(box, day, b.dataset.ppNext); box.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    box.querySelectorAll('.pp-panel').forEach(panelEl => {
      const k = panelEl.dataset.ppStage;
      panelEl.querySelectorAll('input[type=checkbox][data-pp-name]').forEach(cb => cb.onchange = () => edit(o => {
        const s = stage(o, k), name = cb.dataset.ppName;
        s.items = (s.items || []).filter(i => i.name !== name);
        if (cb.checked){
          const it = { name };
          if (k === 'pulse'){
            const first = (plan(day).pulse.groups[0] || { drills: [] }).drills.some(d => d.name === name);
            Object.assign(it, first ? pulseDefaults(plan(day).pulse.presc) : {});
          }
          s.items.push(it);
        }
      }));
      panelEl.querySelectorAll('[data-pp-field]').forEach(inp => inp.oninput = () => {
        const o = load(day), s = stage(o, k), it = (s.items || []).find(i => i.name === inp.dataset.ppOf);
        if (!it) return;
        if (inp.value.trim()) it[inp.dataset.ppField] = inp.value.trim(); else delete it[inp.dataset.ppField];
        write(day, o); // no redraw: keep typing
      });
      const all = panelEl.querySelector('[data-pp-all]');
      if (all) all.onclick = () => edit(o => {
        const s = stage(o, k), have = new Set((s.items || []).map(i => i.name));
        planned(day, k).forEach(d => { if (!have.has(d.name)) s.items.push({ name: d.name }); });
      });
      const same = panelEl.querySelector('[data-pp-same]');
      if (same) same.onclick = () => edit(o => { const l = last(day); o.stages[k] = JSON.parse(JSON.stringify(l.stages[k])); });
      const add = panelEl.querySelector('.pp-add'), inp = add.querySelector('input');
      const doAdd = () => {
        const name = inp.value.trim().slice(0, 60);
        if (!name) return;
        edit(o => { const s = stage(o, k); if (!s.items.some(i => i.name.toLowerCase() === name.toLowerCase())) s.items.push({ name, extra: true }); });
      };
      add.querySelector('button').onclick = doAdd;
      inp.onkeydown = e => { if (e.key === 'Enter') doAdd(); };
    });
    const sameAll = box.querySelector('.pp-same-all');
    if (sameAll) sameAll.onclick = () => {
      const l = last(day);
      edit(o => { o.stages = JSON.parse(JSON.stringify(l.stages || {})); });
      tabs[day] = 'perform'; redraw();
      if (window.BNB_UI) window.BNB_UI.toast('Prep filled in from last ' + (DAYNAME[day] || day) + '. Change anything that was different.');
    };
  }
  // Leaving a stage marks it as seen, so one left empty counts as skipped.
  function go(box, day, to){
    const from = tabs[day];
    if (from && from !== 'perform' && from !== to){
      const o = load(day), s = stage(o, from);
      if (!s.seen){ s.seen = true; write(day, o); }
    }
    tabs[day] = to;
    render(box, day);
  }

  /* ★ Signature Hold: a timer that counts up; stop to log it, or type the seconds.
     Members (window.bnbHasMembership) also get back 10 s, pause / play and
     forward 10 s while it's going, like a music player. */
  function holdRow(wrap, day){
    const p = plan(day);
    if (!p || !p.hold || !wrap) return;
    const o = load(day), secs = (o.hold || {}).secs;
    const member = !!(window.bnbHasMembership && window.bnbHasMembership());
    const row = document.createElement('div');
    row.className = 'pp-hold';
    const going = () => !!holdTimers[day] || holdPaused[day] != null;
    row.innerHTML = '<span class="pp-hold-name">★ Signature Hold: <b>' + esc(p.hold) + '</b></span>' +
      '<input type="text" inputmode="numeric" class="pp-hold-secs" value="' + esc(secs ? mmss(secs) : '') + '" placeholder="0:00" aria-label="How long you held it">' +
      (member ? '<span class="pp-hold-player"' + (going() ? '' : ' hidden') + '>' +
        '<button type="button" class="btn2 pp-hold-k" data-hold="-10" aria-label="Back 10 seconds">↺10</button>' +
        '<button type="button" class="btn2 pp-hold-k" data-hold="pause" aria-label="Pause">❚❚</button>' +
        '<button type="button" class="btn2 pp-hold-k" data-hold="10" aria-label="Forward 10 seconds">10↻</button></span>' : '') +
      '<button type="button" class="btn2 primary pp-hold-go">' + (going() ? 'Stop' : '▶ Start') + '</button>';
    const inp = row.querySelector('input'), btn = row.querySelector('.pp-hold-go');
    const player = row.querySelector('.pp-hold-player'), pauseBtn = row.querySelector('[data-hold="pause"]');
    const save = s => { const x = load(day); x.hold = s ? { name: p.hold, secs: s } : {}; write(day, x); };
    inp.onchange = () => { const m = inp.value.match(/^(\d+)(?::(\d{1,2}))?$/); save(m ? (m[2] != null ? +m[1] * 60 + +m[2] : +m[1]) : 0); };
    const held = () => holdPaused[day] != null ? holdPaused[day] : holdTimers[day] ? Date.now() - holdTimers[day] : 0;
    const show = () => {
      inp.value = mmss(Math.floor(held() / 1000));
      if (pauseBtn){ const pz = holdPaused[day] != null; pauseBtn.textContent = pz ? '▶' : '❚❚'; pauseBtn.setAttribute('aria-label', pz ? 'Play' : 'Pause'); }
    };
    let tick = null;
    const run = () => { clearInterval(tick); tick = setInterval(() => { if (!going()) return clearInterval(tick); show(); }, 250); };
    const S = window.BNB_SOUNDS;   // the gym timer's sound style and voice
    if (going()){ run(); show(); }
    if (player) player.addEventListener('click', e => {
      const k = e.target.closest('[data-hold]');
      if (!k || !going()) return;
      const v = k.dataset.hold;
      if (v === 'pause'){
        if (holdPaused[day] != null){ holdTimers[day] = Date.now() - holdPaused[day]; delete holdPaused[day]; }
        else { holdPaused[day] = held(); delete holdTimers[day]; }
      } else {
        const ms = parseInt(v, 10) * 1000;
        if (holdPaused[day] != null) holdPaused[day] = Math.max(0, holdPaused[day] + ms);
        else holdTimers[day] = Math.min(Date.now(), holdTimers[day] - ms);
      }
      show();
    });
    btn.onclick = () => {
      if (going()){
        const s = Math.floor(held() / 1000);
        delete holdTimers[day]; delete holdPaused[day]; clearInterval(tick);
        btn.textContent = '▶ Start'; inp.value = mmss(s); save(s);
        if (player) player.hidden = true;
        if (navigator.vibrate) navigator.vibrate(120);
        if (window.BNB_UI) window.BNB_UI.toast('Held ' + mmss(s) + '. Logged.');
        if (S) S.end('holddone', { seconds: s });
      } else { if (S){ S.unlock(); S.start(); } holdTimers[day] = Date.now(); btn.textContent = 'Stop'; if (player) player.hidden = false; run(); show(); }
    };
    wrap.appendChild(row);
  }

  /* What goes in history (mls_history.prep), or null when nothing was done. */
  function snapshot(day){
    const o = load(day), out = {}, skipped = [];
    stagesOf(day).forEach(k => {
      const s = o.stages[k];
      if (s && s.items && s.items.length){
        out[k] = { items: s.items.map(i => Object.assign({}, i)) };
        if (status(day, o, k) === 'all') out[k].all = true;
      } else if (s && s.seen) skipped.push(k);
    });
    if (skipped.length) out.skipped = skipped;
    if (o.hold && o.hold.secs) out.hold = { name: o.hold.name || (plan(day) || {}).hold, secs: o.hold.secs };
    // order only beside real stages: the app counts any key but 'skipped' as a done warm-up (Sync.kt prepDone).
    return Object.keys(out).length ? (Object.keys(out).some(k => k !== 'skipped') ? {...out,order:stagesOf(day)} : out) : null;
  }

  /* ---------------- the session sheet ---------------- */
  function prepLine(k, s){
    const items = (s.items || []).map(i => {
      if (k === 'core' && coreBits(i)) return esc(i.name) + (i.extra ? ' <i>(added)</i>' : '') + ' — ' + esc(coreBits(i));
      if (k !== 'pulse') return esc(i.name) + (i.extra ? ' <i>(added)</i>' : '');
      const bits = [i.rounds && i.work ? i.rounds + ' × ' + i.work : i.work, i.rest ? i.rest + ' rest' : ''].filter(Boolean).join(', ');
      return esc(i.name) + (bits ? ' — ' + esc(bits) : '');
    });
    const detail = k === 'core' && (s.items || []).some(i => coreBits(i));
    return s.all && k !== 'pulse' && !detail ? 'As written' + (items.some(x => /added/.test(x)) ? ' + ' + items.filter(x => /added/.test(x)).join(', ') : '') : items.join(' · ');
  }
  function setsLine(ex){
    const u = window.BNB_MORE ? window.BNB_MORE.unit() : 'kg';
    const show = w => window.BNB_MORE ? window.BNB_MORE.toInput(w) : w;
    return (ex.sets || []).filter(s => s.done || String(s.wt || '').trim() || String(s.reps || '').trim()).map(s => {
      const tags = [s.type === 'd' ? 'drop' : s.type === 'f' ? 'to failure' : '', s.rir != null && s.rir !== '' ? 'RIR ' + s.rir : ''].filter(Boolean).join(', ');
      const nums = [show(s.wt), s.reps].filter(x => String(x || '').trim()).join('×');
      return (s.type === 'w' ? '<span class="pp-w">W</span> ' : '') + (nums ? esc(nums) : '✓ done') + (tags ? ' <i>(' + esc(tags) + ')</i>' : '') + (s.done ? '' : ' <i>(not ticked)</i>');
    }).join(' · ') + (u === 'lb' ? '' : '');
  }
  // data: { title, dateLabel, prep, exercises, notes, bw, stats: [[value, label]], records: Set of names }
  function sheetHtml(data){
    const prep = data.prep || {};
    let h = '<div class="pp-sheet"><div class="pp-sheet-head"><div><b>' + esc(data.title) + '</b><span>' + esc(data.dateLabel) + '</span></div>' +
      (data.stats && data.stats.length ? '<div class="pp-sheet-stats">' + data.stats.map(([v, l]) => '<span><b>' + esc(v) + '</b> ' + esc(l) + '</span>').join('') + '</div>' : '') + '</div>';
    h += '<table class="pp-sheet-t">';
    ramp.history(prep).forEach(k => { if (prep[k]) h += '<tr><th>' + label(k,ramp.history(prep)) + '</th><td>' + prepLine(k, prep[k]) + '</td></tr>'; });
    const ex = (data.exercises || []).filter(e => (e.sets || []).some(s => s.done || String(s.wt || '').trim() || String(s.reps || '').trim()));
    if (ex.length) h += '<tr><th>⑤ Perform</th><td>' + ex.map(e => '<div class="pp-sheet-ex"><b>' + esc(e.name) + (data.records && data.records.has(e.name) ? ' <span class="pp-pr">★ PR</span>' : '') + '</b> ' + setsLine(e) + '</div>').join('') +
      '<div class="pp-faint">Weights in ' + (window.BNB_MORE ? window.BNB_MORE.unit() : 'kg') + '. W = warm-up.</div></td></tr>';
    if (prep.hold && prep.hold.secs) h += '<tr><th>★ Hold</th><td>' + esc(prep.hold.name || '') + ' — ' + mmss(prep.hold.secs) + '</td></tr>';
    if (data.bw) h += '<tr><th>Bodyweight</th><td>' + esc(data.bw) + '</td></tr>';
    if (data.notes) h += '<tr><th>Notes</th><td>' + esc(data.notes) + '</td></tr>';
    h += '</table>';
    if (prep.skipped && prep.skipped.length) h += '<div class="pp-faint">Skipped: ' + prep.skipped.map(k => SHORT[k]).join(', ') + '</div>';
    return h + '</div>';
  }
  /* The sheet as a chat message. *bold* is WhatsApp's (and Telegram's) bold; other apps show the stars. */
  const plain = h => String(h).replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
  function sheetText(data){
    const prep = data.prep || {}, strip = h => String(h).replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
    const out = ['*' + String(data.title).toUpperCase() + '*', data.dateLabel];
    if (data.stats && data.stats.length) out.push(data.stats.map(([v, l]) => v + ' ' + l).join(' · '));
    out.push('');
    ramp.history(prep).forEach(k => { if (prep[k]) out.push('*' + label(k,ramp.history(prep)) + '*  ' + strip(prepLine(k, prep[k]))); });
    const ex = (data.exercises || []).filter(e => (e.sets || []).some(s => s.done || String(s.wt || '').trim() || String(s.reps || '').trim()));
    if (ex.length){
      out.push('*⑤ Perform*');
      ex.forEach(e => out.push('• ' + e.name + (data.records && data.records.has(e.name) ? ' ★ PR' : '') + ': ' + strip(setsLine(e))));
    }
    if (prep.hold && prep.hold.secs) out.push('*★ Hold*  ' + (prep.hold.name || '') + ' — ' + mmss(prep.hold.secs));
    if (data.notes) out.push('_' + data.notes + '_');
    if (prep.skipped && prep.skipped.length) out.push('Skipped: ' + prep.skipped.map(k => SHORT[k]).join(', '));
    out.push('', '— Belle\'s n\' Barz');
    return out.join('\n');
  }

  function openSheet(data, opts){
    opts = opts || {};
    const UI = window.BNB_UI;
    const m = UI.modal(opts.heading || data.title, (opts.lead ? '<p class="wp-muted">' + esc(opts.lead) + '</p>' : '') + sheetHtml(data) +
      '<p class="wp-actions pp-share-row"><button type="button" class="btn2 pp-wa" data-pp-wa>WhatsApp</button>' +
      '<button type="button" class="btn2" data-pp-text>Share…</button>' +
      (opts.onShare ? '<button type="button" class="btn2" data-pp-share>Picture</button>' : '') +
      '<button type="button" class="btn2" data-pp-print>Print / Save PDF</button></p>', { wide: true });
    const body = m.body || document;
    if(opts.compact){
      const table=body.querySelector('.pp-sheet-t');
      const toggle=document.createElement('button');
      toggle.type='button';
      toggle.className='btn2 finish-expand';
      const show=expanded=>{
        table.classList.toggle('finish-folded',!expanded);
        toggle.setAttribute('aria-expanded',String(expanded));
        toggle.textContent=expanded?'Hide session details':'Review session details';
      };
      toggle.onclick=()=>show(table.classList.contains('finish-folded'));
      table.before(toggle);
      if(data.notes){
        const notice=document.createElement('small');
        notice.className='finish-share-note';
        notice.textContent='Shared text and PDFs include your notes and any ratings, even when details are hidden.';
        table.after(notice);
      }
      show(false);
    }
    const pr = body.querySelector('[data-pp-print]');
    if (pr) pr.onclick = () => {
      document.body.classList.add('pp-printing');
      const done = () => { document.body.classList.remove('pp-printing'); window.removeEventListener('afterprint', done); };
      window.addEventListener('afterprint', done);
      window.print();
      setTimeout(done, 1500);
    };
    const sh = body.querySelector('[data-pp-share]');
    if (sh) sh.onclick = opts.onShare;
    const text = sheetText(data);
    // WhatsApp: the app on a phone, WhatsApp Web on a computer, with the sheet as the message.
    body.querySelector('[data-pp-wa]').onclick = () => window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
    // Any other app: the phone's share sheet, or copy where there isn't one.
    body.querySelector('[data-pp-text]').onclick = async () => {
      if (navigator.share){ try { await navigator.share({ title: data.title, text }); return; } catch(e){ if (e && e.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(text); UI.toast('Copied. Paste it into any app.'); }
      catch(e){ UI.toast('Couldn\'t copy on this browser.'); }
    };
  }

  window.BNB_PREP = {
    init(a){ api = a; },
    has: day => stagesOf(day).length > 0,
    render, holdRow, snapshot, sheetHtml, sheetText, openSheet,
    // Plain text for the booklet (js/bells-n-barz-booklet.js): [label, text] per prep stage, and one exercise's sets.
    lines: prep => ramp.history(prep).filter(k => prep && prep[k]).map(k => [label(k,ramp.history(prep)), plain(prepLine(k, prep[k]))]),
    setsText: e => plain(setsLine(e)),
    reset(day){ delete tabs[day]; }
  };
})();
