/* Admin > Cham-Chuma: make the unlock code that switches a client's Cham-Chuma
   app back on, the same as tools/chuma-unlock.py on the computer. The code is
   signed by the chuma-unlock Edge Function (the key never reaches the browser)
   and kept in chuma_unlocks (sql/147) so it can be found and sent again.
   Admins only. */
(function(){
  const esc = s => String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const toast = m => { if (window.BNB_UI) window.BNB_UI.toast(m); };
  const PLANS = [['1', '30 days · KSh 500'], ['3', '3 months (90 days) · KSh 1,500'], ['6', '6 months (180 days) · KSh 3,000'], ['other', 'Other number of days']];
  const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const clean = s => String(s || '').toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').split('').filter(c => ALPHABET.includes(c)).join('');
  const pretty = iso => new Date(iso + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  let made = null, recent = null, filter = '';

  function message(r){
    return 'Your Cham-Chuma unlock code (works until ' + pretty(r.ends) + '):\n\n' + r.code + '\n\nIn Cham-Chuma tap Unlock, then Paste, then Unlock.';
  }

  async function loadRecent(){
    const { data, error } = await bnbClient.from('chuma_unlocks').select('id,device,days,starts,ends,code,client,made_at').order('made_at', { ascending: false }).limit(100);
    recent = error ? { error } : (data || []);
  }

  function resultHtml(r){
    return '<div class="weight-card cc-result"><h3>Unlocked until ' + esc(pretty(r.ends)) + '</h3>' +
      '<div class="field-hint">Device ' + esc(r.device) + (r.client ? ' · ' + esc(r.client) : '') + ' · ' + r.days + ' days from ' + esc(pretty(r.starts)) + '</div>' +
      '<pre class="cc-code">' + esc(r.code) + '</pre>' +
      '<div class="sd-bar"><button type="button" class="btn2 primary" data-cc-wa>Send on WhatsApp</button><button type="button" class="btn2" data-cc-copy>Copy code</button></div>' +
      (r.saved === false ? '<div class="admin-notice">The code works, but it wasn\'t kept in the list: ' + esc(r.note || '') + '</div>' : '') + '</div>';
  }
  function wireResult(el, r){
    el.querySelector('[data-cc-wa]').onclick = () => window.open('https://wa.me/?text=' + encodeURIComponent(message(r)), '_blank', 'noopener');
    el.querySelector('[data-cc-copy]').onclick = async () => {
      try { await navigator.clipboard.writeText(r.code); toast('Code copied.'); } catch { toast('Couldn\'t copy: select the code and copy it.'); }
    };
  }

  function drawList(box){
    const el = box.querySelector('[data-cc-list]');
    if (!el) return;
    if (!recent) { el.innerHTML = '<div class="field-hint">Loading…</div>'; return; }
    if (recent.error){
      el.innerHTML = '<div class="admin-notice">' + (/chuma_unlocks/.test(recent.error.message || '') ? 'Run <code>sql/147-chuma-unlocks.sql</code> in Supabase to keep a list of the codes made.' : 'Could not load the codes: ' + esc(recent.error.message)) + '</div>';
      return;
    }
    const f = clean(filter), t = filter.trim().toLowerCase();
    const rows = recent.filter(r => !t || (f && r.device.includes(f)) || (r.client || '').toLowerCase().includes(t));
    el.innerHTML = rows.length ? '<table class="sd-table"><thead><tr><th>Made</th><th>Device</th><th>Client</th><th>Days</th><th>Until</th><th></th></tr></thead><tbody>' +
      rows.map(r => '<tr><td>' + esc(new Date(r.made_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })) + '</td><td><code>' + esc(r.device) + '</code></td><td>' + esc(r.client || '') +
        '</td><td>' + r.days + '</td><td>' + esc(pretty(r.ends)) + '</td><td><button type="button" class="btn2" data-cc-show="' + esc(r.id) + '">Show code</button></td></tr>').join('') + '</tbody></table>'
      : '<div class="empty-msg">' + (recent.length ? 'No codes match.' : 'No codes made here yet.') + '</div>';
    el.querySelectorAll('[data-cc-show]').forEach(b => b.onclick = () => {
      made = recent.find(r => r.id === b.dataset.ccShow); render(false);
      document.getElementById('chuma-body').scrollIntoView({ behavior: 'smooth' });
    });
  }

  function render(reload){
    const box = document.getElementById('chuma-body');
    if (!box) return;
    box.innerHTML = '<div class="admin-notice">When a client\'s Cham-Chuma locks, their lock screen shows an 8-character <b>device code</b> and the <b>Send on WhatsApp</b> button. ' +
      'Check their M-Pesa payment, then make the code here and send it back. A code only works on that one phone, until its end date.</div>' +
      '<div class="weight-card cc-form"><label class="t-field">Device code<input type="text" data-cc-device maxlength="12" placeholder="e.g. 895K BK87" autocomplete="off" spellcheck="false"></label>' +
      '<label class="t-field">Plan they paid for<select data-cc-plan>' + PLANS.map(([v, l]) => '<option value="' + v + '">' + esc(l) + '</option>').join('') + '</select></label>' +
      '<label class="t-field" data-cc-days-wrap hidden>Days<input type="number" data-cc-days min="1" max="3660" value="45"></label>' +
      '<label class="t-field">Their days end (only when renewing early: their message says "My days end: …")<input type="date" data-cc-from></label>' +
      '<label class="t-field">Client (optional, for the list)<input type="text" data-cc-client maxlength="120" placeholder="Name or phone"></label>' +
      '<div class="sd-bar"><button type="button" class="btn2 primary" data-cc-make>Make unlock code</button></div></div>' +
      '<div data-cc-made>' + (made ? resultHtml(made) : '') + '</div>' +
      '<h3 class="cc-h">Codes made</h3><label class="t-field"><input type="search" data-cc-filter placeholder="Find by device code or client" value="' + esc(filter) + '"></label><div data-cc-list></div>';
    if (made) wireResult(box.querySelector('[data-cc-made]'), made);
    const plan = box.querySelector('[data-cc-plan]');
    plan.onchange = () => { box.querySelector('[data-cc-days-wrap]').hidden = plan.value !== 'other'; };
    box.querySelector('[data-cc-filter]').oninput = e => { filter = e.target.value; drawList(box); };
    const btn = box.querySelector('[data-cc-make]');
    btn.onclick = async () => {
      const device = clean(box.querySelector('[data-cc-device]').value);
      if (device.length !== 8) return toast('A device code is 8 letters and digits, like 895KBK87.');
      const body = { device, client: box.querySelector('[data-cc-client]').value.trim() };
      if (plan.value === 'other') body.days = parseInt(box.querySelector('[data-cc-days]').value, 10) || 0; else body.plan = plan.value;
      const from = box.querySelector('[data-cc-from]').value; if (from) body.from = from;
      btn.disabled = true; btn.textContent = 'Making…';
      const { data, error } = await bnbClient.functions.invoke('chuma-unlock', { body });
      btn.disabled = false; btn.textContent = 'Make unlock code';
      if (error){
        let msg = error.message;
        try { const j = await error.context.json(); if (j && j.error) msg = j.error; } catch {}
        if (/Failed to send|not found|404/i.test(msg)) msg = 'The chuma-unlock function isn\'t set up in Supabase yet.';
        return toast(msg);
      }
      made = data; filter = '';
      await loadRecent(); render(false);
    };
    drawList(box);
    if (reload !== false) loadRecent().then(() => drawList(box));
  }

  window.bnbChumaOnTabShown = () => render(true);
  // The tab is only offered to admins (the function and the database refuse everyone else anyway).
  function syncPlate(){
    const me = window.BNB_USERS && window.BNB_USERS.getSelf && window.BNB_USERS.getSelf();
    const admin = !!(me && me.roles && me.roles.includes('admin'));
    document.querySelectorAll('[data-chuma-plate]').forEach(p => { p.hidden = !admin; });
    return !!me;
  }
  document.addEventListener('bnb-auth-changed', () => setTimeout(syncPlate, 500));
  let tries = 0;
  const t = setInterval(() => { if (syncPlate() || ++tries > 40) clearInterval(t); }, 750);
})();
