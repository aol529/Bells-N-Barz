/* =========================================================================
   BELL(E)S N' BARZ — SCHEDULED NOTICES (Coach > Scheduled, staff page)
   Lazy-loaded (see bnbLoadModule). Staff write a message, pick who gets
   it and when (once, daily, or chosen weekdays), and can pause, edit,
   send now or delete it. The server sends them (sql/118, every 5 min):
   this screen only reads and writes scheduled_notices.
   Coaches reach their own clients only; admins and front desk everyone.
   ========================================================================= */
(function(){
  const UI = window.BNB_UI || {};
  const esc = UI.esc || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const toast = msg => (UI.toast ? UI.toast(msg) : alert(msg));
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const LINKS = { '': 'Inbox only', workout: 'Workout', schedule: 'Book a class', accountability: 'Buddies', inbox: 'Messages', billing: 'Billing', mealplan: 'Meal plan', wall: 'Wall', photos: 'Progress photos' };
  const isMissing = err => err && (err.code === '42P01' || err.code === 'PGRST205' || err.code === 'PGRST202' || /does not exist|not find the function/i.test(err.message || ''));

  function me(){ return window.BNB_USERS && window.BNB_USERS.getSelf && window.BNB_USERS.getSelf(); }
  function canEveryone(){ const m = me(); return !!(m && m.roles && m.roles.some(r => r === 'admin' || r === 'staff')); }
  function body(){ return document.getElementById('coach-scheduled-body'); }

  function when(n){
    const t = n.send_time ? n.send_time.slice(0, 5) : '';
    if (n.repeat === 'once') return 'Once, ' + new Date(n.send_at).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const range = (n.starts_on ? ' from ' + n.starts_on : '') + (n.ends_on ? ' until ' + n.ends_on : '');
    if (n.repeat === 'daily') return 'Every day at ' + t + range;
    return 'Every ' + (n.weekdays || []).slice().sort().map(d => DAYS[d]).join(', ') + ' at ' + t + range;
  }
  function whoText(n){
    return (n.who === 'everyone' ? 'All members' : 'My clients') + (n.inactive_days ? ', away ' + n.inactive_days + '+ days' : '');
  }

  let notices = [];
  let editing = null; // null = list, {} = new, row = editing

  async function load(){
    const el = body();
    if (!el) return;
    el.innerHTML = '<div class="empty-msg">Loading…</div>';
    const { data, error } = await bnbClient.from('scheduled_notices').select('*').order('created_at', { ascending: false });
    if (error){
      el.innerHTML = '<div class="empty-msg">' + (isMissing(error) ? 'Scheduled notices need sql/118-scheduled-notices.sql to be run first.' : esc(error.message)) + '</div>';
      return;
    }
    notices = data || [];
    render();
  }

  function render(){
    const el = body();
    if (!el) return;
    if (editing) return renderForm(el);
    el.innerHTML =
      '<div class="crud-actions" style="padding-left:0;"><button class="btn2 primary" type="button" data-sn-new>+ New notice</button></div>' +
      (notices.length ? notices.map(n => `
        <div class="sn-card${n.active ? '' : ' sn-paused'}" style="border:1px solid var(--line);border-radius:10px;padding:12px 14px;margin:10px 0;${n.active ? '' : 'opacity:.6;'}">
          <div style="display:flex;justify-content:space-between;gap:10px;align-items:baseline;flex-wrap:wrap;">
            <strong>${esc(n.title)}</strong>
            <span style="color:var(--muted);font-size:13px;">${n.active ? 'Active' : 'Paused'} · ${esc(whoText(n))}</span>
          </div>
          <div style="margin:6px 0;">${esc(n.message)}</div>
          <div style="color:var(--muted);font-size:13px;">${esc(when(n))}${n.last_sent_at ? ' · last sent ' + esc(new Date(n.last_sent_at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) + ' to ' + (n.last_sent_count || 0) : ' · not sent yet'}</div>
          <div class="crud-actions" style="padding-left:0;margin-top:8px;">
            <button class="btn2" type="button" data-sn-edit="${n.id}">Edit</button>
            <button class="btn2" type="button" data-sn-toggle="${n.id}">${n.active ? 'Pause' : 'Resume'}</button>
            <button class="btn2" type="button" data-sn-now="${n.id}">Send now</button>
            <button class="btn2" type="button" data-sn-runs="${n.id}">History</button>
            <button class="btn2" type="button" data-sn-del="${n.id}" style="color:var(--red, #e05555);">Delete</button>
          </div>
          <div data-sn-runs-box="${n.id}"></div>
        </div>`).join('')
      : '<div class="empty-msg">No scheduled notices yet. Make one for a weekly reminder, a class promo, or a nudge to members who have gone quiet.</div>');

    el.querySelector('[data-sn-new]').onclick = () => { editing = {}; render(); };
    el.querySelectorAll('[data-sn-edit]').forEach(b => b.onclick = () => { editing = notices.find(n => n.id === b.dataset.snEdit); render(); });
    el.querySelectorAll('[data-sn-toggle]').forEach(b => b.onclick = async () => {
      const n = notices.find(x => x.id === b.dataset.snToggle);
      const { error } = await bnbClient.from('scheduled_notices').update({ active: !n.active }).eq('id', n.id);
      if (error) return toast('Could not change it: ' + error.message);
      toast(n.active ? 'Paused.' : 'Resumed.');
      load();
    });
    el.querySelectorAll('[data-sn-now]').forEach(b => b.onclick = async () => {
      const n = notices.find(x => x.id === b.dataset.snNow);
      if (!confirm('Send "' + n.title + '" to ' + whoText(n).toLowerCase() + ' now?')) return;
      b.disabled = true;
      const { data, error } = await bnbClient.rpc('send_notice_now', { p_id: n.id });
      b.disabled = false;
      if (error) return toast(error.message);
      toast('Sent to ' + data + ' member' + (data === 1 ? '' : 's') + '.');
      load();
    });
    el.querySelectorAll('[data-sn-runs]').forEach(b => b.onclick = async () => {
      const box = el.querySelector('[data-sn-runs-box="' + b.dataset.snRuns + '"]');
      if (box.innerHTML){ box.innerHTML = ''; return; }
      const { data, error } = await bnbClient.from('scheduled_notice_runs').select('ran_at,sent_count,manual').eq('notice_id', b.dataset.snRuns).order('ran_at', { ascending: false }).limit(20);
      if (error) return toast(error.message);
      box.innerHTML = (data || []).length
        ? '<ul style="margin:8px 0 0;padding-left:18px;color:var(--muted);font-size:13px;">' + data.map(r => '<li>' + esc(new Date(r.ran_at).toLocaleString()) + ' · ' + r.sent_count + ' sent' + (r.manual ? ' (sent now)' : '') + '</li>').join('') + '</ul>'
        : '<div style="color:var(--muted);font-size:13px;margin-top:8px;">Not sent yet.</div>';
    });
    el.querySelectorAll('[data-sn-del]').forEach(b => b.onclick = async () => {
      const n = notices.find(x => x.id === b.dataset.snDel);
      if (!confirm('Delete "' + n.title + '" for good? Notices already sent stay in members\' inboxes.')) return;
      const { error } = await bnbClient.from('scheduled_notices').delete().eq('id', n.id);
      if (error) return toast('Could not delete: ' + error.message);
      toast('Deleted.');
      load();
    });
  }

  function localInput(iso){
    const d = iso ? new Date(iso) : new Date(Date.now() + 3600e3);
    const p = x => String(x).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function renderForm(el){
    const n = editing;
    const repeat = n.repeat || 'weekly';
    const days = n.weekdays || [0];
    el.innerHTML = `
      <h3 style="margin-top:0;">${n.id ? 'Edit notice' : 'New notice'}</h3>
      <div class="field"><label>Name (only staff see this)</label><input id="sn-title" maxlength="80" value="${esc(n.title || '')}" placeholder="e.g. Sunday class promo"></div>
      <div class="field"><label>Message <span style="color:var(--muted);font-weight:normal;">· {first} becomes the member's first name</span></label>
        <textarea id="sn-message" maxlength="500" rows="3" placeholder="Hi {first}, Saturday bootcamp has spaces. Grab one!">${esc(n.message || '')}</textarea></div>
      <div class="field"><label>Tapping it opens</label><select id="sn-link">${Object.keys(LINKS).map(k => '<option value="' + k + '"' + ((n.link_tab || '') === k ? ' selected' : '') + '>' + LINKS[k] + '</option>').join('')}</select></div>
      <div class="field"><label>Who gets it</label><select id="sn-who">
        <option value="my_clients"${n.who !== 'everyone' ? ' selected' : ''}>My clients</option>
        ${canEveryone() || n.who === 'everyone' ? '<option value="everyone"' + (n.who === 'everyone' ? ' selected' : '') + '>All members</option>' : ''}
      </select></div>
      <div class="field"><label><input type="checkbox" id="sn-inactive-on"${n.inactive_days ? ' checked' : ''}> Only members who haven't trained or checked in for</label>
        <input id="sn-inactive" type="number" min="1" max="365" value="${n.inactive_days || 7}" style="max-width:90px;"> days</div>
      <div id="sn-preview" style="color:var(--muted);font-size:13px;margin:-4px 0 12px;"></div>
      <div class="field"><label>How often</label><select id="sn-repeat">
        <option value="once"${repeat === 'once' ? ' selected' : ''}>Once</option>
        <option value="daily"${repeat === 'daily' ? ' selected' : ''}>Every day</option>
        <option value="weekly"${repeat === 'weekly' ? ' selected' : ''}>On chosen days each week</option>
      </select></div>
      <div class="field" id="sn-once-box"><label>Send at</label><input id="sn-at" type="datetime-local" value="${localInput(n.send_at)}"></div>
      <div id="sn-repeat-box">
        <div class="field" id="sn-days-box"><label>Days</label><div>${DAYS.map((d, i) => '<label style="display:inline-block;margin-right:10px;font-weight:normal;"><input type="checkbox" data-sn-day="' + i + '"' + (days.includes(i) ? ' checked' : '') + '> ' + d + '</label>').join('')}</div></div>
        <div class="field"><label>At (Nairobi time)</label><input id="sn-time" type="time" value="${(n.send_time || '07:00').slice(0, 5)}" style="max-width:140px;"></div>
        <div class="field"><label>From (optional)</label><input id="sn-from" type="date" value="${n.starts_on || ''}" style="max-width:180px;"></div>
        <div class="field"><label>Until (optional)</label><input id="sn-until" type="date" value="${n.ends_on || ''}" style="max-width:180px;"></div>
      </div>
      <div class="admin-notice">Each member gets at most 2 scheduled notices a day, whoever sends them. A notice that misses its time by more than 2 hours is skipped, never sent late.</div>
      <div class="crud-actions" style="padding-left:0;">
        <button class="btn2 primary" type="button" id="sn-save">${n.id ? 'Save' : 'Schedule it'}</button>
        <button class="btn2" type="button" id="sn-cancel">Cancel</button>
      </div>`;
    const $ = id => el.querySelector('#' + id);
    const showRepeat = () => {
      const r = $('sn-repeat').value;
      $('sn-once-box').style.display = r === 'once' ? '' : 'none';
      $('sn-repeat-box').style.display = r === 'once' ? 'none' : '';
      $('sn-days-box').style.display = r === 'weekly' ? '' : 'none';
    };
    let previewTimer = null;
    const preview = () => {
      clearTimeout(previewTimer);
      previewTimer = setTimeout(async () => {
        const days = $('sn-inactive-on').checked ? parseInt($('sn-inactive').value, 10) || null : null;
        const { data, error } = await bnbClient.rpc('preview_notice_audience', { p_who: $('sn-who').value, p_inactive_days: days });
        $('sn-preview').textContent = error ? error.message : 'Right now this would reach ' + data + ' member' + (data === 1 ? '' : 's') + '.';
      }, 300);
    };
    $('sn-repeat').onchange = showRepeat;
    ['sn-who', 'sn-inactive-on', 'sn-inactive'].forEach(id => { $(id).onchange = preview; $(id).oninput = preview; });
    showRepeat(); preview();
    $('sn-cancel').onclick = () => { editing = null; render(); };
    $('sn-save').onclick = async () => {
      const r = $('sn-repeat').value;
      const row = {
        title: $('sn-title').value.trim(),
        message: $('sn-message').value.trim(),
        link_tab: $('sn-link').value || null,
        who: $('sn-who').value,
        inactive_days: $('sn-inactive-on').checked ? parseInt($('sn-inactive').value, 10) || null : null,
        repeat: r,
        send_at: r === 'once' ? new Date($('sn-at').value).toISOString() : null,
        send_time: r === 'once' ? null : $('sn-time').value,
        weekdays: r === 'weekly' ? [...el.querySelectorAll('[data-sn-day]:checked')].map(c => parseInt(c.dataset.snDay, 10)) : [],
        starts_on: r === 'once' ? null : ($('sn-from').value || null),
        ends_on: r === 'once' ? null : ($('sn-until').value || null)
      };
      if (!row.title) return toast('Give it a name.');
      if (!row.message) return toast('Write the message.');
      if (r === 'once' && isNaN(new Date($('sn-at').value))) return toast('Pick when to send it.');
      if (r === 'once' && new Date(row.send_at) < new Date(Date.now() - 60e3)) return toast('That time has passed. Use Send now instead, or pick a later time.');
      if (r !== 'once' && !row.send_time) return toast('Pick a time.');
      if (r === 'weekly' && !row.weekdays.length) return toast('Pick at least one day.');
      // Editing a one-off that already went: scheduling it again turns it back on.
      if (r === 'once') row.active = true;
      $('sn-save').disabled = true;
      const q = n.id ? bnbClient.from('scheduled_notices').update(row).eq('id', n.id) : bnbClient.from('scheduled_notices').insert([row]);
      const { error } = await q;
      $('sn-save').disabled = false;
      if (error) return toast('Could not save: ' + error.message);
      toast(n.id ? 'Saved.' : 'Scheduled.');
      editing = null;
      load();
    };
  }

  window.bnbScheduledOnShown = () => { editing = null; load(); };
})();
