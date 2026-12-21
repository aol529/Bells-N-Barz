/* =========================================================================
   BELLE'S N' BARZ — GYM TIMER (timer.html), full screen on the gym TV.
   Intervals with the same plans and phase rules as the Android app's
   timer (GymTimer.kt: prepare, work/rest rounds, sets with a longer rest
   between them, cool down), a stopwatch with laps, and a big clock.
   Sounds are made here (Web Audio), with an optional voice. A TV remote's
   arrows and OK work like a keyboard. Choices are kept on this device.
   ========================================================================= */
(function(){
  const $ = id => document.getElementById(id);
  const KEY = 'bnb-gym-timer';
  const PRESETS = [
    { name: 'Tabata',     prepare: 10, work: 20,  rest: 10, cycles: 8,  sets: 1, setRest: 0,  cooldown: 0 },
    { name: 'Kettlebell swings', prepare: 10, work:20, rest:10, cycles:8, sets:5, setRest:60, cooldown:0 },
    { name: 'HIIT rower', prepare:10, work:180, rest:60, cycles:4, sets:1, setRest:0, cooldown:0 },
    { name: 'AMRAP', prepare:10, work:600, rest:0, cycles:1, sets:1, setRest:0, cooldown:0 },
    { name: 'EMOM',       prepare: 10, work: 60,  rest: 0,  cycles: 10, sets: 1, setRest: 0,  cooldown: 0 },
    { name: '30/30',      prepare: 10, work: 30,  rest: 30, cycles: 10, sets: 1, setRest: 0,  cooldown: 0 },
    { name: '40/20',      prepare: 10, work: 40,  rest: 20, cycles: 8,  sets: 1, setRest: 0,  cooldown: 0 },
    { name: 'Boxing 3×3', prepare: 15, work: 180, rest: 60, cycles: 3,  sets: 1, setRest: 0,  cooldown: 0 },
    { name: 'Circuit',    prepare: 10, work: 45,  rest: 15, cycles: 6,  sets: 3, setRest: 90, cooldown: 0 }
  ];
  const STEPS = [
    ['prepare', 'Prepare', 'time', 0], ['work', 'Work', 'time', 5], ['rest', 'Rest', 'time', 0],
    ['cycles', 'Rounds', 'count', 1], ['sets', 'Sets', 'count', 1], ['setRest', 'Rest between sets', 'time', 0],
    ['cooldown', 'Cool down', 'time', 0]
  ];
  const WORDS = { READY: 'Get ready', WORK: 'Work', REST: 'Rest', 'SET REST': 'Rest between sets', 'COOL DOWN': 'Cool down' };

  /* ---------------- SAVED CHOICES ---------------- */
  const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch(e){ return {}; } })();
  let mode = saved.mode || 'intervals';
  let plan = Object.assign({}, PRESETS[0], saved.plan || {});
  const opts = Object.assign({ sound: true, voice: false, countdown: true, halfway: false, ten: true }, saved.opts || {});
  // Newer choices: sound style, volume, warnings (the old "10 seconds left" becomes 10) and your own words.
  if (!opts.style) opts.style = 'beeps';
  if (!opts.vol) opts.vol = 'medium';
  if (!Array.isArray(opts.warns)) opts.warns = opts.ten ? [10] : [];
  if (!opts.lines || typeof opts.lines !== 'object') opts.lines = {};
  const LINES = [['READY', 'Get ready'], ['WORK', 'Work'], ['REST', 'Rest'], ['SET REST', 'Rest between sets'], ['COOL DOWN', 'Cool down'],
    ['halfway', 'Halfway'], ['warning', '{seconds} seconds'], ['done', 'Done. Great work.']];
  function line(key, vars){
    const def = (LINES.find(l => l[0] === key) || [])[1] || key;
    return (String(opts.lines[key] || '').trim() || def).replace(/\{(\w+)\}/g, (m, k) => vars && vars[k] != null ? String(vars[k]) : '');
  }
  function save(){ try { localStorage.setItem(KEY, JSON.stringify({ mode, plan, opts })); } catch(e){} }

  /* ---------------- TIME ---------------- */
  let running = false, base = 0, acc = 0, laps = [];
  const elapsed = () => acc + (running ? performance.now() - base : 0);
  function clock(ms, tenths){
    const t = Math.max(0, ms), m = Math.floor(t / 60000), s = Math.floor(t / 1000) % 60;
    const h = Math.floor(m / 60);
    const main = (h ? h + ':' + String(m % 60).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
    return tenths ? main + '.' + Math.floor(t / 100) % 10 : main;
  }

  /* ---------------- INTERVAL PHASES (as GymTimer.phases) ---------------- */
  function phases(p = plan){
    const list = [];
    if (p.prepare > 0) list.push({ name: 'READY', ms: p.prepare * 1000, cycle: 0, set: 1 });
    const sets = Math.max(1, p.sets), cycles = Math.max(1, p.cycles);
    for (let s = 1; s <= sets; s++){
      for (let c = 1; c <= cycles; c++){
        list.push({ name: 'WORK', ms: Math.max(1, p.work) * 1000, cycle: c, set: s });
        const lastInSet = c === cycles, lastOverall = lastInSet && s === sets;
        // No rest straight before the finish or before the longer rest between sets.
        if (p.rest > 0 && !lastOverall && !(lastInSet && p.setRest > 0)) list.push({ name: 'REST', ms: p.rest * 1000, cycle: c, set: s });
      }
      if (s < sets && p.setRest > 0) list.push({ name: 'SET REST', ms: p.setRest * 1000, cycle: cycles, set: s });
    }
    if (p.cooldown > 0) list.push({ name: 'COOL DOWN', ms: p.cooldown * 1000, cycle: cycles, set: sets });
    return list;
  }
  function pos(t, list){
    let start = 0;
    for (let i = 0; i < list.length; i++){
      const p = list[i];
      if (t < start + p.ms) return { index: i, phase: p, left: start + p.ms - t, into: t - start, done: false };
      start += p.ms;
    }
    return { index: list.length, phase: null, left: 0, into: 0, done: true };
  }
  const startOf = (i, list) => list.slice(0, i).reduce((a, p) => a + p.ms, 0);

  /* ---------------- SOUND ---------------- */
  let audio = null;
  function ctx(){
    if (!audio){ try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch(e){ return null; } }
    if (audio.state === 'suspended') audio.resume();
    return audio;
  }
  const VOL = { low: .45, medium: 1, loud: 1.6 };
  /* Sport styles, made in code (the same sounds as Fitball): a step is [wave, frequency, start s, length s].
     w referee whistle, b basketball buzzer, h game horn, q shot-clock beep, t swim start beep. */
  const SPORT = {
    football: { kickoff: [['w', 2900, 0, 1]], set: [['w', 2900, 0, .28]], warn: [['w', 2900, 0, .12], ['w', 2900, .2, .12]], count: [['w', 2900, 0, .08]],
      halfway: [['w', 2900, 0, .15]], fulltime: [['w', 2900, 0, .25], ['w', 2900, .4, .25], ['w', 2900, .8, 1]] },
    rugby: { kickoff: [['w', 2650, 0, 1]], set: [['w', 2650, 0, .3]], warn: [['w', 2650, 0, .12], ['w', 2650, .2, .12]], count: [['w', 2650, 0, .08]],
      halfway: [['w', 2650, 0, .15]], fulltime: [['w', 2650, 0, 1], ['w', 2650, 1.2, .25]] },
    basketball: { kickoff: [['b', 0, 0, .8]], set: [['b', 0, 0, .35]], warn: [['q', 880, 0, .1], ['q', 880, .18, .1]], count: [['q', 880, 0, .1]],
      halfway: [['b', 0, 0, .2]], fulltime: [['h', 0, 0, 1.8]] },
    swim: { kickoff: [['w', 3000, 0, 1.2], ['t', 1000, 1.6, .5]], set: [['t', 1000, 0, .45]], warn: [['w', 3000, 0, .12], ['w', 3000, .2, .12]], count: [['t', 1000, 0, .1]],
      halfway: [['w', 3000, 0, .15]], fulltime: [['t', 1000, 0, .4], ['t', 1000, .6, .4]] },
  };
  /* Plays a style's sound for a moment; false for the plain beeps. */
  function sport(kind){
    const list = opts.sound && SPORT[opts.style] && SPORT[opts.style][kind]; if (!list) return false;
    const a = ctx(); if (!a) return true;
    const now = a.currentTime, scale = VOL[opts.vol] || 1;
    for (const [w, f, at, len] of list){
      const g = a.createGain(); g.connect(a.destination);
      const peak = Math.min(.9, ({ w: .2, b: .09, h: .09, q: .12, t: .12 }[w] || .15) * scale), t0 = now + at, t1 = t0 + len;
      g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(peak, t0 + .012);
      g.gain.setValueAtTime(peak, Math.max(t0 + .012, t1 - .03)); g.gain.linearRampToValueAtTime(0.0001, t1);
      const osc = (type, freq) => { const o = a.createOscillator(); o.type = type; o.frequency.value = freq; o.connect(g); o.start(t0); o.stop(t1 + .02); return o; };
      if (w === 'w'){
        const o = osc('sine', f), lfo = a.createOscillator(), depth = a.createGain();
        lfo.frequency.value = 32; depth.gain.value = 190; lfo.connect(depth); depth.connect(o.frequency); lfo.start(t0); lfo.stop(t1 + .02);
        const h = a.createGain(); h.gain.value = .25; const o2 = a.createOscillator(); o2.frequency.value = f * 2; depth.connect(o2.frequency); o2.connect(h); h.connect(g); o2.start(t0); o2.stop(t1 + .02);
      } else if (w === 'b'){ osc('square', 330); osc('square', 415); }
      else if (w === 'h'){ osc('sawtooth', 220); osc('sawtooth', 277); }
      else osc('square', f);
    }
    return true;
  }
  function beep(freq, ms, when = 0, vol = 0.6){
    if (!opts.sound || SPORT[opts.style]) return;
    vol = Math.min(1.4, vol * (VOL[opts.vol] || 1));
    const a = ctx(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + when;
    o.type = 'square'; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * 0.35, t + 0.01);
    g.gain.setValueAtTime(vol * 0.35, t + ms / 1000 - 0.03); g.gain.linearRampToValueAtTime(0, t + ms / 1000);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + ms / 1000 + 0.02);
  }
  function say(text){
    if (!opts.voice || !('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.rate = 1.05;
    speechSynthesis.speak(u);
  }
  const sounds = {
    phase(name, vars){
      if (name === 'WORK'){ sport('kickoff'); beep(880, 450); }
      else if (name === 'REST' || name === 'SET REST'){ sport('set'); beep(660, 180); beep(520, 260, 0.22); }
      else { sport('halfway'); beep(740, 300); }
      say(line(name, vars));
    },
    count(n){ if (opts.voice) say(String(n)); else if (!sport('count')) beep(1046, 120); },
    halfway(){ sport('halfway'); beep(1200, 160); say(line('halfway')); },
    warn(sec){ sport('warn'); beep(1200, 120); beep(1200, 120, 0.18); say(line('warning', { seconds: sec })); },
    finish(){ sport('fulltime'); beep(880, 250); beep(880, 250, 0.35); beep(1320, 700, 0.7); say(line('done')); },
    all(){ ['kickoff', 'set', 'warn', 'count', 'halfway', 'fulltime'].forEach((k, i) => setTimeout(() => { if (!sport(k)) ({ kickoff: () => beep(880, 450), set: () => { beep(660, 180); beep(520, 260, 0.22); },
      warn: () => { beep(1200, 120); beep(1200, 120, 0.18); }, count: () => beep(1046, 120), halfway: () => beep(1200, 160), fulltime: () => { beep(880, 250); beep(880, 250, 0.35); beep(1320, 700, 0.7); } })[k](); }, i * 1500)); }
  };

  /* ---------------- PLAY ---------------- */
  let lastIndex = -1, lastSecond = -1, half = false, ten = false, warned = [];
  function play(){
    if (running || mode === 'clock') return;
    ctx();   // a key press or click lets the page make sound from now on
    if (mode === 'intervals' && pos(elapsed(), phases()).done) acc = 0;
    lastIndex = mode === 'intervals' && acc > 0 ? pos(acc, phases()).index : -1;
    lastSecond = -1;
    base = performance.now(); running = true;
    keepAwake();
    draw();
  }
  function pause(){ if (!running) return; acc = elapsed(); running = false; if ('speechSynthesis' in window) speechSynthesis.cancel(); draw(); }
  const toggle = () => running ? pause() : play();
  function reset(){ running = false; acc = 0; laps = []; lastIndex = -1; draw(); }
  function jumpTo(t){
    acc = t; base = performance.now();
    lastIndex = running ? -1 : pos(t, phases()).index; lastSecond = -1;
    draw();
  }
  function forward(){
    if (mode === 'stopwatch'){ if (elapsed() > 0){ laps.unshift(elapsed()); draw(); } return; }
    if (mode !== 'intervals') return;
    const list = phases(), p = pos(elapsed(), list);
    if (!p.done) jumpTo(startOf(p.index + 1, list));
  }
  function back(){
    if (mode === 'stopwatch'){ reset(); return; }
    if (mode !== 'intervals') return;
    const list = phases(), p = pos(elapsed(), list);
    const i = p.done ? list.length - 1 : p.into > 2000 ? p.index : Math.max(0, p.index - 1);
    jumpTo(startOf(i, list));
  }

  function step(){
    if (running && mode === 'intervals'){
      const list = phases(), t = elapsed(), p = pos(t, list);
      if (p.done){
        acc = startOf(list.length, list); running = false;
        sounds.finish();
      } else {
        const ph = p.phase;
        if (p.index !== lastIndex){ lastIndex = p.index; lastSecond = -1; half = false; ten = false; warned = []; sounds.phase(ph.name, { round: ph.cycle, rounds: plan.cycles, set: ph.set, sets: plan.sets }); }
        const secs = Math.ceil(p.left / 1000);
        if (secs !== lastSecond){
          lastSecond = secs;
          if (secs >= 1 && secs <= 3 && opts.countdown) sounds.count(secs);
          // Warnings: once each, only in an interval at least twice as long as the warning.
          for (const w of opts.warns) if (secs === w && !warned.includes(w) && ph.ms >= w * 2000){ warned.push(w); sounds.warn(w); }
        }
        if (!half && p.into >= ph.ms / 2 && ph.ms >= 20000 && opts.halfway){ half = true; sounds.halfway(); }
      }
    }
    draw();
    requestAnimationFrame(step);
  }

  /* ---------------- DRAW ---------------- */
  // Only touch the page when the words change (this runs every frame).
  const put = (id, text) => { const el = $(id); if (el.textContent !== text) el.textContent = text; };
  const COLORS = { WORK: 'work', REST: 'rest', 'SET REST': 'rest', READY: 'ready', 'COOL DOWN': 'rest' };
  let shownMode = null;
  function draw(){
    const face = $('gt-face');
    if (shownMode !== mode){
      shownMode = mode;
      document.querySelectorAll('.gt-modes [data-mode]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.mode === mode)));
      document.body.dataset.mode = mode;
    }
    const now = new Date();
    put('gt-now', mode === 'clock' ? '' : now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    put('gt-play', running ? '❚❚' : '▶');
    let phase = '', digits = '', sub = '', next = '', bar = 0, color = 'idle';
    if (mode === 'clock'){
      digits = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      phase = now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
      sub = "Belle's n' Barz";
    } else if (mode === 'stopwatch'){
      const t = elapsed();
      phase = running ? 'GO' : t > 0 ? 'PAUSED' : 'STOPWATCH';
      digits = clock(t, true);
      color = running ? 'work' : 'idle';
      // The lap running now; finished laps are listed underneath.
      sub = laps.length ? 'Lap ' + (laps.length + 1) + ': ' + clock(t - laps[0], true) : 'OK to start · → for a lap';
    } else {
      const list = phases(), t = elapsed(), p = pos(t, list), idle = t === 0 && !running;
      const ph = p.phase;
      if (p.done){ phase = 'DONE'; digits = '0:00'; color = 'rest'; sub = 'Great work! OK to go again.'; }
      else if (idle){
        phase = plan.name || 'READY'; digits = clock(list[0] ? list[0].ms : 0);
        sub = clock(list.reduce((a, x) => a + x.ms, 0)) + ' total · ' + plan.cycles + ' rounds' + (plan.sets > 1 ? ' × ' + plan.sets + ' sets' : '');
        next = 'OK to start · S for setup';
      } else {
        phase = ph.name; color = COLORS[ph.name] || 'idle';
        digits = clock(p.left + 999);
        sub = ph.cycle ? 'Round ' + ph.cycle + ' of ' + plan.cycles + (plan.sets > 1 ? ' · Set ' + ph.set + ' of ' + plan.sets : '') : 'Get set';
        bar = Math.min(1, Math.max(0, 1 - p.left / ph.ms));
        const n = list[p.index + 1];
        next = (running ? '' : 'PAUSED · ') + (n ? 'Next: ' + (WORDS[n.name] || n.name) + ' ' + clock(n.ms) : 'Last one!');
      }
    }
    if (face.dataset.color !== color) face.dataset.color = color;
    put('gt-phase', phase); put('gt-digits', digits); put('gt-sub', sub); put('gt-next', next);
    $('gt-bar').style.width = (bar * 100).toFixed(2) + '%';
    const lapHtml = mode === 'stopwatch' ? laps.slice(0, 6).map((l, i) =>
      '<li><span>Lap ' + (laps.length - i) + '</span> ' + clock(l - (laps[i + 1] || 0), true) + '</li>').join('') : '';
    if ($('gt-laps').innerHTML !== lapHtml) $('gt-laps').innerHTML = lapHtml;
  }

  /* ---------------- SETUP ---------------- */
  function drawSetup(){
    $('gt-presets').innerHTML = PRESETS.map((p, i) =>
      '<button type="button" class="gt-chip" data-preset="' + i + '" aria-pressed="' + (plan.name === p.name) + '">' + p.name + '</button>').join('');
    $('gt-steps').innerHTML = STEPS.filter(([k]) => k !== 'setRest' || plan.sets > 1).map(([k, label, kind]) =>
      '<div class="gt-step"><span>' + label + '</span><button type="button" data-step="' + k + '" data-d="-1" aria-label="Less">−</button>' +
      '<b>' + (kind === 'time' ? clock(plan[k] * 1000) : plan[k]) + '</b><button type="button" data-step="' + k + '" data-d="1" aria-label="More">+</button></div>').join('');
    const list = phases();
    $('gt-total').textContent = 'Total ' + clock(list.reduce((a, x) => a + x.ms, 0)) + ' · ' + list.length + ' intervals';
    const o = [['sound', 'Sound'], ['voice', 'Voice'], ['countdown', '3-2-1 count'], ['halfway', 'Halfway']];
    const chip = (attr, val, label, on) => '<button type="button" class="gt-chip" ' + attr + '="' + val + '" aria-pressed="' + !!on + '">' + label + '</button>';
    $('gt-opts').innerHTML = o.map(([k, l]) => chip('data-opt', k, l, opts[k])).join('') + chip('data-test', '1', 'Test sound', false) + chip('data-all', '1', '▶ Hear them all', false);
    $('gt-style').innerHTML = [['beeps', 'Beeps'], ['football', 'Football referee'], ['rugby', 'Rugby referee'], ['basketball', 'Basketball'], ['swim', 'Swim meet']]
      .map(([k, l]) => chip('data-style', k, l, opts.style === k)).join('') + ' ' + [['low', 'Low'], ['medium', 'Medium'], ['loud', 'Loud']].map(([k, l]) => chip('data-vol', k, l, opts.vol === k)).join('');
    $('gt-warns').innerHTML = [30, 20, 10, 5].map(w => chip('data-warn', w, w + ' s', opts.warns.includes(w))).join('');
    if (!$('gt-lines').dataset.drawn){
      $('gt-lines').dataset.drawn = '1';
      $('gt-lines').innerHTML = LINES.map(([k, def]) => '<label class="gt-line"><span>' + (k === 'warning' ? 'Warning' : k === 'done' ? 'Done' : k === 'halfway' ? 'Halfway' : (WORDS[k] || k)) +
        '</span><input data-line="' + k + '" maxlength="120" placeholder="' + def + '" value="' + String(opts.lines[k] || '').replace(/"/g, '&quot;') + '"></label>').join('');
      $('gt-lines').querySelectorAll('[data-line]').forEach(x => x.oninput = () => { const v = x.value.trim(); if (v) opts.lines[x.dataset.line] = v; else delete opts.lines[x.dataset.line]; save(); });
    }
  }
  function stepTime(v, d, min){
    const by = v < 60 || (v === 60 && d < 0) ? 5 : v < 300 || (v === 300 && d < 0) ? 15 : 30;
    return Math.max(min, Math.min(3600, v + d * by));
  }
  function change(k, d){
    if (running) return;
    const s = STEPS.find(x => x[0] === k);
    plan = Object.assign({}, plan, { name: '' });
    plan[k] = s[2] === 'time' ? stepTime(plan[k], d, s[3]) : Math.max(s[3], Math.min(k === 'sets' ? 20 : 99, plan[k] + d));
    reset(); save(); drawSetup();
  }
  function setPreset(i){
    if (running) return;
    plan = Object.assign({}, PRESETS[(i + PRESETS.length) % PRESETS.length]);
    mode = 'intervals'; reset(); save(); drawSetup();
  }
  $('gt-setup').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.preset) setPreset(+b.dataset.preset);
    else if (b.dataset.step) change(b.dataset.step, +b.dataset.d);
    else if (b.dataset.opt){ opts[b.dataset.opt] = !opts[b.dataset.opt]; save(); drawSetup(); }
    else if (b.dataset.test){ ctx(); if (!sport('kickoff')) beep(880, 300); say(line('WORK', { round: 1, rounds: plan.cycles, set: 1, sets: plan.sets })); }
    else if (b.dataset.all){ ctx(); sounds.all(); }
    else if (b.dataset.style){ opts.style = b.dataset.style; save(); drawSetup(); ctx(); if (!sport('kickoff')) beep(880, 300); }
    else if (b.dataset.vol){ opts.vol = b.dataset.vol; save(); drawSetup(); ctx(); if (!sport('kickoff')) beep(880, 300); }
    else if (b.dataset.warn){ const w = +b.dataset.warn; opts.warns = opts.warns.includes(w) ? opts.warns.filter(x => x !== w) : opts.warns.concat(w); save(); drawSetup(); }
  });
  function openSetup(show){
    $('gt-setup').hidden = !show;
    if (show){ drawSetup(); const f = $('gt-setup').querySelector('button'); if (f) f.focus(); }
  }
  $('gt-setup-close').onclick = () => openSetup(false);
  $('gt-setup-btn').onclick = () => openSetup(true);

  /* ---------------- CONTROLS ---------------- */
  function setMode(m){ if (m === mode) return; mode = m; reset(); save(); }
  document.querySelectorAll('.gt-modes [data-mode]').forEach(b => b.onclick = () => setMode(b.dataset.mode));
  $('gt-play').onclick = toggle;
  $('gt-back').onclick = back;
  $('gt-fwd').onclick = forward;
  $('gt-reset').onclick = reset;
  function fullscreen(){
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
  }
  $('gt-full').onclick = fullscreen;

  document.addEventListener('keydown', e => {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;   // typing your own words
    if (!$('gt-setup').hidden){
      if (e.key === 'Escape' || e.key === 's' || e.key === 'S' || e.key === 'Backspace'){ e.preventDefault(); openSetup(false); }
      return;   // arrows and OK move around the setup buttons
    }
    const k = e.key;
    if (k === ' ' || k === 'Enter' || k === 'MediaPlayPause'){
      // OK on a focused button already clicks it; Space/OK elsewhere plays.
      if (k === 'Enter' && document.activeElement && document.activeElement.tagName === 'BUTTON') return;
      e.preventDefault(); toggle();
    }
    else if (k === 'ArrowRight' || k === 'MediaTrackNext'){ e.preventDefault(); forward(); }
    else if (k === 'ArrowLeft' || k === 'MediaTrackPrevious'){ e.preventDefault(); back(); }
    else if (k === 'ArrowUp' || k === 'ArrowDown'){
      e.preventDefault();
      if (mode !== 'intervals' || running) return;
      const i = PRESETS.findIndex(p => p.name === plan.name);
      setPreset((i < 0 ? 0 : i + (k === 'ArrowUp' ? -1 : 1)));
    }
    else if (k === 'r' || k === 'R'){ reset(); }
    else if (k === 'f' || k === 'F'){ fullscreen(); }
    else if (k === 's' || k === 'S'){ openSetup(true); }
    else if (k === '1') setMode('intervals');
    else if (k === '2') setMode('stopwatch');
    else if (k === '3') setMode('clock');
    wake();
  });

  // The buttons fade while the timer runs; any key, touch or mouse move brings them back.
  let idleTimer = null;
  function wake(){
    document.body.classList.remove('gt-quiet');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { if (running || mode === 'clock') document.body.classList.add('gt-quiet'); }, 4000);
  }
  ['mousemove', 'pointerdown', 'touchstart'].forEach(ev => document.addEventListener(ev, wake, { passive: true }));

  let wakeLock = null;
  async function keepAwake(){
    try { if ('wakeLock' in navigator && !wakeLock){ wakeLock = await navigator.wakeLock.request('screen'); wakeLock.onrelease = () => { wakeLock = null; }; } } catch(e){}
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') keepAwake(); });

  wake();
  keepAwake();
  requestAnimationFrame(step);
})();
