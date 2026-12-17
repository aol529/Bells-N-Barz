/* Admin > Gym details: the gym's name, address, phone and email.
   Kept in app_config (sql/126; anyone can read it, only admins change it),
   so the Shop terms, privacy policy and anything else can show them
   without a code change, for whichever gym runs the app. */
(function(){
  const FIELDS = [
    {key:'gym_hours',label:'Opening hours',hint:'Public hours and closed days',type:'textarea'},
    {key:'gym_rates',label:'Membership rates',hint:'Public prices, currency, duration and activation steps',type:'textarea'},
    {key:'gym_coaches',label:'Coach introductions',hint:'Public names and specialities, with permission',type:'textarea'},
    {key:'gym_stories',label:'Member story',hint:'Publish only with explicit consent. Avoid private health details.',type:'textarea'},
    { key: 'gym_name',    label: 'Gym name',         hint: 'As members know it', type: 'text' },
    { key: 'gym_legal',   label: 'Registered business name', hint: 'The name the business is registered under, if different', type: 'text' },
    { key: 'gym_address', label: 'Physical address', hint: 'Building, street, area and town', type: 'textarea' },
    { key: 'gym_phone',   label: 'Phone',            hint: 'For orders and complaints', type: 'tel' },
    { key: 'gym_email',   label: 'Email',            hint: 'For orders, complaints and data requests', type: 'email' }
  ];
  let values = {}, loaded = false, loadError = '', saving = false;

  function esc(s){ return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function isAdmin(){
    const me = window.BNB_USERS && window.BNB_USERS.getSelf && window.BNB_USERS.getSelf();
    return !!(me && me.roles && me.roles.includes('admin'));
  }
  function toast(msg){
    const el = document.getElementById('t-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._gymTimer);
    el._gymTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  async function load(){
    const { data, error } = await bnbClient.from('app_config').select('key,value').in('key', FIELDS.map(f => f.key));
    if (error){ loadError = error.message || 'unknown error'; render(); return; }
    loadError = '';
    values = {};
    (data || []).forEach(r => { values[r.key] = r.value; });
    loaded = true;
    render();
  }

  function render(){
    const body = document.getElementById('gym-details-body');
    if (!body) return;
    const admin = isAdmin();
    let html = '';
    if (loadError) html += '<div class="admin-notice">Could not load the gym details: ' + esc(loadError) + '</div>';
    if (!admin) html += '<div class="admin-notice">Only admins can change these.</div>';
    html += '<div class="admin-notice">These fields are public. Contact details also appear on the Shop terms and the privacy policy, so buyers know who they\'re dealing with (the Consumer Protection Act expects an online shop to show its address and contact details).</div>';
    html += '<div class="gym-details-form">' + FIELDS.map(f => {
      const v = values[f.key] || '', dis = (!admin || !loaded) ? ' disabled' : '';
      const input = f.type === 'textarea'
        ? '<textarea id="gd-' + f.key + '" rows="3"' + dis + '>' + esc(v) + '</textarea>'
        : '<input type="' + f.type + '" id="gd-' + f.key + '" value="' + esc(v) + '"' + dis + '>';
      return '<div class="field"><label for="gd-' + f.key + '">' + esc(f.label) + '</label>' + input +
        '<div class="field-hint">' + esc(f.hint) + '</div></div>';
    }).join('') + '</div>';
    if (admin) html += '<div class="panel-actions"><button class="btn2 primary" id="gd-save"' + (!loaded || saving ? ' disabled' : '') + '>Save</button></div>';
    body.innerHTML = html;
    const btn = document.getElementById('gd-save');
    if (btn) btn.addEventListener('click', save);
  }

  async function save(){
    const rows = FIELDS.map(f => ({ key: f.key, value: document.getElementById('gd-' + f.key).value.trim(), updated_at: new Date().toISOString() }));
    const email = rows.find(r => r.key === 'gym_email').value;
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){ toast('That email doesn\'t look right.'); return; }
    saving = true; render();
    const { error } = await bnbClient.from('app_config').upsert(rows);
    saving = false;
    if (error){ toast('Could not save: ' + (error.message || 'try again.')); render(); return; }
    rows.forEach(r => { values[r.key] = r.value; });
    render();
    toast('Gym details saved.');
  }

  window.bnbGymDetailsOnTabShown = function(){ render(); load(); window.BNB_DIRECTORY?.review(); };
})();
