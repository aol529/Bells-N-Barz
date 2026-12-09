/* =========================================================================
   BELL(E)S N' BARZ — MY STATS (members only)
   Under "Your training" in the Workout tab: your own training as charts,
   the same as the Android app's My stats card.
     - Bars per week for the last 6 or 12 weeks: sessions, sets, reps or kilos
       (this week in the accent colour), with this week / average / best.
     - Your training days: sessions on each weekday.
     - Muscle groups: a ring of where the hard sets went in the last 4 weeks.
   Members only (window.bnbHasMembership: active or overdue, or staff).
   Hidden from guests and accounts without a membership. Worked out in the browser from the history the page has.
   Loaded after workout-more.js; training-core.js calls BNB_STATS.render().
   ========================================================================= */
(function(){
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const isoDay = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  function monday(d){ const x = new Date(d); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
  const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? n : 0; };
  function short(v){
    if (v >= 100000) return Math.round(v / 1000) + 'k';
    if (v >= 10000) return (Math.round(v / 100) / 10).toString().replace(/\.0$/, '') + 'k';
    return v === Math.floor(v) ? String(v) : (Math.round(v * 10) / 10).toString();
  }

  // Remembered on this device.
  const PREF = 'bnb-my-stats-v1';
  let pref = { metric: 0, span: 12 };
  try { pref = Object.assign(pref, JSON.parse(localStorage.getItem(PREF) || '{}')); } catch(e){}
  const savePref = () => { try { localStorage.setItem(PREF, JSON.stringify(pref)); } catch(e){} };

  const METRICS = ['Sessions', 'Sets', 'Reps', 'Kilos'];
  const COLORS = ['var(--accent)', 'var(--c-prep)', 'var(--c-next)', 'var(--c-cond)', 'var(--c-mob)', 'var(--c-pr)', 'var(--muted)'];   // css: session and status colours

  /* One session's numbers: ticked sets only, warm-ups left out (as the finish screen counts). */
  function dayNumbers(h){
    let sets = 0, reps = 0, kg = 0;
    (h.exercises || []).forEach(e => (e.sets || []).forEach(s => {
      if (!s.done || s.type === 'w') return;
      sets++;
      const r = num(s.reps), w = num(s.wt);
      reps += r; kg += w * r;
    }));
    return { date: h.dateIso, start: /^\d{2}:\d{2}$/.test(h.startTime || '') ? h.startTime : '', sets, reps, kg };
  }

  function bars(values, labels, highlight, height){
    const max = Math.max(...values, 0) || 1;
    return '<div class="ms-bars" style="height:' + (height || 150) + 'px">' + values.map((v, i) =>
      '<div class="ms-col' + (i === highlight ? ' now' : '') + '" title="' + esc(labels[i] + ': ' + short(v)) + '">' +
        '<span class="ms-val">' + (v ? short(v) : '') + '</span>' +
        '<div class="ms-track"><i style="height:' + (v / max * 100) + '%"></i></div>' +
        '<span class="ms-lab">' + esc(labels[i]) + '</span></div>').join('') + '</div>';
  }

  function donut(slices){
    const total = slices.reduce((a, s) => a + s[1], 0);
    if (!total) return '';
    const r = 50, c = 2 * Math.PI * r;
    let at = 0, rings = '';
    slices.forEach((s, i) => {
      const len = s[1] / total * c, gap = slices.length > 1 ? 2 : 0;
      rings += '<circle r="' + r + '" cx="70" cy="70" fill="none" stroke-width="22" style="stroke:' + COLORS[i % COLORS.length] + '" ' +
        'stroke-dasharray="' + Math.max(len - gap, 0.5) + ' ' + c + '" stroke-dashoffset="' + (-at) + '" transform="rotate(-90 70 70)"/>';
      at += len;
    });
    return '<div class="ms-donut"><svg viewBox="0 0 140 140" width="140" height="140" role="img" aria-label="Muscle groups">' +
      '<circle r="' + r + '" cx="70" cy="70" fill="none" stroke-width="22" style="stroke:var(--surface-2)"/>' + rings +
      '<text x="70" y="77" text-anchor="middle" class="ms-donut-mid">' + total + '</text></svg>' +
      '<ul class="ms-key">' + slices.map((s, i) => '<li><i style="background:' + COLORS[i % COLORS.length] + '"></i>' + esc(s[0]) +
        ' <b>' + Math.round(s[1] / total * 100) + '%</b></li>').join('') + '</ul></div>';
  }

  function render(el, history){
    if (!el) return;
    // Members only (Cham-Chuma, the paid offline app, has it for everyone).
    if (!(window.bnbHasMembership && window.bnbHasMembership())){ el.innerHTML = ''; el.style.display = 'none'; return; }
    if (!history){ el.innerHTML = ''; el.style.display = 'none'; return; }
    el.style.display = '';
    const days = history.map(dayNumbers).filter(d => d.sets > 0 || d.kg > 0);
    if (!days.length){
      el.innerHTML = '<h3 class="pr-head">My stats</h3><div class="field-hint">Tick off a few sets and your charts start here: weeks, weekdays and muscle groups.</div>';
      return;
    }
    const m = pref.metric, span = pref.span === 6 ? 6 : 12;
    // A session = one logged workout. Two on one day with different start
    // times count as two; rows from before "Started at" count one each.
    const sessionKey = (d, i) => d.start ? d.date + ' ' + d.start : d.date + ' #' + i;
    const sessions = list => new Set(list.map(sessionKey)).size;
    const value = list => m === 0 ? sessions(list) : m === 1 ? list.reduce((a, d) => a + d.sets, 0) :
      m === 2 ? list.reduce((a, d) => a + d.reps, 0) : Math.round(list.reduce((a, d) => a + d.kg, 0));

    // Week by week, Monday first, this week last.
    const thisMon = monday(new Date());
    const weeks = [];
    for (let i = span - 1; i >= 0; i--){ const d = new Date(thisMon); d.setDate(d.getDate() - 7 * i); weeks.push(d); }
    const perWeek = weeks.map(w => { const from = isoDay(w), e = new Date(w); e.setDate(e.getDate() + 7); const to = isoDay(e);
      return value(days.filter(d => d.date >= from && d.date < to)); });
    const labels = weeks.map((w, i) => span <= 6 || i % 2 === (span - 1) % 2 ? w.getDate() + '/' + (w.getMonth() + 1) : '');
    const past = perWeek.slice(0, -1).filter(v => v > 0);
    const avg = past.length ? Math.round(past.reduce((a, v) => a + v, 0) / past.length * 10) / 10 : 0;

    // Weekdays over the same weeks.
    const from = isoDay(weeks[0]);
    const inSpan = days.filter(d => d.date >= from);
    const seen = new Map();
    inSpan.forEach((d, i) => seen.set(sessionKey(d, i), d));
    const perDay = [0, 0, 0, 0, 0, 0, 0];
    seen.forEach(d => { const x = new Date(d.date + 'T12:00:00'); perDay[(x.getDay() + 6) % 7]++; });
    // What time sessions start, from "Started at".
    const SLOTS = [['Before 8', 0, 8], ['8–12', 8, 12], ['12–5', 12, 17], ['5–8', 17, 20], ['After 8', 20, 24]];
    const timed = [...seen.values()].filter(d => d.start);
    const perSlot = SLOTS.map(([, a, b]) => timed.filter(d => { const h = +d.start.slice(0, 2); return h >= a && h < b; }).length);
    const untimed = seen.size - timed.length;
    const nowH = new Date().getHours(), nowSlot = SLOTS.findIndex(([, a, b]) => nowH >= a && nowH < b);
    const todayIdx = (new Date().getDay() + 6) % 7;

    // Hard sets per muscle group, last 4 weeks (the same counting as "Your training").
    const fourWeeks = new Date(); fourWeeks.setDate(fourWeeks.getDate() - 27);
    const fromIso = isoDay(fourWeeks), toIso = isoDay(new Date());
    const split = {};
    const MORE = window.BNB_MORE;
    history.forEach(h => {
      if (h.dateIso < fromIso || h.dateIso > toIso) return;
      (h.exercises || []).forEach(e => (e.sets || []).forEach(s => {
        if ((MORE ? MORE.isWarm(s) : s.type === 'w') || !(s.done || String(s.reps || '').trim())) return;
        (MORE ? MORE.musclesOf(e.name) : ['Other']).forEach(g => { split[g] = (split[g] || 0) + 1; });
      }));
      const core = (((h.prep || {}).core || {}).items || []).length;
      if (core) split.Core = (split.Core || 0) + core;
    });
    const sorted = Object.entries(split).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
    const slices = sorted.slice(0, 6);
    const rest = sorted.slice(6).reduce((a, x) => a + x[1], 0);
    if (rest) slices.push(['More', rest]);

    el.innerHTML =
      '<h3 class="pr-head">My stats</h3>' +
      '<div class="ms-chips">' + METRICS.map((t, i) => '<button type="button" class="cs-mode-btn' + (i === m ? ' active' : '') + '" data-ms-metric="' + i + '">' + t + '</button>').join('') + '</div>' +
      '<div class="ms-head"><h4 class="wm-sub">' + METRICS[m] + ' per week</h4><span>' +
        [6, 12].map(w => '<button type="button" class="ms-span' + (w === span ? ' on' : '') + '" data-ms-span="' + w + '">' + w + 'w</button>').join('') + '</span></div>' +
      bars(perWeek, labels, perWeek.length - 1) +
      '<div class="ms-figs"><div><b>' + short(perWeek[perWeek.length - 1]) + '</b>this week</div><div><b>' + (avg ? short(avg) : '–') + '</b>average week</div>' +
        '<div><b>' + short(Math.max(...perWeek)) + '</b>best week</div></div>' +
      '<div class="field-hint">' + (m === 0 ? 'Each workout you logged; two on one day with different start times count as two.' : m === 3 ? 'Kilos moved = weight × reps of every ticked set (warm-ups left out).' : 'Ticked sets only; warm-ups left out.') + '</div>' +
      '<h4 class="wm-sub">Your training days <span class="field-hint">sessions on each weekday, last ' + span + ' weeks</span></h4>' +
      bars(perDay, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], todayIdx, 110) +
      '<h4 class="wm-sub">What time you start <span class="field-hint">from “Started at” in Session details</span></h4>' +
      (timed.length ? bars(perSlot, SLOTS.map(x => x[0]), nowSlot, 100) +
        (untimed ? '<div class="field-hint">' + untimed + ' older session' + (untimed === 1 ? ' has' : 's have') + ' no start time.</div>' : '')
        : '<div class="field-hint">Your sessions will show here once they have a start time. It fills in when you tick your first set, or type it in Session details.</div>') +
      (slices.length ? '<h4 class="wm-sub">Muscle groups <span class="field-hint">share of your hard sets, last 4 weeks</span></h4>' + donut(slices) : '');
    el.querySelectorAll('[data-ms-metric]').forEach(b => b.onclick = () => { pref.metric = +b.dataset.msMetric; savePref(); render(el, history); });
    el.querySelectorAll('[data-ms-span]').forEach(b => b.onclick = () => { pref.span = +b.dataset.msSpan; savePref(); render(el, history); });
  }

  window.BNB_STATS = { render };
})();
