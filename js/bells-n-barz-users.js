(function(){

  const STORE_KEY = 'bnb-users-v1';
  const CHECKIN_STORE_KEY = 'bnb-checkins-v1';
  const ASSESSMENT_STORE_KEY = 'bnb-assessments-v1';
  const SELF_KEY = 'bnb-current-user-id';

  /* ---- Session cookie: keeps a logged-in member signed in for 30 minutes
     of inactivity, independent of Supabase's own (indefinitely-refreshing)
     auth token. The cookie marks "when does this session expire" — the
     real Supabase session is still what restoreSession() checks, but it's
     ignored/torn down once this cookie is gone or stale. Any tracked user
     activity pushes the expiry back out another 30 minutes (see
     wireActivityTracking below), so it's a rolling window, not a fixed
     one-and-done hour from login.

     "Keep me signed in" (the login form checkbox) swaps that 30-minute
     window for a 14-day one instead — same rolling-window cookie
     mechanism, just a far longer lifetime, remembered via REMEMBER_KEY in
     localStorage so it survives a browser restart. It's a per-login
     opt-in, not a permanent setting: performLogout() clears it, so the
     next login defaults back to the short 30-minute window unless the
     box is checked again. ---- */
  const SESSION_COOKIE = 'bnb-session-exp';
  const SESSION_LIFETIME_MS = 30 * 60 * 1000; // 30 minutes since last activity
  const REMEMBER_KEY = 'bnb-remember-me';
  const REMEMBER_LIFETIME_MS = 14 * 24 * 60 * 60 * 1000; // 14 days, when "Keep me signed in" is checked
  const ACTIVITY_THROTTLE_MS = 60 * 1000; // don't rewrite the cookie more than once/minute
  let sessionExpiryTimer = null;
  let lastActivityRefresh = 0;

  function isRememberMe(){
    try { return localStorage.getItem(REMEMBER_KEY) === '1'; } catch(e){ return false; }
  }
  function setRememberMe(on){
    try {
      if (on) localStorage.setItem(REMEMBER_KEY, '1');
      else localStorage.removeItem(REMEMBER_KEY);
    } catch(e){}
  }
  function currentSessionLifetimeMs(){
    return isRememberMe() ? REMEMBER_LIFETIME_MS : SESSION_LIFETIME_MS;
  }

  function setCookie(name, value, maxAgeSeconds){
    try {
      document.cookie = name + '=' + encodeURIComponent(value) +
        '; max-age=' + maxAgeSeconds + '; path=/; SameSite=Lax';
    } catch(e){}
  }
  function getCookie(name){
    try {
      const match = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
      return match ? decodeURIComponent(match[1]) : null;
    } catch(e){ return null; }
  }
  function clearCookie(name){
    try { document.cookie = name + '=; max-age=0; path=/; SameSite=Lax'; } catch(e){}
  }

  // Starts (or restarts) the 30-minute session clock: stamps a fresh
  // expiry cookie and arms a timer to force a logout if there's no
  // further activity before it lapses. Call this on every successful
  // sign-in, and again on each throttled activity tick while signed in.
  function startSessionClock(){
    const lifetimeMs = currentSessionLifetimeMs();
    const expiresAt = Date.now() + lifetimeMs;
    setCookie(SESSION_COOKIE, String(expiresAt), lifetimeMs / 1000);
    armSessionExpiryTimer(lifetimeMs);
  }
  function armSessionExpiryTimer(ms){
    if (sessionExpiryTimer) clearTimeout(sessionExpiryTimer);
    sessionExpiryTimer = setTimeout(expireSessionNow, Math.min(ms, 2147483647));
  }
  // True if there's a still-valid (unexpired) session cookie.
  function hasValidSessionCookie(){
    const raw = getCookie(SESSION_COOKIE);
    if (!raw) return false;
    const expiresAt = Number(raw);
    return Number.isFinite(expiresAt) && expiresAt > Date.now();
  }
  async function expireSessionNow(){
    clearCookie(SESSION_COOKIE);
    if (sessionExpiryTimer) { clearTimeout(sessionExpiryTimer); sessionExpiryTimer = null; }
    const wasSignedIn = !!selfId;
    try { await bnbClient.auth.signOut(); } catch(e){}
    selfId = null;
    saveSelfId('');
    if (wasSignedIn){
      onAuthStateChanged();
      window.switchSite?.('users');
      showToast('You were logged out after 30 minutes of inactivity — please log in again.');
      const loginBtn = document.querySelector('#usr-mode-switch button[data-mode="login"]');
      if (loginBtn) loginBtn.click();
    }
  }

  // Any real interaction while signed in pushes the 30-minute window back
  // out. Throttled to at most one cookie/timer rewrite per minute so a
  // held-down scroll or a busy click session doesn't hammer document.cookie.
  function wireActivityTracking(){
    const onActivity = function(){
      if (!selfId) return; // no one signed in — nothing to keep alive
      if (!hasValidSessionCookie()) return; // already expired/logged out
      const now = Date.now();
      if (now - lastActivityRefresh < ACTIVITY_THROTTLE_MS) return;
      lastActivityRefresh = now;
      startSessionClock();
    };
    ['mousedown', 'keydown', 'scroll', 'touchstart', 'wheel'].forEach(function(evt){
      document.addEventListener(evt, onActivity, { passive: true, capture: true });
    });
  }
  wireActivityTracking();
  // Computed from the local system clock (not toISOString(), which can
  // shift a day depending on timezone) so "today" is genuinely today,
  // not a frozen demo-data date.
  const TODAY = (function(){
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
  })();

  const SEED_CHECKINS = [
    { userId:'u1', date:'2026-08-24' }, { userId:'u1', date:'2026-08-23' }, { userId:'u1', date:'2026-08-22' },
    { userId:'u1', date:'2026-08-21' }, { userId:'u1', date:'2026-08-20' }, { userId:'u1', date:'2026-08-17' },
    { userId:'u1', date:'2026-08-15' }, { userId:'u1', date:'2026-07-30' }, { userId:'u1', date:'2026-07-28' },
    { userId:'u2', date:'2026-08-25' }, { userId:'u2', date:'2026-08-24' }, { userId:'u2', date:'2026-08-23' },
    { userId:'u2', date:'2026-08-22' }, { userId:'u2', date:'2026-08-21' }, { userId:'u2', date:'2026-08-20' },
    { userId:'u3', date:'2026-08-15' }, { userId:'u3', date:'2026-08-08' }, { userId:'u3', date:'2026-08-01' },
    { userId:'u4', date:'2026-07-28' }, { userId:'u4', date:'2026-07-25' }
  ];

  const SEED_ASSESSMENTS = [
    { id:'a1', userId:'u1', date:'2026-02-10', type:'Initial Assessment', conductor:'Coach KA',
      parqCardio:false, parqJoint:false, parqClearance:false,
      medical:'No significant history. Reports occasional mild lower back tightness after long desk days.',
      weight:71, bodyfat:24, restingHr:74, bp:'118/78', movement:'Slight anterior pelvic tilt, tight hip flexors.',
      goals:'Lose ~5kg and build general strength over 4 months. First time training consistently.',
      history:'No structured training background — some casual jogging.',
      occActivity:'sedentary', sleep:6, stress:'moderate',
      nutrition:'Skips breakfast most days, eats out for lunch, moderate water intake.',
      availability:'Weekday evenings, 3x/week', waiver:true },
    { id:'a2', userId:'u1', date:'2026-05-12', type:'Reassessment', conductor:'Coach KA',
      parqCardio:false, parqJoint:false, parqClearance:false,
      medical:'Lower back tightness much improved with consistent training.',
      weight:68.5, bodyfat:21, restingHr:68, bp:'116/76', movement:'Pelvic tilt improved, still monitoring hip flexor tightness.',
      goals:'On track — shift focus toward strength progression on deadlift and press.',
      history:'3 months of consistent 3x/week training.',
      occActivity:'sedentary', sleep:6.5, stress:'moderate',
      nutrition:'Now eating a consistent breakfast, tracking meals loosely.',
      availability:'Weekday evenings, 3x/week', waiver:true }
  ];

  const SEED_USERS = [
    { id:'u1', fullName:'Achol Deng', email:'achol.deng@example.com', roles:['member'], status:'active',
      password:'••••••••', avatar:'https://i.pravatar.cc/150?img=47', createdAt:'2026-02-10', lastLogin:'2026-08-24',
      dob:'1996-04-12', phone:'+254712345601', address:'Kilimani, Nairobi',
      height:172, weight:68, experience:'intermediate',
      goals:'Fat loss, general conditioning, improve deadlift form.',
      injury:'Mild lower back sensitivity — avoid heavy axial loading without a belt.',
      ecName:'Nyandeng Deng', ecPhone:'+254712345699', prefTime:'Weekday evenings', trainer:'Coach KA',
      plan:'Monthly Unlimited', mstatus:'active', contractEnd:'2027-02-10', balance:0, comp:'', lastCheckin:'2026-08-24', autoRenew:true,
      flag:'green', leadSource:'Instagram Ads', internalNotes:'Prefers evening sessions, responds well to progressive overload cues.' },
    { id:'u2', fullName:'Coach KA', email:'ka.coach@example.com', roles:['trainer','member'], status:'active',
      password:'••••••••', avatar:'https://i.pravatar.cc/150?img=12', createdAt:'2025-11-02', lastLogin:'2026-08-25',
      dob:'1990-01-22', phone:'+254712345602', address:'Lavington, Nairobi',
      height:180, weight:82, experience:'advanced',
      goals:'', injury:'', ecName:'', ecPhone:'', prefTime:'', trainer:'',
      plan:'Staff', mstatus:'active', contractEnd:'', balance:0, comp:'staff', lastCheckin:'2026-08-25', autoRenew:false,
      flag:'green', leadSource:'Hired', internalNotes:'Certified strength coach, leads Saturday group sessions. Also trains as a member himself.' },
    { id:'u3', fullName:'J. Malith', email:'j.malith@example.com', roles:['member'], status:'active',
      password:'••••••••', avatar:'https://i.pravatar.cc/150?img=33', createdAt:'2026-05-18', lastLogin:'2026-08-20',
      dob:'1999-09-03', phone:'+254712345603', address:'South B, Nairobi',
      height:178, weight:75, experience:'beginner',
      goals:'Build general strength, 12-week transformation plan.', injury:'',
      ecName:'Bol Malith', ecPhone:'+254712345698', prefTime:'Saturday mornings', trainer:'Coach KA',
      plan:'Monthly Unlimited', mstatus:'overdue', contractEnd:'2026-11-18', balance:45, comp:'', lastCheckin:'2026-08-15', autoRenew:true,
      flag:'yellow', leadSource:'Referral', internalNotes:'Payment failed twice this month — follow up before next session.' },
    { id:'u4', fullName:'R. Aketch', email:'r.aketch@example.com', roles:['member'], status:'suspended',
      password:'••••••••', avatar:'https://i.pravatar.cc/150?img=25', createdAt:'2026-01-05', lastLogin:'2026-07-30',
      dob:'1993-06-30', phone:'+254712345604', address:'Ngara, Nairobi',
      height:165, weight:60, experience:'intermediate',
      goals:'', injury:'', ecName:'', ecPhone:'', prefTime:'', trainer:'',
      plan:'Monthly Unlimited', mstatus:'cancelled', contractEnd:'2026-07-05', balance:120, comp:'', lastCheckin:'2026-07-28', autoRenew:false,
      flag:'red', leadSource:'Walk-in', internalNotes:'Suspended pending dispute over damaged equipment — do not re-admit without manager sign-off.' },
    { id:'t2', fullName:'Coach Bravo', email:'bravo.coach@example.com', roles:['trainer'], status:'active',
      password:'••••••••', avatar:'https://i.pravatar.cc/150?img=59', createdAt:'2026-03-01', lastLogin:'2026-08-23',
      dob:'1988-07-14', phone:'+254712345605', address:'Westlands, Nairobi',
      height:176, weight:78, experience:'advanced',
      goals:'', injury:'', ecName:'', ecPhone:'', prefTime:'', trainer:'',
      plan:'Staff', mstatus:'active', contractEnd:'', balance:0, comp:'staff', lastCheckin:'2026-08-23', autoRenew:false,
      flag:'green', leadSource:'Hired', internalNotes:'Leads Strength Foundations, barbell specialist.' },
    { id:'u5', fullName:'N. Otieno', email:'n.otieno@example.com', roles:['member'], status:'active',
      password:'••••••••', avatar:'https://i.pravatar.cc/150?img=68', createdAt:'2026-04-22', lastLogin:'2026-08-19',
      dob:'1997-11-05', phone:'+254712345606', address:'Kileleshwa, Nairobi',
      height:170, weight:64, experience:'beginner',
      goals:'General fitness, weight training basics.', injury:'',
      ecName:'', ecPhone:'', prefTime:'Weekend mornings', trainer:'Coach Bravo',
      plan:'Monthly Unlimited', mstatus:'active', contractEnd:'2027-04-22', balance:0, comp:'', lastCheckin:'2026-08-19', autoRenew:true,
      flag:'green', leadSource:'Walk-in', internalNotes:'' }
  ];

  // ---- Supabase field mapping (JS camelCase <-> Postgres snake_case) ----
  function userToRow(u){
    return {
      id: (u.id && u.id.length === 36) ? u.id : undefined, // only pass real UUIDs; let Supabase generate new ones
      auth_id: u.authId || null,
      full_name: u.fullName, email: u.email, roles: u.roles, status: u.status,
      avatar: u.avatar, dob: u.dob || null, phone: u.phone, address: u.address,
      height: u.height || null, weight: u.weight || null, experience: u.experience,
      goals: u.goals, injury: u.injury, ec_name: u.ecName, ec_phone: u.ecPhone,
      pref_time: u.prefTime, trainer: u.trainer, trainer_id: u.trainerId || null, plan: u.plan, mstatus: u.mstatus,
      contract_end: u.contractEnd || null, balance: u.balance || 0, comp: u.comp,
      last_checkin: u.lastCheckin || null, auto_renew: !!u.autoRenew, flag: u.flag,
      lead_source: u.leadSource, internal_notes: u.internalNotes, credits: u.credits || 0,
      // Only once sql/52 has added the column (rowToUser leaves archivedAt
      // undefined before that), so saves keep working on an older database.
      ...(u.archivedAt !== undefined ? { archived_at: u.archivedAt || null } : {}),
      // Only once sql/139 has added the column.
      ...(u.ecRelation !== undefined ? { ec_relation: u.ecRelation || null } : {})
    };
  }
  function rowToUser(r){
    return {
      id: r.id, authId: r.auth_id, fullName: r.full_name, email: r.email, roles: r.roles, status: r.status,
      avatar: r.avatar, createdAt: (r.created_at||'').slice(0,10), lastLogin: r.last_login||'',
      dob: r.dob||'', phone: r.phone||'', address: r.address||'',
      height: r.height, weight: r.weight, experience: r.experience,
      goals: r.goals, injury: r.injury, ecName: r.ec_name, ecPhone: r.ec_phone,
      prefTime: r.pref_time, trainer: r.trainer, trainerId: r.trainer_id || '', plan: r.plan, mstatus: r.mstatus,
      contractEnd: r.contract_end||'', balance: r.balance||0, comp: r.comp,
      lastCheckin: r.last_checkin||'', autoRenew: r.auto_renew, flag: r.flag,
      leadSource: r.lead_source, internalNotes: r.internal_notes, credits: r.credits||0,
      archivedAt: ('archived_at' in r) ? r.archived_at : undefined,
      ecRelation: ('ec_relation' in r) ? (r.ec_relation || '') : undefined,
      tempPassword: !!r.temp_password
    };
  }

  let accountEpoch=0;
  function loadUsers(){
    // Instant first paint using seed data; real data replaces it moments
    // later once Supabase responds (see refreshUsersFromSupabase below).
    // Mirrors the hybrid auto-load + freeform pattern used in Live Session.
    return [];
  }

  async function refreshUsersFromSupabase(){
    const token=accountEpoch;
    const { data, error } = await bnbClient.from('users').select('*');
    if(token!==accountEpoch)return;
    if (error) { console.error('Supabase load users failed:', error); return; }
    if (Array.isArray(data)) {
      users = data.map(rowToUser);
      if(selfId && !users.some(u=>u.id===selfId && !u.archivedAt)){
        clearLocalSignIn();window.switchSite?.('users');return;
      }
      usersSync.reset(users.filter(isReal).map(userToRow));
      if (typeof renderAdmin === 'function') renderAdmin();
    }
  }

  /* ---- Points (sql/40) — the ledger IS the balance, so reading it is
     just summing delta. Earning (check-in, streak bonus) and redeeming
     both happen server-side; the client only ever reads the ledger and
     calls redeem_points_for_credit(), never writes a balance directly. ---- */
  async function fetchPointsLedger(userId){
    const { data, error } = await bnbClient.from('points_ledger')
      .select('delta, reason, created_at').eq('user_id', userId).order('created_at', { ascending: false });
    if (error) { console.error('Supabase load points_ledger failed:', error); return []; }
    return data || [];
  }
  async function redeemPointsForCredit(){
    const { data, error } = await bnbClient.rpc('redeem_points_for_credit');
    if (error) throw error;
    return data; // new balance
  }
  async function adjustPointsAsStaff(userId, delta, reason){
    const { error } = await bnbClient.rpc('admin_adjust_points', { p_user_id: userId, p_delta: delta, p_reason: reason });
    if (error) throw error;
  }

  // A plain member's RLS read access is "own row only" (see gym.sql), so
  // the `users` array above never contains anyone else — including
  // trainers — for a member session. This directory (sql/39) fills that
  // gap with just enough to pick a coach: id/name/photo/active-status,
  // via a SECURITY DEFINER function rather than opening up direct table
  // access to trainer rows. getTrainers() below merges it in.
  let coachesDirectory = [];
  async function refreshCoachesDirectory(){
    const { data, error } = await bnbClient.rpc('available_coaches');
    if (error) { console.error('Supabase load available_coaches failed:', error); return; }
    if (data) coachesDirectory = data.map(r => ({ id: r.id, fullName: r.full_name, avatar: r.avatar, status: r.status, roles: ['trainer'] }));
  }
  // Signed-in only (sql/39 grants it to authenticated): onAuthStateChanged
  // loads it once the restored session is known, so guests never call it.

  // Only rows this session changed are sent (bnbTableSync, main HTML), so
  // a stale tab can't overwrite other people's edits. Records without a
  // real UUID yet (unmigrated seed data — 'u1', 't2', …) stay local: with
  // no id to match on, Postgres would insert a duplicate every save. Run
  // window.BNB_MIGRATE.runAll() to give them real ids.
  //
  // Deletes are OFF for users, check-ins and assessments: removing a
  // member touches 30+ tables that reference them (messages, meal plans,
  // health logs…), so it needs a deliberate server-side delete/archive
  // rather than falling out of a client save.
  const isReal = x => x.id && x.id.length === 36;
  const usersSync = bnbTableSync('users', { deletes: false });
  const checkinsSync = bnbTableSync('checkins', { deletes: false });
  const assessmentsSync = bnbTableSync('assessments', { deletes: false });
  function saveUsers(){ return usersSync.save(users.filter(isReal).map(userToRow)); }

  function checkinToRow(c){
    return { id: (c.id && c.id.length === 36) ? c.id : undefined, user_id: c.userId, date: c.date };
  }
  function rowToCheckin(r){ return { id: r.id, userId: r.user_id, date: r.date }; }

  function loadCheckins(){
    // Instant first paint using seed data; real rows replace it once
    // Supabase responds (see refreshCheckinsFromSupabase below).
    return [];
  }
  async function refreshCheckinsFromSupabase(){
    const token=accountEpoch;
    const { data, error } = await bnbClient.from('checkins').select('*');
    if(token!==accountEpoch)return;
    if (error) { console.error('Supabase load checkins failed:', error); return; }
    if (Array.isArray(data)) {
      checkins = data.map(rowToCheckin);
      checkinsSync.reset(checkins.filter(isReal).map(checkinToRow));
      if (typeof renderAdmin === 'function') renderAdmin();
    }
  }
  function saveCheckins(){ return checkinsSync.save(checkins.filter(isReal).map(checkinToRow)); }

  function assessmentToRow(a){
    return {
      id: (a.id && a.id.length === 36) ? a.id : undefined,
      user_id: a.userId, date: a.date, type: a.type, conductor: a.conductor,
      parq_cardio: !!a.parqCardio, parq_joint: !!a.parqJoint, parq_clearance: !!a.parqClearance,
      medical: a.medical, weight: a.weight, bodyfat: a.bodyfat, resting_hr: a.restingHr, bp: a.bp,
      movement: a.movement, goals: a.goals, history: a.history, occ_activity: a.occActivity,
      sleep: a.sleep, stress: a.stress, nutrition: a.nutrition, availability: a.availability,
      waiver: !!a.waiver
    };
  }
  function rowToAssessment(r){
    return {
      id: r.id, userId: r.user_id, date: r.date, type: r.type, conductor: r.conductor,
      parqCardio: r.parq_cardio, parqJoint: r.parq_joint, parqClearance: r.parq_clearance,
      medical: r.medical, weight: r.weight, bodyfat: r.bodyfat, restingHr: r.resting_hr, bp: r.bp,
      movement: r.movement, goals: r.goals, history: r.history, occActivity: r.occ_activity,
      sleep: r.sleep, stress: r.stress, nutrition: r.nutrition, availability: r.availability,
      waiver: r.waiver
    };
  }

  function loadAssessments(){
    // Instant first paint using seed data; real rows replace it once
    // Supabase responds (see refreshAssessmentsFromSupabase below).
    return [];
  }
  async function refreshAssessmentsFromSupabase(){
    const token=accountEpoch;
    const { data, error } = await bnbClient.from('assessments').select('*');
    if(token!==accountEpoch)return;
    if (error) { console.error('Supabase load assessments failed:', error); return; }
    if (Array.isArray(data)) {
      assessments = data.map(rowToAssessment);
      assessmentsSync.reset(assessments.filter(isReal).map(assessmentToRow));
      if (typeof renderAdmin === 'function') renderAdmin();
    }
  }
  function saveAssessments(){ return assessmentsSync.save(assessments.filter(isReal).map(assessmentToRow)); }
  function userAssessments(userId){
    return assessments.filter(a=>a.userId===userId).sort((a,b)=> b.date.localeCompare(a.date)); // newest first
  }

  let users = loadUsers();
  let checkins = loadCheckins();
  let assessments = loadAssessments();
  let editingId = null;
  let activeRole = 'all';
  let searchTerm = '';
  let adminLayout = 'directory'; // 'table' or 'directory'
  function loadSelfId(){
    // No fallback to a seeded demo user — a fresh browser with no real
    // login should read as signed-out (getSelf() returns null), which is
    // what the nav auth gate, guest MANUAL default, etc. all depend on.
    try { return localStorage.getItem(SELF_KEY) || null; } catch(e){ return null; }
  }
  function saveSelfId(id){
    try { localStorage.setItem(SELF_KEY, id); } catch(e){}
  }
  let selfId = null; // Wait for the restored session and second factor.

  function esc(s){ return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
  function escAttr(s){ return String(s||'').replace(/"/g,'&quot;'); }
  function fmtDate(d){
    if (!d) return '—';
    const dt = new Date(d + 'T00:00:00');
    if (isNaN(dt)) return d;
    return dt.toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric'});
  }
  const ROLE_PRIORITY = ['admin','trainer','staff','member','kiosk'];
  function primaryRole(roles){
    if (!Array.isArray(roles) || !roles.length) return 'member';
    return ROLE_PRIORITY.find(r=>roles.includes(r)) || roles[0];
  }
  function roleLabel(r){
    return {member:'Member', trainer:'Trainer/Coach', staff:'Staff', admin:'Admin', kiosk:'Front Door Kiosk'}[r] || r;
  }
  function rolePillsHtml(roles){
    const list = Array.isArray(roles) && roles.length ? roles : ['member'];
    const primary = primaryRole(list);
    return '<div class="role-pills">' + list.map(r =>
      `<span class="role-pill${r===primary ? ' primary' : ''}">${esc(roleLabel(r))}</span>`
    ).join('') + '</div>';
  }
  /* ---------------- CHECK-IN / ACTIVITY HELPERS ---------------- */
  function userCheckins(userId){
    return checkins.filter(c=>c.userId===userId).map(c=>c.date).sort().reverse(); // newest first
  }
  function daysBetween(d1, d2){
    const a = new Date(d1 + 'T00:00:00'), b = new Date(d2 + 'T00:00:00');
    return Math.round((a - b) / 86400000);
  }
  function daysSinceLastVisit(userId){
    const dates = userCheckins(userId);
    if (!dates.length) return null;
    return daysBetween(TODAY, dates[0]);
  }
  function currentStreak(userId){
    // Streak rule: a 1-day rest gap is always fine. A 2-day rest gap is only
    // fine if the rest immediately before it was a 1-day rest — no two
    // consecutive 2-day rests. A gap of 3+ rest days always breaks it.
    const dates = userCheckins(userId); // newest first
    if (!dates.length) return 0;
    let streak = 1;
    let prevGap = null; // gap (in days) between the two most-recently-counted visits
    for (let i=0; i<dates.length-1; i++){
      const gap = daysBetween(dates[i], dates[i+1]); // 1=daily, 2=1-day rest, 3=2-day rest
      if (gap === 1 || gap === 2){
        streak++;
        prevGap = gap;
      } else if (gap === 3 && prevGap !== 3){
        streak++;
        prevGap = gap;
      } else {
        break;
      }
    }
    return streak;
  }
  function visitsThisMonth(userId){
    const prefix = TODAY.slice(0,7); // YYYY-MM
    return userCheckins(userId).filter(d=>d.startsWith(prefix)).length;
  }
  function daysSinceBadgeCls(days){
    if (days === null) return 'ok';
    if (days <= 3) return 'fresh';
    if (days <= 14) return 'ok';
    return 'stale';
  }
  function logCheckin(userId, date){
    if (checkins.some(c=>c.userId===userId && c.date===date)) return false; // already checked in that day
    checkins.push({ id: window.BNB_UUID(), userId, date });
    saveCheckins();
    return true;
  }

  let toastTimer = null;
  function showToast(msg){
    const t = document.getElementById('usr-u-toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(()=> t.classList.remove('show'), 2200);
  }

  /* ---------------- PASSWORD SHOW/HIDE TOGGLES ---------------- */
  document.querySelectorAll('#site-users .pw-toggle').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const input = document.getElementById(btn.getAttribute('data-target'));
      if (!input) return;
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      btn.querySelector('.pw-eye-on').hidden = !showing;
      btn.querySelector('.pw-eye-off').hidden = showing;
      btn.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
    });
  });

  /* ---------------- PASSWORD RULES + STRENGTH METER ----------------
     New passwords (sign up, reset): at least 8 characters, not the email,
     and at least "Fair" here. The same rule as the Android app
     (LoginScreen.kt passwordStrength). */
  const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  const PW_WORDS = ['Too weak', 'Weak', 'Fair', 'Good', 'Strong'];
  function pwStrength(pw){
    if (!pw) return 0;
    let s = 0;
    if (pw.length >= 8) s++;
    if (pw.length >= 12) s++;
    const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter(r => r.test(pw)).length;
    if (kinds >= 2) s++;
    if (kinds >= 3) s++;
    if (pw.length < 8) s = Math.min(s, 1);
    if (['password','12345678','123456789','qwertyui','bellsnbarz'].includes(pw.toLowerCase())) s = 0;
    return s;
  }
  function pwProblem(pw, email){
    if (!pw || pw.length < 8) return 'Use a password of at least 8 characters.';
    if (email && pw.toLowerCase() === email.trim().toLowerCase()) return "Your password can't be your email.";
    if (pwStrength(pw) < 2) return 'Make your password stronger: mix letters with numbers or symbols.';
    return null;
  }
  document.querySelectorAll('#site-users .pw-meter').forEach(meter=>{
    const input = document.getElementById(meter.dataset.for);
    if (!input) return;
    input.addEventListener('input', ()=>{
      const score = pwStrength(input.value);
      meter.hidden = !input.value;
      meter.dataset.score = score;
      meter.querySelector('i').style.width = ((score + 1) * 20) + '%';
      meter.querySelector('.pw-meter-word').textContent = PW_WORDS[score];
    });
  });
  document.querySelectorAll('#site-users .pw-match').forEach(hint=>{
    const second = document.getElementById(hint.dataset.for);
    const first = document.getElementById(hint.dataset.match);
    if (!second || !first) return;
    const check = ()=>{
      hint.hidden = !second.value;
      const ok = second.value === first.value;
      hint.classList.toggle('ok', ok);
      hint.textContent = ok ? 'Passwords match' : "Doesn't match yet";
    };
    second.addEventListener('input', check);
    first.addEventListener('input', ()=>{ if (second.value) check(); });
  });
  function resetPwHints(){
    document.querySelectorAll('#site-users .pw-meter, #site-users .pw-match').forEach(el => { el.hidden = true; });
  }

  /* ---------------- VIEW SWITCH ---------------- */
  function switchView(view){
    window.BnbPages?.track();
    document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
    document.getElementById('usr-view-' + view).classList.add('active');
    document.querySelectorAll('#usr-mode-switch button').forEach(b=>{
      b.classList.toggle('active', b.dataset.mode === view);
    });
  }
  document.querySelectorAll('#usr-mode-switch button').forEach(b=>{
    b.addEventListener('click', ()=>{
      if (b.dataset.mode === 'signup'){ switchView('signup'); }
      else if (b.dataset.mode === 'login'){ switchView('login'); }
      else { switchView('profile'); renderProfile(); }
    });
  });

  /* ---- Log In / Sign Up are dead weight once you're already authenticated
     — hide them from the mode-switch instead of leaving them clickable.
     Called on every auth transition (login, signup, logout, session
     restore) so it never falls out of sync with who's actually signed in. ---- */
  function refreshModeSwitchVisibility(){
    const signedIn = !!selfId;
    document.querySelectorAll('#usr-mode-switch button').forEach(b=>{
      if (b.dataset.mode === 'login' || b.dataset.mode === 'signup'){
        b.style.display = signedIn ? 'none' : '';
      }
    });
    // Only My Profile would be left — hide the whole card row then.
    const switchEl = document.getElementById('usr-mode-switch');
    if (switchEl) switchEl.style.display = signedIn ? 'none' : '';
  }
  function onAuthStateChanged(){
    accountEpoch++;
    if(!selfId){
      users=[];checkins=[];assessments=[];
      usersSync.reset([]);checkinsSync.reset([]);assessmentsSync.reset([]);
      editingId=null;
    }
    refreshModeSwitchVisibility();
    if (window.bnbRefreshNavAuthGate) window.bnbRefreshNavAuthGate();
    // The very first refreshUsersFromSupabase()/etc. calls (fired at script
    // parse time, before restoreSession() has finished) can lose a race
    // against auth actually restoring: querying under RLS as "signed out"
    // returns a thin/empty result that never gets retried, leaving things
    // like the Program Builder client picker stuck showing stale seed data.
    // Re-running them here — on every real auth transition — guarantees at
    // least one fetch happens once we know who's actually signed in.
    if (selfId){
      refreshUsersFromSupabase();
      refreshCoachesDirectory();
      refreshCheckinsFromSupabase();
      refreshAssessmentsFromSupabase();
    }
    // For other modules that load per-person data (e.g. the training
    // program in js/bells-n-barz-training-core.js).
    document.dispatchEvent(new CustomEvent('bnb-auth-changed', { detail: { signedIn: !!selfId } }));
  }

  /* ================= MEMBER: SIGN UP ================= */
  // The member profile (users row) for a brand-new login — from the sign-up
  // form, or from a Google account the first time it signs in. sql/74
  // adds the registration invoice when the row lands.
  async function createMemberProfile(authUser, f){
    // Use a real UUID for the profile row's id (matches Supabase's uuid
    // primary key) rather than the old 'u'+timestamp local-only id scheme.
    const id = (crypto.randomUUID ? crypto.randomUUID() :
      'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c=>{
        const r = Math.random()*16|0; return (c==='x'?r:(r&0x3|0x8)).toString(16);
      }));
    const newUser = {
      id, authId: authUser.id, fullName: f.fullName, email: f.email, roles:['member'], status:'active',
      avatar: f.avatar || ('https://i.pravatar.cc/150?img=' + (10 + Math.floor(Math.random()*60))),
      createdAt: TODAY, lastLogin: TODAY,
      dob:'', phone: f.phone || '', address:'',
      height:'', weight:'', experience:'beginner',
      goals:'', injury:'', ecName:'', ecPhone:'', prefTime:'', trainer:'',
      plan:'', mstatus:'pending', contractEnd:'', balance:0, comp:'', lastCheckin:'', autoRenew:false,
      flag:'green', leadSource: f.leadSource || 'Sign-up form', internalNotes:''
    };
    users.push(newUser);
    if(!await saveUsers()){
      users=users.filter(u=>u.id!==id);
      return null;
    }
    return newUser;
  }

  function showSignupError(msg){
    const el = document.getElementById('usr-su-error');
    el.textContent = msg;
    el.style.display = 'block';
  }
  document.getElementById('usr-su-goto-profile').addEventListener('click', (e)=>{
    e.preventDefault();
    document.querySelector('#usr-mode-switch button[data-mode="login"]').click();
  });
  document.getElementById('usr-signup-btn').addEventListener('click', async ()=>{
    const fullName = document.getElementById('usr-su-fullname').value.trim();
    const email = document.getElementById('usr-su-email').value.trim();
    const email2 = document.getElementById('usr-su-email2').value.trim();
    const password = document.getElementById('usr-su-password').value;
    const password2 = document.getElementById('usr-su-password2').value;
    const phone = document.getElementById('usr-su-phone').value.trim();
    document.getElementById('usr-su-error').style.display = 'none';

    if (!fullName){ showSignupError('Give your account a name first.'); return; }
    if (!email){ showSignupError('An email is required to sign up.'); return; }
    if (!EMAIL_RE.test(email)){ showSignupError('Enter a valid email, like you@example.com.'); return; }
    if (!email2){ showSignupError('Retype your email to confirm it.'); return; }
    if (email.toLowerCase() !== email2.toLowerCase()){ showSignupError('Emails do not match.'); return; }
    if (users.some(u=>u.email.toLowerCase() === email.toLowerCase())){
      showSignupError('An account with that email already exists.');
      return;
    }
    if (!password){ showSignupError('Choose a password first.'); return; }
    const pwIssue = pwProblem(password, email);
    if (pwIssue){ showSignupError(pwIssue); return; }
    if (!password2){ showSignupError('Retype your password to confirm it.'); return; }
    if (password !== password2){ showSignupError('Passwords do not match.'); return; }

    const btn = document.getElementById('usr-signup-btn');
    btn.disabled = true; btn.textContent = 'Creating account…';

    // Real Supabase Auth account first — this is what makes login work later.
    const { data: authData, error: authError } = await bnbClient.auth.signUp({ email, password });
    btn.disabled = false; btn.textContent = 'Create Account';

    if (authError){
      showSignupError(/already registered|already been registered/i.test(authError.message || '')
        ? 'An account with that email already exists. Log in instead (or use Forgot your password?).'
        : (authError.message || 'Could not create account — please try again.'));
      return;
    }
    // Email confirmation is on: no session until they follow the link.
    if (!authData.session){
      showSignupError('Check ' + email + ' for a link to confirm your account, then log in. Nothing after a few minutes? Check spam, or use "Log in with an emailed code".');
      return;
    }

    const newUser = await createMemberProfile(authData.user, { fullName, email, phone, leadSource: 'Sign-up form' });
    if(!newUser){
      await bnbClient.auth.signOut();
      showSignupError('Profile save unconfirmed. Sign in to check before registering again.');
      return;
    }
    selfId = newUser.id;
    saveSelfId(newUser.id);
    startSessionClock();
    resetPwHints();

    document.getElementById('usr-su-fullname').value = '';
    document.getElementById('usr-su-email').value = '';
    document.getElementById('usr-su-email2').value = '';
    document.getElementById('usr-su-password').value = '';
    document.getElementById('usr-su-password2').value = '';
    document.getElementById('usr-su-phone').value = '';

    showToast('Account created — welcome!');
    routeAfterAuth(newUser);
  });

  /* ================= MEMBER: LOG IN ================= */
  function showLoginError(msg){
    const el = document.getElementById('usr-li-error');
    el.textContent = msg;
    el.style.display = 'block';
  }
  document.getElementById('usr-li-goto-signup').addEventListener('click', (e)=>{
    e.preventDefault();
    document.querySelector('#usr-mode-switch button[data-mode="signup"]').click();
  });
  /* ---- Shared: given an authenticated Supabase user, find their profile
     row, sign them in locally, and route to the right landing view.
     Used by Login, session restore, and after a password reset. ---- */
  let lastSignInArchived = false;
  /* ---- Two-step sign-in (sql/140): someone who has it on enters the
     6-digit code from their authenticator app after the password (or
     Google, or an emailed code). Until then the database treats them as
     signed out, so no sign-in path can skip it. False: not completed. ---- */
  let lastSignInNeedsCode = false;
  async function passSecondStep(){
    let aal = null;
    try { aal = (await bnbClient.auth.mfa.getAuthenticatorAssuranceLevel()).data; } catch(e){ return false; }
    if(!['aal1','aal2'].includes(aal?.currentLevel) || !['aal1','aal2'].includes(aal?.nextLevel))return false;
    if (aal.nextLevel !== 'aal2' || aal.currentLevel === 'aal2') return true;
    let lf;
    try{lf=(await bnbClient.auth.mfa.listFactors()).data}catch{return false}
    const factor = ((lf && lf.totp) || []).find(f => f.status === 'verified');
    if (!factor || !window.BNB_UI) return false;
    return new Promise(resolve => {
      let done = false;
      const m = window.BNB_UI.modal('Two-step sign-in',
        '<p>Open your authenticator app and enter the 6-digit code for Belle\'s n\' Barz.</p>' +
        '<div class="field"><label for="tsv-code">Code</label><input id="tsv-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]*" style="font-size:22px; letter-spacing:.3em; text-align:center;"></div>' +
        '<div class="field-hint" id="tsv-msg" role="alert"></div>' +
        '<button type="button" class="btn2 primary" id="tsv-go">Continue</button>' +
        '<p class="field-hint" style="margin-top:12px;">Lost your phone? Ask the gym to turn two-step off for you, then log in with your password.</p>',
        { onClose: () => { if (!done) resolve(false); } });
      const input = m.body.querySelector('#tsv-code'), msg = m.body.querySelector('#tsv-msg'), go = m.body.querySelector('#tsv-go');
      const submit = async () => {
        const code = input.value.replace(/\D/g, '');
        if (code.length !== 6){ msg.textContent = 'Enter the 6 digits from the app.'; return; }
        go.disabled = true;
        const { error } = await bnbClient.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
        go.disabled = false;
        if (error){ msg.textContent = 'That code didn\'t work. Codes change every 30 seconds: try the newest one.'; input.select(); return; }
        done = true; m.close(); resolve(true);
      };
      go.onclick = submit;
      input.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
      input.addEventListener('input', () => { if (input.value.replace(/\D/g, '').length === 6) submit(); });
      setTimeout(() => input.focus(), 50);
    });
  }

  async function signInLocallyAs(authUser){
    if (!(await passSecondStep())){
      lastSignInNeedsCode = true;
      try { await bnbClient.auth.signOut(); } catch(e){}
      return null;
    }
    lastSignInNeedsCode = false;
    let matched = users.find(u => u.authId === authUser.id);
    if (!matched){
      const { data: rows } = await bnbClient.from('users').select('*').eq('auth_id', authUser.id);
      if (rows && rows.length){
        matched = rowToUser(rows[0]);
        users.push(matched);
      }
    }
    if (!matched) return null;
    // Archived members (see toggleArchive) can't sign in.
    if (matched.archivedAt){
      lastSignInArchived = true;
      try { await bnbClient.auth.signOut(); } catch(e){}
      return null;
    }
    lastSignInArchived = false;
    selfId = matched.id;
    saveSelfId(matched.id);
    // Keep the older "Viewing as" key (still read by Schedule/Billing at
    // their own init time) in sync with the real login, so a page reload
    // has them agree with who's actually authenticated. Only do this for
    // members — staff logins shouldn't silently hijack a member's
    // "viewing as" selection.
    if (matched.roles && matched.roles.includes('member')){
      try { localStorage.setItem('bnb-sched-self-member', matched.id); } catch(e){}
    }
    return matched;
  }
  function routeAfterAuth(matched){
    const staff = ['admin','trainer','staff'];
    // A front door tablet account (sql/87) only runs the kiosk.
    if (matched.roles && matched.roles.length && matched.roles.every(r => r === 'kiosk')){ location.href = 'kiosk.html'; return; }
    onAuthStateChanged();
    // An admin set a temporary password (sql/76): choose a real one first.
    if (matched.tempPassword){ openReset('temp'); return; }
    if (typeof window.switchSite === 'function') window.switchSite('gym');
    if (typeof window.switchTab === 'function'){
      const isStaff = matched.roles && matched.roles.some(r => staff.includes(r));
      window.switchTab(isStaff ? 'coach' : 'session');
    }
  }

  /* ---- Login attempt throttle (client-side UX deterrent only — NOT real
     security, since anyone hitting the Supabase endpoint directly skips
     this entirely. The actual protection has to be CAPTCHA + rate limits
     configured in the Supabase dashboard. This just stops someone from
     mashing the Log In button by hand and gives a clearer message than
     letting Supabase's own (currently unreliable) rate limiting kick in
     mid-request. ---- */
  const LOGIN_ATTEMPTS_KEY = 'bnb-login-attempts';
  const MAX_LOGIN_ATTEMPTS = 5;
  const LOGIN_LOCKOUT_MS = 60 * 1000;
  function loadLoginAttemptState(){
    try {
      const raw = JSON.parse(localStorage.getItem(LOGIN_ATTEMPTS_KEY) || 'null');
      if (raw && typeof raw.count === 'number') return raw;
    } catch(e){}
    return { count: 0, lockedUntil: 0 };
  }
  function saveLoginAttemptState(state){
    try { localStorage.setItem(LOGIN_ATTEMPTS_KEY, JSON.stringify(state)); } catch(e){}
  }
  function recordFailedLogin(){
    const state = loadLoginAttemptState();
    state.count = (state.count || 0) + 1;
    if (state.count >= MAX_LOGIN_ATTEMPTS){
      state.lockedUntil = Date.now() + LOGIN_LOCKOUT_MS;
      state.count = 0; // reset the counter for the next window once this lockout clears
    }
    saveLoginAttemptState(state);
  }
  function clearLoginAttempts(){
    saveLoginAttemptState({ count: 0, lockedUntil: 0 });
  }
  function loginLockoutSecondsRemaining(){
    const state = loadLoginAttemptState();
    const remaining = Math.ceil((state.lockedUntil - Date.now()) / 1000);
    return remaining > 0 ? remaining : 0;
  }

  async function attemptLogin(){
    const email = document.getElementById('usr-li-email').value.trim();
    const password = document.getElementById('usr-li-password').value;
    document.getElementById('usr-li-error').style.display = 'none';

    const lockedFor = loginLockoutSecondsRemaining();
    if (lockedFor > 0){
      showLoginError('Too many failed attempts. Try again in ' + lockedFor + ' second' + (lockedFor===1?'':'s') + '.');
      return;
    }

    if (!email){ showLoginError('Enter your email.'); return; }
    if (!password){ showLoginError('Enter your password.'); return; }

    const btn = document.getElementById('usr-login-btn');
    btn.disabled = true; btn.textContent = 'Logging in…';

    const { data, error } = await bnbClient.auth.signInWithPassword({ email, password });

    btn.disabled = false; btn.textContent = 'Log In';

    if (error){
      recordFailedLogin();
      const stillLocked = loginLockoutSecondsRemaining();
      showLoginError(stillLocked > 0
        ? 'Too many failed attempts. Try again in ' + stillLocked + ' second' + (stillLocked===1?'':'s') + '.'
        : (error.message || 'Incorrect email or password.'));
      return;
    }

    const matched = await signInLocallyAs(data.user);
    if (!matched){
      showLoginError(lastSignInNeedsCode ? 'Log in again and enter the code from your authenticator app to finish signing in.'
        : lastSignInArchived ? 'This account has been archived. Contact the gym if you\'d like it restored.'
        : 'Logged in, but no matching member profile was found. Contact your coach.');
      return;
    }

    clearLoginAttempts();
    setRememberMe(document.getElementById('usr-li-remember').checked);
    document.getElementById('usr-li-email').value = '';
    document.getElementById('usr-li-password').value = '';
    startSessionClock();
    showToast('Welcome back, ' + matched.fullName.split(' ')[0] + '!');
    routeAfterAuth(matched);
  }
  document.getElementById('usr-login-btn').addEventListener('click', attemptLogin);

  /* ---- Finishing any sign-in that isn't the password form: Google, an
     emailed code or link. A Google account with no member profile yet
     gets one (it's how people sign up with Google); a code or link only
     ever signs in an existing account. ---- */
  async function finishSignIn(authUser, opts){
    let matched = await signInLocallyAs(authUser), created = false;
    if (!matched && lastSignInNeedsCode){
      showUsersSite(); switchView('login');
      showLoginError('Sign in again and enter the code from your authenticator app to finish.');
      return;
    }
    if (!matched && !lastSignInArchived && opts.create){
      created = true;
      const m = authUser.user_metadata || {};
      const email = authUser.email || m.email || '';
      const newProfile = await createMemberProfile(authUser, {
        fullName: (m.full_name || m.name || email.split('@')[0] || 'New member').trim(),
        email, avatar: m.avatar_url || m.picture || '', leadSource: 'Google sign-in'
      });
      if(newProfile) matched=await signInLocallyAs(authUser);
    }
    if (!matched){
      if (!lastSignInArchived){ try { await bnbClient.auth.signOut(); } catch(e){} }
      showUsersSite();
      switchView('login');
      showLoginError(lastSignInArchived
        ? 'This account has been archived. Contact the gym if you\'d like it restored.'
        : 'Signed in, but no member profile was found for that email. Sign up first, or contact your coach.');
      return null;
    }
    clearLoginAttempts();
    setRememberMe(!!opts.remember);
    startSessionClock();
    showToast((created ? 'Account created — welcome, ' : 'Welcome back, ') + (matched.fullName || '').split(' ')[0] + '!');
    routeAfterAuth(matched);
    return matched;
  }

  // Google and emailed links leave the page and come back. What was being
  // done is kept here (with "Keep me signed in") so the return is handled
  // as a sign-in, not as a password reset. Good for an hour.
  const AUTH_RETURN_KEY = 'bnb-auth-return';
  function rememberAuthReturn(kind){
    const rem = document.getElementById('usr-li-remember');
    try { localStorage.setItem(AUTH_RETURN_KEY, JSON.stringify({ kind, remember: !!(rem && rem.checked), at: Date.now() })); } catch(e){}
  }
  function takeAuthReturn(){
    try {
      const r = JSON.parse(localStorage.getItem(AUTH_RETURN_KEY) || 'null');
      localStorage.removeItem(AUTH_RETURN_KEY);
      return (r && Date.now() - r.at < 60 * 60 * 1000) ? r : null;
    } catch(e){ return null; }
  }
  const authRedirect = () => window.location.origin + window.location.pathname;

  // Google: shown when the google-sign-in switch is on (Admin > Switchboard,
  // via data-feature) AND Google is switched on in Supabase (Authentication >
  // Sign In / Providers > Google).
  (async function showGoogleIfOn(){
    try {
      const res = await fetch(BNB_SUPABASE_URL + '/auth/v1/settings', { headers: { apikey: BNB_SUPABASE_ANON_KEY } });
      const settings = await res.json();
      if (settings && settings.external && settings.external.google)
        document.querySelectorAll('#site-users .auth-google-wrap').forEach(el => { el.hidden = false; });
    } catch(e){}
  })();
  document.querySelectorAll('#usr-li-google, #usr-su-google').forEach(btn=>{
    btn.addEventListener('click', async ()=>{
      const onSignup = btn.id === 'usr-su-google';
      const fail = onSignup ? showSignupError : showLoginError;
      rememberAuthReturn('google');
      btn.disabled = true;
      const { error } = await bnbClient.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: authRedirect() } });
      if (error){ btn.disabled = false; takeAuthReturn(); fail(error.message || 'Could not open Google sign-in.'); }
    });
  });

  // Emailed one-time code (Supabase's Magic Link email; the code shows if
  // its template includes {{ .Token }}, the link works either way).
  let codeEmail = '';
  async function sendLoginCode(){
    const email = document.getElementById('usr-li-email').value.trim();
    document.getElementById('usr-li-error').style.display = 'none';
    if (!EMAIL_RE.test(email)){ showLoginError('Type your email above first, then ask for a code.'); document.getElementById('usr-li-email').focus(); return false; }
    rememberAuthReturn('code');
    const { error } = await bnbClient.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: authRedirect() } });
    // An unknown email errors in Supabase; answer as if sent so the page
    // doesn't reveal who has an account. Only a rate limit is worth saying.
    if (error && /rate limit|too many|security purposes/i.test(error.message || '')){ showLoginError(error.message); return false; }
    codeEmail = email;
    document.getElementById('usr-li-code-sent').textContent = 'If ' + email + ' has an account, an email is on its way with a 6-digit code and a link. Type the code here or open the link in this browser. Check spam too.';
    document.getElementById('usr-li-code-wrap').style.display = '';
    document.getElementById('usr-li-code').value = '';
    document.getElementById('usr-li-code').focus();
    return true;
  }
  const codeToggle = document.getElementById('usr-li-code-toggle');
  if (codeToggle){
    codeToggle.addEventListener('click', async (e)=>{
      e.preventDefault();
      const was = codeToggle.textContent;
      codeToggle.textContent = 'Sending…';
      try { await sendLoginCode(); } finally { codeToggle.textContent = was; }
    });
    document.getElementById('usr-li-code-resend').addEventListener('click', async (e)=>{
      e.preventDefault();
      if (await sendLoginCode()) showToast('New code sent.');
    });
    const verifyCode = async ()=>{
      const token = document.getElementById('usr-li-code').value.replace(/\s/g, '');
      if (!/^\d{6}$/.test(token)){ showLoginError('Enter the 6-digit code from the email.'); return; }
      const btn = document.getElementById('usr-li-code-btn');
      btn.disabled = true; btn.textContent = 'Checking…';
      const { data, error } = await bnbClient.auth.verifyOtp({ email: codeEmail, token, type: 'email' });
      btn.disabled = false; btn.textContent = 'Log In With Code';
      if (error){ recordFailedLogin(); showLoginError("That code didn't work — it may have expired. Send a new one."); return; }
      const ret = takeAuthReturn();
      document.getElementById('usr-li-code-wrap').style.display = 'none';
      await finishSignIn(data.user, { remember: ret ? ret.remember : document.getElementById('usr-li-remember').checked });
    };
    document.getElementById('usr-li-code-btn').addEventListener('click', verifyCode);
    document.getElementById('usr-li-code').addEventListener('keydown', (e)=>{ if (e.key === 'Enter') verifyCode(); });
  }

  /* Back from Google, or from an emailed sign-in link. Runs before the
     password-reset check, which would otherwise take a sign-in link
     (type=magiclink) for "choose a new password". */
  // Synchronous on purpose: supabase-js clears the #access_token=… part
  // of the address once it has read it.
  function detectAuthReturn(){
    const hash = window.location.hash, query = window.location.search;
    const landed = /access_token=|error_description=/.test(hash) || /[?&](code|error_description)=/.test(query);
    if (!landed || /type=recovery/.test(hash)) return null;
    const ret = takeAuthReturn();
    if (!ret) return null;
    ret.params = new URLSearchParams(hash.slice(1) + '&' + query.slice(1));
    return ret;
  }
  async function finishAuthReturn(ret){
    const params = ret.params;
    if (params.get('error_description')){
      history.replaceState(null, '', window.location.pathname);
      showUsersSite(); switchView('login');
      showLoginError((ret.kind === 'google' ? 'Google sign-in didn\'t finish: ' : 'That link didn\'t work: ') + params.get('error_description').replace(/\+/g, ' '));
      return true;
    }
    // getSession waits for supabase-js to read the tokens from the address.
    const { data } = await bnbClient.auth.getSession();
    const session = data && data.session;
    if (window.location.hash || window.location.search) history.replaceState(null, '', window.location.pathname);
    if (!session){
      showUsersSite(); switchView('login');
      showLoginError('Could not finish signing in. Please try again.');
      return true;
    }
    await finishSignIn(session.user, { remember: ret.remember, create: ret.kind === 'google' });
    return true;
  }
  document.getElementById('usr-li-password').addEventListener('keydown', (e)=>{
    if (e.key === 'Enter') attemptLogin();
  });

  /* ---- Log Out — shared by the profile card's button and the top-nav
     account menu, so there's exactly one place this logic lives. ---- */
  async function performLogout(){
    await bnbClient.auth.signOut();
    selfId = null;
    saveSelfId('');
    setRememberMe(false);
    clearCookie(SESSION_COOKIE);
    if (sessionExpiryTimer) { clearTimeout(sessionExpiryTimer); sessionExpiryTimer = null; }
    showToast('Logged out.');
    switchView('login');
    onAuthStateChanged();
    if (typeof window.switchSite === 'function') window.switchSite('gym');
    if (typeof window.switchTab === 'function') window.switchTab('overview');
  }
  window.bnbLogout = performLogout;

  /* ---- Log Out (delegated, since the button is rebuilt on every
     renderProfile() call along with the rest of the profile card) ---- */
  document.getElementById('usr-profile-card').addEventListener('click', (e)=>{
    if (e.target.id !== 'usr-logout-btn') return;
    performLogout();
  });

  /* ================= MEMBER: FORGOT / RESET PASSWORD ================= */
  // Behind the 'forgot-password' switch (Admin > Switchboard). Step 1
  // checks the email has an account (password_help_lookup, sql/76); step 2
  // offers an emailed reset link, an emailed one-time code, or asking the
  // admins (who answer with Set temporary password in Admin > Users).
  const RESET_NOTICES = {
    link: 'You followed a password reset link — choose a new password below.',
    code: "You're signed in with your one-time code — choose a new password below.",
    temp: 'Your password was reset by staff — choose your own new password below.'
  };
  // switchSite lives in shell.js, which loads after this file — a reset
  // link is detected at startup, before it exists.
  function showUsersSite(){
    if (typeof window.switchSite === 'function'){ window.switchSite('users'); return; }
    document.addEventListener('DOMContentLoaded', () => { if (window.switchSite) window.switchSite('users'); }, { once: true });
  }
  function openReset(reason){
    document.getElementById('usr-rs-notice').textContent = RESET_NOTICES[reason] || RESET_NOTICES.link;
    showUsersSite();
    switchView('reset');
  }

  let fpEmail = '';
  function fpMessage(kind, msg){
    const errEl = document.getElementById('usr-fp-error');
    const okEl = document.getElementById('usr-fp-success');
    errEl.style.display = 'none'; okEl.style.display = 'none';
    const el = kind === 'error' ? errEl : kind === 'ok' ? okEl : null;
    if (el){ el.textContent = msg; el.style.display = 'block'; }
  }
  function fpShowStep(step){
    document.getElementById('usr-fp-step-email').style.display = step === 'email' ? '' : 'none';
    document.getElementById('usr-fp-step-options').style.display = step === 'options' ? '' : 'none';
    document.getElementById('usr-fp-code-wrap').style.display = 'none';
    document.getElementById('usr-fp-code').value = '';
    fpMessage();
  }
  function openForgot(email, errorMsg){
    document.getElementById('usr-fp-email').value = email || '';
    fpShowStep('email');
    if (errorMsg) fpMessage('error', errorMsg);
    showUsersSite();
    switchView('forgot');
  }
  async function fpBusy(btn, label, fn, labelEl){
    const el = labelEl || btn;
    const was = el.textContent;
    btn.disabled = true; el.textContent = label;
    try { return await fn(); } finally { btn.disabled = false; el.textContent = was; }
  }

  document.getElementById('usr-li-goto-forgot').addEventListener('click', (e)=>{
    e.preventDefault();
    if (window.BNB_FEATURES && !window.BNB_FEATURES.on('forgot-password')) return;
    openForgot(document.getElementById('usr-li-email') ? document.getElementById('usr-li-email').value.trim() : '');
  });
  document.getElementById('usr-fp-goto-login').addEventListener('click', (e)=>{
    e.preventDefault();
    switchView('login');
  });
  document.getElementById('usr-fp-change-email').addEventListener('click', (e)=>{
    e.preventDefault();
    fpShowStep('email');
  });

  document.getElementById('usr-fp-continue-btn').addEventListener('click', async (e)=>{
    const email = document.getElementById('usr-fp-email').value.trim();
    if (!email){ fpMessage('error', 'Enter your email.'); return; }
    fpMessage();
    const { data, error } = await fpBusy(e.currentTarget, 'Checking…',
      () => bnbClient.rpc('password_help_lookup', { p_email: email }));
    if (error){ fpMessage('error', error.message || 'Could not check that email — try again.'); return; }
    // The lookup never says whether the email has an account (sql/113), so
    // nobody can use this page to find out who's a member.
    fpEmail = email;
    document.getElementById('usr-fp-found-email').textContent = email;
    fpShowStep('options');
  });

  document.querySelectorAll('#usr-fp-step-options .fp-option').forEach(btn=>{
    btn.addEventListener('click', async ()=>{
      const how = btn.dataset.fp;
      const redirectTo = window.location.origin + window.location.pathname;
      fpMessage();
      document.getElementById('usr-fp-code-wrap').style.display = 'none';
      if (how === 'link'){
        // Supabase appends #...type=recovery to redirectTo; see
        // checkForPasswordRecovery below.
        const { error } = await fpBusy(btn, 'Sending…',
          () => bnbClient.auth.resetPasswordForEmail(fpEmail, { redirectTo }), btn.querySelector('.fp-option-title'));
        if (error){ fpMessage('error', error.message || 'Could not send the email — try again, or ask an admin.'); return; }
        fpMessage('ok', 'If ' + fpEmail + ' has an account, a reset link is on its way. It can take a few minutes; check your spam folder too. Nothing after 15 minutes? Check the spelling, or ask at the front desk.');
      } else if (how === 'code'){
        // The code is in the email only if Supabase's Magic Link template
        // includes {{ .Token }}; if it only has the link, following it lands
        // on the reset view too (type=magiclink below).
        const { error } = await fpBusy(btn, 'Sending…',
          () => bnbClient.auth.signInWithOtp({ email: fpEmail, options: { shouldCreateUser: false, emailRedirectTo: redirectTo } }), btn.querySelector('.fp-option-title'));
        // An unknown email comes back as an error from Supabase; answer the same
        // way as a sent code so the page doesn't reveal who has an account.
        if (error && /rate limit|too many/i.test(error.message || '')){ fpMessage('error', error.message); return; }
        document.getElementById('usr-fp-code-wrap').style.display = '';
        document.getElementById('usr-fp-code').focus();
        fpMessage('ok', 'If ' + fpEmail + ' has an account, a code is on its way. It can take a few minutes; check your spam folder too.');
      } else if (how === 'admin'){
        const { error } = await fpBusy(btn, 'Sending…',
          () => bnbClient.rpc('request_password_help', { p_email: fpEmail }), btn.querySelector('.fp-option-title'));
        if (error){ fpMessage('error', error.message || 'Could not reach the admins — ask at the front desk.'); return; }
        fpMessage('ok', "If that email has an account, the admins have been told. One of them will set a temporary password and let you know — you'll choose your own when you log in with it.");
      }
    });
  });

  document.getElementById('usr-fp-code-btn').addEventListener('click', async (e)=>{
    const token = document.getElementById('usr-fp-code').value.replace(/\s/g, '');
    if (!/^\d{6}$/.test(token)){ fpMessage('error', 'Enter the 6-digit code from the email.'); return; }
    const { error } = await fpBusy(e.currentTarget, 'Checking…',
      () => bnbClient.auth.verifyOtp({ email: fpEmail, token, type: 'email' }));
    if (error){ fpMessage('error', error.message || 'That code didn\'t work — it may have expired. Send a new one.'); return; }
    openReset('code');
  });

  /* ---- Admin: send a real password reset email for whichever member is
     currently open in the edit panel, instead of the old fake text field
     that just wrote a cosmetic string and never touched real auth. ---- */
  bnbEl('usr-f-password-reset-btn').addEventListener('click', async ()=>{
    const email = bnbEl('usr-f-email').value.trim();
    const statusEl = bnbEl('usr-f-password-reset-status');
    if (!email){ statusEl.textContent = 'Enter an email for this member first.'; statusEl.style.color = '#e0736a'; return; }

    const btn = bnbEl('usr-f-password-reset-btn');
    btn.disabled = true; btn.textContent = 'Sending…';
    statusEl.textContent = '';

    const { error } = await bnbClient.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + window.location.pathname
    });

    btn.disabled = false; btn.textContent = 'Send Password Reset Email';

    if (error){
      statusEl.textContent = error.message || 'Could not send reset email — try again.';
      statusEl.style.color = '#e0736a';
      return;
    }
    statusEl.textContent = 'Reset link sent to ' + email + '.';
    statusEl.style.color = 'var(--accent)';
  });

  /* ---- Admin: set a temporary password (sql/76 admin_set_temp_password)
     for a member who can't get emails, e.g. after they asked for help
     from the Forgot Password screen. They must change it at next log-in. ---- */
  bnbEl('usr-f-temp-pw-btn').addEventListener('click', async ()=>{
    const pw = bnbEl('usr-f-temp-pw').value;
    const statusEl = bnbEl('usr-f-temp-pw-status');
    const u = users.find(x => x.id === editingId);
    const fail = msg => { statusEl.textContent = msg; statusEl.style.color = '#e0736a'; };
    if (!u){ fail('Save this member first.'); return; }
    if (pw.length < 6){ fail('Password must be at least 6 characters.'); return; }

    const btn = bnbEl('usr-f-temp-pw-btn');
    btn.disabled = true; btn.textContent = 'Setting…';
    const { error } = await bnbClient.rpc('admin_set_temp_password', { p_user_id: u.id, p_password: pw });
    btn.disabled = false; btn.textContent = 'Set';

    if (error){ fail(error.message || 'Could not set the password — try again.'); return; }
    u.tempPassword = true;
    bnbEl('usr-f-temp-pw').value = '';
    statusEl.textContent = 'Temporary password set for ' + (u.fullName || u.email) + '. Tell them in person; they\'ll choose their own at next log-in.';
    statusEl.style.color = 'var(--accent)';
  });

  /* ---- Admin: turn off a member's two-step sign-in (sql/140) when
     they've lost their phone, after checking it's really them. ---- */
  const twoStepBtn = document.getElementById('usr-f-two-step-btn');
  if (twoStepBtn) twoStepBtn.addEventListener('click', async ()=>{
    const u = users.find(x => x.id === editingId), statusEl = document.getElementById('usr-f-two-step-status');
    if (!u) return;
    if (!confirm('Turn off two-step sign-in for ' + (u.fullName || u.email) + '? Only do this once you\'re sure it\'s really them (in person, or a call to their number on file). They\'ll sign in with just their password until they turn it on again.')) return;
    twoStepBtn.disabled = true;
    const { data, error } = await bnbClient.rpc('admin_reset_two_step', { p_user: u.id });
    twoStepBtn.disabled = false;
    statusEl.textContent = error ? (error.message || 'Could not do that.') : data ? 'Two-step sign-in is off for ' + (u.fullName || u.email) + '. They\'ve been told.' : 'They didn\'t have two-step sign-in on.';
  });

  document.getElementById('usr-rs-save-btn').addEventListener('click', async ()=>{
    const p1 = document.getElementById('usr-rs-password').value;
    const p2 = document.getElementById('usr-rs-password2').value;
    const errEl = document.getElementById('usr-rs-error');
    errEl.style.display = 'none';

    const pwIssue = pwProblem(p1, '');
    if (pwIssue){ errEl.textContent = pwIssue; errEl.style.display = 'block'; return; }
    if (p1 !== p2){ errEl.textContent = 'Passwords do not match.'; errEl.style.display = 'block'; return; }

    const btn = document.getElementById('usr-rs-save-btn');
    btn.disabled = true; btn.textContent = 'Saving…';

    const { data, error } = await bnbClient.auth.updateUser({ password: p1 });

    btn.disabled = false; btn.textContent = 'Save New Password';

    if (error){
      errEl.textContent = error.message || 'Could not update password — the reset link may have expired.';
      errEl.style.display = 'block';
      return;
    }

    document.getElementById('usr-rs-password').value = '';
    document.getElementById('usr-rs-password2').value = '';
    resetPwHints();
    showToast('Password updated.');

    // No longer on an admin-set temporary password (sql/76).
    await bnbClient.rpc('clear_temp_password');
    users.filter(u => u.authId === data.user.id).forEach(u => { u.tempPassword = false; });

    // The recovery link already leaves us signed in — go straight to the
    // right landing view instead of asking for the new password again.
    const matched = await signInLocallyAs(data.user);
    if (matched) { startSessionClock(); routeAfterAuth(matched); }
    else document.querySelector('#usr-mode-switch button[data-mode="login"]').click();
  });

  /* Detect a password-recovery redirect (Supabase appends
     #access_token=...&type=recovery to the URL after the emailed link is
     clicked) and land the user straight on the "set new password" view. */
  function checkForPasswordRecovery(){
    const hash = window.location.hash;
    if (hash.includes('type=recovery')){ openReset('link'); return true; }
    // One-time code email followed as a link instead of typing the code.
    if (hash.includes('type=magiclink')){ openReset('code'); return true; }
    // Expired or already-used link: say so instead of silently landing home.
    if (hash.includes('error_code=otp_expired') || (hash.includes('error=') && hash.includes('error_description='))){
      history.replaceState(null, '', window.location.pathname);
      const msg = 'That link has expired or was already used.';
      if (window.BNB_FEATURES && window.BNB_FEATURES.on('forgot-password')){
        openForgot('', msg + ' Enter your email to get a new one.');
      } else {
        showUsersSite();
        switchView('login');
        showLoginError(msg + ' Ask at the front desk for help.');
      }
      return true;
    }
    return false;
  }

  /* ---- selfId is read from localStorage synchronously at script init
     (see loadSelfId above), long before this async check runs — so on a
     refresh where the visitor is NOT actually still signed in (expired
     inactivity cookie, or the Supabase session itself is gone), that
     leftover selfId would otherwise keep the nav/account menu painted as
     "signed in" until some gated action quietly fails against a dead
     session and forces a re-login. Clearing it here keeps the visible UI
     honest about auth state the moment we know better. ---- */
  function clearLocalSignIn(){
    selfId = null;
    saveSelfId('');
    if (sessionExpiryTimer) { clearTimeout(sessionExpiryTimer); sessionExpiryTimer = null; }
    onAuthStateChanged();
  }

  /* ---- Restore session on page load, so a refresh doesn't log you out —
     but only within the 30-minute inactivity window. Supabase's own client
     will happily keep refreshing its auth token forever, so the expiry
     cookie is what actually caps how long an idle login lasts: no cookie
     (missing or past its window) means we tear down any lingering
     Supabase session instead of restoring it. ---- */
  window.bnbSessionReady = (async function restoreSession(){
    const authReturn = detectAuthReturn();
    if (authReturn){ await finishAuthReturn(authReturn); return; } // Google / emailed sign-in link
    if (checkForPasswordRecovery()) return; // reset view handles its own flow
    if (!hasValidSessionCookie()){
      try { await bnbClient.auth.signOut(); } catch(e){}
      clearCookie(SESSION_COOKIE);
      clearLocalSignIn();
      return;
    }
    const { data } = await bnbClient.auth.getSession();
    const session = data && data.session;
    if (!session) { clearCookie(SESSION_COOKIE); clearLocalSignIn(); return; }
    const matched = await signInLocallyAs(session.user);
    if (matched){
      const remaining = Number(getCookie(SESSION_COOKIE)) - Date.now();
      armSessionExpiryTimer(Math.max(remaining, 0));
      onAuthStateChanged();
    } else {
      clearLocalSignIn();
    }
  })();


  /* ================= MEMBER: MY PROFILE ================= */
  // One page of cards, phone-first (sql/139):
  //   you (photo, streak, quick actions) · finish your profile · membership
  //   · your coach · points · about you · account & security · privacy & data.
  const GOAL_CHIPS = ['Lose fat', 'Build muscle', 'Get stronger', 'Improve fitness', 'Mobility & flexibility', 'Train for a sport', 'Feel better, less stress'];
  const TIME_CHIPS = ['Early morning', 'Late morning', 'Lunchtime', 'Afternoon', 'Evening', 'Weekends'];
  const RELATIONS = ['Partner', 'Parent', 'Sibling', 'Child', 'Friend', 'Other'];
  let profileOpenSection = null;   // re-open the section that was being edited
  function initials(name){ return String(name || '?').trim().split(/\s+/).slice(0, 2).map(function(w){ return w.charAt(0).toUpperCase(); }).join(''); }
  function kshText(n){ return window.BNB_CURRENCY ? window.BNB_CURRENCY.format(Number(n) || 0, { short: true }) : 'KSh ' + Math.round(Number(n) || 0).toLocaleString('en-US'); }
  // What's missing, and why it matters.
  function profileChecklist(u){
    return [
      { done: !!u.avatar, label: 'Add a photo', why: 'So your coach and the desk know you at a glance.', go: 'photo' },
      { done: !!(u.phone && u.phone.replace(/\D/g, '').length >= 9), label: 'Add your phone number', why: 'Your door PIN works with your phone number, and the gym can reach you.', go: 'personal' },
      { done: !!u.dob, label: 'Add your date of birth', why: 'Your coach sets training and heart-rate zones by age.', go: 'personal' },
      { done: !!(u.goals && u.goals.trim()), label: 'Say what you\'re training for', why: 'Your program and meal plan are built around it.', go: 'training' },
      { done: !!(u.ecName && u.ecPhone), label: 'Add an emergency contact', why: 'Who we call if anything happens while you train.', go: 'emergency' },
      { done: !!u.trainerId, label: 'Choose your coach', why: 'Someone to plan with and ask questions.', go: 'coach' }
    ];
  }

  function renderProfile(){
    const u = users.find(x=>x.id===selfId);
    const card = document.getElementById('usr-profile-card');
    if (!u){ card.innerHTML = '<div class="empty-msg">Member not found.</div>'; return; }
    const first = (u.fullName || '').trim().split(/\s+/)[0] || 'there';
    const checks = profileChecklist(u), done = checks.filter(function(c){ return c.done; }).length;
    const pct = Math.round(done / checks.length * 100);
    const end = u.contractEnd ? new Date(u.contractEnd + 'T00:00:00') : null;
    const daysLeft = end ? Math.ceil((end - new Date(TODAY + 'T00:00:00')) / 86400000) : null;
    const statusWords = { active: 'Active', hold: 'Frozen', overdue: 'Payment due', cancelled: 'Cancelled', pending: 'Being set up' };

    card.innerHTML = `
      <section class="pf-hero">
        <div class="pf-avatar">
          ${u.avatar ? `<img src="${escAttr(u.avatar)}" alt="Your photo">` : `<span class="pf-initials" aria-hidden="true">${esc(initials(u.fullName))}</span>`}
          <label class="pf-avatar-btn" title="Change your photo"><input type="file" accept="image/*" id="pf-photo" hidden><span aria-hidden="true">📷</span><span class="sr-only">Change your photo</span></label>
        </div>
        <div class="pf-who">
          <h2>Hi, ${esc(first)}</h2>
          <div class="pf-sub">Member since ${esc(fmtDate(u.createdAt))} · <span class="status-pill ${esc(u.mstatus)}">${esc(statusWords[u.mstatus] || u.mstatus || '—')}</span></div>
        </div>
      </section>
      <div class="pf-stats" id="usr-profile-stats"></div>
      <div class="checkin-btn-row pf-actions"><button class="btn2 primary small" id="usr-self-checkin-btn">Check In Today</button></div>

      ${window.MemberProfile?'<section class="pf-card" id="mp-snapshot"><div class="pf-card-head"><h3>My training</h3></div><p>'+esc(u.goals||'Choose a fitness goal to get started.')+'</p><div class="pf-row-btns"><button class="btn2 small" data-pf-go="personal">Personal details</button><button class="btn2 small" data-pf-go="training">Edit goals</button></div><div id="mp-body"></div></section>':''}
      ${pct < 100 ? `<section class="pf-card pf-finish">
        <div class="pf-card-head"><h3>Finish your profile</h3><span class="pf-pct">${pct}%</span></div>
        <div class="pf-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div>
        <ul class="pf-checklist">${checks.filter(function(c){ return !c.done; }).map(function(c){
          return `<li><button type="button" class="pf-check" data-pf-go="${c.go}"><b>${esc(c.label)}</b><span>${esc(c.why)}</span></button></li>`;
        }).join('')}</ul>
      </section>` : ''}

      <section class="pf-card" id="pf-membership">
        <div class="pf-card-head"><h3>Membership</h3></div>
        <div class="pf-grid">
          <div><span class="pf-k">Plan</span><span class="pf-v">${esc(u.plan || 'Not set yet')}</span></div>
          <div><span class="pf-k">${daysLeft !== null && daysLeft < 0 ? 'Ended' : 'Renews / ends'}</span><span class="pf-v">${end ? esc(fmtDate(u.contractEnd)) + (daysLeft !== null && daysLeft >= 0 ? ` <small>(${daysLeft} day${daysLeft === 1 ? '' : 's'})</small>` : '') : '—'}</span></div>
          <div><span class="pf-k">Session credits</span><span class="pf-v">${Number(u.credits || 0)}</span></div>
          <div><span class="pf-k">Balance</span><span class="pf-v ${Number(u.balance) > 0 ? 'pf-owe' : ''}">${Number(u.balance) > 0 ? esc(kshText(u.balance)) + ' due' : 'All paid'}</span></div>
        </div>
        <div class="pf-row-btns">
          ${Number(u.balance) > 0 ? '<button type="button" class="btn2 primary small" id="pf-pay">Pay now</button>' : ''}
          ${window.MemberProfile?'<button class="btn2 small" id="mp-renew">Join or renew</button>':''}
          <button type="button" class="btn2 small" id="pf-billing">Invoices &amp; payments</button>
        </div>
        ${window.MemberProfile?'<p class="pf-note">Auto-renew · '+(u.autoRenew?'On':'Off')+'</p><div id="mp-statement" hidden></div>':''}
        <p class="pf-note">Your plan and dates are set by the front desk. Going away or injured? Use <b>Freeze membership</b> in your quick actions above instead of cancelling.</p>
      </section>

      <section class="pf-card" id="pf-coach"><div class="pf-card-head"><h3>Your coach</h3></div><div class="pf-coach-body">Loading…</div></section>

      <section class="pf-card points-block" id="usr-points-block">
        <div class="pf-card-head"><h3>Points &amp; rewards</h3></div>
        <div class="points-head">
          <div class="points-balance"><span id="usr-points-balance">…</span> <span class="lbl">points</span></div>
          <button class="btn2 small" id="usr-points-redeem-btn" disabled>Redeem 500 for a free PT session</button>
        </div>
        <div class="pf-bar pf-bar-sm"><span id="pf-points-bar" style="width:0%"></span></div>
        <div class="field-hint" style="margin:6px 0 0;" id="pf-points-next">Earn 10 for every check-in, plus bonuses at 7, 30 and 90-day streaks. <a href="#" id="usr-points-explainer-link">How it works</a></div>
        <div class="points-history" id="usr-points-history"></div>
      </section>

      <section class="pf-card" id="pf-about">
        <div class="pf-card-head"><h3>About you</h3><button type="button" class="btn2 small" id="usr-profile-edit-btn">Edit</button></div>
        <div class="tab-bar pf-tabs" id="usr-profile-tab-bar" role="tablist">
          <button class="active" data-ptab="personal" type="button" role="tab">Personal</button>
          <button data-ptab="training" type="button" role="tab">Training</button>
          <button data-ptab="health" type="button" role="tab">Health</button>
          <button data-ptab="emergency" type="button" role="tab">Emergency</button>
        </div>
        <div class="profile-locked" id="usr-profile-details">
          <div class="tab-pane active" id="usr-profile-tab-personal">
            <div class="field-row2">
              <div class="field"><label for="usr-p-fullname">Full name</label><input type="text" id="usr-p-fullname" autocomplete="name" value="${escAttr(u.fullName)}"></div>
              <div class="field"><label for="usr-p-phone">Phone</label><input type="tel" id="usr-p-phone" autocomplete="tel" placeholder="07XX XXX XXX" value="${escAttr(u.phone)}"></div>
            </div>
            <div class="field-row2">
              <div class="field"><label for="usr-p-dob">Date of birth</label><input type="date" id="usr-p-dob" value="${escAttr(u.dob)}"></div>
              <div class="field"><label for="usr-p-address">Area you live in</label><input type="text" id="usr-p-address" autocomplete="street-address" placeholder="e.g. Kilimani, Nairobi" value="${escAttr(u.address)}"></div>
            </div>
          </div>
          <div class="tab-pane" id="usr-profile-tab-training">
            <div class="field"><label>Experience</label>
              <div class="pf-seg" id="usr-p-experience" role="radiogroup">${['beginner', 'intermediate', 'advanced'].map(function(l){
                return `<button type="button" role="radio" data-val="${l}" aria-checked="${(u.experience || 'beginner') === l}" class="${(u.experience || 'beginner') === l ? 'on' : ''}">${l.charAt(0).toUpperCase() + l.slice(1)}</button>`; }).join('')}</div>
              <div class="field-hint">New to lifting? Beginner is perfect: your coach starts you where you are.</div></div>
            <div class="field"><label for="usr-p-goals">What are you training for?</label>
              <div class="pf-chips" data-chips-for="usr-p-goals">${GOAL_CHIPS.map(function(g){ return `<button type="button" class="pf-chip" data-chip="${escAttr(g)}">${esc(g)}</button>`; }).join('')}</div>
              <textarea id="usr-p-goals" rows="2" placeholder="Tap above, or say it in your own words">${esc(u.goals)}</textarea></div>
            <div class="field"><label for="usr-p-preftime">When do you like to train?</label>
              <div class="pf-chips" data-chips-for="usr-p-preftime">${TIME_CHIPS.map(function(g){ return `<button type="button" class="pf-chip" data-chip="${escAttr(g)}">${esc(g)}</button>`; }).join('')}</div>
              <input type="text" id="usr-p-preftime" value="${escAttr(u.prefTime)}"></div>
          </div>
          <div class="tab-pane" id="usr-profile-tab-health">
            <p class="pf-note pf-private">🔒 Only you and your coach see these. Leave anything blank you'd rather not share.</p>
            <div class="field-row2">
              <div class="field"><label for="usr-p-height">Height (cm)</label><input type="number" inputmode="decimal" min="100" max="250" id="usr-p-height" value="${escAttr(u.height||'')}"></div>
              <div class="field"><label for="usr-p-weight">Weight (kg)</label><input type="number" inputmode="decimal" min="25" max="300" step="0.1" id="usr-p-weight" value="${escAttr(u.weight||'')}"></div>
            </div>
            <div class="field"><label for="usr-p-injury">Injuries, conditions or medication your coach should know about</label><textarea id="usr-p-injury" rows="3" placeholder="e.g. old knee injury, asthma, pregnant…">${esc(u.injury)}</textarea></div>
            <div class="field-hint">Track weight, blood pressure and more over time in Me. The health questions before training are in Me &gt; Screening.</div>
          </div>
          <div class="tab-pane" id="usr-profile-tab-emergency">
            <p class="pf-note">Who should we call if something happens while you're at the gym?</p>
            <div class="field-row2">
              <div class="field"><label for="usr-p-ec-name">Name</label><input type="text" id="usr-p-ec-name" value="${escAttr(u.ecName)}"></div>
              <div class="field"><label for="usr-p-ec-phone">Phone</label><input type="tel" id="usr-p-ec-phone" value="${escAttr(u.ecPhone)}"></div>
            </div>
            <div class="field"><label for="usr-p-ec-relation">They are your…</label><select id="usr-p-ec-relation"><option value="">Choose</option>${RELATIONS.map(function(r){ return `<option${u.ecRelation === r ? ' selected' : ''}>${r}</option>`; }).join('')}</select></div>
          </div>
          <div class="save-row">
            <button class="btn2" id="usr-profile-cancel-btn" type="button" hidden>Cancel</button>
            <button class="btn2 primary" id="usr-profile-save-btn" type="button" hidden>Save</button>
          </div>
        </div>
      </section>

      <section class="pf-card" id="pf-security">
        <div class="pf-card-head"><h3>Account &amp; security</h3></div>
        <div class="pf-line"><div><span class="pf-k">Email (sign-in)</span><span class="pf-v">${esc(u.email)}</span></div><button type="button" class="btn2 small" data-pf-open="email">Change</button></div>
        <div class="pf-form" id="pf-form-email" hidden>
          <div class="field"><label for="pf-new-email">New email</label><input type="email" id="pf-new-email" autocomplete="email"></div>
          <div class="field-hint">We'll send a link to the new address. Your email changes once you open it.</div>
          <div class="pf-row-btns"><button type="button" class="btn2 primary small" id="pf-email-go">Send link</button></div><div class="field-hint" id="pf-email-msg"></div>
        </div>
        <div class="pf-line"><div><span class="pf-k">Password</span><span class="pf-v">••••••••</span></div><button type="button" class="btn2 small" data-pf-open="password">Change</button></div>
        <div class="pf-form" id="pf-form-password" hidden>
          <div class="field-row2">
            <div class="field"><label for="pf-pw1">New password</label><input type="password" id="pf-pw1" autocomplete="new-password"></div>
            <div class="field"><label for="pf-pw2">Again</label><input type="password" id="pf-pw2" autocomplete="new-password"></div>
          </div>
          <div class="field-hint">At least 8 characters, mixing letters with numbers or symbols.</div>
          <div class="pf-row-btns"><button type="button" class="btn2 primary small" id="pf-pw-go">Save password</button></div><div class="field-hint" id="pf-pw-msg"></div>
        </div>
        <div class="pf-line"><div><span class="pf-k">Two-step sign-in</span><span class="pf-v" id="pf-2fa-state">…</span></div><button type="button" class="btn2 small" id="pf-2fa-btn" hidden></button></div>
        <p class="pf-note" id="pf-2fa-note">A 6-digit code from an authenticator app (Google Authenticator, Microsoft Authenticator, Authy…) as well as your password, so a stolen password isn't enough.</p>
        <div class="pf-row-btns pf-signout">
          <button type="button" class="btn2 small" id="usr-logout-btn">Sign out</button>
          <button type="button" class="btn2 small" id="pf-signout-all">Sign out on all devices</button>
        </div>
        <p class="pf-note">Lost a phone, or signed in somewhere you shouldn't stay signed in? Sign out on all devices, then change your password.</p>
      </section>

      <section class="pf-card" id="pf-privacy">
        <div class="pf-card-head"><h3>Privacy &amp; your data</h3></div>
        <label class="pf-switch"><span><b>Show me on the leaderboard</b><small>Your name and monthly visits, seen by other members.</small></span><input type="checkbox" id="pf-leaderboard"></label>
        <label class="pf-switch"><span><b>Sunday fresh week</b><small>Last week's sessions and a fresh start, Sunday morning.</small></span><input type="checkbox" id="pf-recap"></label>
        <label class="pf-switch"><span><b>Tell my buddies when I've been away</b><small>After 3 days with no training, your accountability group gets a nudge to send you a 💪.</small></span><input type="checkbox" id="pf-share"></label>
        <label class="pf-switch"><span><b>Alerts on this device</b><small>Bookings, messages and reminders, even when the site is closed.</small></span><input type="checkbox" id="pf-push"></label>
        <div class="pf-row-btns">
          <button type="button" class="btn2 small" id="pf-export">Download my data</button>
          <a class="btn2 small" href="privacy.html" target="_blank" rel="noopener">Privacy policy</a>
        </div>
        <p class="pf-note">Download a copy of everything the gym holds about you (one JSON file you can keep or open in any text editor).</p>
        <details class="pf-danger"><summary>Delete my account</summary>
          <p>We'll delete your account and the data in it within 30 days, apart from billing records the law says we keep. The coaching team confirms with you in Chat first.</p>
          <button type="button" class="btn2 small danger" id="pf-delete">Ask to delete my account</button>
        </details>
      </section>
    `;

    // ---- Quick stats ----
    const streak = currentStreak(u.id), visits = visitsThisMonth(u.id), dsl = daysSinceLastVisit(u.id);
    document.getElementById('usr-profile-stats').innerHTML = `
      <div class="stat-card"><div class="num">${streak}${streak >= 7 ? ' 🔥' : ''}</div><div class="lbl">Day streak</div></div>
      <div class="stat-card"><div class="num">${visits}</div><div class="lbl">Visits this month</div></div>
      <div class="stat-card"><div class="num">${dsl===null?'—':dsl}</div><div class="lbl">${dsl===1?'Day since last visit':'Days since last visit'}</div></div>`;
    const selfCheckinBtn = document.getElementById('usr-self-checkin-btn');
    const alreadyToday = checkins.some(c=>c.userId===u.id && c.date===TODAY);
    selfCheckinBtn.disabled = alreadyToday;
    selfCheckinBtn.textContent = alreadyToday ? 'Checked in today ✓' : 'Check in at the door';
    selfCheckinBtn.onclick = ()=>{ if (window.BNB_CHECKIN) window.BNB_CHECKIN.openDoorScan(); };
    // Check-in code, PIN and membership freeze (js/bells-n-barz-checkin.js).
    if (typeof window.bnbProfileExtras === 'function') window.bnbProfileExtras(u);

    // ---- Finish your profile: each item opens the right place ----
    card.querySelectorAll('[data-pf-go]').forEach(function(b){ b.onclick = function(){
      const go = b.dataset.pfGo;
      if (go === 'photo'){ document.getElementById('pf-photo').click(); return; }
      if (go === 'coach'){ document.getElementById('pf-coach').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      openAbout(go, true);
    }; });

    // ---- Photo: square, shrunk, into the person's own folder (sql/139) ----
    document.getElementById('pf-photo').addEventListener('change', async function(){
      const f = this.files && this.files[0];
      if (!f) return;
      try {
        showToast('Uploading your photo…');
        const url = await uploadAvatar(u, f);
        const old = u.avatar;
        u.avatar = url;
        await saveUsers();
        removeOldAvatar(old);
        showToast('Photo updated');
        renderProfile();
      } catch (err){ showToast('Could not upload that photo: ' + (err.message || err)); }
    });

    // ---- Membership ----
    const go = function(tab){ if (typeof window.switchSite === 'function') window.switchSite('gym'); if (typeof window.switchTab === 'function') window.switchTab(tab); };
    document.getElementById('pf-billing').onclick = function(){ go('billing'); };
    const payBtn = document.getElementById('pf-pay');
    if (payBtn) payBtn.onclick = function(){ go('billing'); };

    window.MemberProfile?.mount(u);
    // ---- Coach ----
    renderCoachCard(u);

    // ---- Points ----
    const POINTS_REDEEM_COST = 500;
    fetchPointsLedger(u.id).then(entries => {
      const balance = entries.reduce((sum, e) => sum + e.delta, 0);
      const bal = document.getElementById('usr-points-balance'), btn = document.getElementById('usr-points-redeem-btn');
      if (!bal) return;
      bal.textContent = balance;
      btn.disabled = balance < POINTS_REDEEM_COST;
      document.getElementById('pf-points-bar').style.width = Math.min(100, Math.round(balance / POINTS_REDEEM_COST * 100)) + '%';
      if (balance < POINTS_REDEEM_COST){
        const visitsNeeded = Math.ceil((POINTS_REDEEM_COST - balance) / 10);
        document.getElementById('pf-points-next').insertAdjacentHTML('afterbegin', '<b>' + (POINTS_REDEEM_COST - balance) + ' to go</b> (about ' + visitsNeeded + ' visit' + (visitsNeeded === 1 ? '' : 's') + ') until a free session. ');
      }
      document.getElementById('usr-points-history').innerHTML = entries.length ? entries.slice(0, 5).map(e =>
        `<div class="points-row"><span>${esc(e.reason)}</span><span class="${e.delta<0?'neg':'pos'}">${e.delta>0?'+':''}${e.delta}</span></div>`
      ).join('') : '<div class="empty-msg">No activity yet — check in to start earning.</div>';
    });
    document.getElementById('usr-points-explainer-link').onclick = (e) => { e.preventDefault(); if (typeof window.switchTab === 'function') window.switchTab('points'); };
    document.getElementById('usr-points-redeem-btn').onclick = async function(){
      this.disabled = true;
      try { await redeemPointsForCredit(); showToast('Redeemed! +1 PT session credit'); renderProfile(); }
      catch (err) { showToast(err.message || 'Could not redeem right now.'); this.disabled = false; }
    };

    // ---- About you: read-only until Edit ----
    const details = document.getElementById('usr-profile-details');
    function setEditing(on){
      details.classList.toggle('profile-locked', !on);
      details.querySelectorAll('input, textarea').forEach(el => { el.readOnly = !on; });
      details.querySelectorAll('select, .pf-seg button, .pf-chip').forEach(el => { el.disabled = !on; });
      document.getElementById('usr-profile-edit-btn').hidden = on;
      document.getElementById('usr-profile-cancel-btn').hidden = !on;
      document.getElementById('usr-profile-save-btn').hidden = !on;
    }
    function openAbout(tab, edit){
      const b = document.querySelector('#usr-profile-tab-bar [data-ptab="' + tab + '"]');
      if (b) b.click();
      if (edit) setEditing(true);
      document.getElementById('pf-about').scrollIntoView({ behavior: 'smooth', block: 'start' });
      const firstInput = document.querySelector('#usr-profile-tab-' + tab + ' input, #usr-profile-tab-' + tab + ' textarea');
      if (edit && firstInput) setTimeout(function(){ firstInput.focus(); }, 300);
    }
    document.querySelectorAll('#usr-profile-tab-bar button').forEach(b=>{
      b.addEventListener('click', ()=>{
        document.querySelectorAll('#usr-profile-tab-bar button').forEach(x=>{ x.classList.toggle('active', x===b); x.setAttribute('aria-selected', x===b); });
        document.querySelectorAll('#usr-profile-details .tab-pane').forEach(pane=> pane.classList.toggle('active', pane.id === 'usr-profile-tab-' + b.dataset.ptab));
      });
    });
    details.querySelectorAll('.pf-seg button').forEach(function(b){ b.onclick = function(){
      details.querySelectorAll('.pf-seg button').forEach(function(x){ x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); });
    }; });
    // Chips add (or remove) a phrase in the box next to them.
    details.querySelectorAll('.pf-chips').forEach(function(box){
      const input = document.getElementById(box.dataset.chipsFor);
      const sync = function(){ box.querySelectorAll('.pf-chip').forEach(function(c){ c.classList.toggle('on', input.value.toLowerCase().indexOf(c.dataset.chip.toLowerCase()) !== -1); }); };
      box.querySelectorAll('.pf-chip').forEach(function(c){ c.onclick = function(){
        const parts = input.value.split(',').map(function(s){ return s.trim(); }).filter(Boolean);
        const i = parts.findIndex(function(p){ return p.toLowerCase() === c.dataset.chip.toLowerCase(); });
        if (i >= 0) parts.splice(i, 1); else parts.push(c.dataset.chip);
        input.value = parts.join(', ');
        sync();
      }; });
      input.addEventListener('input', sync);
      sync();
    });
    document.getElementById('usr-profile-edit-btn').onclick = function(){ setEditing(true); };
    document.getElementById('usr-profile-cancel-btn').onclick = function(){ profileOpenSection = 'about'; renderProfile(); };
    document.getElementById('usr-profile-save-btn').onclick = async function(){
      const v = id => document.getElementById(id).value.trim();
      const phone = v('usr-p-phone'), ecPhone = v('usr-p-ec-phone');
      if (phone && phone.replace(/\D/g, '').length < 9){ alert('That phone number looks too short.'); return; }
      if (ecPhone && ecPhone.replace(/\D/g, '').length < 9){ alert('The emergency contact\'s number looks too short.'); return; }
      const h = v('usr-p-height'), w = v('usr-p-weight');
      if (h && (Number(h) < 100 || Number(h) > 250)){ alert('Height is in centimetres, e.g. 172.'); return; }
      if (w && (Number(w) < 25 || Number(w) > 300)){ alert('Weight is in kilograms, e.g. 68.'); return; }
      u.fullName = v('usr-p-fullname') || u.fullName;
      u.phone = phone; u.dob = v('usr-p-dob'); u.address = v('usr-p-address');
      u.height = h; u.weight = w;
      const exp = details.querySelector('.pf-seg button.on');
      u.experience = exp ? exp.dataset.val : (u.experience || 'beginner');
      u.goals = v('usr-p-goals'); u.injury = v('usr-p-injury'); u.prefTime = v('usr-p-preftime');
      u.ecName = v('usr-p-ec-name'); u.ecPhone = ecPhone;
      if (u.ecRelation !== undefined) u.ecRelation = v('usr-p-ec-relation');
      this.disabled = true;
      await saveUsers();
      showToast('Saved');
      profileOpenSection = 'about';
      renderProfile();
    };
    setEditing(false);

    // ---- Account & security ----
    card.querySelectorAll('[data-pf-open]').forEach(function(b){ b.onclick = function(){
      const f = document.getElementById('pf-form-' + b.dataset.pfOpen);
      f.hidden = !f.hidden;
      if (!f.hidden){ const i = f.querySelector('input'); if (i) i.focus(); }
    }; });
    document.getElementById('pf-email-go').onclick = async function(){
      const email = document.getElementById('pf-new-email').value.trim().toLowerCase(), msg = document.getElementById('pf-email-msg');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){ msg.textContent = 'That email doesn\'t look right.'; return; }
      if (email === String(u.email).toLowerCase()){ msg.textContent = 'That\'s already your email.'; return; }
      this.disabled = true;
      const { error } = await bnbClient.auth.updateUser({ email: email });
      this.disabled = false;
      msg.textContent = error ? (error.message || 'Could not change it right now.') : 'Check ' + email + ' (and your current inbox) for a confirmation link.';
    };
    document.getElementById('pf-pw-go').onclick = async function(){
      const p1 = document.getElementById('pf-pw1').value, p2 = document.getElementById('pf-pw2').value, msg = document.getElementById('pf-pw-msg');
      const issue = pwProblem(p1, u.email);
      if (issue){ msg.textContent = issue; return; }
      if (p1 !== p2){ msg.textContent = 'The two passwords don\'t match.'; return; }
      this.disabled = true;
      const { error } = await bnbClient.auth.updateUser({ password: p1 });
      this.disabled = false;
      if (error){ msg.textContent = /reauth|recent/i.test(error.message || '') ? 'For your safety, sign out and back in, then change your password straight away.' : (error.message || 'Could not change it right now.'); return; }
      document.getElementById('pf-pw1').value = ''; document.getElementById('pf-pw2').value = '';
      msg.textContent = 'Password changed.';
      showToast('Password changed');
    };
    loadTwoStep();
    document.getElementById('pf-signout-all').onclick = async function(){
      if (!confirm('Sign out on every phone and computer, including this one?')) return;
      await bnbClient.auth.signOut({ scope: 'global' }).catch(function(){});
      performLogout();
    };

    // ---- Privacy & your data ----
    loadPrivacy(u);
    document.getElementById('pf-export').onclick = async function(){
      this.disabled = true;
      const { data, error } = await bnbClient.rpc('export_my_data');
      this.disabled = false;
      if (error){ showToast(error.message || 'Could not prepare your data right now.'); return; }
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'bells-n-barz-my-data-' + TODAY + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function(){ URL.revokeObjectURL(a.href); }, 2000);
      showToast('Your data is downloading.');
    };
    document.getElementById('pf-delete').onclick = async function(){
      if (!confirm('Ask the gym to delete your account and its data? The coaching team will confirm with you in Chat first.')) return;
      const { error } = await bnbClient.rpc('send_message', { p_member_id: u.id, p_body: 'ACCOUNT DELETION REQUEST: please delete my account (' + u.email + ') and its data.' });
      if (error){ showToast(error.message || 'Could not send that. Ask at the front desk.'); return; }
      showToast('Request sent. The coaching team will confirm in Chat.');
    };

    if (profileOpenSection === 'about'){ document.getElementById('pf-about').scrollIntoView({ block: 'start' }); }
    profileOpenSection = null;
  }

  // Shrinks to a 512 px square (centre-cropped JPEG) and uploads it to
  // avatars/<user id>/ (sql/139). Returns the public link.
  async function uploadAvatar(u, file){
    if (!/^image\//.test(file.type)) throw new Error('that file isn\'t a picture');
    const bmp = await createImageBitmap(file).catch(function(){ throw new Error('that picture can\'t be read here; try a JPEG or PNG'); });
    const side = Math.min(bmp.width, bmp.height), size = Math.min(512, side);
    const cv = document.createElement('canvas'); cv.width = size; cv.height = size;
    cv.getContext('2d').drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size);
    const blob = await new Promise(function(r){ cv.toBlob(r, 'image/jpeg', 0.86); });
    const path = u.id + '/' + (window.BNB_UUID ? window.BNB_UUID() : Date.now()) + '.jpg';
    const { error } = await bnbClient.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg' });
    if (error) throw error;
    return bnbClient.storage.from('avatars').getPublicUrl(path).data.publicUrl;
  }
  function removeOldAvatar(url){
    const m = /\/storage\/v1\/object\/public\/avatars\/(.+)$/.exec(url || '');
    if (m) bnbClient.storage.from('avatars').remove([decodeURIComponent(m[1])]).catch(function(){});
  }

  // The coach card: photo, bio and specialties (coach_profiles), message
  // them, or choose / change coach (confirmed).
  async function renderCoachCard(u){
    const box = document.querySelector('#pf-coach .pf-coach-body');
    if (!box) return;
    const coaches = (window.BNB_USERS ? window.BNB_USERS.getTrainers() : []).filter(function(c){ return c.status !== 'suspended'; });
    const { data: profs } = await bnbClient.from('coach_profiles').select('user_id, bio, specialties');
    const prof = function(id){ return (profs || []).find(function(p){ return p.user_id === id; }) || {}; };
    const face = function(c){ return c.avatar ? '<img src="' + escAttr(c.avatar) + '" alt="">' : '<span class="pf-initials">' + esc(initials(c.fullName)) + '</span>'; };
    const mine = coaches.find(function(c){ return c.id === u.trainerId; });
    const list = function(){
      return '<div class="pf-coach-list">' + coaches.filter(function(c){ return !mine || c.id !== mine.id; }).map(function(c){
        const p = prof(c.id);
        return '<div class="pf-coach-pick"><div class="pf-coach-face">' + face(c) + '</div><div class="pf-coach-text"><b>' + esc(c.fullName) + '</b>' +
          ((p.specialties || []).length ? '<div class="pf-tags">' + p.specialties.map(function(s){ return '<span>' + esc(s) + '</span>'; }).join('') + '</div>' : '') +
          (p.bio ? '<p>' + esc(p.bio) + '</p>' : '') + '</div><button type="button" class="btn2 small" data-pick-coach="' + escAttr(c.id) + '">Choose</button></div>';
      }).join('') + '</div>';
    };
    if (!box.isConnected) return;
    if (mine){
      const p = prof(mine.id);
      box.innerHTML = '<div class="pf-coach-me"><div class="pf-coach-face big">' + face(mine) + '</div><div class="pf-coach-text"><b>' + esc(mine.fullName) + '</b>' +
        ((p.specialties || []).length ? '<div class="pf-tags">' + p.specialties.map(function(s){ return '<span>' + esc(s) + '</span>'; }).join('') + '</div>' : '') +
        '<p>' + esc(p.bio || 'Your coach plans your training, checks your form and answers your questions.') + '</p></div></div>' +
        '<div class="pf-row-btns"><button type="button" class="btn2 primary small" id="pf-msg-coach">Message ' + esc(mine.fullName.split(' ')[0]) + '</button>' +
        (coaches.length > 1 ? '<button type="button" class="btn2 small" id="pf-change-coach">Change coach</button>' : '') + '</div><div id="pf-coach-others" hidden>' + list() + '</div>';
    } else {
      box.innerHTML = coaches.length ? '<p class="pf-note">Pick the coach you\'d like to work with. You can change later.</p>' + list() : '<p class="pf-note">No coaches are listed yet. Ask at the front desk.</p>';
    }
    const msgBtn = document.getElementById('pf-msg-coach');
    if (msgBtn) msgBtn.onclick = function(){ if (typeof window.switchSite === 'function') window.switchSite('gym'); if (typeof window.switchTab === 'function') window.switchTab('messages'); };
    const changeBtn = document.getElementById('pf-change-coach');
    if (changeBtn) changeBtn.onclick = function(){ const o = document.getElementById('pf-coach-others'); o.hidden = !o.hidden; };
    box.querySelectorAll('[data-pick-coach]').forEach(function(b){ b.onclick = async function(){
      const c = coaches.find(function(x){ return x.id === b.dataset.pickCoach; });
      if (!c || !confirm((mine ? 'Change your coach to ' : 'Choose ') + c.fullName + '?' + (mine ? ' ' + mine.fullName + ' will no longer see your training.' : ''))) return;
      u.trainerId = c.id;
      await saveUsers();
      showToast(c.fullName + ' is now your coach');
      renderProfile();
    }; });
  }

  // Two-step sign-in in My profile: on (with a QR code to scan) or off.
  async function loadTwoStep(){
    const state = document.getElementById('pf-2fa-state'), btn = document.getElementById('pf-2fa-btn');
    if (!state) return;
    // The door kiosk can't enter a code, so its login never has it (sql/141).
    const me = users.find(x => x.id === selfId);
    if (me && (me.roles || []).includes('kiosk')){
      state.textContent = 'Not available for the door kiosk login';
      document.getElementById('pf-2fa-note').textContent = 'The kiosk screen has no way to enter a code, so this login can\'t use two-step sign-in.';
      return;
    }
    const { data, error } = await bnbClient.auth.mfa.listFactors();
    if (error){ state.textContent = 'Not available right now'; return; }
    const on = (data.totp || []).find(f => f.status === 'verified');
    state.innerHTML = on ? '<span style="color:var(--accent-3)">On ✓</span>' : 'Off';
    btn.hidden = false;
    btn.textContent = on ? 'Turn off' : 'Turn on';
    btn.onclick = on ? async function(){
      if (!confirm('Turn off two-step sign-in? Your password alone will sign you in again.')) return;
      const { error } = await bnbClient.auth.mfa.unenroll({ factorId: on.id });
      if (error){ showToast(error.message || 'Could not turn it off.'); return; }
      showToast('Two-step sign-in is off.');
      loadTwoStep();
    } : startTwoStep;
  }
  async function startTwoStep(){
    // Clear any half-finished set-up first.
    let lf;
    try{lf=(await bnbClient.auth.mfa.listFactors()).data}catch{return false}
    for (const f of ((lf && lf.all) || []).filter(f => f.status !== 'verified')) await bnbClient.auth.mfa.unenroll({ factorId: f.id }).catch(()=>{});
    const { data, error } = await bnbClient.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Belle\'s n\' Barz ' + new Date().toISOString().slice(0, 10) });
    if (error){ showToast(error.message || 'Two-step sign-in isn\'t available right now.'); return; }
    const m = window.BNB_UI.modal('Turn on two-step sign-in',
      '<ol class="tsv-steps"><li>Install an authenticator app if you don\'t have one: Google Authenticator, Microsoft Authenticator or Authy.</li>' +
      '<li>In the app, add an account and scan this code:</li></ol>' +
      '<div class="tsv-qr"><img src="' + escAttr(data.totp.qr_code) + '" alt="QR code to scan with your authenticator app"></div>' +
      '<p class="field-hint">Can\'t scan? Type this key instead: <code class="tsv-secret">' + esc(data.totp.secret) + '</code></p>' +
      '<ol class="tsv-steps" start="3"><li>Enter the 6-digit code the app shows:</li></ol>' +
      '<div class="field"><input id="tsv-new" inputmode="numeric" autocomplete="one-time-code" maxlength="6" style="font-size:22px; letter-spacing:.3em; text-align:center;" aria-label="6-digit code"></div>' +
      '<div class="field-hint" id="tsv-new-msg" role="alert"></div><button type="button" class="btn2 primary" id="tsv-new-go">Turn on</button>',
      { onClose: () => loadTwoStep() });
    const input = m.body.querySelector('#tsv-new'), msg = m.body.querySelector('#tsv-new-msg');
    const go = async () => {
      const code = input.value.replace(/\D/g, '');
      if (code.length !== 6){ msg.textContent = 'Enter the 6 digits from the app.'; return; }
      const { error } = await bnbClient.auth.mfa.challengeAndVerify({ factorId: data.id, code });
      if (error){ msg.textContent = 'That code didn\'t work. Codes change every 30 seconds: try the newest one.'; return; }
      m.close();
      showToast('Two-step sign-in is on. Keep your phone safe!');
    };
    m.body.querySelector('#tsv-new-go').onclick = go;
    input.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  }

  // Leaderboard, Sunday recap, buddies and this device's alerts.
  async function loadPrivacy(u){
    const lb = document.getElementById('pf-leaderboard'), recap = document.getElementById('pf-recap'), share = document.getElementById('pf-share'), push = document.getElementById('pf-push');
    const [mp, prefs] = await Promise.all([
      bnbClient.from('member_prefs').select('hide_from_leaderboard').eq('member_id', u.id).maybeSingle(),
      bnbClient.rpc('my_prefs')
    ]);
    if (!lb || !lb.isConnected) return;
    const visible=mp.error?null:await window.BNB_CIRCLE.visibility(mp.data,'hide_from_leaderboard');
    if(!lb.isConnected)return;
    lb.disabled=visible===null;lb.checked=visible===true;
    const row = (prefs.data || [])[0] || {};
    recap.checked = row.weekly_recap !== false;
    share.checked = !!row.share_absence;
    lb.onchange = async function(){
      const { error } = await bnbClient.from('member_prefs').upsert({ member_id: u.id, hide_from_leaderboard: !lb.checked, updated_at: new Date().toISOString() });
      showToast(error ? 'Could not save that.' : lb.checked ? 'You\'re on the leaderboard.' : 'You\'re hidden from the leaderboard.');
    };
    recap.onchange = async function(){ await bnbClient.rpc('set_my_prefs', { p_weekly_recap: recap.checked }); showToast(recap.checked ? 'Sunday recap on.' : 'Sunday recap off.'); };
    share.onchange = async function(){ await bnbClient.rpc('set_my_prefs', { p_share_absence: share.checked }); showToast(share.checked ? 'Your buddies will hear if you\'ve been away.' : 'Your buddies won\'t be told.'); };
    const P = window.BNB_PUSH;
    if (!P || !('Notification' in window)){ push.closest('.pf-switch').hidden = true; return; }
    push.checked = !!P.active;
    push.onchange = async function(){
      try { if (push.checked) await P.turnOn(); else await P.turnOff(); showToast(push.checked ? 'Alerts on for this device.' : 'Alerts off for this device.'); }
      catch (e){ push.checked = !push.checked; showToast(e.message || 'Could not change alerts here.'); }
    };
  }

  /* ================= ADMIN: USERS TABLE ================= */
  function renderRoleChips(){
    // 'archived' isn't a role: it lists archived members (and only it does).
    const roles = ['all', 'member', 'trainer', 'staff', 'admin', 'archived'];
    const bar = document.getElementById('usr-role-filter');
    bar.innerHTML = '';
    roles.forEach(r=>{
      const btn = document.createElement('button');
      btn.textContent = r === 'all' ? 'All Roles' : r === 'archived' ? 'Archived (' + users.filter(isArchived).length + ')' : r.charAt(0).toUpperCase() + r.slice(1);
      btn.className = r === activeRole ? 'active' : '';
      btn.onclick = ()=>{ activeRole = r; renderAdmin(); };
      bar.appendChild(btn);
    });
  }

  document.querySelectorAll('#usr-layout-toggle button').forEach(b=>{
    b.addEventListener('click', ()=>{
      adminLayout = b.dataset.layout;
      document.querySelectorAll('#usr-layout-toggle button').forEach(x=>x.classList.toggle('active', x===b));
      document.getElementById('usr-layout-table').classList.toggle('active', adminLayout==='table');
      document.getElementById('usr-layout-directory').classList.toggle('active', adminLayout==='directory');
      renderAdmin();
    });
  });

  /* ---- Archive instead of delete ----
     A member is referenced by 30+ tables (messages, meal plans, health
     logs, invoices…), so "removing" one archives them: status becomes
     'suspended' — which every server function already excludes — and
     archived_at records when. All their records stay. Archived members
     are hidden from these lists (see the Archived filter), can't sign in
     (signInLocallyAs), and Restore makes them active again. Needs the
     archived_at column from sql/52-member-archive.sql. */
  function isArchived(u){ return !!(u && u.archivedAt); }
  function toggleArchive(u){
    if (u.archivedAt === undefined){
      alert('Archiving needs a database update first: run sql/52-member-archive.sql in the Supabase SQL editor, then reload.');
      return;
    }
    if (isArchived(u)){
      if (!confirm('Restore "' + u.fullName + '"? They become an active member again and can sign in.')) return;
      u.archivedAt = null;
      u.status = 'active';
      showToast(u.fullName + ' restored.');
    } else {
      if (!confirm('Archive "' + u.fullName + '"? They\'ll be hidden from lists and won\'t be able to sign in. All their records are kept, and you can restore them from the Archived filter.')) return;
      u.archivedAt = new Date().toISOString();
      u.status = 'suspended';
      showToast(u.fullName + ' archived.');
    }
    saveUsers();
    renderAdmin();
  }

  function visibleUsers(){
    let visible = activeRole === 'archived' ? users.filter(isArchived) : users.filter(u => !isArchived(u));
    if (activeRole !== 'all' && activeRole !== 'archived') visible = visible.filter(u=>Array.isArray(u.roles) && u.roles.includes(activeRole));
    if (searchTerm){
      const q = searchTerm.toLowerCase();
      visible = visible.filter(u => (u.fullName||'').toLowerCase().includes(q) || (u.email||'').toLowerCase().includes(q));
    }
    visible.sort((a,b)=> (a.fullName||'').localeCompare(b.fullName||''));
    return visible;
  }

  let usrSort = { key: 'fullName', dir: 'asc' };
  function usrSortValue(u, key){
    if (key === 'roles') return (u.roles||[]).slice().sort().join(',');
    if (key === 'balance') return u.balance || 0;
    if (key === 'lastVisit'){ const d = userCheckins(u.id); return d.length ? d[0] : ''; }
    if (key === 'streak') return currentStreak(u.id);
    return (u[key]||'').toString().toLowerCase();
  }
  function applyUsrSort(list, sort){
    return list.slice().sort((a,b)=>{
      const av = usrSortValue(a, sort.key);
      const bv = usrSortValue(b, sort.key);
      if (av < bv) return sort.dir === 'asc' ? -1 : 1;
      if (av > bv) return sort.dir === 'asc' ? 1 : -1;
      return 0;
    });
  }
  function updateUsrSortHeaderUI(rowEl, sort){
    rowEl.querySelectorAll('th[data-sort]').forEach(th=>{
      const active = th.dataset.sort === sort.key;
      th.classList.toggle('sort-active', active);
      const arrow = th.querySelector('.sort-arrow');
      if (arrow) arrow.textContent = active ? (sort.dir === 'asc' ? '▴' : '▾') : '▾';
    });
  }
  document.querySelectorAll('#usr-admin-thead-row th[data-sort]').forEach(th=>{
    th.addEventListener('click', ()=>{
      const key = th.dataset.sort;
      if (usrSort.key === key) usrSort.dir = usrSort.dir === 'asc' ? 'desc' : 'asc';
      else { usrSort.key = key; usrSort.dir = 'asc'; }
      renderAdmin();
    });
  });

  function renderDirectoryGrid(visible){
    const grid = document.getElementById('usr-member-grid');
    grid.innerHTML = visible.map(u=>`
      <div class="member-card">
        <img class="member-avatar" src="${escAttr(u.avatar)}" alt="">
        <div class="member-body">
          <div class="member-name">${esc(u.fullName)}</div>
          <div class="member-email">${esc(u.email)}</div>
          <div class="member-meta">
            ${rolePillsHtml(u.roles)}
            <span class="status-pill ${esc(u.mstatus||u.status)}">${esc(u.mstatus||u.status)}</span>
            <span class="plan-pill">${esc(u.plan||'—')}</span>
          </div>
          <div class="member-joined">Joined ${fmtDate(u.createdAt)}</div>
        </div>
        <div class="card-actions">
          <button class="edit-btn" title="Edit" aria-label="Edit">✎</button>
          <button class="del del-btn" title="${isArchived(u) ? 'Restore' : 'Archive'}" aria-label="${isArchived(u) ? 'Restore' : 'Archive'}">${isArchived(u) ? '↺' : '✕'}</button>
        </div>
      </div>
    `).join('');
    grid.querySelectorAll('.member-card').forEach((card, i)=>{
      const u = visible[i];
      card.querySelector('.edit-btn').onclick = ()=> openEditor(u.id);
      card.querySelector('.del-btn').onclick = ()=> toggleArchive(u);
    });
  }

  function renderAdmin(){
    if (!document.getElementById('tab-users')) return; // Members — Admin is on staff.html only
    renderRoleChips();
    const tbody = document.getElementById('usr-admin-tbody');
    const emptyMsg = document.getElementById('usr-admin-empty');
    tbody.innerHTML = '';

    const visible = visibleUsers();

    document.getElementById('usr-result-count').textContent = visible.length + (visible.length===1 ? ' member' : ' members');

    if (visible.length === 0){
      emptyMsg.style.display='block';
      document.getElementById('usr-member-grid').innerHTML = '';
      return;
    }
    emptyMsg.style.display = 'none';

    if (adminLayout === 'directory'){ renderDirectoryGrid(visible); return; }

    updateUsrSortHeaderUI(document.getElementById('usr-admin-thead-row'), usrSort);
    const sortedVisible = applyUsrSort(visible, usrSort);
    sortedVisible.forEach(u=>{
      const tr = document.createElement('tr');
      const balanceCls = u.balance > 0 ? 'balance-neg' : '';
      const dsl = daysSinceLastVisit(u.id);
      const dslCls = daysSinceBadgeCls(dsl);
      const dates = userCheckins(u.id);
      const lastVisitDate = dates.length ? fmtDate(dates[0]) : '—';
      const dslLabel = dsl === null ? 'No visits yet' : (dsl === 0 ? 'Today' : dsl + 'd ago');
      tr.innerHTML = `
        <td><img class="avatar-sm" src="${escAttr(u.avatar)}" alt=""></td>
        <td><div class="who-cell"><div><div class="name">${esc(u.fullName)}</div><div class="email">${esc(u.email)}</div></div></div></td>
        <td class="mono">${rolePillsHtml(u.roles)}</td>
        <td><span class="status-pill ${esc(u.status)}">${esc(u.status)}</span></td>
        <td>${esc(u.plan||'—')}</td>
        <td class="mono ${balanceCls}">${BNB_CURRENCY.html(u.balance || 0)}</td>
        <td><div class="visit-cell"><span class="mono">${lastVisitDate}</span><span class="days-since ${dslCls}">${dslLabel}</span></div></td>
        <td class="mono">${currentStreak(u.id)}d</td>
        <td><div class="row-actions">
          <button class="edit-btn">Edit</button>
          <button class="del del-btn">${isArchived(u) ? 'Restore' : 'Archive'}</button>
        </div></td>
      `;
      tr.querySelector('.edit-btn').onclick = ()=> openEditor(u.id);
      tr.querySelector('.del-btn').onclick = ()=> toggleArchive(u);
      tbody.appendChild(tr);
    });
  }

  bnbEl('usr-search-input').addEventListener('input', (e)=>{
    searchTerm = e.target.value.trim();
    renderAdmin();
  });

  /* ---------------- ADMIN EDITOR PANEL ---------------- */
  const backdrop = bnbEl('usr-panel-backdrop');

  document.querySelectorAll('#usr-tab-bar button').forEach(b=>{
    b.addEventListener('click', ()=>{
      document.querySelectorAll('#usr-tab-bar button').forEach(x=>x.classList.toggle('active', x===b));
      document.querySelectorAll('.tab-pane').forEach(p=>p.classList.remove('active'));
      document.getElementById('usr-tab-' + b.dataset.tab).classList.add('active');
    });
  });

  function openEditor(id){
    editingId = id || null;
    const u = id ? users.find(x=>x.id===id) : null;
    bnbEl('usr-panel-title').textContent = u ? 'Edit Member' : 'Add Member';
    bnbEl('usr-panel-sub').textContent = u ? ('ID: ' + u.id + ' · Joined ' + fmtDate(u.createdAt)) : 'New account';

    bnbEl('usr-tab-bar').querySelector('[data-tab="account"]').click();

    bnbEl('usr-f-fullname').value = u ? u.fullName : '';
    bnbEl('usr-f-email').value = u ? u.email : '';
    const checkedRoles = u && Array.isArray(u.roles) ? u.roles : ['member'];
    document.querySelectorAll('#usr-f-roles input[type=checkbox]').forEach(cb=>{
      cb.checked = checkedRoles.includes(cb.value);
      // Only admins can change roles (sql/99).
      const self = window.BNB_USERS && window.BNB_USERS.getSelf && window.BNB_USERS.getSelf();
      cb.disabled = !(self && self.roles && self.roles.includes('admin'));
    });
    bnbEl('usr-f-status').value = u ? u.status : 'pending';
    bnbEl('usr-f-password-reset-status').textContent = '';
    const me = users.find(x => x.id === selfId);
    bnbEl('usr-f-temp-pw-wrap').style.display =
      (u && u.authId && me && (me.roles || []).includes('admin')) ? '' : 'none';
    bnbEl('usr-f-temp-pw').value = '';
    bnbEl('usr-f-temp-pw-status').style.color = '';
    const ts = document.getElementById('usr-f-two-step-wrap');
    if (ts){
      ts.style.display = (u && u.authId && me && (me.roles || []).includes('admin')) ? '' : 'none';
      document.getElementById('usr-f-two-step-status').textContent = 'For a member who lost the phone with their authenticator app.';
    }
    bnbEl('usr-f-avatar').value = u ? u.avatar : '';

    bnbEl('usr-f-dob').value = u ? u.dob : '';
    bnbEl('usr-f-phone').value = u ? u.phone : '';
    bnbEl('usr-f-address').value = u ? u.address : '';
    bnbEl('usr-f-height').value = u ? u.height : '';
    bnbEl('usr-f-weight').value = u ? u.weight : '';
    bnbEl('usr-f-experience').value = u ? (u.experience||'beginner') : 'beginner';
    bnbEl('usr-f-goals').value = u ? u.goals : '';
    bnbEl('usr-f-injury').value = u ? u.injury : '';
    bnbEl('usr-f-ec-name').value = u ? u.ecName : '';
    bnbEl('usr-f-ec-phone').value = u ? u.ecPhone : '';
    bnbEl('usr-f-preftime').value = u ? u.prefTime : '';
    (function(){
      const sel = bnbEl('usr-f-trainer-id');
      const trainers = window.BNB_USERS ? window.BNB_USERS.getTrainers() : [];
      sel.innerHTML = '<option value="">Unassigned</option>' +
        trainers.map(t => '<option value="'+t.id+'">'+esc(t.fullName)+'</option>').join('');
      sel.value = (u && u.trainerId) || '';
    })();

    (function(){
      const balanceEl = bnbEl('usr-f-points-balance');
      const deltaInput = bnbEl('usr-f-points-delta');
      const reasonInput = bnbEl('usr-f-points-reason');
      const applyBtn = bnbEl('usr-f-points-apply');
      deltaInput.value = ''; reasonInput.value = '';
      if (!u){ balanceEl.textContent = '—'; applyBtn.disabled = true; return; }
      applyBtn.disabled = false;
      balanceEl.textContent = '…';
      fetchPointsLedger(u.id).then(entries => {
        balanceEl.textContent = entries.reduce((sum, e) => sum + e.delta, 0);
      });
      applyBtn.onclick = async () => {
        const delta = parseInt(deltaInput.value, 10);
        if (!delta){ showToast('Enter a non-zero amount first.'); return; }
        applyBtn.disabled = true;
        try {
          await adjustPointsAsStaff(u.id, delta, reasonInput.value.trim());
          showToast('Points adjusted');
          deltaInput.value = ''; reasonInput.value = '';
          fetchPointsLedger(u.id).then(entries => {
            balanceEl.textContent = entries.reduce((sum, e) => sum + e.delta, 0);
          });
        } catch (err) {
          showToast(err.message || 'Could not adjust points.');
        }
        applyBtn.disabled = false;
      };
    })();

    bnbEl('usr-f-plan').value = u ? u.plan : '';
    bnbEl('usr-f-mstatus').value = u ? (u.mstatus||'active') : 'active';
    bnbEl('usr-f-contract-end').value = u ? u.contractEnd : '';
    bnbEl('usr-f-balance').value = u ? u.balance : 0;
    bnbEl('usr-f-comp').value = u ? (u.comp||'') : '';
    bnbEl('usr-f-autorenew').checked = u ? !!u.autoRenew : false;

    bnbEl('usr-f-flag').value = u ? (u.flag||'green') : 'green';
    bnbEl('usr-f-leadsource').value = u ? u.leadSource : '';
    bnbEl('usr-f-internal-notes').value = u ? u.internalNotes : '';

    renderActivityTab();
    renderAssessmentTab();
    backdrop.classList.add('show');
  }

  function renderActivityTab(){
    const summary = bnbEl('usr-activity-summary');
    const list = bnbEl('usr-activity-list');
    const logBtn = bnbEl('usr-log-checkin-btn');
    if (!editingId){
      summary.innerHTML = '<div class="field-hint">Save this new member first — check-ins can be logged once the account exists.</div>';
      list.innerHTML = '';
      logBtn.disabled = true;
      return;
    }
    logBtn.disabled = false;
    const streak = currentStreak(editingId);
    const visits = visitsThisMonth(editingId);
    const dsl = daysSinceLastVisit(editingId);
    summary.innerHTML = `
      <span class="ro-pill">Streak: <b>${streak}d</b></span>
      <span class="ro-pill">This month: <b>${visits}</b></span>
      <span class="ro-pill">Last visit: <b class="days-since ${daysSinceBadgeCls(dsl)}">${dsl===null?'never':(dsl+'d ago')}</b></span>
    `;
    const dates = userCheckins(editingId);
    list.innerHTML = dates.length
      ? dates.map(d=>`<li><span>${esc(fmtDate(d))}</span><span class="mono">${d===TODAY?'Today':''}</span></li>`).join('')
      : '<li class="empty-row">No check-ins logged yet.</li>';
  }

  bnbEl('usr-log-checkin-btn').addEventListener('click', ()=>{
    if (!editingId) return;
    if (logCheckin(editingId, TODAY)){ showToast('Check-in logged'); renderActivityTab(); }
    else showToast('Already checked in today');
  });

  /* ---------------- ASSESSMENT LOG ---------------- */
  // The member's pre-session screening (sql/89, js/bells-n-barz-screening.js)
  // above the log. Only coaches and admins can read it (RLS), so
  // front-desk staff don't get the panel at all.
  function canSeeScreenings(){
    const me = window.BNB_USERS && window.BNB_USERS.getSelf();
    return !!(me && me.roles && (me.roles.includes('admin') || me.roles.includes('trainer')));
  }
  function renderScreeningPanel(){
    const box = bnbEl('usr-screening-panel');
    if (!box) return;
    box.innerHTML = '';
    if (!editingId || !canSeeScreenings() || typeof window.bnbLoadModule !== 'function') return;
    const id = editingId;
    window.bnbLoadModule('screening').then(()=>{
      const S = window.BNB_SCREENING;
      if (!S.on()) return;
      return S.loadFor(id).then(()=>{
        if (editingId !== id) return;
        box.innerHTML = S.coachPanelHtml(id);
        S.wireCoachPanel(box, id, renderScreeningPanel);
      });
    }).catch(err=> console.error(err));
  }
  function renderAssessmentTab(){
    const list = bnbEl('usr-assessment-list');
    const newBtn = bnbEl('usr-new-assessment-btn');
    renderScreeningPanel();
    if (!editingId){
      list.innerHTML = '<div class="field-hint">Save this new member first — assessments can be logged once the account exists.</div>';
      newBtn.disabled = true;
      return;
    }
    newBtn.disabled = false;
    const entries = userAssessments(editingId);
    if (!entries.length){
      list.innerHTML = '<div class="empty-msg" style="padding:24px;">No assessments logged yet — the first one will be marked Initial Assessment.</div>';
      return;
    }
    list.innerHTML = entries.map(a=>{
      // Mobility screens come from the coach app: five checks in plain words, one per line.
      if (a.type === 'Mobility screen'){
        const lines = String(a.movement||'').split('\n').filter(Boolean);
        return `
        <div class="assessment-card">
          <div class="a-head">
            <span class="assessment-type reassessment">Mobility screen</span>
            <span class="a-date">${esc(fmtDate(a.date))} · ${esc(a.conductor||'—')}</span>
          </div>
          ${lines.map(l => `<div class="a-row"${/painful/.test(l) ? ' style="color:var(--red,#d33);font-weight:600"' : ''}>${esc(l)}</div>`).join('') || '<div class="a-row">—</div>'}
        </div>`;
      }
      const typeCls = a.type === 'Initial Assessment' ? 'initial' : 'reassessment';
      const flags = [];
      if (a.parqCardio) flags.push('<span class="a-flag warn">Cardio risk</span>');
      if (a.parqJoint) flags.push('<span class="a-flag warn">Joint/bone issue</span>');
      if (a.parqClearance) flags.push('<span class="a-flag warn">Needs MD clearance</span>');
      if (a.waiver) flags.push('<span class="a-flag">Waiver signed</span>');
      return `
        <div class="assessment-card">
          <div class="a-head">
            <span class="assessment-type ${typeCls}">${esc(a.type)}</span>
            <span class="a-date">${esc(fmtDate(a.date))} · ${esc(a.conductor||'—')}</span>
          </div>
          <div class="a-row"><b>Goals:</b> ${esc(a.goals||'—')}</div>
          <div class="a-row"><b>Baseline:</b> ${esc(a.weight||'—')}kg · ${esc(a.bodyfat||'—')}% BF · RHR ${esc(a.restingHr||'—')} · BP ${esc(a.bp||'—')}</div>
          ${a.medical ? `<div class="a-row"><b>Medical:</b> ${esc(a.medical)}</div>` : ''}
          ${a.movement ? `<div class="a-row"><b>Movement:</b> ${esc(a.movement)}</div>` : ''}
          ${flags.length ? `<div class="a-flags">${flags.join('')}</div>` : ''}
        </div>`;
    }).join('');
  }

  const assessmentBackdrop = bnbEl('usr-assessment-backdrop');
  bnbEl('usr-new-assessment-btn').addEventListener('click', ()=>{
    if (!editingId) return;
    const priorCount = userAssessments(editingId).filter(a => a.type !== 'Mobility screen').length;
    const nextType = priorCount === 0 ? 'Initial Assessment' : 'Reassessment';
    bnbEl('usr-assessment-panel-title').textContent = 'Log ' + nextType;
    bnbEl('usr-assessment-panel-sub').textContent = priorCount === 0
      ? 'First assessment on file for this client.'
      : priorCount + ' prior assessment(s) on file.';
    bnbEl('usr-a-date').value = TODAY;
    bnbEl('usr-a-conductor').value = '';
    bnbEl('usr-a-parq-cardio').checked = false;
    bnbEl('usr-a-parq-joint').checked = false;
    bnbEl('usr-a-parq-clearance').checked = false;
    bnbEl('usr-a-medical').value = '';
    bnbEl('usr-a-weight').value = '';
    bnbEl('usr-a-bodyfat').value = '';
    bnbEl('usr-a-restinghr').value = '';
    bnbEl('usr-a-bp').value = '';
    bnbEl('usr-a-movement').value = '';
    bnbEl('usr-a-goals').value = '';
    bnbEl('usr-a-history').value = '';
    bnbEl('usr-a-occ-activity').value = 'sedentary';
    bnbEl('usr-a-sleep').value = '';
    bnbEl('usr-a-stress').value = 'moderate';
    bnbEl('usr-a-nutrition').value = '';
    bnbEl('usr-a-availability').value = '';
    bnbEl('usr-a-waiver').checked = false;
    // The coach's cheat sheet (Coach > Assessment Guide), folded up.
    const agInline = bnbEl('usr-ag-inline'), agSrc = document.getElementById('ag-guide-cards');
    if (agInline && agSrc && !agInline.innerHTML) agInline.innerHTML = agSrc.innerHTML;
    if (agInline) agInline.parentNode.open = false;
    // An Initial Assessment starts from what the member put in their
    // screening; the coach checks and edits it during the session.
    const fromScreening = priorCount === 0 && window.BNB_SCREENING && window.BNB_SCREENING.on() && window.BNB_SCREENING.assessmentPrefill(editingId);
    if (fromScreening){
      bnbEl('usr-a-parq-cardio').checked = fromScreening.parqCardio;
      bnbEl('usr-a-parq-joint').checked = fromScreening.parqJoint;
      bnbEl('usr-a-parq-clearance').checked = fromScreening.parqClearance;
      bnbEl('usr-a-medical').value = fromScreening.medical;
      bnbEl('usr-a-goals').value = fromScreening.goals;
      bnbEl('usr-a-history').value = fromScreening.history;
      if (fromScreening.occActivity) bnbEl('usr-a-occ-activity').value = fromScreening.occActivity;
      bnbEl('usr-a-sleep').value = fromScreening.sleep;
      if (fromScreening.stress) bnbEl('usr-a-stress').value = fromScreening.stress;
      bnbEl('usr-a-nutrition').value = fromScreening.nutrition;
      bnbEl('usr-a-availability').value = fromScreening.availability;
      bnbEl('usr-a-waiver').checked = fromScreening.waiver;
      bnbEl('usr-assessment-panel-sub').textContent += ' Pre-filled from their pre-session screening — check it with them.';
    }
    assessmentBackdrop.classList.add('show');
  });
  bnbEl('usr-assessment-cancel').addEventListener('click', ()=> assessmentBackdrop.classList.remove('show'));
  assessmentBackdrop.addEventListener('click', (e)=>{ if (e.target === assessmentBackdrop) assessmentBackdrop.classList.remove('show'); });

  bnbEl('usr-assessment-save').addEventListener('click', ()=>{
    if (!editingId) return;
    const priorCount = userAssessments(editingId).filter(a => a.type !== 'Mobility screen').length;
    const entry = {
      id: window.BNB_UUID(),
      userId: editingId,
      date: bnbEl('usr-a-date').value || TODAY,
      type: priorCount === 0 ? 'Initial Assessment' : 'Reassessment',
      conductor: bnbEl('usr-a-conductor').value.trim(),
      parqCardio: bnbEl('usr-a-parq-cardio').checked,
      parqJoint: bnbEl('usr-a-parq-joint').checked,
      parqClearance: bnbEl('usr-a-parq-clearance').checked,
      medical: bnbEl('usr-a-medical').value.trim(),
      weight: bnbEl('usr-a-weight').value,
      bodyfat: bnbEl('usr-a-bodyfat').value,
      restingHr: bnbEl('usr-a-restinghr').value,
      bp: bnbEl('usr-a-bp').value.trim(),
      movement: bnbEl('usr-a-movement').value.trim(),
      goals: bnbEl('usr-a-goals').value.trim(),
      history: bnbEl('usr-a-history').value.trim(),
      occActivity: bnbEl('usr-a-occ-activity').value,
      sleep: bnbEl('usr-a-sleep').value,
      stress: bnbEl('usr-a-stress').value,
      nutrition: bnbEl('usr-a-nutrition').value.trim(),
      availability: bnbEl('usr-a-availability').value.trim(),
      waiver: bnbEl('usr-a-waiver').checked
    };
    assessments.push(entry);
    saveAssessments();
    assessmentBackdrop.classList.remove('show');
    showToast(entry.type + ' saved');
    renderAssessmentTab();
  });
  bnbEl('usr-new-user-btn').addEventListener('click', ()=> openEditor(null));
  bnbEl('usr-panel-cancel').addEventListener('click', ()=> backdrop.classList.remove('show'));
  backdrop.addEventListener('click', (e)=>{ if (e.target === backdrop) backdrop.classList.remove('show'); });

  bnbEl('usr-panel-save').addEventListener('click', ()=>{
    const fullName = bnbEl('usr-f-fullname').value.trim();
    const email = bnbEl('usr-f-email').value.trim();
    if (!fullName){ alert('Give the member a name first.'); return; }
    if (!email){ alert('Give the member an email first.'); return; }

    let selectedRoles = Array.from(document.querySelectorAll('#usr-f-roles input[type=checkbox]:checked')).map(cb=>cb.value);
    if (!selectedRoles.length) selectedRoles = ['member']; // always at least Member, matching sign-up default

    const data = {
      fullName, email,
      roles: selectedRoles,
      status: bnbEl('usr-f-status').value,
      password: '••••••••', // display-only placeholder — real auth lives in Supabase Auth, not this row; see the reset-email button above
      avatar: bnbEl('usr-f-avatar').value.trim() || 'https://i.pravatar.cc/150?u=' + encodeURIComponent(email),
      dob: bnbEl('usr-f-dob').value,
      phone: bnbEl('usr-f-phone').value.trim(),
      address: bnbEl('usr-f-address').value.trim(),
      height: bnbEl('usr-f-height').value,
      weight: bnbEl('usr-f-weight').value,
      experience: bnbEl('usr-f-experience').value,
      goals: bnbEl('usr-f-goals').value.trim(),
      injury: bnbEl('usr-f-injury').value.trim(),
      ecName: bnbEl('usr-f-ec-name').value.trim(),
      ecPhone: bnbEl('usr-f-ec-phone').value.trim(),
      prefTime: bnbEl('usr-f-preftime').value.trim(),
      trainerId: bnbEl('usr-f-trainer-id').value || null,
      plan: bnbEl('usr-f-plan').value.trim(),
      mstatus: bnbEl('usr-f-mstatus').value,
      contractEnd: bnbEl('usr-f-contract-end').value,
      balance: Number(bnbEl('usr-f-balance').value) || 0,
      comp: bnbEl('usr-f-comp').value,
      autoRenew: bnbEl('usr-f-autorenew').checked,
      flag: bnbEl('usr-f-flag').value,
      leadSource: bnbEl('usr-f-leadsource').value.trim(),
      internalNotes: bnbEl('usr-f-internal-notes').value.trim()
    };

    if (editingId){
      const idx = users.findIndex(x=>x.id===editingId);
      // authId links this row to the member's real Supabase Auth account —
      // the edit form has no field for it (nothing to edit), so it must be
      // carried over explicitly here, the same as createdAt/lastLogin
      // already are. Without this, editing ANY field on an existing member
      // silently wipes auth_id on save, and that member can no longer log
      // in — the app looks up their profile by auth_id after auth succeeds,
      // finds nothing, and shows "no matching member profile was found."
      users[idx] = Object.assign({id: editingId, authId: users[idx].authId, createdAt: users[idx].createdAt, lastLogin: users[idx].lastLogin}, data);
    } else {
      data.id = window.BNB_UUID();
      data.createdAt = new Date().toISOString().slice(0,10);
      data.lastLogin = '';
      users.push(data);
    }
    saveUsers();
    backdrop.classList.remove('show');
    showToast('Member saved');
    document.dispatchEvent(new Event('bnb-owner-refresh'));
    renderAdmin();
  });

  /* ---------------- IMPORT / EXPORT ---------------- */
  bnbEl('usr-export-btn').addEventListener('click', ()=>{
    const blob = new Blob([JSON.stringify(users, null, 2)], {type:'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'wkab-users-export.json'; a.click();
    URL.revokeObjectURL(url);
  });
  bnbEl('usr-import-btn').addEventListener('click', ()=> document.getElementById('usr-import-file').click());
  bnbEl('usr-import-file').addEventListener('change', (e)=>{
    const file = e.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = ()=>{
      try {
        const parsed = JSON.parse(reader.result);
        if (!Array.isArray(parsed)) throw new Error('not an array');
        users = parsed; saveUsers(); renderAdmin();
        alert('Members imported.');
      } catch(err){ alert('That file could not be read as a valid users JSON export.'); }
    };
    reader.readAsText(file);
  });

  /* ---------------- PUBLIC READ/WRITE API (for other modules, e.g. Schedule, Billing) ---------------- */
  async function migrateSeedUsers(){
    const idMap = {};
    for (const u of SEED_USERS){
      const { data: existing } = await bnbClient.from('users').select('id').eq('email', u.email);
      if (existing && existing.length){ idMap[u.id] = existing[0].id; continue; }
      const row = userToRow(u);
      delete row.id; // force Supabase to generate a real UUID
      const { data, error } = await bnbClient.from('users').insert([row]).select();
      if (error){ console.warn('Seed migration: user failed', u.email, error); continue; }
      idMap[u.id] = data[0].id;
    }
    return idMap;
  }
  async function migrateSeedCheckins(userIdMap){
    let ok = 0;
    for (const c of SEED_CHECKINS){
      const newUserId = userIdMap[c.userId];
      if (!newUserId) continue;
      const { error } = await bnbClient.from('checkins').insert([{ user_id: newUserId, date: c.date }]);
      if (!error) ok++;
    }
    return ok;
  }
  async function migrateSeedAssessments(userIdMap){
    let ok = 0;
    for (const a of SEED_ASSESSMENTS){
      const newUserId = userIdMap[a.userId];
      if (!newUserId) continue;
      const row = assessmentToRow(a);
      row.user_id = newUserId;
      delete row.id;
      const { error } = await bnbClient.from('assessments').insert([row]);
      if (!error) ok++;
    }
    return ok;
  }
  window.BNB_MIGRATE = window.BNB_MIGRATE || {};
  window.BNB_MIGRATE.users = migrateSeedUsers;
  window.BNB_MIGRATE.checkins = migrateSeedCheckins;
  window.BNB_MIGRATE.assessments = migrateSeedAssessments;

  window.BNB_USERS = {
    getAll: function(){ return users.slice(); },
    // Own-array trainers (full rows — populated whenever this session can
    // see them, e.g. staff) plus anything from the coaches directory
    // (sql/39) not already present, so a plain member sees the same
    // active-trainer list a staff session does, without ever needing
    // direct row access to trainer accounts. Restricted to real UUIDs
    // (length 36) — SEED_USERS' placeholder trainer rows ('u2', 't2', ...)
    // use short fake ids that never match a real account's id, so during
    // the brief window before refreshUsersFromSupabase() replaces seed
    // data, they'd otherwise show up as duplicates alongside the same
    // coach's real entry from the directory.
    getTrainers: function(){
      const own = users.filter(function(u){ return u.id && u.id.length === 36 && u.status!=='suspended' && u.roles && u.roles.indexOf('trainer')!==-1; });
      const ownIds = own.reduce(function(set, u){ set[u.id] = true; return set; }, {});
      const extra = coachesDirectory.filter(function(c){ return !ownIds[c.id]; });
      return own.concat(extra);
    },
    getMembers: function(){ return users.filter(function(u){ return u.status!=='suspended' && u.roles && u.roles.indexOf('member')!==-1; }); },
    getById: function(id){ return users.find(function(u){ return u.id===id; }); },
    getName: function(id){ var u = users.find(function(x){ return x.id===id; }); return u ? u.fullName : null; },
    // Case-insensitive email lookup — used by Shop checkout to find a
    // returning buyer's existing account rather than creating a duplicate.
    getByEmail: function(email){
      if (!email) return null;
      var e = String(email).trim().toLowerCase();
      return users.find(function(u){ return u.email && u.email.toLowerCase()===e; }) || null;
    },
    // Minimal account creation for a public Shop buyer who doesn't have one
    // yet — deliberately skips password/onboarding fields the full Sign Up
    // form asks for, since forcing that at checkout is unnecessary friction
    // for someone just buying a session pack. Mirrors the shape the real
    // signup handler produces so nothing elsewhere breaks on a missing field.
    createLead: function(data){
      var id = window.BNB_UUID();
      var newUser = {
        id: id, fullName: data.fullName, email: data.email, roles:['member'], status:'active',
        password:'', avatar:'https://i.pravatar.cc/150?img=' + (10 + Math.floor(Math.random()*60)),
        createdAt: new Date().toISOString().slice(0,10), lastLogin:'',
        dob:'', phone: data.phone||'', address:'',
        height:'', weight:'', experience:'beginner',
        goals:'', injury:'', ecName:'', ecPhone:'', prefTime:'', trainer:'',
        plan:'', mstatus:'pending', contractEnd:'', balance:0, comp:'', lastCheckin:'', autoRenew:false,
        flag:'green', leadSource:'Shop checkout', internalNotes:'', credits:0
      };
      users.push(newUser);
      saveUsers();
      if (typeof renderAdmin === 'function') renderAdmin();
      return newUser;
    },
    getCredits: function(id){
      var u = users.find(function(x){ return x.id===id; });
      return u ? Number(u.credits||0) : 0;
    },
    // Adds session credits to a member — called once a Session Package
    // invoice is confirmed paid in Billing, never at time of purchase.
    addCredits: function(id, n){
      var idx = users.findIndex(function(u){ return u.id===id; });
      if (idx === -1) return false;
      users[idx].credits = Math.max(0, Number(users[idx].credits||0) + Number(n||0));
      saveUsers();
      if (typeof renderAdmin === 'function') renderAdmin();
      return true;
    },
    // Mirrors a credit count the server already changed (book_pt_slot /
    // cancel_pt_booking in sql/42) into the local copy. Deliberately does
    // NOT call saveUsers(): the database is already right, and a member's
    // own row save would be rejected anyway for touching `credits`.
    setCreditsFromServer: function(id, n){
      var idx = users.findIndex(function(u){ return u.id===id; });
      if (idx === -1) return false;
      users[idx].credits = Math.max(0, Number(n||0));
      if (typeof renderAdmin === 'function') renderAdmin();
      return true;
    },
    // Used by the Billing module to keep each member's "Outstanding Balance" field
    // in sync with the derived total from the invoice/payment log, instead of that
    // number being hand-edited in two places.
    setBalance: function(id, amount){
      var idx = users.findIndex(function(u){ return u.id===id; });
      if (idx === -1) return false;
      users[idx].balance = Math.round(amount * 100) / 100;
      saveUsers();
      if (typeof renderAdmin === 'function') renderAdmin();
      return true;
    },
    // "Who is using this device" lookup. Now that real login exists
    // (Supabase Auth, selfId), that's the source of truth when someone is
    // actually logged in. Falls back to the old manual "Viewing as"
    // dropdown (bnb-sched-self-member) for two legitimate remaining
    // cases: staff previewing a specific member's view, and guests
    // browsing before anyone has logged in — same as before.
    getSignedInMember: function(){
      var members = this.getMembers().map(function(u){ return { id: u.id, name: u.fullName }; });
      if (!members.length) return null;
      if (typeof selfId !== 'undefined' && selfId){
        var real = members.find(function(m){ return m.id === selfId; });
        if (real) return real;
      }
      var storedId;
      try { storedId = localStorage.getItem('bnb-sched-self-member'); } catch(e){ storedId = null; }
      var match = members.find(function(m){ return m.id === storedId; });
      return match || members[0];
    },
    // Real logged-in identity, regardless of role (coach or member) — use
    // this when you specifically need "who is actually authenticated right
    // now," as opposed to getSignedInMember()'s broader legacy fallback.
    getSelf: function(){
      return users.find(function(u){ return u.id === selfId; }) || null;
    },
    // Read-only — used by the Coach Dashboard's Client Progress panel to
    // chart a member's logged weight/body-fat over their Assessment history.
    // Newest-first, same order the Assessment tab itself already uses.
    ownerEdit: function(id,membership){
      if(!window.bnbCanOpenTab?.('users') || (id&&!users.some(u=>u.id===id)))return;
      openEditor(id);
      if(membership)document.querySelector('#usr-tab-bar [data-tab="membership"]').click();
    },
    openAssessments: function(id){
      const me=window.BNB_USERS.getSelf();
      if(!me?.roles?.some(r=>['admin','staff','trainer'].includes(r))||!window.BNB_USERS.getMembers().some(u=>u.id===id))return;
      openEditor(id);
      document.querySelector('#usr-tab-bar [data-tab="assessment"]')?.click();
    },
    getAssessments: function(userId){ return userAssessments(userId); },
    // Read-only check-in figures, as on My Profile (QR check-in, the Coach
    // Dashboard's going-quiet list, the member Today card).
    daysSinceLastVisit: function(userId){ return daysSinceLastVisit(userId); },
    currentStreak: function(userId){ return currentStreak(userId); },
    visitsThisMonth: function(userId){ return visitsThisMonth(userId); },
    hasCheckinOn: function(userId, date){ return checkins.some(function(c){ return c.userId === userId && c.date === date; }); },
    // Re-read from Supabase after another module wrote rows directly.
    refreshCheckins: function(){ return refreshCheckinsFromSupabase(); },
    refreshUsers: function(){ return refreshUsersFromSupabase(); },
    // Read-only — buckets a member's check-ins into rolling 7-day windows
    // (not calendar weeks, to keep the math simple) for the Coach
    // Dashboard's Attendance marker. Returns oldest-first.
    getWeeklyVisitCounts: function(userId, numWeeks){
      numWeeks = numWeeks || 8;
      var dates = userCheckins(userId); // newest first
      var counts = new Array(numWeeks).fill(0);
      dates.forEach(function(d){
        var days = daysBetween(TODAY, d);
        if (days < 0) return;
        var bucket = Math.floor(days / 7);
        if (bucket < numWeeks) counts[numWeeks - 1 - bucket] += 1;
      });
      return counts;
    }
  };

  /* ---------------- INIT ---------------- */
  renderProfile();
  // Members — Admin is on the staff portal (staff.html) only.
  if (document.getElementById('tab-users')) renderAdmin();
  refreshModeSwitchVisibility();
  // Members — Admin now lives inside the gym app's ADMIN tab (moved off
  // the old site-users Admin mode) — hook into the same onTabShown pattern
  // Schedule/Coach/Live Session already use so it re-renders on open.
  window.usersOnTabShown = () => { if (document.getElementById('tab-users')) renderAdmin(); };

})();
