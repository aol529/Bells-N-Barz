/* Belle's n' Barz timer sounds, shared by the gym TV timer (timer.html), the rest bar
   after a ticked set and the Signature Hold. The sport styles are made in code with
   Web Audio (the same sounds as the apps and Fitball), no sound files.
   Settings live with the gym timer's (localStorage 'bnb-gym-timer' → opts), so a choice
   made on any of them is used by all. */
(function(){
  const KEY = 'bnb-gym-timer';
  const VOL = { low: .45, medium: 1, loud: 1.6 };
  /* A step is [wave, frequency, start s, length s].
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

  const LINES = [['READY', 'Get ready'], ['WORK', 'Work'], ['REST', 'Rest'], ['SET REST', 'Rest between sets'], ['COOL DOWN', 'Cool down'],
    ['halfway', 'Halfway'], ['warning', '{seconds} seconds'], ['done', 'Done. Great work.'],
    ['restover', 'Rest over. Next set.'], ['holddone', 'Held {seconds} seconds.']];
  const LABELS = { READY: 'Get ready', WORK: 'Work', REST: 'Rest', 'SET REST': 'Rest between sets', 'COOL DOWN': 'Cool down',
    halfway: 'Halfway', warning: 'Warning', done: 'Done', restover: 'Rest over (rest bar)', holddone: 'Hold stopped (Signature Hold)' };

  function read(){ try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch(e){ return {}; } }
  /* The current choices, with the same defaults and migration as the TV timer. */
  function opts(){
    const o = Object.assign({ sound: true, voice: false, countdown: true, halfway: false, ten: true }, read().opts || {});
    if (!o.style) o.style = 'beeps';
    if (!o.vol) o.vol = 'medium';
    if (!Array.isArray(o.warns)) o.warns = o.ten ? [10] : [];
    if (!o.lines || typeof o.lines !== 'object') o.lines = {};
    return o;
  }
  function setOpts(patch){ const all = read(); all.opts = Object.assign(opts(), patch); try { localStorage.setItem(KEY, JSON.stringify(all)); } catch(e){} }
  function line(key, vars, o){
    o = o || opts();
    const def = (LINES.find(l => l[0] === key) || [])[1] || key;
    return (String(o.lines[key] || '').trim() || def).replace(/\{(\w+)\}/g, (m, k) => vars && vars[k] != null ? String(vars[k]) : '');
  }

  let audio = null;
  function ctx(){
    if (!audio){ try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch(e){ return null; } }
    if (audio.state === 'suspended') audio.resume();
    return audio;
  }
  /* Plays a list of steps on an AudioContext. */
  function steps(a, list, scale){
    const now = a.currentTime;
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
  }
  /* Plays a style's sound for a moment; false when the style is the plain beeps (or sound is off). */
  function sport(kind, o){
    o = o || opts();
    const list = o.sound && SPORT[o.style] && SPORT[o.style][kind]; if (!list) return false;
    const a = ctx(); if (a) steps(a, list, VOL[o.vol] || 1);
    return true;
  }
  function beep(freq, ms, when, o){
    o = o || opts(); if (!o.sound) return;
    const a = ctx(); if (!a) return;
    const t = a.currentTime + (when || 0), g = a.createGain(), osc = a.createOscillator();
    osc.type = 'square'; osc.frequency.value = freq; osc.connect(g); g.connect(a.destination);
    const v = Math.min(.5, .2 * (VOL[o.vol] || 1));
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .02); g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
    osc.start(t); osc.stop(t + ms / 1000 + .02);
  }
  function say(text, o){
    o = o || opts();
    if (!o.voice || !text || !('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.rate = 1.05;
    speechSynthesis.speak(u);
  }

  /* For the rest bar and the hold: a start sound, one tick a second (3-2-1, warnings,
     halfway, each once per countdown), and an end sound with its spoken line. */
  function start(){ const o = opts(); if (!sport('kickoff', o)) beep(880, 180, 0, o); }
  function tick(left, total, said){
    if (left <= 0 || said.has(left)) return; said.add(left);
    const o = opts();
    if (left <= 3 && o.countdown){ if (o.voice) say(String(left), o); else if (!sport('count', o)) beep(1046, 120, 0, o); }
    else if (o.warns.includes(left) && total >= left * 2){ if (!sport('warn', o)){ beep(1200, 120, 0, o); beep(1200, 120, .18, o); } say(line('warning', { seconds: left }, o), o); }
    else if (o.halfway && total >= 20 && left === Math.floor(total / 2)){ if (!sport('halfway', o)) beep(1200, 160, 0, o); say(line('halfway', null, o), o); }
  }
  function end(key, vars){
    const o = opts();
    if (!sport(key === 'restover' ? 'kickoff' : 'fulltime', o)){ beep(880, 180, 0, o); beep(880, 180, .25, o); }
    say(line(key, vars, o), o);
  }

  window.BNB_SOUNDS = { SPORT, VOL, LINES, LABELS, opts, setOpts, line, steps, sport, beep, say, start, tick, end, unlock: ctx };
})();
