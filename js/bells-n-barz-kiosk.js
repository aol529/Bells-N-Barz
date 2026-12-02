/* =========================================================================
   BELL(E)S N' BARZ — FRONT DOOR KIOSK (kiosk.html, sql/87)
   A tablet at the door. Members check in by:
   - scanning the QR code with their phone (a fresh code every 30 seconds;
     the app sends it to qr_checkin() and this screen picks the result up
     from kiosk_events_since()), or
   - typing their phone number and Check-in PIN on the keypad
     (kiosk_phone_checkin()).
   The server decides who gets in; this page only shows the answer.
   - showing their changing check-in code (sql/125) to a USB QR scanner,
     which types the code's text and Enter like a keyboard
     (kiosk_door_scan()).
   Offline (sql/124): phone + PIN check-ins are saved on the tablet with the
   day they happened and sent to kiosk_offline_checkin() once the internet
   is back. What came of them is listed under the kiosk options (hold the
   logo) for staff; the member was let in on trust.
   Hold the logo for 3 seconds for full screen / sign out.
   ========================================================================= */
(function(){
  const QR_GEN = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js';
  const TOKEN_EVERY = 30000, POLL_EVERY = 2000, IDLE_RESET = 25000;
  const $ = id => document.getElementById(id);
  let tokenTimer = null, pollTimer = null, idleTimer = null, resultTimer = null;
  let lastEvent = 0, polling = false, sending = false;
  let step = 'phone', phone = '', pin = '';

  // Outside libraries are checked against these hashes (subresource integrity), so a
  // tampered copy on the CDN is refused instead of run.
  const SRI = { "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.3/dist/umd/supabase.js": "sha384-BWcjm9OdFth9TbhCxZPdm+gAOUMAzQy9nmTs12ioXdCcbVnJaPMn+fMUoQCLt60R", "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js": "sha384-lQXOAyZwHXE55JFyrOMB7nY2Wv+m5ZWNtJcHrd1rceRQXAYNLak8ukN5TjBTcIwz", "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js": "sha384-JcnsjUPPylna1s1fvi1u12X5qjY5OL56iySh75FdtrwhO/SWXgMjoVqcKyIIWOLk", "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js": "sha384-+mbV2IY1Zk/X1p/nWllGySJSUN8uMs+gUAN10Or95UBH0fpj6GfKgPmgC5EXieXG" };
  function loadScript(src){
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      if (SRI[src]){ s.integrity = SRI[src]; s.crossOrigin = 'anonymous'; }
      s.src = src; s.onload = resolve; s.onerror = () => reject(new Error('Could not load ' + src));
      document.head.appendChild(s);
    });
  }

  /* ---------------- SIGN IN ---------------- */
  function showLogin(msg){
    stopTimers();
    $('k-main').hidden = true;
    $('k-login').hidden = false;
    $('k-login-msg').textContent = msg || '';
  }
  $('k-login-form').onsubmit = async e => {
    e.preventDefault();
    $('k-login-msg').textContent = 'Signing in…';
    const { error } = await bnbClient.auth.signInWithPassword({ email: $('k-email').value.trim(), password: $('k-password').value });
    if (error){ $('k-login-msg').textContent = error.message; return; }
    $('k-password').value = '';
    if (await needsCode()) return;
    showKiosk();
  };

  // A login with two-step sign-in on (sql/140) can't run the door: there's no
  // way to type a code here. sql/141 stops it happening; this explains it if it ever does.
  async function needsCode(){
    try {
      const { data } = await bnbClient.auth.mfa.getAuthenticatorAssuranceLevel();
      if (data && data.nextLevel === 'aal2' && data.currentLevel !== 'aal2'){
        await bnbClient.auth.signOut();
        showLogin('This login has two-step sign-in on, which the door screen can\'t use. Ask an admin to turn it off (Admin > Users), then sign in again.');
        return true;
      }
    } catch(e){}
    return false;
  }

  async function showKiosk(){
    $('k-login').hidden = true;
    $('k-main').hidden = false;
    try { await loadScript(QR_GEN); } catch(e){ $('k-qr').textContent = 'Could not load the QR code. Check the connection and reload.'; }
    if (!(await refreshToken())) return;
    // Don't replay check-ins from before this screen opened.
    const { data } = await bnbClient.rpc('kiosk_events_since', { p_after: 0 });
    (data || []).forEach(ev => { lastEvent = Math.max(lastEvent, ev.id); });
    stopTimers();
    tokenTimer = setInterval(refreshToken, TOKEN_EVERY);
    pollTimer = setInterval(poll, POLL_EVERY);
    keepAwake();
    flush();
  }
  function stopTimers(){ clearInterval(tokenTimer); clearInterval(pollTimer); }

  /* ---------------- QR ---------------- */
  async function refreshToken(){
    const { data, error } = await bnbClient.rpc('kiosk_new_token');
    if (error){
      if (error.code === 'P0001'){ await bnbClient.auth.signOut(); showLogin(error.message); return false; }
      if (error.code === 'PGRST202'){ showLogin('Front door check-in isn\'t set up in the database yet (sql/87-front-door-kiosk.sql).'); return false; }
      $('k-qr-note').textContent = 'Reconnecting…';
      return true;
    }
    $('k-qr-note').innerHTML = 'Use your camera, or tap <b>Check In at the Door</b> in the app. Or hold <b>My Check-in Code</b> up to the scanner.';
    if (!window.qrcode) return true;
    const qr = window.qrcode(0, 'M');
    qr.addData(new URL('./?checkin=' + data, location.href).href);
    qr.make();
    $('k-qr').innerHTML = qr.createSvgTag(6, 2);
    const bar = $('k-bar');
    bar.style.transition = 'none'; bar.style.width = '100%';
    void bar.offsetWidth;
    bar.style.transition = 'width ' + (TOKEN_EVERY / 1000) + 's linear'; bar.style.width = '0%';
    return true;
  }
  async function poll(){
    if (polling) return;
    polling = true;
    try {
      const { data, error } = await bnbClient.rpc('kiosk_events_since', { p_after: lastEvent });
      if (!error && data && data.length){
        data.forEach(ev => { lastEvent = Math.max(lastEvent, ev.id); });
        showResult(data[data.length - 1].result);
      }
    } finally { polling = false; }
  }

  /* ---------------- KEYPAD ---------------- */
  function draw(){
    const val = step === 'phone' ? phone : '•'.repeat(pin.length);
    $('k-display').textContent = val || ' ';
    $('k-step-title').textContent = step === 'phone' ? 'Enter your phone number' : 'Enter your check-in PIN';
    $('k-go').textContent = step === 'phone' ? 'Next' : 'Check in';
    $('k-cancel').hidden = !phone;
  }
  function reset(){
    step = 'phone'; phone = ''; pin = '';
    $('k-msg').textContent = '';
    draw();
  }
  function bumpIdle(){
    clearTimeout(idleTimer);
    idleTimer = setTimeout(reset, IDLE_RESET);
  }
  async function press(key){
    if (sending || !$('k-result').hidden) return;
    bumpIdle();
    $('k-msg').textContent = '';
    if (key === 'back'){
      if (step === 'pin' && !pin){ step = 'phone'; }
      else if (step === 'pin') pin = pin.slice(0, -1);
      else phone = phone.slice(0, -1);
    } else if (key === 'enter'){
      if (step === 'phone'){
        if (phone.length < 7){ $('k-msg').textContent = 'Enter the phone number on your membership.'; return; }
        step = 'pin';
      } else {
        if (pin.length < 4){ $('k-msg').textContent = 'Your PIN is 4 to 6 digits.'; return; }
        await send();
        return;
      }
    } else if (/^\d$/.test(key)){
      if (step === 'phone' && phone.length < 15) phone += key;
      else if (step === 'pin' && pin.length < 6) pin += key;
    }
    draw();
  }
  async function send(){
    if (!navigator.onLine){ saveOffline(); return; }
    sending = true;
    $('k-msg').textContent = 'Checking…';
    try {
      const { data, error } = await bnbClient.rpc('kiosk_phone_checkin', { p_phone: phone, p_pin: pin });
      // No error code means the request never reached the server.
      if (error && !error.code){ saveOffline(); return; }
      if (error){ $('k-msg').textContent = error.code === 'P0001' ? error.message : 'Couldn\'t reach the server. Try again.'; return; }
      if (data && data.retry){ pin = ''; draw(); $('k-msg').textContent = data.message; return; }
      reset();
      showResult(data);
    } finally { sending = false; }
  }

  /* ---------------- OFFLINE QUEUE ---------------- */
  const QUEUE_KEY = 'bnb-kiosk-queue', LOG_KEY = 'bnb-kiosk-queue-log';
  const load = k => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch(e){ return []; } };
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} };
  function today(){
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function saveOffline(){
    const q = load(QUEUE_KEY);
    q.push({ phone, pin, day: today(), at: Date.now() });
    store(QUEUE_KEY, q);
    reset();
    showResult({ ok: true, message: 'No internet right now. Your check-in is saved and will be sent when we\'re back online.' });
  }
  function saveOfflineScan(code){
    const q = load(QUEUE_KEY);
    if (q.some(x => x.code === code)) return;   // same code scanned twice
    q.push({ code, at: Date.now() });
    store(QUEUE_KEY, q);
    showResult({ ok: true, message: 'No internet right now. Your check-in is saved and will be sent when we\'re back online.' });
  }
  let flushing = false;
  async function flush(){
    if (flushing || !navigator.onLine) return;
    flushing = true;
    try {
      let q = load(QUEUE_KEY);
      while (q.length){
        const item = q[0];
        const { data, error } = item.code
          ? await bnbClient.rpc('kiosk_door_scan', { p_code: item.code, p_at: new Date(item.at).toISOString() })
          : await bnbClient.rpc('kiosk_offline_checkin', { p_phone: item.phone, p_pin: item.pin, p_day: item.day });
        // Not reachable, or sql/124 not run yet: keep everything for later.
        if (error && (!error.code || error.code === 'PGRST202')) break;
        const r = error ? { ok: false, message: error.message } : (data || {});
        const log = load(LOG_KEY);
        log.unshift({ at: item.at, phone: item.code ? 'scan' : '…' + item.phone.slice(-3), ok: !!r.ok, name: r.name || '', message: r.message || '' });
        store(LOG_KEY, log.slice(0, 30));
        q = load(QUEUE_KEY).filter(x => x.at !== item.at);
        store(QUEUE_KEY, q);
      }
    } finally { flushing = false; }
  }
  function drawQueue(){
    const q = load(QUEUE_KEY), log = load(LOG_KEY);
    const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const when = t => new Date(t).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' });
    let h = q.length ? '<p><b>' + q.length + ' offline check-in' + (q.length === 1 ? '' : 's') + ' waiting to be sent.</b></p>' : '';
    if (log.length) h += '<p><b>Sent after being offline:</b></p>' + log.map(l =>
      '<div class="' + (l.ok ? '' : 'no') + '">' + esc(when(l.at)) + ' · ' + esc(l.phone) + ' · ' + esc(l.name ? l.name + ': ' : '') + esc(l.ok ? (l.message || 'checked in') : l.message) + '</div>').join('');
    $('k-queue').innerHTML = h;
  }
  setInterval(flush, 60000);

  $('k-pad').addEventListener('click', e => {
    const b = e.target.closest('[data-key]');
    if (b) press(b.dataset.key);
  });
  $('k-cancel').onclick = reset;
  /* A USB scanner types the whole code fast and ends with Enter. Everything
     typed is also kept here; a line starting BNB- is a scan, not keypad
     typing (the digits it typed into the keypad are wiped). */
  let scanBuf = '', scanAt = 0;
  function takeScan(e){
    const now = Date.now();
    if (now - scanAt > 300) scanBuf = '';
    scanAt = now;
    if (e.key === 'Enter'){
      const code = scanBuf.trim(); scanBuf = '';
      if (/^BNB-/.test(code)){ reset(); scanned(code); return true; }
      return false;
    }
    if (e.key.length === 1) scanBuf += e.key;
    return /^B(N(B(-.*)?)?)?$/.test(scanBuf);   // mid-scan: don't type into the keypad
  }
  async function scanned(code){
    // A shop collection code (sql/138) belongs at the front desk, not the door.
    if (/^BNB-COLLECT:/.test(code)){ showResult({ ok: false, message: 'That\'s a shop collection code. Show it at the front desk to collect your order.' }); return; }
    if (!navigator.onLine){ saveOfflineScan(code); return; }
    if (sending) return;
    sending = true;
    try {
      const { data, error } = await bnbClient.rpc('kiosk_door_scan', { p_code: code });
      if (error && !error.code){ saveOfflineScan(code); return; }
      if (error) showResult({ ok: false, message: error.code === 'PGRST202' ? 'The door scanner isn\'t set up yet (sql/125). Use your phone number and PIN.' : error.message });
      else showResult(data);
    } finally { sending = false; }
  }
  document.addEventListener('keydown', e => {
    if ($('k-main').hidden || !$('k-exit').hidden) return;
    if (takeScan(e)){ e.preventDefault(); return; }
    if (/^\d$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') press('back');
    else if (e.key === 'Enter') press('enter');
    else if (e.key === 'Escape') reset();
  });

  /* ---------------- RESULT ---------------- */
  function showResult(r){
    r = r || {};
    const cls = !r.ok ? 'no' : r.message && !r.already ? 'nudge' : 'ok';
    const box = $('k-result');
    box.className = 'k-result ' + cls;
    $('k-result-icon').textContent = r.ok ? '✓' : '✕';
    $('k-result-title').textContent = r.ok ? 'Welcome, ' + (r.name || 'champ') + '!' : r.name ? 'Sorry, ' + r.name : 'Please see the front desk';
    $('k-result-msg').textContent = r.message || 'Have a great session.';
    box.hidden = false;
    clearTimeout(resultTimer);
    resultTimer = setTimeout(() => { box.hidden = true; }, cls === 'ok' ? 4000 : 9000);
  }
  $('k-result').onclick = () => { $('k-result').hidden = true; };

  /* ---------------- CLOCK, SCREEN, OPTIONS ---------------- */
  function tick(){
    $('k-clock').textContent = new Date().toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }
  tick();
  setInterval(tick, 15000);

  let wakeLock = null;
  async function keepAwake(){
    try { if ('wakeLock' in navigator && !wakeLock) wakeLock = await navigator.wakeLock.request('screen'); if (wakeLock) wakeLock.onrelease = () => { wakeLock = null; }; } catch(e){ /* not allowed here — set the tablet's screen timeout instead */ }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !$('k-main').hidden) keepAwake(); });

  function online(){ $('k-offline').hidden = navigator.onLine; }
  window.addEventListener('online', () => { online(); refreshToken(); flush(); });
  window.addEventListener('offline', online);
  online();

  let holdTimer = null;
  const brand = $('k-brand');
  const holdStart = () => { holdTimer = setTimeout(() => { drawQueue(); $('k-exit').hidden = false; }, 3000); };
  const holdEnd = () => clearTimeout(holdTimer);
  brand.addEventListener('pointerdown', holdStart);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => brand.addEventListener(ev, holdEnd));
  brand.addEventListener('contextmenu', e => e.preventDefault());
  $('k-exit-close').onclick = () => { $('k-exit').hidden = true; };
  $('k-fullscreen').onclick = () => {
    $('k-exit').hidden = true;
    if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
  };
  $('k-signout').onclick = async () => {
    $('k-exit').hidden = true;
    await bnbClient.auth.signOut();
    showLogin('Signed out.');
  };

  draw();
  bnbClient.auth.getSession().then(async ({ data }) => { if (data && data.session){ if (!(await needsCode())) showKiosk(); } else showLogin(); });
})();
