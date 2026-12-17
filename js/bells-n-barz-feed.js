/* =========================================================================
   BELLE'S N' BARZ — WORKOUT FEED + KUDOS (sql/151-workout-feed-badges.sql)
   Lazy-loaded for Member > Feed. Strava-style cards for every finished
   workout in the gym over the last 30 days: who, when, a "Morning workout"
   title, then three big numbers (sets, volume, time, or exercises when no
   start time was set) and the heaviest lift. One tap gives kudos 👏, tap
   again to take it back; the owner gets a notification once per person.
   Only totals come from the server, never the sets, weights or notes.
   A member can take their own workouts off the feed (member_prefs).
   Members only, like the Wall: the server refuses others (sql/149).
   The app's Feed screen uses the same functions.
   ========================================================================= */
(function(){
  const UI = window.BNB_UI;
  const esc = UI.esc;
  const PAGE = 20;
  const isMissing = err => err && (err.code === '42P01' || err.code === 'PGRST205' || err.code === 'PGRST202' || /does not exist|not find the function/i.test(err.message || ''));
  function me(){ return window.BNB_USERS && window.BNB_USERS.getSelf(); }

  let rows = [], done = false, loading = false, hidden = null;

  // "Today at 8:01 AM", "Yesterday at 6:10 PM", "Mon 8 Dec at 7:00 AM"
  function when(ts){
    const d = new Date(ts), now = new Date();
    const day = new Date(d); day.setHours(0, 0, 0, 0);
    const today = new Date(now); today.setHours(0, 0, 0, 0);
    const diff = Math.round((today - day) / 86400000);
    const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    const label = diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
    return label + ' at ' + time;
  }
  // Strava names a run by the time of day; so do we.
  function title(r){
    const startH = r.minutes ? new Date(new Date(r.finished_at).getTime() - r.minutes * 60000).getHours() : new Date(r.finished_at).getHours();
    const part = startH < 5 ? 'Night' : startH < 12 ? 'Morning' : startH < 17 ? 'Afternoon' : startH < 21 ? 'Evening' : 'Night';
    return part + ' Workout';
  }
  function kg(n){
    n = Number(n) || 0;
    const lb = window.BNB_MORE && window.BNB_MORE.unit && window.BNB_MORE.unit() === 'lb';
    const v = lb ? n * 2.20462 : n;
    return Math.round(v).toLocaleString() + (lb ? ' lb' : ' kg');
  }
  function mins(m){ return m >= 60 ? Math.floor(m / 60) + 'h ' + (m % 60) + 'm' : m + 'm'; }
  function initials(name){ return String(name || '?').split(' ').map(s => s[0] || '').join('').slice(0, 2).toUpperCase(); }

  function card(r){
    const third = r.minutes ? ['Time', mins(r.minutes)] : ['Exercises', String(r.exercises || 0)];
    const avatar = r.avatar ? '<img class="fd-avatar" src="' + esc(r.avatar) + '" alt="" loading="lazy">' : '<span class="fd-avatar fd-initials">' + esc(initials(r.display_name)) + '</span>';
    return '<article class="fd-card' + (r.is_me ? ' is-me' : '') + '" data-id="' + esc(r.id) + '">' +
      '<div class="fd-head">' + avatar + '<div><div class="fd-name">' + esc(r.display_name) + (r.is_me ? ' <span class="field-hint">(you)</span>' : '') + '</div>' +
        '<div class="fd-when">' + esc(when(r.finished_at)) + '</div></div></div>' +
      '<h3 class="fd-title"><span class="fd-ico" aria-hidden="true">🏋️</span>' + esc(title(r)) + '</h3>' +
      '<div class="fd-stats">' +
        '<div><span>Sets</span><b>' + (r.sets || 0) + '</b></div>' +
        '<div><span>Volume</span><b>' + (Number(r.volume) > 0 ? kg(r.volume) : '—') + '</b></div>' +
        '<div><span>' + third[0] + '</span><b>' + esc(third[1]) + '</b></div>' +
      '</div>' +
      (r.top_name && Number(r.top_wt) > 0 ? '<div class="fd-top">Heaviest: <b>' + esc(r.top_name) + '</b> ' + kg(r.top_wt) + '</div>' : '') +
      '<div class="fd-foot">' +
        '<button type="button" class="fd-count" data-names' + (r.kudos ? '' : ' disabled') + '>' +
          (r.kudos ? r.kudos + ' kudos' : (r.is_me ? 'No kudos yet' : 'Be the first to give kudos!')) + '</button>' +
        (r.is_me ? '' : '<button type="button" class="fd-kudos' + (r.i_gave ? ' on' : '') + '" data-kudos aria-pressed="' + (r.i_gave ? 'true' : 'false') + '" title="' + (r.i_gave ? 'Take back your kudos' : 'Give kudos') + '">👏<span>' + (r.i_gave ? 'Given' : 'Kudos') + '</span></button>') +
      '</div><div class="fd-names field-hint" hidden></div></article>';
  }

  async function load(more){
    if (loading) return;
    const viewer=me()?.id;
    if(!viewer)return;
    loading = true;
    const before = more && rows.length ? rows[rows.length - 1].finished_at : null;
    const { data, error } = await bnbClient.rpc('workout_feed', { p_before: before, p_limit: PAGE });
    if(me()?.id!==viewer)return;
    loading = false;
    if (error){ render(error); return; }
    rows = more ? rows.concat(data || []) : (data || []);
    done = (data || []).length < PAGE;
    render();
  }

  async function loadPref(){
    const m = me();
    if (!m) return;
    const { data, error } = await bnbClient.from('member_prefs').select('hide_from_feed').eq('member_id', m.id).maybeSingle();
    const value=error?null:await window.BNB_CIRCLE.visibility(data,'hide_from_feed');
    if(m.id===me()?.id)hidden=value===null?null:!value;
  }

  function render(err){
    const body = document.getElementById('feed-body');
    if (!body) return;
    const m = me();
    if (!m){ body.innerHTML = '<div class="empty-msg">Sign in to see what everyone at the gym has been lifting.</div>'; return; }
    if (err){
      body.innerHTML = isMissing(err) ? '<div class="empty-msg">The feed isn\'t set up yet. Staff need to run <code>sql/151-workout-feed-badges.sql</code>.</div>'
        : '<div class="empty-msg">' + esc(err.message || String(err)) + '</div>';
      return;
    }
    const pref = hidden === null ? '' :
      '<label class="fd-pref"><input type="checkbox" data-fd-share' + (hidden ? '' : ' checked') + '> Show my finished workouts in the feed <span class="field-hint">(name, avatar, date, time, totals and heaviest lift including weight)</span></label>';
    body.innerHTML =
      '<div class="fd-top-row"><div class="day-focus">Sharing includes finished workouts from the last 30 days. Your own entries remain visible to you when sharing is off.</div>' + pref + '</div>' +
      '<div class="fd-layout"><div>' +
      (rows.length ? '<div class="fd-list">' + rows.map(card).join('') + '</div>' : '<div class="empty-msg">No finished workouts in the last 30 days yet. Finish a workout to see it here.</div>') +
      (rows.length && !done ? '<button type="button" class="btn2 fd-more" data-fd-more>Show older workouts</button>' : '') +
      '</div><aside class="fd-rail" data-fd-rail></aside></div>';
    wire(body);
    // Right column: your challenges and badges (js/bells-n-barz-engage.js).
    const rail = body.querySelector('[data-fd-rail]');
    if (rail && window.BNB_CHALLENGES) window.BNB_CHALLENGES.renderMine(rail);
  }

  function wire(body){
    const share = body.querySelector('[data-fd-share]');
    if (share) share.onchange = async () => {
      const m = me();
      share.disabled=true;
      const { error } = await bnbClient.from('member_prefs').upsert([{ member_id: m.id, hide_from_feed: !share.checked, updated_at: new Date().toISOString() }]);
      if(me()?.id!==m.id)return;
      share.disabled=false;
      if (error){ UI.toast(error.message); share.checked = !share.checked; return; }
      hidden = !share.checked;
      UI.toast(hidden ? 'Your workouts are off the feed. Only you see them here.' : 'Your finished workouts show in the feed.');
    };
    const more = body.querySelector('[data-fd-more]');
    if (more) more.onclick = () => { more.disabled = true; load(true); };
    body.querySelectorAll('.fd-card').forEach(el => {
      const r = rows.find(x => x.id === el.dataset.id);
      const k = el.querySelector('[data-kudos]');
      if (k) k.onclick = async () => {
        k.disabled = true;
        const { data, error } = await bnbClient.rpc('toggle_workout_kudos', { p_history_id: r.id });
        k.disabled = false;
        if (error){ UI.toast(error.message); return; }
        const res = Array.isArray(data) ? data[0] : data;
        r.kudos = res.kudos; r.i_gave = res.i_gave;
        el.outerHTML = card(r);
        wire(body);
      };
      const n = el.querySelector('[data-names]');
      if (n) n.onclick = async () => {
        const box = el.querySelector('.fd-names');
        if (!box.hidden){ box.hidden = true; return; }
        const { data, error } = await bnbClient.rpc('workout_kudos_names', { p_history_id: r.id });
        box.textContent = error ? error.message : '👏 ' + (data || []).map(x => x.display_name).join(', ');
        box.hidden = false;
      };
    });
  }

  window.bnbFeedOnTabShown = function(){ render(); loadPref().then(() => load(false)); };
  document.addEventListener('bnb-auth-changed', () => { rows = []; loading=false; hidden = null; render(); if (document.getElementById('tab-feed') && document.getElementById('tab-feed').classList.contains('active')) window.bnbFeedOnTabShown(); });
  if (document.getElementById('tab-feed') && document.getElementById('tab-feed').classList.contains('active')) window.bnbFeedOnTabShown();
})();
