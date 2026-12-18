/* =========================================================================
   BELLE'S N' BARZ — MEMBER TODAY CARD
   One card at the top of the Member page's card screen: today's workout
   from the member's program, check-in (or the check-in code), streak and
   points, and the next class or 1-on-1 they're booked into. Everything
   is read from what's already there; nothing new is stored.
   ========================================================================= */
(function(){
  const esc = s => window.BNB_UI.esc(s);
  function iso(d){ return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function when(date, time){
    const d = new Date(date + 'T' + (time || '00:00'));
    const t = iso(new Date()), tomorrow = iso(new Date(Date.now() + 86400000));
    const day = date === t ? 'Today' : date === tomorrow ? 'Tomorrow' : d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
    return day + (time ? ', ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '');
  }

  // The next confirmed class or 1-on-1 from now (RLS: a member reads their own).
  async function nextBooking(userId){
    const t = iso(new Date()), nowTime = new Date().toTimeString().slice(0, 5);
    const [cls, pt] = await Promise.all([
      bnbClient.from('bookings').select('status, class_sessions(date, start_time, status, classes(name))').eq('user_id', userId).eq('status', 'confirmed'),
      bnbClient.from('pt_bookings').select('status, trainer_id, slots(date, start_time)').eq('user_id', userId).eq('status', 'confirmed')
    ]);
    const items = [];
    (cls.data || []).forEach(b => {
      const s = b.class_sessions;
      if (s && s.status !== 'cancelled') items.push({ date: s.date, time: (s.start_time || '').slice(0, 5), label: (s.classes && s.classes.name) || 'Class' });
    });
    (pt.data || []).forEach(b => {
      const s = b.slots;
      const coach = window.BNB_USERS && window.BNB_USERS.getName(b.trainer_id);
      if (s) items.push({ date: s.date, time: (s.start_time || '').slice(0, 5), pt: true, label: '1-on-1' + (coach ? ' with ' + coach.split(' ')[0] : '') });
    });
    return items.filter(x => x.date > t || (x.date === t && x.time >= nowTime))
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0] || null;
  }


  // This week, Sunday to Saturday (same words as the app's Week.kt): what's
  // still possible, never "0 of 6" on a week that hasn't started.
  function weekStartIso(){ const d = new Date(); d.setDate(d.getDate() - d.getDay()); return iso(d); }
  function weekWords(done, goal, daysLeft){
    const headline = goal <= 0 ? (done === 0 ? 'Fresh week' : done + ' workout' + (done === 1 ? '' : 's'))
      : done === 0 ? 'Fresh week' : done + ' of ' + goal + ' workouts';
    const line = goal <= 0 ? 'Log a session to start your week.'
      : done >= goal ? 'Bar\'s fully loaded. Great week 🔥'
      : done === 0 && daysLeft > 0 ? 'Today\'s session puts you on the board.'
      : done === 0 ? 'New bar on Sunday. Rest up.'
      : goal - done === 1 ? 'One more fills the bar.'
      : done + ' down, ' + (goal - done) + ' to go 🔥';
    return { headline, line, pct: goal > 0 ? Math.min(100, Math.round(done / goal * 100)) : 0 };
  }

  // Your first week (sql/120): start-here steps for members who joined in the
  // last 30 days, +50 points once the four the server checks are done.
  const fwHideKey = id => 'bnb-first-week-hidden-' + id;
  function pushReady(){ return 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window; }
  async function firstWeek(me){
    const box = document.getElementById('member-first-week');
    if (!box) return;
    if (localStorage.getItem(fwHideKey(me.id))){ box.innerHTML = ''; return; }
    const { data, error } = await bnbClient.rpc('my_first_week');
    const w = !error && data && data[0];
    if (!w || !w.joined_on){ box.innerHTML = ''; return; }
    const joined = new Date(w.joined_on + 'T00:00'), cutoff = new Date(); cutoff.setDate(cutoff.getDate() - 30); cutoff.setHours(0, 0, 0, 0);
    const pushStep = pushReady();
    const notes = pushStep && !!(window.BNB_PUSH && window.BNB_PUSH.active);
    const earned = w.screening && w.been_in && w.logged && w.buddy;
    if (joined < cutoff || (earned && w.bonus_claimed && (notes || !pushStep))){ box.innerHTML = ''; return; }
    const steps = [
      [w.screening, 'Health screening for your coach', 'screening'],
      [w.been_in, 'Check in, or book a class or 1-on-1', 'schedule'],
      [w.logged, 'Log your first workout', 'session'],
      [w.buddy, 'Add a training buddy', 'accountability']
    ];
    if (pushStep) steps.push([notes, 'Turn on notifications', 'push']);
    const done = steps.filter(x => x[0]).length;
    box.innerHTML = '<div class="today-card fw-card">' +
      '<div class="fw-head"><span class="today-lbl">Your first week</span><b>' + done + ' of ' + steps.length + '</b></div>' +
      '<div class="fw-bar"><i style="width:' + Math.round(done / steps.length * 100) + '%"></i></div>' +
      steps.map(x => x[0] ? '<div class="fw-step done"><span>✓</span>' + esc(x[1]) + '</div>'
        : '<button type="button" class="fw-step" data-fw-go="' + x[2] + '"><span>○</span>' + esc(x[1]) + '<em>›</em></button>').join('') +
      '<div class="fw-note field-hint" data-fw-note></div>' +
      (earned && !w.bonus_claimed ? '<button type="button" class="btn2 primary small" data-fw-claim>Claim 50 points</button>'
        : !earned ? '<div class="field-hint">Do the first four and get 50 points toward a free 1-on-1.</div>' : '') +
      '<button type="button" class="fw-hide" data-fw-hide>Hide this</button></div>';
    const note = box.querySelector('[data-fw-note]');
    box.querySelectorAll('[data-fw-go]').forEach(b => b.onclick = async () => {
      const go = b.dataset.fwGo;
      if (go === 'push'){
        try { await window.BNB_PUSH.turnOn(); firstWeek(me); } catch (e){ note.textContent = e.message || String(e); }
        return;
      }
      if (!window.switchTab) return;
      if (go === 'screening'){
        window.switchTab('me');
        const s = document.querySelector('#me-section-switch [data-me-section="screening"]');
        if (s) s.click();
      } else window.switchTab(go);
    });
    const claim = box.querySelector('[data-fw-claim]');
    if (claim) claim.onclick = async () => {
      claim.disabled = true;
      const r = await bnbClient.rpc('claim_starter_bonus');
      if (r.error){ note.textContent = r.error.message; claim.disabled = false; return; }
      note.textContent = r.data > 0 ? '+' + r.data + ' points. Off to a strong start 💪' : 'Already claimed.';
      setTimeout(() => { firstWeek(me); render(); }, 1800);
    };
    box.querySelector('[data-fw-hide]').onclick = () => { localStorage.setItem(fwHideKey(me.id), '1'); box.innerHTML = ''; };
  }

  let drawing = 0;
  async function render(){
    const box = document.getElementById('member-today');
    if (!box) return;
    const U = window.BNB_USERS, me = U && U.getSelf();
    if (!me){ box.innerHTML = ''; return; }
    const run = ++drawing;
    const t = iso(new Date());
    const w = window.BNB_TRAINING ? window.BNB_TRAINING.today() : { exercises: [] };
    const weekday = new Date().toLocaleDateString(undefined, { weekday: 'long' });
    const checkedIn = U.hasCheckinOn && U.hasCheckinOn(me.id, t);
    const streak = U.currentStreak ? U.currentStreak(me.id) : 0;
    const shown = w.exercises.slice(0, 4);
    box.innerHTML = '<div class="today-card">' +
      '<div class="today-hi">Hi ' + esc((me.fullName || '').split(' ')[0]) + ' 👋</div>' +
      '<div class="sk-wrap" data-today-strip style="display:none;"></div>' +
      '<div class="today-grid">' +
        '<div class="today-cell today-workout"><div class="today-lbl">' + esc(weekday) + '\'s workout</div>' +
          (w.exercises.length
            ? '<div class="today-val">' + shown.map(esc).join(' · ') + (w.exercises.length > shown.length ? ' <span class="field-hint">+' + (w.exercises.length - shown.length) + ' more</span>' : '') + '</div>' +
              '<button type="button" class="btn2 primary small" data-today-go="session">Start logging</button>'
            : '<div class="today-val">Rest day. Walk, stretch, sleep well.</div>') +
        '</div>' +
        '<div class="today-cell"><div class="today-lbl">Check-in</div>' +
          (checkedIn ? '<div class="today-val">✓ Checked in today</div>'
            : '<div class="today-val">Not yet today</div><button type="button" class="btn2 small" data-today-code>Show my code</button>') +
        '</div>' +
        '<div class="today-cell today-week" data-today-week><div class="today-lbl">This week</div><div class="today-val">…</div></div>' +
        '<div class="today-cell"><div class="today-lbl">Streak · Points</div><div class="today-val">' +
          (streak > 0 ? '<b>' + streak + '</b> day' + (streak === 1 ? '' : 's') : 'Day 1 <span class="field-hint">starts with today\'s check-in</span>') +
          ' · <b data-today-points>…</b> pts</div></div>' +
        '<div class="today-cell"><div class="today-lbl">Next booking</div><div class="today-val" data-today-next>…</div></div>' +
      '</div><div class="today-ch" data-today-challenge></div></div>';
    const strip = box.querySelector('[data-today-strip]');
    if (strip && window.BNB_MORE && window.BNB_TRAINING && window.BNB_TRAINING.history){
      const h = window.BNB_TRAINING.history();
      window.BNB_MORE.renderStrip(strip, h || []);
      strip.onclick = () => window.switchTab && window.switchTab('session');
    }
    box.querySelectorAll('[data-today-go]').forEach(b => b.onclick = () => { if (window.switchTab) window.switchTab(b.dataset.todayGo); });
    // A running challenge, with your progress (sql/151, js/bells-n-barz-engage.js).
    const chEl = box.querySelector('[data-today-challenge]');
    if (chEl && typeof bnbLoadModule === 'function'){
      bnbLoadModule('engage').then(() => {
        if (run !== drawing || !window.BNB_CHALLENGES) return;
        return window.BNB_CHALLENGES.renderMine(chEl, { compact: true });
      }).then(() => { if (chEl.innerHTML) chEl.onclick = () => window.switchTab && window.switchTab('leaderboard'); }).catch(() => {});
    }
    const code = box.querySelector('[data-today-code]');
    if (code) code.onclick = () => window.BNB_CHECKIN && window.BNB_CHECKIN.openMyCode(me);

    // Pre-session screening (sql/89): nudge before a 1-on-1 if there isn't one.
    const screeningOn = window.BNB_FEATURES && window.BNB_FEATURES.on('pre-session-screening');
    firstWeek(me).catch(e => console.warn('first week:', e));
    const planned = window.BNB_TRAINING && window.BNB_TRAINING.plannedDays ? window.BNB_TRAINING.plannedDays() : [];
    const [ledger, next, screening, hist] = await Promise.all([
      bnbClient.from('points_ledger').select('delta').eq('user_id', me.id),
      nextBooking(me.id).catch(() => null),
      screeningOn ? bnbClient.from('screenings').select('member_id').eq('member_id', me.id).maybeSingle() : null,
      // Only finished workouts (Finish workout pressed, sql/123) load the week.
      bnbClient.from('mls_history').select('date_iso').eq('member_id', me.id).gte('date_iso', weekStartIso()).lte('date_iso', t).not('finished_at', 'is', null)
    ]);
    if (run !== drawing) return;
    const wk = box.querySelector('[data-today-week]');
    if (wk && !hist.error){
      const done = new Set((hist.data || []).map(r => r.date_iso)).size;
      const left = planned.filter(n => n >= new Date().getDay()).length;
      const ww = weekWords(done, planned.length, left);
      wk.innerHTML = '<i aria-hidden="true" class="club-ring" style="--done:'+ww.pct+'%">'+done+'</i><div class="today-lbl">This week</div><div class="today-val"><b>' + esc(ww.headline) + '</b></div>' +
        (planned.length ? '<div class="today-wbar"><i style="width:' + ww.pct + '%"></i></div>' : '') +
        '<div class="field-hint">' + esc(ww.line) + '</div>';
    } else if (wk) wk.remove();
    const pts = box.querySelector('[data-today-points]');
    if (pts) pts.textContent = ledger.error ? '—' : (ledger.data || []).reduce((s, r) => s + r.delta, 0);
    const nx = box.querySelector('[data-today-next]');
    if (nx) nx.innerHTML = next ? esc(next.label) + '<div class="field-hint">' + esc(when(next.date, next.time)) + '</div>'
      : 'Nothing booked <button type="button" class="btn2 small" data-today-book>Book</button>';
    if (nx && next && next.pt && screening && !screening.error && !screening.data){
      nx.insertAdjacentHTML('beforeend', '<div class="field-hint">Fill in your screening before this session.</div><button type="button" class="btn2 primary small" data-today-screening>Fill in screening</button>');
      nx.querySelector('[data-today-screening]').onclick = () => {
        if (!window.switchTab) return;
        window.switchTab('me');
        const b = document.querySelector('#me-section-switch [data-me-section="screening"]');
        if (b) b.click();
      };
    }
    const book = box.querySelector('[data-today-book]');
    if (book) book.onclick = () => window.switchTab && window.switchTab('schedule');
  }

  window.bnbMemberTodayRender = render;
  document.addEventListener('bnb-auth-changed', render);
  document.addEventListener('bnb-screening-change', render);
  render();
})();
