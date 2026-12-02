/* =========================================================================
   MARKETPLACE ADMIN — staff portal, Admin > Shop (sql/128-131):
   Approvals (sellers' new products and changes), Sellers (partner shops
   and coaches, invite codes), Payouts (what each is owed) and Agreements
   (the template, each seller's copy, sending and signing).
   Loaded on demand by js/bells-n-barz-shop-admin.js.
   ========================================================================= */
(function(){
  const I = window.BNB_SHOP_INT, C = window.BNB_CONTRACT;
  const { money, moneyText, esc, shopToast } = I;

  let retailers = [];
  const TYPES = { merch: 'Merch', supplement: 'Supplement', gear: 'Gear', food: 'Food & Drink', other: 'Other' };
  const SCHEDULES = { weekly: 'Weekly', fortnightly: 'Every two weeks', monthly: 'Monthly' };
  const R_STATUS = { invited: 'Invited', active: 'Active', paused: 'Paused', ended: 'Ended' };

  function panel(tab){ return document.getElementById('shop-admin-' + tab + '-panel'); }
  function nameOf(id){ const r = retailers.find(function(x){ return x.id === id; }); return r ? r.name : 'Seller'; }
  function pill(text, on){ return '<span class="status-pill' + (on ? ' active' : '') + '">' + esc(text) + '</span>'; }
  function fail(error, what){ shopToast((what || 'Could not do that') + ': ' + (error.message || 'try again.')); }

  async function loadRetailers(){
    const { data, error } = await bnbClient.from('retailers').select('*').order('name');
    if (error){ console.warn('retailers', error); return false; }
    retailers = data || [];
    return true;
  }
  // Tells everyone signed in to a seller's shop (notifications are staff-insertable).
  async function notifySeller(retailerId, message){
    const { data } = await bnbClient.from('retailer_members').select('user_id').eq('retailer_id', retailerId);
    const rows = (data || []).map(function(m){ return { user_id: m.user_id, type: 'retailer', message: message, link_tab: 'myshop' }; });
    if (rows.length) await bnbClient.from('notifications').insert(rows);
  }

  /* ---------------- APPROVALS ---------------- */
  function productSummary(d, opts){
    // d: a product row, or a submitted change (save_my_product's keys).
    const imgs = d.images || [], specs = d.specs || [], options = opts || [];
    const fulfil = [];
    if (d.pickup !== false && d.fulfil_pickup !== false) fulfil.push('Collect at the gym');
    const del = d.delivery || d.fulfil_delivery;
    if (del === 'retailer') fulfil.push('Seller delivers (' + moneyText(d.delivery_fee != null ? d.delivery_fee : d.retailer_delivery_fee) + ')');
    if (del === 'gym') fulfil.push('Gym delivery areas');
    return '<div class="ma-prod">' +
      (imgs.length ? '<div class="ma-imgs">' + imgs.map(function(u){ return '<a href="' + esc(u) + '" target="_blank" rel="noopener"><img src="' + esc(u) + '" alt=""></a>'; }).join('') + '</div>' : '<div class="field-hint">No photos.</div>') +
      '<div class="ma-prod-name">' + esc(d.name) + '</div>' +
      '<div class="field-hint">' + esc(TYPES[d.type] || d.type || '') + (d.category ? ' · ' + esc(d.category) : '') + (d.brand ? ' · ' + esc(d.brand) : '') + '</div>' +
      '<div class="ma-price">' + money(d.price) + '</div>' +
      (d.summary || d.description ? '<p>' + esc(d.summary || d.description) + '</p>' : '') +
      (d.details ? '<div class="ma-details">' + esc(d.details).replace(/\n/g, '<br>') + '</div>' : '') +
      (specs.length ? '<table class="shop-info-specs">' + specs.map(function(s){ return '<tr><th>' + esc(s.label) + '</th><td>' + esc(s.value) + '</td></tr>'; }).join('') + '</table>' : '') +
      (options.length ? '<div class="field-hint">Options: ' + options.map(function(o){
        return esc(o.label) + ' (' + Number(o.stock || 0) + ' in stock' + (o.price != null && o.price !== '' ? ', ' + moneyText(o.price) : '') + ')';
      }).join(', ') + '</div>' : '<div class="field-hint">Stock: ' + Number(d.stock || 0) + '</div>') +
      '<div class="field-hint">' + esc(fulfil.join(' · ') || 'No way to get it chosen') + '</div>' +
    '</div>';
  }

  async function renderApprovals(){
    const box = panel('approvals');
    box.innerHTML = '<div class="field-hint">Loading…</div>';
    await loadRetailers();
    const [pend, changes] = await Promise.all([
      bnbClient.from('products').select('*').not('retailer_id', 'is', null).eq('status', 'pending').order('updated_at'),
      bnbClient.from('product_changes').select('*, products(*)').not('submitted_at', 'is', null).order('submitted_at')
    ]);
    if (pend.error || changes.error){ box.innerHTML = '<div class="admin-notice">Could not load approvals: ' + esc((pend.error || changes.error).message) + '</div>'; return; }
    const ids = (pend.data || []).map(function(p){ return p.id; }).concat((changes.data || []).map(function(c){ return c.product_id; }));
    const opts = ids.length ? (await bnbClient.from('product_options').select('*').in('product_id', ids).eq('active', true).order('sort')).data || [] : [];
    const optsOf = function(id){ return opts.filter(function(o){ return o.product_id === id; }); };
    const count = (pend.data || []).length + (changes.data || []).length;
    const badge = document.getElementById('shop-admin-approvals-count');
    if (badge) badge.textContent = count ? count + ' waiting' : '';

    let html = '<div class="admin-notice">Sellers\' new products, and changes to products already on sale, wait here. A product goes on sale only once you approve it; while changes wait, the current version stays on sale. Sending something back tells the seller your note.</div>';
    if (!count) html += '<div class="shop-empty" style="display:block;">Nothing waiting for approval.</div>';
    (pend.data || []).forEach(function(p){
      html += '<div class="ma-card"><div class="ma-card-head"><b>New product</b> from ' + esc(nameOf(p.retailer_id)) + '</div>' +
        productSummary(p, optsOf(p.id)) + reviewForm(p.id) + '</div>';
    });
    (changes.data || []).forEach(function(c){
      const p = c.products || {};
      html += '<div class="ma-card"><div class="ma-card-head"><b>Changes</b> to "' + esc(p.name) + '" from ' + esc(nameOf(p.retailer_id)) + '</div>' +
        '<div class="ma-compare"><div><div class="ma-col-head">On sale now</div>' + productSummary(p, optsOf(p.id)) + '</div>' +
        '<div><div class="ma-col-head">Proposed</div>' + productSummary(c.data, c.data.options || []) + '</div></div>' +
        reviewForm(c.product_id) + '</div>';
    });
    box.innerHTML = html;
    box.querySelectorAll('[data-review]').forEach(function(b){
      b.addEventListener('click', async function(){
        const id = b.dataset.review, approve = b.dataset.approve === '1';
        const note = box.querySelector('[data-note="' + id + '"]').value.trim();
        if (!approve && !note && !confirm('Send it back without a note? The seller won\'t know what to change.')) return;
        b.disabled = true;
        const { data, error } = await bnbClient.rpc('review_product', { p_id: id, p_approve: approve, p_note: note });
        if (error){ b.disabled = false; fail(error); return; }
        shopToast('Done: ' + data + '.');
        await I.refreshProductsFromSupabase();
        renderApprovals();
      });
    });
  }
  function reviewForm(id){
    return '<div class="ma-review"><input type="text" data-note="' + id + '" maxlength="500" placeholder="Note to the seller (needed when sending back)">' +
      '<button class="btn2" data-review="' + id + '" data-approve="0">Send back</button>' +
      '<button class="btn2 primary" data-review="' + id + '" data-approve="1">Approve</button></div>';
  }

  /* ---------------- SELLERS ---------------- */
  let editingRetailer = null;
  async function renderRetailers(){
    const box = panel('retailers');
    box.innerHTML = '<div class="field-hint">Loading…</div>';
    const ok = await loadRetailers();
    if (!ok){ box.innerHTML = '<div class="admin-notice">Could not load sellers. Has sql/128-marketplace.sql been run?</div>'; return; }
    const { data: members } = await bnbClient.from('retailer_members').select('retailer_id, user_id, users(full_name)');
    // Applications from My shop (sql/132). Before that SQL this just comes back empty.
    const apps = (await bnbClient.from('seller_applications').select('*, users!seller_applications_user_id_fkey(full_name)').eq('status', 'pending').order('created_at')).data || [];
    let appsHtml = '';
    if (apps.length) appsHtml = '<h3 class="ma-h">Applications (' + apps.length + ')</h3>' + apps.map(function(a){
      return '<div class="ma-card"><div class="ma-card-head"><b>' + esc(a.shop_name) + '</b> from ' + esc((a.users && a.users.full_name) || 'a member') +
        ' <span class="field-hint">· ' + esc(new Date(a.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })) + '</span></div>' +
        '<p>' + esc(a.sells).replace(/\n/g, '<br>') + '</p>' +
        '<div class="field-hint">Phone ' + esc(a.phone) + (a.email ? ' · ' + esc(a.email) : '') + ' · payouts to ' + esc(a.payout_phone || '(not given)') + '</div>' +
        '<div class="ma-review"><label class="field-hint" for="ma-a-com-' + a.id + '">Commission %</label>' +
        '<input type="number" id="ma-a-com-' + a.id + '" min="0" max="100" step="1" value="10" style="flex:0 0 80px;">' +
        '<input type="text" id="ma-a-note-' + a.id + '" maxlength="500" placeholder="Note (sent to them if you decline)">' +
        '<button class="btn2" data-app="' + a.id + '" data-ok="0">Decline</button>' +
        '<button class="btn2 primary" data-app="' + a.id + '" data-ok="1">Approve</button></div></div>';
    }).join('');
    let html = appsHtml + '<div class="admin-notice">A seller is a partner shop, a coach or a member selling through the shop. Members can apply from My shop (applications appear above), or you add a seller here and give them an invite code: they sign in with their own account (or create one), open <b>My shop</b> in the member area and enter it. Before they can send products for approval, they sign their agreement (Agreements).</div>' +
      '<div class="admin-toolbar"><button class="btn2 primary" id="ma-new-retailer">+ Add seller</button></div>' +
      '<div id="ma-retailer-form"></div>' +
      '<table class="admin-grid-table"><thead><tr><th>Seller</th><th>Contact</th><th>Commission</th><th>Payouts</th><th>Status</th><th>Signed in as</th><th></th></tr></thead><tbody>' +
      (retailers.length ? retailers.map(function(r){
        const who = (members || []).filter(function(m){ return m.retailer_id === r.id; });
        return '<tr><td><b>' + esc(r.name) + '</b>' + (r.notes ? '<div class="field-hint">' + esc(r.notes) + '</div>' : '') + '</td>' +
          '<td>' + esc(r.contact_name) + '<div class="field-hint">' + esc(r.phone) + (r.email ? '<br>' + esc(r.email) : '') + '</div></td>' +
          '<td class="mono">' + Number(r.commission_pct) + '%</td>' +
          '<td>' + esc(SCHEDULES[r.payout_schedule] || r.payout_schedule) + '<div class="field-hint">' + esc(r.payout_phone || 'No payout number') + '</div></td>' +
          '<td>' + pill(R_STATUS[r.status] || r.status, r.status === 'active') + '</td>' +
          '<td>' + (who.length ? who.map(function(m){
            return esc((m.users && m.users.full_name) || 'Member') + ' <button class="ct-link" data-unlink="' + r.id + '|' + m.user_id + '">remove</button>';
          }).join('<br>') : '<span class="field-hint">Nobody yet</span>') + '</td>' +
          '<td><div class="row-actions"><button data-redit="' + r.id + '">Edit</button><button data-invite="' + r.id + '">Invite code</button></div></td></tr>';
      }).join('') : '<tr><td colspan="7" style="text-align:center; padding:30px 0; color:var(--muted);">No sellers yet.</td></tr>') +
      '</tbody></table>';
    box.innerHTML = html;
    document.getElementById('ma-new-retailer').addEventListener('click', function(){ retailerForm(null); });
    box.querySelectorAll('[data-app]').forEach(function(b){ b.addEventListener('click', async function(){
      const id = b.dataset.app, ok = b.dataset.ok === '1';
      const com = Number(document.getElementById('ma-a-com-' + id).value), note = document.getElementById('ma-a-note-' + id).value.trim();
      if (ok && !(com >= 0 && com <= 100)){ alert('Set the commission (0 to 100).'); return; }
      if (!confirm(ok ? 'Approve this shop with ' + com + '% commission? They\'re set up as a seller straight away and notified. Then send them their agreement from Agreements.'
                      : 'Decline this application?' + (note ? '' : ' Add a note so they know why.'))) return;
      b.disabled = true;
      const { error } = await bnbClient.rpc('review_seller_application', { p_id: id, p_approve: ok, p_commission: com, p_note: note });
      if (error){ b.disabled = false; fail(error); return; }
      shopToast(ok ? 'Approved. Now send them their agreement.' : 'Declined; they\'ve been told.');
      renderRetailers();
    }); });
    box.querySelectorAll('[data-redit]').forEach(function(b){ b.addEventListener('click', function(){ retailerForm(retailers.find(function(r){ return r.id === b.dataset.redit; })); }); });
    box.querySelectorAll('[data-invite]').forEach(function(b){ b.addEventListener('click', function(){ invite(b.dataset.invite); }); });
    box.querySelectorAll('[data-unlink]').forEach(function(b){ b.addEventListener('click', async function(){
      const [rid, uid] = b.dataset.unlink.split('|');
      if (!confirm('Remove this person from ' + nameOf(rid) + '? They won\'t see its My shop any more.')) return;
      const { error } = await bnbClient.from('retailer_members').delete().eq('retailer_id', rid).eq('user_id', uid);
      if (error){ fail(error); return; }
      renderRetailers();
    }); });
  }
  function retailerForm(r){
    editingRetailer = r;
    const f = document.getElementById('ma-retailer-form');
    const v = r || { name: '', contact_name: '', phone: '', email: '', payout_phone: '', commission_pct: 10, payout_schedule: 'weekly', status: 'invited', notes: '' };
    const input = function(id, label, val, type, hint){
      return '<div class="field"><label for="ma-r-' + id + '">' + label + '</label><input type="' + (type || 'text') + '" id="ma-r-' + id + '" value="' + esc(val) + '">' + (hint ? '<div class="field-hint">' + hint + '</div>' : '') + '</div>';
    };
    f.innerHTML = '<div class="ma-card"><div class="ma-card-head"><b>' + (r ? 'Edit ' + esc(r.name) : 'New seller') + '</b></div>' +
      '<div class="field-row2">' + input('name', 'Shop name (shown as "Sold by")', v.name) + input('contact', 'Contact person', v.contact_name) + '</div>' +
      '<div class="field-row2">' + input('phone', 'Phone', v.phone, 'tel') + input('email', 'Email', v.email, 'email') + '</div>' +
      '<div class="field-row2">' + input('payout', 'M-Pesa number for payouts', v.payout_phone, 'tel') +
        input('commission', 'Gym commission (%)', v.commission_pct, 'number', 'Of the price of each item sold, not of the seller\'s delivery fee. 0 for a coach you don\'t charge.') + '</div>' +
      '<div class="field-row2"><div class="field"><label for="ma-r-schedule">Payouts</label><select id="ma-r-schedule">' +
        Object.keys(SCHEDULES).map(function(k){ return '<option value="' + k + '"' + (v.payout_schedule === k ? ' selected' : '') + '>' + SCHEDULES[k] + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label for="ma-r-status">Status</label><select id="ma-r-status">' +
        Object.keys(R_STATUS).map(function(k){ return '<option value="' + k + '"' + (v.status === k ? ' selected' : '') + '>' + R_STATUS[k] + (k === 'paused' ? ' (products off sale, no new orders)' : k === 'ended' ? ' (no longer selling)' : '') + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="field"><label for="ma-r-notes">Notes (only admins see these)</label><textarea id="ma-r-notes" rows="2">' + esc(v.notes) + '</textarea></div>' +
      '<div class="panel-actions"><button class="btn2" id="ma-r-cancel">Cancel</button><button class="btn2 primary" id="ma-r-save">Save</button></div></div>';
    document.getElementById('ma-r-cancel').addEventListener('click', function(){ f.innerHTML = ''; });
    document.getElementById('ma-r-save').addEventListener('click', saveRetailer);
    f.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  async function saveRetailer(){
    const val = function(id){ return document.getElementById('ma-r-' + id).value.trim(); };
    const row = {
      name: val('name'), contact_name: val('contact'), phone: val('phone'), email: val('email'), payout_phone: val('payout'),
      commission_pct: Math.min(100, Math.max(0, Number(val('commission')) || 0)), payout_schedule: val('schedule'), status: val('status'), notes: val('notes')
    };
    if (row.name.length < 2){ alert('Give the seller a name.'); return; }
    const { error } = editingRetailer ? await bnbClient.from('retailers').update(row).eq('id', editingRetailer.id)
      : await bnbClient.from('retailers').insert([row]);
    if (error){ fail(error, 'Could not save'); return; }
    shopToast('Saved.');
    renderRetailers();
    I.loadOptionsAndSellers().then(I.renderCatalog);
  }
  async function invite(id){
    const r = retailers.find(function(x){ return x.id === id; });
    const { data, error } = await bnbClient.rpc('create_retailer_invite', { p_retailer: id });
    if (error){ fail(error); return; }
    C.sheet('Invite code for ' + r.name,
      '<div class="ma-code">' + esc(data) + '</div>' +
      '<p>Give this code to ' + esc(r.contact_name || r.name) + '. It works once, for 14 days.</p>' +
      '<ol><li>They sign in on the gym\'s website with their own account, or create one.</li>' +
      '<li>They open <b>Member → My shop</b> (or Shop → "Selling through the gym?") and enter the code.</li>' +
      '<li>They read and sign their agreement there, once you\'ve sent it from Agreements.</li></ol>',
      [{ label: 'Copy code', primary: true, onClick: function(close){
        (navigator.clipboard ? navigator.clipboard.writeText(data) : Promise.reject()).then(function(){ shopToast('Code copied.'); }, function(){});
        close();
      } }]);
  }

  /* ---------------- PAYOUTS ---------------- */
  async function renderPayouts(){
    const box = panel('payouts');
    box.innerHTML = '<div class="field-hint">Loading…</div>';
    await loadRetailers();
    const list = retailers.filter(function(r){ return r.status !== 'invited'; });
    const statements = await Promise.all(list.map(function(r){ return bnbClient.rpc('retailer_statement', { p_retailer: r.id }); }));
    const hist = await bnbClient.from('retailer_payouts').select('*').order('paid_on', { ascending: false }).order('created_at', { ascending: false }).limit(50);
    let html = '<div class="admin-notice">What each seller has earned from paid orders (sales, plus their own delivery fees, less the gym\'s commission) and what\'s been paid out. Pay them by M-Pesa from the gym\'s account, then record it here with the M-Pesa code: they\'re notified, and it shows in their My shop.</div>' +
      '<table class="admin-grid-table"><thead><tr><th>Seller</th><th>Orders</th><th>Sales</th><th>Delivery</th><th>Commission</th><th>Paid out</th><th>Owed</th><th></th></tr></thead><tbody>' +
      (list.length ? list.map(function(r, i){
        const s = statements[i].data || {};
        return '<tr><td><b>' + esc(r.name) + '</b><div class="field-hint">' + esc(SCHEDULES[r.payout_schedule] || '') + ' · ' + esc(r.payout_phone || 'no payout number') +
          (s.last_paid ? '<br>Last paid ' + esc(s.last_paid) : '') + '</div></td>' +
          '<td>' + Number(s.orders || 0) + '</td><td class="mono">' + money(s.sales) + '</td><td class="mono">' + money(s.delivery) + '</td>' +
          '<td class="mono">' + money(s.commission) + '</td><td class="mono">' + money(s.paid_out) + '</td>' +
          '<td class="mono"><b>' + money(s.owed) + '</b></td>' +
          '<td><div class="row-actions"><button data-pay="' + r.id + '" data-owed="' + Number(s.owed || 0) + '">Record payout</button></div></td></tr>';
      }).join('') : '<tr><td colspan="8" style="text-align:center; padding:30px 0; color:var(--muted);">No active sellers yet.</td></tr>') +
      '</tbody></table><div id="ma-pay-form"></div>' +
      '<h3 class="ma-h">Recent payouts</h3>' +
      ((hist.data || []).length ? '<table class="admin-grid-table"><thead><tr><th>Date</th><th>Seller</th><th>Amount</th><th>M-Pesa</th><th>Note</th></tr></thead><tbody>' +
        hist.data.map(function(p){ return '<tr><td>' + esc(p.paid_on) + '</td><td>' + esc(nameOf(p.retailer_id)) + '</td><td class="mono">' + money(p.amount) + '</td><td class="mono">' + esc(p.mpesa_ref) + '</td><td>' + esc(p.note) + '</td></tr>'; }).join('') +
        '</tbody></table>' : '<div class="field-hint">None yet.</div>');
    box.innerHTML = html;
    box.querySelectorAll('[data-pay]').forEach(function(b){ b.addEventListener('click', function(){
      const r = retailers.find(function(x){ return x.id === b.dataset.pay; });
      const f = document.getElementById('ma-pay-form');
      f.innerHTML = '<div class="ma-card"><div class="ma-card-head"><b>Payout to ' + esc(r.name) + '</b> (' + esc(r.payout_phone || 'no payout number on file') + ')</div>' +
        '<div class="field-row2"><div class="field"><label for="ma-p-amount" data-cur-label="Amount ({cur})">Amount (KSh)</label><input type="number" id="ma-p-amount" min="1" step="1" value="' + Math.max(0, Number(b.dataset.owed)) + '"></div>' +
        '<div class="field"><label for="ma-p-ref">M-Pesa code</label><input type="text" id="ma-p-ref" maxlength="20" placeholder="e.g. TL45XYZ123"></div></div>' +
        '<div class="field-row2"><div class="field"><label for="ma-p-date">Paid on</label><input type="date" id="ma-p-date" value="' + new Date().toISOString().slice(0, 10) + '"></div>' +
        '<div class="field"><label for="ma-p-note">Note</label><input type="text" id="ma-p-note" maxlength="300"></div></div>' +
        '<div class="panel-actions"><button class="btn2" id="ma-p-cancel">Cancel</button><button class="btn2 primary" id="ma-p-save">Record payout</button></div></div>';
      document.getElementById('ma-p-cancel').addEventListener('click', function(){ f.innerHTML = ''; });
      document.getElementById('ma-p-save').addEventListener('click', async function(){
        const amount = Number(document.getElementById('ma-p-amount').value);
        if (!(amount > 0)){ alert('Enter the amount paid.'); return; }
        if (!confirm('Record a payout of ' + moneyText(amount) + ' to ' + r.name + '? They\'ll be notified.')) return;
        this.disabled = true;
        const { error } = await bnbClient.rpc('record_payout', { p_retailer: r.id, p_amount: amount, p_ref: document.getElementById('ma-p-ref').value,
          p_note: document.getElementById('ma-p-note').value, p_paid_on: document.getElementById('ma-p-date').value || null });
        if (error){ this.disabled = false; fail(error); return; }
        shopToast('Payout recorded.');
        renderPayouts();
      });
      f.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }); });
  }

  /* ---------------- AGREEMENTS ---------------- */
  let template = null;
  async function renderAgreements(){
    const box = panel('agreements');
    box.innerHTML = '<div class="field-hint">Loading…</div>';
    await loadRetailers();
    const [tpl, cons] = await Promise.all([
      bnbClient.from('contract_templates').select('*').order('updated_at').limit(1),
      bnbClient.from('retailer_contracts').select('*').order('created_at', { ascending: false })
    ]);
    if (tpl.error || cons.error){ box.innerHTML = '<div class="admin-notice">Could not load agreements: ' + esc((tpl.error || cons.error).message) + '</div>'; return; }
    template = (tpl.data || [])[0] || null;
    const contracts = cons.data || [];
    const actionsFor = function(c){
      const a = ['<button data-cview="' + c.id + '">View</button>'];
      if (c.status === 'draft') a.push('<button data-cedit="' + c.id + '">Edit</button>', '<button data-csend="' + c.id + '">Send</button>', '<button data-cdel="' + c.id + '">Delete</button>');
      if (c.status === 'sent' || c.status === 'signed'){
        if (!c.gym_signed_at) a.push('<button data-csign="' + c.id + '">Sign for the gym</button>');
        a.push('<button data-cprint="' + c.id + '">Print</button>', '<button data-cscan="' + c.id + '">Upload signed copy</button>');
        if (c.scan_path) a.push('<button data-copen="' + c.id + '">Open signed copy</button>');
        a.push('<button data-cvoid="' + c.id + '">Cancel it</button>');
      }
      return a.join('');
    };
    box.innerHTML =
      '<div class="admin-notice">Each seller gets their own copy of the agreement, made from the template with their details filled in. Change it for that seller if needed, then <b>Send</b> it: they read and sign it in My shop, and you sign for the gym here. Once anyone has signed, the wording is locked (cancel it and make a new one to change it). You can also print it, sign on paper and upload the signed copy. The template is a starting point, not legal advice: have a Kenyan advocate read it.</div>' +
      '<div class="admin-toolbar"><select id="ma-c-retailer"><option value="">Choose a seller…</option>' +
        retailers.filter(function(r){ return r.status !== 'ended'; }).map(function(r){ return '<option value="' + r.id + '">' + esc(r.name) + '</option>'; }).join('') +
      '</select><button class="btn2 primary" id="ma-c-new">+ New agreement from template</button><button class="btn2" id="ma-c-tpl">Edit the template</button></div>' +
      '<div id="ma-c-editor"></div>' +
      '<table class="admin-grid-table"><thead><tr><th>Seller</th><th>Agreement</th><th>Status</th><th>Seller signed</th><th>Gym signed</th><th></th></tr></thead><tbody>' +
      (contracts.length ? contracts.map(function(c){
        return '<tr><td><b>' + esc(nameOf(c.retailer_id)) + '</b></td><td>' + esc(c.title) + '<div class="field-hint">Made ' + esc(C.when(c.created_at)) + '</div></td>' +
          '<td>' + pill(C.STATUS[c.status] || c.status, c.status === 'signed') + (c.scan_path ? '<div class="field-hint">Paper copy uploaded</div>' : '') + '</td>' +
          '<td>' + (c.retailer_signed_at ? esc(c.retailer_name) + '<div class="field-hint">' + esc(C.when(c.retailer_signed_at)) + '</div>' : '—') + '</td>' +
          '<td>' + (c.gym_signed_at ? esc(c.gym_name) + '<div class="field-hint">' + esc(C.when(c.gym_signed_at)) + '</div>' : '—') + '</td>' +
          '<td><div class="row-actions ma-wrap">' + actionsFor(c) + '</div></td></tr>';
      }).join('') : '<tr><td colspan="6" style="text-align:center; padding:30px 0; color:var(--muted);">No agreements yet.</td></tr>') +
      '</tbody></table>';

    const byId = function(id){ return contracts.find(function(c){ return c.id === id; }); };
    document.getElementById('ma-c-tpl').addEventListener('click', editTemplate);
    document.getElementById('ma-c-new').addEventListener('click', async function(){
      const rid = document.getElementById('ma-c-retailer').value;
      if (!rid){ alert('Choose the seller first.'); return; }
      if (!template){ alert('There\'s no template yet. Run sql/129, or write one with "Edit the template".'); return; }
      const r = retailers.find(function(x){ return x.id === rid; });
      const { data, error } = await bnbClient.from('retailer_contracts').insert([{ retailer_id: rid, title: C.fill(template.title, r), body: C.fill(template.body, r) }]).select().single();
      if (error){ fail(error); return; }
      await renderAgreements();
      editContract(data);
    });
    box.querySelectorAll('[data-cview]').forEach(function(b){ b.addEventListener('click', function(){ const c = byId(b.dataset.cview); C.view(c, { retailerName: nameOf(c.retailer_id) }); }); });
    box.querySelectorAll('[data-cedit]').forEach(function(b){ b.addEventListener('click', function(){ editContract(byId(b.dataset.cedit)); }); });
    box.querySelectorAll('[data-cprint]').forEach(function(b){ b.addEventListener('click', function(){ const c = byId(b.dataset.cprint); C.print(c, nameOf(c.retailer_id)); }); });
    box.querySelectorAll('[data-copen]').forEach(function(b){ b.addEventListener('click', function(){ C.openScan(byId(b.dataset.copen)); }); });
    box.querySelectorAll('[data-cscan]').forEach(function(b){ b.addEventListener('click', async function(){ if (await C.uploadScan(byId(b.dataset.cscan))){ shopToast('Signed copy uploaded.'); renderAgreements(); } }); });
    box.querySelectorAll('[data-csign]').forEach(function(b){ b.addEventListener('click', function(){
      const c = byId(b.dataset.csign);
      C.view(c, { retailerName: nameOf(c.retailer_id), actions: [{ label: 'Sign for the gym', primary: true, onClick: async function(close){
        close();
        const res = await C.sign(c, 'You\'re signing for the gym. Your typed name, drawn signature and the time are saved with the exact wording.');
        if (res){ shopToast(res === 'signed by both' ? 'Signed by both sides.' : 'Signed for the gym.'); renderAgreements(); }
      } }] });
    }); });
    box.querySelectorAll('[data-csend]').forEach(function(b){ b.addEventListener('click', async function(){
      const c = byId(b.dataset.csend);
      if (!confirm('Send "' + c.title + '" to ' + nameOf(c.retailer_id) + '? They\'ll see it in My shop and can sign it. You can still change the wording until someone signs.')) return;
      const { error } = await bnbClient.from('retailer_contracts').update({ status: 'sent', sent_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', c.id);
      if (error){ fail(error); return; }
      await notifySeller(c.retailer_id, 'Your seller agreement with the gym is ready. Read and sign it in My shop.');
      shopToast('Sent.');
      renderAgreements();
    }); });
    box.querySelectorAll('[data-cvoid]').forEach(function(b){ b.addEventListener('click', async function(){
      const c = byId(b.dataset.cvoid);
      if (!confirm('Cancel "' + c.title + '" for ' + nameOf(c.retailer_id) + '? It stays on record as cancelled. Until they sign a new one, they can\'t send products for approval.')) return;
      const { error } = await bnbClient.from('retailer_contracts').update({ status: 'void', updated_at: new Date().toISOString() }).eq('id', c.id);
      if (error){ fail(error); return; }
      renderAgreements();
    }); });
    box.querySelectorAll('[data-cdel]').forEach(function(b){ b.addEventListener('click', async function(){
      const c = byId(b.dataset.cdel);
      if (!confirm('Delete this draft? It was never sent.')) return;
      const { error } = await bnbClient.from('retailer_contracts').delete().eq('id', c.id);
      if (error){ fail(error); return; }
      renderAgreements();
    }); });
  }
  function wordingEditor(title, body, heading, hint, onSave){
    const f = document.getElementById('ma-c-editor');
    f.innerHTML = '<div class="ma-card"><div class="ma-card-head"><b>' + esc(heading) + '</b></div>' +
      '<div class="admin-notice">' + hint + '</div>' +
      '<div class="field"><label for="ma-c-title">Title</label><input type="text" id="ma-c-title" maxlength="120" value="' + esc(title) + '"></div>' +
      '<div class="ma-compare"><div class="field"><label for="ma-c-body">Wording</label><textarea id="ma-c-body" rows="24">' + esc(body) + '</textarea>' +
      '<div class="field-hint"># Heading, ## Section, **bold**; a blank line starts a new paragraph.</div></div>' +
      '<div><label class="ma-col-head">Preview</label><div class="ct-doc ma-preview" id="ma-c-preview"></div></div></div>' +
      '<div class="panel-actions"><button class="btn2" id="ma-c-cancel">Close</button><button class="btn2 primary" id="ma-c-save">Save</button></div></div>';
    const preview = function(){ document.getElementById('ma-c-preview').innerHTML = C.renderMarkdown(document.getElementById('ma-c-body').value); };
    preview();
    document.getElementById('ma-c-body').addEventListener('input', preview);
    document.getElementById('ma-c-cancel').addEventListener('click', function(){ f.innerHTML = ''; });
    document.getElementById('ma-c-save').addEventListener('click', async function(){
      const t = document.getElementById('ma-c-title').value.trim(), b = document.getElementById('ma-c-body').value;
      if (!t || b.trim().length < 20){ alert('Give it a title and some wording.'); return; }
      this.disabled = true;
      const ok = await onSave(t, b);
      this.disabled = false;
      if (ok){ shopToast('Saved.'); f.innerHTML = ''; renderAgreements(); }
    });
    f.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function editTemplate(){
    wordingEditor(template ? template.title : 'Retailer Agreement', template ? template.body : '', 'The agreement template',
      'New agreements start from this. These fill in from each seller\'s details: {{retailer_name}}, {{contact_name}}, {{date}}, {{commission}}, {{payout_schedule}}, {{payout_phone}}. Changing the template doesn\'t change agreements already made.',
      async function(t, b){
        const { error } = template ? await bnbClient.from('contract_templates').update({ title: t, body: b, updated_at: new Date().toISOString() }).eq('id', template.id)
          : await bnbClient.from('contract_templates').insert([{ title: t, body: b }]);
        if (error){ fail(error, 'Could not save'); return false; }
        return true;
      });
  }
  function editContract(c){
    wordingEditor(c.title, c.body, 'Agreement for ' + nameOf(c.retailer_id), 'This copy is only for ' + esc(nameOf(c.retailer_id)) + '. Change anything agreed with them, then Send it from the list below.',
      async function(t, b){
        const { error } = await bnbClient.from('retailer_contracts').update({ title: t, body: b, updated_at: new Date().toISOString() }).eq('id', c.id);
        if (error){ fail(error, 'Could not save'); return false; }
        return true;
      });
  }

  const RENDER = { approvals: renderApprovals, retailers: renderRetailers, payouts: renderPayouts, agreements: renderAgreements };
  window.bnbMarketAdmin = { show: function(tab){ if (RENDER[tab]) RENDER[tab](); } };
})();
