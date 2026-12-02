/* =========================================================================
   MY SHOP — Member > My shop, for sellers (partner shops and coaches who
   sell through the gym's shop, sql/128-131): entering the invite code,
   products (photos, options, specs, collection/delivery) sent for approval,
   orders to get ready, the money they're owed, and the agreement to sign.
   ========================================================================= */
(function(){
  const C = window.BNB_CONTRACT, esc = C.esc;
  const TYPES = { merch: 'Merch / clothing', supplement: 'Supplement', gear: 'Gear / equipment', food: 'Food & drink', other: 'Other' };
  const P_STATUS = { draft: 'Draft', pending: 'Waiting for approval', live: 'On sale', rejected: 'Sent back', hidden: 'Off sale' };
  const PROGRESS = { '': 'Not started', ready: 'At the gym, ready to collect', sent: 'On its way', done: 'Complete' };
  const MAX_PHOTOS = 6;

  let shops = [], shop = null, section = 'products';
  let products = [], changes = {}, options = {}, contracts = [];
  let editing = null; // the product being edited (a working copy)

  function body(){ return document.getElementById('myshop-body'); }
  function money(n){ return window.BNB_CURRENCY ? BNB_CURRENCY.html(n, { short: true }) : 'KSh ' + Math.round(Number(n || 0)).toLocaleString('en-US'); }
  function moneyText(n){ return window.BNB_CURRENCY ? BNB_CURRENCY.format(n, { short: true }) : 'KSh ' + Math.round(Number(n || 0)).toLocaleString('en-US'); }
  function toast(msg){
    let el = document.getElementById('myshop-toast');
    if (!el){ el = document.createElement('div'); el.id = 'myshop-toast'; el.className = 'gal-toast'; document.body.appendChild(el); }
    el.textContent = msg; el.classList.add('show');
    clearTimeout(el._t); el._t = setTimeout(function(){ el.classList.remove('show'); }, 2800);
  }
  function me(){ return window.BNB_USERS && window.BNB_USERS.getSelf && window.BNB_USERS.getSelf(); }

  /* ---------------- LOADING ---------------- */
  async function show(){
    const box = body();
    if (!box) return;
    if (!me()){
      box.innerHTML = '<div class="ma-card myshop-join"><div class="ma-card-head"><b>Sell through the gym\'s shop</b></div>' +
        '<p>Partner shops, coaches and members can sell their products to the gym\'s members here. Here\'s how it works:</p>' + stepsHtml() +
        '<div class="admin-notice">Sign in (or create an account) to apply.</div></div>';
      return;
    }
    box.innerHTML = '<div class="field-hint">Loading…</div>';
    const { data, error } = await bnbClient.rpc('my_retailers');
    if (error){ box.innerHTML = '<div class="admin-notice">My shop isn\'t available yet.</div>'; return; }
    shops = data || [];
    if (!shops.length){ renderJoin(); return; }
    if (!shop || !shops.find(function(s){ return s.id === shop.id; })) shop = shops[0];
    else shop = shops.find(function(s){ return s.id === shop.id; });
    await loadShop();
    render();
  }
  async function loadShop(){
    const [p, ch, ct] = await Promise.all([
      bnbClient.from('products').select('*').eq('retailer_id', shop.id).order('updated_at', { ascending: false }),
      bnbClient.from('product_changes').select('*'),
      bnbClient.from('retailer_contracts').select('*').eq('retailer_id', shop.id).order('created_at', { ascending: false })
    ]);
    products = p.data || [];
    changes = {}; (ch.data || []).forEach(function(c){ changes[c.product_id] = c; });
    contracts = ct.data || [];
    options = {};
    if (products.length){
      const o = await bnbClient.from('product_options').select('*').in('product_id', products.map(function(x){ return x.id; })).eq('active', true).order('sort');
      (o.data || []).forEach(function(x){ (options[x.product_id] = options[x.product_id] || []).push(x); });
    }
  }
  function agreementSigned(){ return contracts.some(function(c){ return (c.status === 'sent' || c.status === 'signed') && c.retailer_signed_at; }); }
  function agreementToSign(){ return contracts.find(function(c){ return c.status === 'sent' && !c.retailer_signed_at; }); }

  /* ---------------- JOINING ---------------- */
  // The steps from interest to selling, shown to anyone thinking of it.
  const STEPS = [
    ['Apply', 'Tell the gym your shop\'s name and what you\'d sell (below). Got a seller code from the gym already? Enter it instead.'],
    ['The gym reviews it', 'You\'re notified when it\'s approved, with your commission and payout terms. Your shop is then set up on your own account.'],
    ['Sign the agreement', 'The gym sends your seller agreement here in My shop. Read it and sign it with your name and a drawn signature.'],
    ['Add your products', 'Photos, details, sizes or flavours, price and stock, and whether buyers collect at the gym or you deliver.'],
    ['The gym approves them', 'Each product goes on sale once the gym has checked it. Changes to a product on sale are checked too.'],
    ['Sell and get paid', 'Members order and pay the gym. You get the order (and the delivery address if you deliver), mark it ready or on its way, and the gym pays you by M-Pesa, less its commission.']
  ];
  function stepsHtml(){
    return '<ol class="myshop-steps">' + STEPS.map(function(s){ return '<li><b>' + esc(s[0]) + '</b><span>' + esc(s[1]) + '</span></li>'; }).join('') + '</ol>';
  }
  async function renderJoin(){
    const { data: apps } = await bnbClient.from('seller_applications').select('*').order('created_at', { ascending: false }).limit(1);
    const last = (apps || [])[0];
    const self = me() || {};
    let status = '';
    if (last && last.status === 'pending') status = '<div class="admin-notice myshop-alert">Your application for <b>' + esc(last.shop_name) + '</b> is with the gym. You\'ll be notified when they reply.</div>';
    if (last && last.status === 'declined') status = '<div class="admin-notice">Your application for <b>' + esc(last.shop_name) + '</b> wasn\'t approved' + (last.note ? ': ' + esc(last.note) : '.') + ' You can apply again below.</div>';
    const pending = last && last.status === 'pending';
    body().innerHTML = '<div class="ma-card myshop-join">' +
      '<div class="ma-card-head"><b>Sell through the gym\'s shop</b></div>' +
      '<p>Partner shops, coaches and members can sell their products to the gym\'s members here. The gym takes the payment and pays you out, less an agreed commission. Here\'s how it works:</p>' +
      stepsHtml() + status +
      (pending ? '' :
      '<div class="ma-card-head" style="margin-top:14px;"><b>Apply to sell</b></div>' +
      '<div class="field"><label for="ap-shop">Shop name (shown to buyers as "Sold by")</label><input type="text" id="ap-shop" maxlength="80"></div>' +
      '<div class="field"><label for="ap-sells">What would you sell?</label><textarea id="ap-sells" rows="3" maxlength="1000" placeholder="e.g. Protein and pre-workout from brands I stock; or my own training t-shirts"></textarea></div>' +
      '<div class="field-row2"><div class="field"><label for="ap-phone">Phone</label><input type="tel" id="ap-phone" maxlength="30" value="' + esc(self.phone || '') + '"></div>' +
      '<div class="field"><label for="ap-email">Email (optional)</label><input type="email" id="ap-email" maxlength="120" value="' + esc(self.email || '') + '"></div></div>' +
      '<div class="field"><label for="ap-payout">M-Pesa number for payouts</label><input type="tel" id="ap-payout" maxlength="30"><div class="field-hint">Where the gym sends your money. You can change it later with the gym.</div></div>' +
      '<div class="panel-actions"><button class="btn2 primary" id="ap-send">Send application</button></div>') +
      '<div class="ma-card-head" style="margin-top:14px;"><b>Have a seller code?</b></div>' +
      '<div class="admin-toolbar"><input type="text" id="myshop-code" maxlength="12" placeholder="Seller code" autocomplete="off" aria-label="Seller code">' +
      '<button class="btn2" id="myshop-join">Join with code</button></div>' +
      '<div class="field-hint">Read the <a href="shop-terms.html" target="_blank" rel="noopener">Shop terms</a> buyers agree to.</div></div>';
    const send = document.getElementById('ap-send');
    if (send) send.addEventListener('click', async function(){
      const v = function(id){ return document.getElementById(id).value.trim(); };
      if (v('ap-shop').length < 2){ alert('Give your shop a name.'); return; }
      if (v('ap-sells').length < 3){ alert('Say what you\'d like to sell.'); return; }
      if (v('ap-phone').replace(/\D/g, '').length < 9){ alert('Add a phone number the gym can reach you on.'); return; }
      this.disabled = true;
      const { error } = await bnbClient.rpc('apply_to_sell', { p_shop: v('ap-shop'), p_sells: v('ap-sells'), p_phone: v('ap-phone'), p_email: v('ap-email'), p_payout: v('ap-payout') });
      this.disabled = false;
      if (error){ alert(error.message || 'Could not send that.'); return; }
      toast('Application sent. The gym will get back to you.');
      renderJoin();
    });
    document.getElementById('myshop-join').addEventListener('click', async function(){
      const code = document.getElementById('myshop-code').value.trim();
      if (!code){ alert('Enter the code the gym gave you.'); return; }
      this.disabled = true;
      const { error } = await bnbClient.rpc('accept_retailer_invite', { p_code: code });
      this.disabled = false;
      if (error){ alert(error.message || 'That code didn\'t work.'); return; }
      const self = me();
      if (self && self.roles && self.roles.indexOf('retailer') === -1) self.roles.push('retailer');
      const plate = document.getElementById('myshop-plate');
      if (plate) plate.style.display = '';
      toast('Welcome! Your shop is set up.');
      section = 'agreement';
      show();
    });
  }

  /* ---------------- FRAME ---------------- */
  function render(){
    if (editing){ renderEditor(); return; }
    const toSign = agreementToSign();
    let html = '';
    if (shops.length > 1){
      html += '<div class="admin-toolbar"><select id="myshop-pick" aria-label="Shop">' + shops.map(function(s){
        return '<option value="' + s.id + '"' + (s.id === shop.id ? ' selected' : '') + '>' + esc(s.name) + '</option>';
      }).join('') + '</select></div>';
    }
    html += '<div class="myshop-head"><div class="myshop-name">' + esc(shop.name) + '</div>' +
      '<div class="field-hint">Gym commission ' + Number(shop.commission_pct) + '% · paid ' + esc(shop.payout_schedule) + ' to ' + esc(shop.payout_phone || '(no M-Pesa number yet: tell the gym)') + '</div></div>';
    if (shop.status === 'paused') html += '<div class="admin-notice">Your shop is paused by the gym: your products are off sale and can\'t be ordered. Talk to the gym.</div>';
    if (toSign) html += '<div class="admin-notice myshop-alert">Your agreement with the gym is ready. <b>Read and sign it</b> before sending products for approval. <button class="btn2 primary" data-go="agreement">Open it</button></div>';
    else if (!agreementSigned()) html += '<div class="admin-notice">You can add products now. Before you send them for approval, the gym will send you an agreement to sign here.</div>';
    html += '<div class="view-switch myshop-nav">' + [['products', 'Products'], ['orders', 'Orders'], ['money', 'Money'], ['agreement', 'Agreement']].map(function(t){
      return '<button type="button" data-go="' + t[0] + '"' + (section === t[0] ? ' class="active"' : '') + '>' + t[1] + '</button>';
    }).join('') + '</div><div id="myshop-section"></div>';
    body().innerHTML = html;
    const pick = document.getElementById('myshop-pick');
    if (pick) pick.addEventListener('change', async function(){ shop = shops.find(function(s){ return s.id === pick.value; }); await loadShop(); render(); });
    body().querySelectorAll('[data-go]').forEach(function(b){ b.addEventListener('click', function(){ section = b.dataset.go; render(); }); });
    ({ products: renderProducts, orders: renderOrders, money: renderMoney, agreement: renderAgreement })[section]();
  }
  function sec(){ return document.getElementById('myshop-section'); }

  /* ---------------- PRODUCTS ---------------- */
  function stockOf(p){
    const o = options[p.id] || [];
    return o.length ? o.reduce(function(n, x){ return n + Number(x.stock || 0); }, 0) : Number(p.stock || 0);
  }
  function renderProducts(){
    let html = '<div class="admin-toolbar"><button class="btn2 primary" id="myshop-add">+ Add product</button></div>';
    if (!products.length) html += '<div class="shop-empty" style="display:block;">No products yet. Add your first one: it starts as a draft only you can see.</div>';
    html += products.map(function(p){
      const ch = changes[p.id];
      const acts = ['<button data-edit="' + p.id + '">Edit</button>'];
      if (p.status === 'draft' || p.status === 'rejected') acts.push('<button data-submit="' + p.id + '">Send for approval</button>');
      if (p.status === 'live' && ch && !ch.submitted_at) acts.push('<button data-submit="' + p.id + '">Send changes</button>');
      if (p.status === 'live' || p.status === 'hidden') acts.push('<button data-stock="' + p.id + '">Update stock</button>');
      if (p.status === 'live') acts.push('<button data-hide="' + p.id + '">Take off sale</button>');
      if (p.status === 'hidden') acts.push('<button data-unhide="' + p.id + '">Put back on sale</button>');
      if (p.status !== 'live' && p.status !== 'pending') acts.push('<button data-del="' + p.id + '">Delete</button>');
      return '<div class="ma-card myshop-prod">' +
        (p.images && p.images.length ? '<img class="myshop-thumb" src="' + esc(p.images[0]) + '" alt="">' : '<div class="myshop-thumb empty">No photo</div>') +
        '<div class="myshop-prod-main"><div class="ma-prod-name">' + esc(p.name) + '</div>' +
          '<div><span class="status-pill' + (p.status === 'live' ? ' active' : '') + '">' + esc(P_STATUS[p.status] || p.status) + '</span> ' + money(p.price) + ' · ' + stockOf(p) + ' in stock</div>' +
          (p.review_note && (p.status === 'rejected' || p.status === 'live') ? '<div class="field-hint">Gym\'s note: ' + esc(p.review_note) + '</div>' : '') +
          (ch ? '<div class="field-hint">' + (ch.submitted_at ? 'Changes waiting for approval. The current version stays on sale until then.' : 'You have changes saved but not sent.') + '</div>' : '') +
          '<div class="row-actions ma-wrap">' + acts.join('') + '</div></div></div>';
    }).join('');
    sec().innerHTML = html;
    document.getElementById('myshop-add').addEventListener('click', function(){ openEditor(null); });
    const on = function(attr, fn){ sec().querySelectorAll('[data-' + attr + ']').forEach(function(b){ b.addEventListener('click', function(){ fn(b.dataset[attr.replace(/-./g, function(m){ return m[1].toUpperCase(); })], b); }); }); };
    on('edit', function(id){ openEditor(products.find(function(p){ return p.id === id; })); });
    on('submit', submit);
    on('stock', stockSheet);
    on('hide', function(id){ setHidden(id, true); });
    on('unhide', function(id){ setHidden(id, false); });
    on('del', async function(id){
      const p = products.find(function(x){ return x.id === id; });
      if (!confirm('Delete "' + p.name + '"? This can\'t be undone.')) return;
      const { error } = await bnbClient.rpc('delete_my_product', { p_id: id });
      if (error){ alert(error.message); return; }
      await loadShop(); render();
    });
  }
  async function submit(id, btn){
    if (!agreementSigned()){
      alert(agreementToSign() ? 'Sign your agreement first: open the Agreement tab.' : 'The gym hasn\'t sent your agreement yet. Once you\'ve signed it, you can send products for approval.');
      return;
    }
    if (btn) btn.disabled = true;
    const { data, error } = await bnbClient.rpc('submit_my_product', { p_id: id });
    if (btn) btn.disabled = false;
    if (error){ alert(error.message); return; }
    toast(data === 'changes sent' ? 'Changes sent to the gym for approval.' : 'Sent to the gym for approval.');
    await loadShop(); render();
  }
  async function setHidden(id, hidden){
    const { error } = await bnbClient.rpc('hide_my_product', { p_id: id, p_hidden: hidden });
    if (error){ alert(error.message); return; }
    toast(hidden ? 'Taken off sale.' : 'Back on sale.');
    await loadShop(); render();
  }
  function stockSheet(id){
    const p = products.find(function(x){ return x.id === id; }), o = options[id] || [];
    const rows = o.length ? o.map(function(x){ return '<div class="field-row2"><div class="field"><label>' + esc(x.label) + '</label><input type="number" min="0" step="1" data-ostock="' + x.id + '" value="' + Number(x.stock || 0) + '"></div></div>'; }).join('')
      : '<div class="field"><label>In stock</label><input type="number" min="0" step="1" id="myshop-stock-one" value="' + Number(p.stock || 0) + '"></div>';
    C.sheet('Stock: ' + p.name, '<p class="field-hint">Stock changes go straight through, no approval needed.</p>' + rows, [
      { label: 'Cancel', onClick: function(close){ close(); } },
      { label: 'Save', primary: true, onClick: async function(close, b){
        b.disabled = true;
        const calls = o.length ? o.map(function(x){
          return bnbClient.rpc('set_my_stock', { p_product: id, p_option: x.id, p_stock: Math.max(0, parseInt(document.querySelector('[data-ostock="' + x.id + '"]').value, 10) || 0) });
        }) : [bnbClient.rpc('set_my_stock', { p_product: id, p_option: null, p_stock: Math.max(0, parseInt(document.getElementById('myshop-stock-one').value, 10) || 0) })];
        const res = await Promise.all(calls);
        const err = res.find(function(r){ return r.error; });
        if (err){ b.disabled = false; alert(err.error.message); return; }
        close(); toast('Stock saved.');
        await loadShop(); render();
      } }
    ]);
  }

  /* ---------------- PRODUCT EDITOR ---------------- */
  function openEditor(p){
    // A live product's pending changes are edited, not the version on sale.
    const ch = p && changes[p.id];
    if (ch){
      const d = ch.data;
      editing = { id: p.id, status: p.status, name: d.name || '', type: d.type || 'other', category: d.category || '', brand: d.brand || '',
        summary: d.summary || '', details: d.details || '', price: d.price, stock: d.stock, specs: d.specs || [], images: d.images || [],
        options: (d.options || []).map(function(o){ return { id: o.id || '', label: o.label, stock: o.stock, price: o.price }; }),
        pickup: d.pickup !== false, delivery: d.delivery || 'none', delivery_fee: d.delivery_fee || 0 };
    } else if (p){
      editing = { id: p.id, status: p.status, name: p.name, type: p.type, category: p.category || '', brand: p.brand || '',
        summary: p.description || '', details: p.details || '', price: p.price, stock: p.stock, specs: p.specs || [], images: (p.images || []).slice(),
        options: (options[p.id] || []).map(function(o){ return { id: o.id, label: o.label, stock: o.stock, price: o.price }; }),
        pickup: p.fulfil_pickup !== false, delivery: p.fulfil_delivery === 'retailer' ? 'retailer' : 'none', delivery_fee: p.retailer_delivery_fee || 0 };
    } else {
      editing = { id: null, status: 'draft', name: '', type: 'merch', category: '', brand: '', summary: '', details: '', price: '', stock: 0,
        specs: [], images: [], options: [], pickup: true, delivery: 'none', delivery_fee: 0 };
    }
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  // Reads the form back into `editing` (so re-rendering keeps what was typed).
  function readForm(){
    const v = function(id){ const el = document.getElementById('me-' + id); return el ? el.value : ''; };
    editing.name = v('name').trim(); editing.type = v('type'); editing.category = v('category').trim(); editing.brand = v('brand').trim();
    editing.summary = v('summary').trim(); editing.details = v('details'); editing.price = v('price'); editing.stock = v('stock');
    editing.pickup = document.getElementById('me-pickup').checked; editing.delivery = v('delivery'); editing.delivery_fee = v('fee');
    editing.options = Array.from(document.querySelectorAll('[data-opt-row]')).map(function(r){
      return { id: r.dataset.optRow, label: r.querySelector('[data-k="label"]').value.trim(), stock: r.querySelector('[data-k="stock"]').value, price: r.querySelector('[data-k="price"]').value };
    });
    editing.specs = Array.from(document.querySelectorAll('[data-spec-row]')).map(function(r){
      return { label: r.querySelector('[data-k="label"]').value.trim(), value: r.querySelector('[data-k="value"]').value.trim() };
    });
  }
  function renderEditor(){
    const e = editing, live = e.status === 'live';
    const opt = function(o, i){
      return '<div class="myshop-row" data-opt-row="' + esc(o.id || '') + '">' +
        '<input type="text" data-k="label" maxlength="40" placeholder="e.g. Large, or Chocolate" value="' + esc(o.label) + '" aria-label="Option ' + (i + 1) + '">' +
        '<input type="number" data-k="stock" min="0" step="1" placeholder="Stock" value="' + esc(o.stock == null ? '' : o.stock) + '" aria-label="Stock"' + (live && o.id ? ' disabled title="Use Update stock"' : '') + '>' +
        '<input type="number" data-k="price" min="0" step="1" placeholder="Price if different" value="' + esc(o.price == null ? '' : o.price) + '" aria-label="Price if different">' +
        '<button type="button" class="ct-link" data-drop-opt="' + i + '" aria-label="Remove option">×</button></div>';
    };
    const spec = function(s, i){
      return '<div class="myshop-row" data-spec-row>' +
        '<input type="text" data-k="label" maxlength="40" placeholder="e.g. Weight" value="' + esc(s.label) + '" aria-label="Detail name">' +
        '<input type="text" data-k="value" maxlength="200" placeholder="e.g. 2 kg" value="' + esc(s.value) + '" aria-label="Detail">' +
        '<button type="button" class="ct-link" data-drop-spec="' + i + '" aria-label="Remove">×</button></div>';
    };
    sec_or_body().innerHTML =
      '<div class="ma-card myshop-editor"><div class="ma-card-head"><b>' + (e.id ? 'Edit ' + esc(e.name) : 'New product') + '</b></div>' +
      (live ? '<div class="admin-notice">This product is on sale. Your changes are kept separately and go live once the gym approves them; until then the current version stays on sale. To change stock, use <b>Update stock</b> on the product list (no approval needed).</div>' : '') +
      '<div class="field"><label>Photos (up to ' + MAX_PHOTOS + '; the first is the main one)</label><div class="myshop-photos">' +
        e.images.map(function(u, i){
          return '<div class="myshop-photo"><img src="' + esc(u) + '" alt="Photo ' + (i + 1) + '">' +
            (i ? '<button type="button" data-cover="' + i + '" title="Make main photo">★</button>' : '') +
            '<button type="button" data-drop-img="' + i + '" title="Remove">×</button></div>';
        }).join('') +
        (e.images.length < MAX_PHOTOS ? '<label class="myshop-photo add"><input type="file" accept="image/*" multiple id="me-photos" hidden>+ Add</label>' : '') +
      '</div><div class="field-hint">Clear photos on a plain background sell best. Large photos are made smaller before uploading.</div></div>' +
      '<div class="field-row2"><div class="field"><label for="me-name">Name</label><input type="text" id="me-name" maxlength="80" value="' + esc(e.name) + '"></div>' +
      '<div class="field"><label for="me-type">Kind</label><select id="me-type">' + Object.keys(TYPES).map(function(k){ return '<option value="' + k + '"' + (e.type === k ? ' selected' : '') + '>' + TYPES[k] + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="field-row2"><div class="field"><label for="me-brand">Brand</label><input type="text" id="me-brand" maxlength="60" value="' + esc(e.brand) + '"></div>' +
      '<div class="field"><label for="me-category">Category</label><input type="text" id="me-category" maxlength="40" placeholder="e.g. Protein, T-shirts" value="' + esc(e.category) + '"></div></div>' +
      '<div class="field"><label for="me-summary">Short description</label><input type="text" id="me-summary" maxlength="200" placeholder="One line shown on the product card" value="' + esc(e.summary) + '"></div>' +
      '<div class="field"><label for="me-details">Full details</label><textarea id="me-details" rows="6" maxlength="6000" placeholder="What it is, ingredients, sizing, care, how long delivery takes, your return policy…">' + esc(e.details) + '</textarea></div>' +
      '<div class="field-row2"><div class="field"><label for="me-price" data-cur-label="Price ({cur})">Price (KSh)</label><input type="number" id="me-price" min="0" step="1" value="' + esc(e.price) + '"></div>' +
      '<div class="field" id="me-stock-wrap"' + (e.options.length ? ' style="display:none;"' : '') + '><label for="me-stock">In stock</label><input type="number" id="me-stock" min="0" step="1" value="' + esc(e.stock == null ? 0 : e.stock) + '"' + (live ? ' disabled title="Use Update stock"' : '') + '></div></div>' +
      '<div class="field"><label>Options (sizes, flavours…), each with its own stock</label><div id="me-options">' + e.options.map(opt).join('') + '</div>' +
        '<button type="button" class="btn2" id="me-add-opt">+ Add option</button><div class="field-hint">Leave "Price if different" empty to use the main price.</div></div>' +
      '<div class="field"><label>Details table (weight, size, material…)</label><div id="me-specs">' + e.specs.map(spec).join('') + '</div>' +
        '<button type="button" class="btn2" id="me-add-spec">+ Add detail</button></div>' +
      '<div class="field"><label>How buyers get it</label>' +
        '<div><label><input type="checkbox" id="me-pickup"' + (e.pickup ? ' checked' : '') + '> Collect at the gym (you bring paid orders to the gym)</label></div>' +
        '<div class="field-row2"><div class="field"><select id="me-delivery" aria-label="Delivery"><option value="none"' + (e.delivery !== 'retailer' ? ' selected' : '') + '>No delivery</option><option value="retailer"' + (e.delivery === 'retailer' ? ' selected' : '') + '>I deliver it myself</option></select></div>' +
        '<div class="field" id="me-fee-wrap"' + (e.delivery === 'retailer' ? '' : ' style="display:none;"') + '><input type="number" id="me-fee" min="0" step="1" value="' + esc(e.delivery_fee) + '" aria-label="Your delivery fee" placeholder="Your delivery fee"><div class="field-hint">Your delivery fee is all yours: no commission on it.</div></div></div></div>' +
      '<div class="panel-actions"><button class="btn2" id="me-cancel">Cancel</button><button class="btn2" id="me-save">Save' + (live ? ' changes' : ' draft') + '</button>' +
        '<button class="btn2 primary" id="me-save-send">Save and send for approval</button></div></div>';

    const rerender = function(){ readForm(); renderEditor(); };
    document.getElementById('me-add-opt').addEventListener('click', function(){ readForm(); editing.options.push({ id: '', label: '', stock: 0, price: '' }); renderEditor(); });
    document.getElementById('me-add-spec').addEventListener('click', function(){ readForm(); editing.specs.push({ label: '', value: '' }); renderEditor(); });
    document.querySelectorAll('[data-drop-opt]').forEach(function(b){ b.addEventListener('click', function(){ readForm(); editing.options.splice(Number(b.dataset.dropOpt), 1); renderEditor(); }); });
    document.querySelectorAll('[data-drop-spec]').forEach(function(b){ b.addEventListener('click', function(){ readForm(); editing.specs.splice(Number(b.dataset.dropSpec), 1); renderEditor(); }); });
    document.querySelectorAll('[data-drop-img]').forEach(function(b){ b.addEventListener('click', function(){ readForm(); editing.images.splice(Number(b.dataset.dropImg), 1); renderEditor(); }); });
    document.querySelectorAll('[data-cover]').forEach(function(b){ b.addEventListener('click', function(){ readForm(); const u = editing.images.splice(Number(b.dataset.cover), 1)[0]; editing.images.unshift(u); renderEditor(); }); });
    document.getElementById('me-delivery').addEventListener('change', rerender);
    const photos = document.getElementById('me-photos');
    if (photos) photos.addEventListener('change', async function(){
      readForm();
      const files = Array.from(photos.files || []).slice(0, MAX_PHOTOS - editing.images.length);
      if (!files.length) return;
      toast('Uploading ' + files.length + ' photo' + (files.length === 1 ? '' : 's') + '…');
      for (const f of files){
        try { editing.images.push(await uploadPhoto(f)); }
        catch (err){ alert('A photo could not be uploaded: ' + (err.message || err)); }
      }
      renderEditor();
    });
    document.getElementById('me-cancel').addEventListener('click', function(){ editing = null; render(); });
    document.getElementById('me-save').addEventListener('click', function(){ save(false, this); });
    document.getElementById('me-save-send').addEventListener('click', function(){ save(true, this); });
  }
  // The editor replaces the whole My shop view while open.
  function sec_or_body(){ return body(); }

  // Shrinks a photo to at most 1600 px on its long side (JPEG) and uploads
  // it to product-images/<shop>/ (sql/128). Returns its public link.
  async function uploadPhoto(file){
    if (!/^image\//.test(file.type)) throw new Error('that file isn\'t a picture');
    const bmp = await createImageBitmap(file).catch(function(){ throw new Error('that picture can\'t be read here; try a JPEG or PNG'); });
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const cv = document.createElement('canvas');
    cv.width = Math.round(bmp.width * scale); cv.height = Math.round(bmp.height * scale);
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.drawImage(bmp, 0, 0, cv.width, cv.height);
    const blob = await new Promise(function(r){ cv.toBlob(r, 'image/jpeg', 0.85); });
    const path = shop.id + '/' + (window.BNB_UUID ? window.BNB_UUID() : Date.now() + '-' + Math.random().toString(36).slice(2)) + '.jpg';
    const { error } = await bnbClient.storage.from('product-images').upload(path, blob, { contentType: 'image/jpeg' });
    if (error) throw error;
    return bnbClient.storage.from('product-images').getPublicUrl(path).data.publicUrl;
  }

  async function save(send, btn){
    readForm();
    const e = editing;
    if (e.name.length < 2){ alert('Give the product a name.'); return; }
    const opts = e.options.filter(function(o){ return o.label; });
    if (!(Number(e.price) > 0) && !opts.some(function(o){ return Number(o.price) > 0; })){ alert('Set a price in shillings.'); return; }
    if (!e.pickup && e.delivery !== 'retailer'){ alert('Choose at least one way for buyers to get it: collection at the gym, or your own delivery.'); return; }
    if (send && !e.images.length){ alert('Add at least one photo before sending it for approval.'); return; }
    const payload = {
      id: e.id || '', retailer_id: shop.id, name: e.name, type: e.type, category: e.category, brand: e.brand,
      summary: e.summary, details: e.details, price: Number(e.price) || 0, stock: Math.max(0, parseInt(e.stock, 10) || 0),
      specs: e.specs.filter(function(s){ return s.label; }), images: e.images,
      options: opts.map(function(o){ return { id: o.id || '', label: o.label, stock: Math.max(0, parseInt(o.stock, 10) || 0), price: o.price === '' || o.price == null ? '' : Number(o.price) }; }),
      pickup: e.pickup, delivery: e.delivery, delivery_fee: e.delivery === 'retailer' ? Math.max(0, Number(e.delivery_fee) || 0) : 0
    };
    btn.disabled = true;
    const { data: id, error } = await bnbClient.rpc('save_my_product', { p: payload });
    btn.disabled = false;
    if (error){ alert(error.message); return; }
    editing = null;
    await loadShop();
    if (send){ render(); await submit(id); return; }
    toast(e.status === 'live' ? 'Changes saved. Send them to the gym when ready.' : 'Saved as a draft. Only you can see it.');
    render();
  }

  /* ---------------- ORDERS ---------------- */
  async function renderOrders(){
    sec().innerHTML = '<div class="field-hint">Loading…</div>';
    const { data, error } = await bnbClient.rpc('my_retailer_orders', { p_retailer: shop.id });
    if (error){ sec().innerHTML = '<div class="admin-notice">Could not load orders: ' + esc(error.message) + '</div>'; return; }
    const rows = data || [];
    let html = '<div class="admin-notice">Orders appear here as soon as they\'re placed, and become yours to supply once the gym confirms payment (you\'re notified). Then mark each step so the buyer is told: bring collection orders to the gym within 3 days and mark them <b>At the gym</b>; for your own deliveries, mark <b>On its way</b>, then <b>Delivered</b>. Buyers\' details are only for this order.</div>';
    if (!rows.length) html += '<div class="shop-empty" style="display:block;">No orders yet.</div>';
    html += rows.map(function(o){
      const paid = o.status === 'paid' || o.status === 'fulfilled';
      const seller = o.fulfilment === 'delivery' && o.delivery_address;
      const acts = [];
      if (paid && o.progress !== 'done'){
        if (o.fulfilment === 'pickup' && !o.progress) acts.push('<button data-prog="ready" data-id="' + o.id + '">At the gym</button>');
        if (o.fulfilment === 'delivery' && !o.progress) acts.push('<button data-prog="sent" data-id="' + o.id + '">On its way</button>');
        if (o.progress) acts.push('<button data-prog="done" data-id="' + o.id + '">' + (o.fulfilment === 'pickup' ? 'Collected' : 'Delivered') + '</button>');
        if (!o.issue) acts.push('<button data-issue="' + o.id + '">Can\'t supply it</button>');
      }
      return '<div class="ma-card"><div class="ma-card-head"><b>' + esc(o.product) + (o.option_label ? ' (' + esc(o.option_label) + ')' : '') + ' × ' + o.quantity + '</b>' +
        '<span class="field-hint"> · ' + esc(new Date(o.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })) + '</span></div>' +
        '<div>' + (paid ? '<span class="status-pill active">Paid</span>' : o.status === 'pending' ? '<span class="status-pill">Not paid yet</span>' :
            o.status === 'refunded' ? '<span class="status-pill">Refunded to the buyer</span>' : '<span class="status-pill">' + esc(o.status) + '</span>') +
          ' ' + esc(PROGRESS[o.progress || ''] || o.progress) + '</div>' +
        '<div class="field-hint">Buyer: ' + esc(o.member) + ' · ' + (o.fulfilment === 'pickup' ? 'Collects at the gym' : 'You deliver' + (seller ? '' : ' (address shown once paid)')) + '</div>' +
        (seller ? '<div class="myshop-address">' + esc(o.delivery_address) + '<br><a href="tel:' + esc(String(o.delivery_phone || '').replace(/\s/g, '')) + '">' + esc(o.delivery_phone) + '</a></div>' : '') +
        '<div class="field-hint">Total ' + money(o.amount) + (Number(o.delivery_fee) ? ' (delivery ' + money(o.delivery_fee) + ')' : '') + ' · gym commission ' + money(o.commission) + '</div>' +
        (o.issue && o.status !== 'refunded' ? '<div class="order-issue">You told the gym you can\'t supply it: ' + esc(o.issue) + '. The gym will refund the buyer.</div>' : '') +
        (acts.length ? '<div class="row-actions ma-wrap">' + acts.join('') + '</div>' : '') + '</div>';
    }).join('');
    sec().innerHTML = html;
    sec().querySelectorAll('[data-issue]').forEach(function(b){ b.addEventListener('click', async function(){
      const reason = prompt('Tell the gym why you can\'t supply this order (e.g. out of stock, damaged). The gym refunds the buyer.', '');
      if (reason === null) return;
      if (reason.trim().length < 3){ alert('Say what the problem is.'); return; }
      const { error } = await bnbClient.rpc('report_order_problem', { p_order: b.dataset.issue, p_reason: reason.trim() });
      if (error){ alert(error.message); return; }
      toast('The gym has been told.');
      renderOrders();
    }); });
    sec().querySelectorAll('[data-prog]').forEach(function(b){ b.addEventListener('click', async function(){
      b.disabled = true;
      const { error } = await bnbClient.rpc('set_order_progress', { p_order: b.dataset.id, p_progress: b.dataset.prog });
      if (error){ b.disabled = false; alert(error.message); return; }
      toast('Updated. The buyer has been told.');
      renderOrders();
    }); });
  }

  /* ---------------- MONEY ---------------- */
  async function renderMoney(){
    sec().innerHTML = '<div class="field-hint">Loading…</div>';
    const [st, pay] = await Promise.all([
      bnbClient.rpc('retailer_statement', { p_retailer: shop.id }),
      bnbClient.from('retailer_payouts').select('*').eq('retailer_id', shop.id).order('paid_on', { ascending: false })
    ]);
    if (st.error){ sec().innerHTML = '<div class="admin-notice">Could not load: ' + esc(st.error.message) + '</div>'; return; }
    const s = st.data || {};
    const tile = function(label, v, strong){ return '<div class="myshop-tile' + (strong ? ' strong' : '') + '"><div class="field-hint">' + label + '</div><div class="myshop-tile-v">' + money(v) + '</div></div>'; };
    sec().innerHTML = '<div class="admin-notice">From paid orders: your sales, plus your own delivery fees, less the gym\'s ' + Number(shop.commission_pct) + '% commission on sales. The gym pays you ' + esc(shop.payout_schedule) + ' by M-Pesa.</div>' +
      '<div class="myshop-tiles">' + tile('Sales (' + Number(s.orders || 0) + ' orders)', s.sales) + tile('Your delivery fees', s.delivery) + tile('Gym commission', s.commission) +
        tile('You\'ve earned', s.earned) + tile('Paid to you', s.paid_out) + tile('Owed to you now', s.owed, true) + '</div>' +
      '<h3 class="ma-h">Payouts</h3>' +
      ((pay.data || []).length ? '<table class="admin-grid-table"><thead><tr><th>Date</th><th>Amount</th><th>M-Pesa</th><th>Note</th></tr></thead><tbody>' +
        pay.data.map(function(p){ return '<tr><td>' + esc(p.paid_on) + '</td><td class="mono">' + money(p.amount) + '</td><td class="mono">' + esc(p.mpesa_ref) + '</td><td>' + esc(p.note) + '</td></tr>'; }).join('') +
        '</tbody></table>' : '<div class="field-hint">No payouts yet.</div>') +
      '<div class="field-hint" style="margin-top:12px;">See something wrong? Tell the gym within 30 days of the payout.</div>';
  }

  /* ---------------- AGREEMENT ---------------- */
  function renderAgreement(){
    const list = contracts.filter(function(c){ return c.status !== 'draft'; });
    let html = '';
    if (!list.length) html = '<div class="shop-empty" style="display:block;">The gym hasn\'t sent your agreement yet. You\'ll be notified when it\'s ready to read and sign.</div>';
    html += list.map(function(c){
      const acts = ['<button data-view="' + c.id + '">' + (c.status === 'sent' && !c.retailer_signed_at ? 'Read and sign' : 'Read') + '</button>'];
      if (c.status !== 'void') acts.push('<button data-print="' + c.id + '">Print</button>', '<button data-scan="' + c.id + '">Upload signed paper copy</button>');
      if (c.scan_path) acts.push('<button data-open="' + c.id + '">Open signed copy</button>');
      return '<div class="ma-card"><div class="ma-card-head"><b>' + esc(c.title) + '</b></div>' +
        '<div><span class="status-pill' + (c.status === 'signed' ? ' active' : '') + '">' + esc(C.STATUS[c.status] || c.status) + '</span></div>' +
        '<div class="field-hint">You: ' + (c.retailer_signed_at ? 'signed ' + esc(C.when(c.retailer_signed_at)) : 'not signed yet') +
        ' · The gym: ' + (c.gym_signed_at ? 'signed ' + esc(C.when(c.gym_signed_at)) : 'not signed yet') + '</div>' +
        '<div class="row-actions ma-wrap">' + acts.join('') + '</div></div>';
    }).join('');
    sec().innerHTML = html;
    const byId = function(id){ return contracts.find(function(c){ return c.id === id; }); };
    sec().querySelectorAll('[data-view]').forEach(function(b){ b.addEventListener('click', function(){
      const c = byId(b.dataset.view);
      const canSign = c.status === 'sent' && !c.retailer_signed_at;
      C.view(c, { retailerName: shop.name, actions: canSign ? [
        { label: 'Not now', onClick: function(close){ close(); } },
        { label: 'Sign it', primary: true, onClick: async function(close){
          close();
          const res = await C.sign(c, 'You\'re signing for ' + shop.name + '. By signing you agree to everything in this agreement. Your typed name, drawn signature and the time are saved with the exact wording.');
          if (res){ toast('Signed. You can now send products for approval.'); await loadShop(); render(); }
        } }
      ] : [{ label: 'Print', onClick: function(){ C.print(c, shop.name); } }] });
    }); });
    sec().querySelectorAll('[data-print]').forEach(function(b){ b.addEventListener('click', function(){ C.print(byId(b.dataset.print), shop.name); }); });
    sec().querySelectorAll('[data-open]').forEach(function(b){ b.addEventListener('click', function(){ C.openScan(byId(b.dataset.open)); }); });
    sec().querySelectorAll('[data-scan]').forEach(function(b){ b.addEventListener('click', async function(){
      if (await C.uploadScan(byId(b.dataset.scan))){ toast('Signed copy uploaded.'); await loadShop(); render(); }
    }); });
  }

  window.bnbMyShopOnTabShown = function(){ show(); };
  window.bnbMyShop = { show: show };
  show();
})();
