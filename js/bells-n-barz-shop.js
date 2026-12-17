(function(){
  // The shop itself is on the main site; the editor (products, orders,
  // delivery areas) is in js/bells-n-barz-shop-admin.js on the staff portal,
  // which loads this file for its data but has none of the shop's markup.
  const HAS_READER = !!document.getElementById('shop-view-shop');

  const PRODUCTS_KEY = 'bnb-shop-products-v1';

  function productToRow(p){
    return {
      id: (p.id && p.id.length === 36) ? p.id : undefined,
      type: p.type, name: p.name, description: p.desc, price: p.price,
      credits: p.credits || null, stock: (p.stock === undefined ? null : p.stock),
      checkout_url: p.checkoutUrl || null,
      active: p.active !== false,
      // Photos, details and delivery (sql/128). Options are saved separately (product_options).
      brand: p.brand || '', category: p.category || '', details: p.details || '',
      specs: p.specs || [], images: p.images || [],
      fulfil_pickup: p.pickup !== false, fulfil_delivery: p.delivery === 'none' ? 'none' : 'gym'
    };
  }
  function rowToProduct(r){
    return {
      id: r.id, type: r.type, name: r.name, desc: r.description, price: r.price,
      credits: r.credits, stock: r.stock, checkoutUrl: r.checkout_url||'',
      fileUrl: '', active: r.active,
      // Marketplace (sql/128): who sells it, its approval state, photos,
      // details, options and how it reaches the buyer.
      retailerId: r.retailer_id || null, status: r.status || 'live',
      category: r.category || '', brand: r.brand || '', details: r.details || '',
      specs: Array.isArray(r.specs) ? r.specs : [], images: Array.isArray(r.images) ? r.images : [],
      pickup: r.fulfil_pickup !== false, delivery: r.fulfil_delivery || 'gym',
      deliveryFee: Number(r.retailer_delivery_fee || 0), options: [], createdAt: r.created_at || ''
    };
  }
  // On sale: switched on and approved. Staff and retailers can also read
  // drafts (sql/128), which must never show in the catalog.
  // A seller's products show only while the seller is trading (sql/131).
  let sellersLoaded = false;
  function isLive(p){ return p.active && (p.status || 'live') === 'live' && (!p.retailerId || (sellersLoaded && !!sellers[p.retailerId])); }
  function stockOf(p){
    return p.options && p.options.length ? p.options.reduce(function(n, o){ return n + Number(o.stock || 0); }, 0) : Number(p.stock || 0);
  }
  // What buyers can order: stock less what other people's unpaid orders are
  // holding (sql/136). Staff see the real stock (stockOf).
  function optAvail(o){ return Math.max(0, Number(o.stock || 0) - Number(o.held || 0)); }
  function availOf(p){
    return p.options && p.options.length ? p.options.reduce(function(n, o){ return n + optAvail(o); }, 0) : Math.max(0, Number(p.stock || 0) - Number(p.held || 0));
  }
  // The gym's own products, which the staff editor saves as a list. A
  // retailer's products are only ever changed through their own functions,
  // so they're kept out of this list (it deletes rows missing from it).
  function gymRows(){
    return products.filter(function(p){ return p.id && p.id.length === 36 && !p.retailerId; }).map(productToRow);
  }

  // The demo products the shop started with were removed (sql/133), so the
  // one-time seed migration no longer adds any.
  async function migrateSeedProducts(){ return 0; }
  window.BNB_MIGRATE = window.BNB_MIGRATE || {};
  window.BNB_MIGRATE.products = migrateSeedProducts;

  // Nothing shows until the real products arrive (refreshProductsFromSupabase).
  function loadProducts(){ return []; }
  let catalogReady=false;
  async function refreshProductsFromSupabase(){
    const { data, error } = await bnbClient.from('products').select('*');
    if (error) { console.error('Supabase load products failed:', error); return; }
    {
      products = (data || []).map(rowToProduct);
      productsSync.reset(gymRows());
      await Promise.all([loadProductFiles(), loadOptionsAndSellers()]);
      catalogReady=true;
      if(HAS_READER&&document.getElementById('shop-basket-backdrop').classList.contains('show'))openBasket();
      if (window.bnbShopAdmin) window.bnbShopAdmin.render();
      renderCatalog();
    }
  }
  // Options (sizes, flavours) and seller names (sql/128, sql/131). Before
  // that SQL both just come back empty.
  let sellers = {}, gymName = "Belle's n' Barz";
  async function loadOptionsAndSellers(){
    const [opts, sel, cfg, held] = await Promise.all([
      bnbClient.from('product_options').select('*').eq('active', true).order('sort'),
      bnbClient.rpc('shop_sellers'),
      bnbClient.from('app_config').select('value').eq('key', 'gym_name').maybeSingle(),
      bnbClient.rpc('shop_stock_held')
    ]);
    loadOrderingTimes();
    const heldRows = held.error ? [] : (held.data || []);
    const heldFor = function(pid, oid){
      const r = heldRows.find(function(h){ return h.product_id === pid && (h.option_id || null) === (oid || null); });
      return r ? Number(r.held) : 0;
    };
    if (!opts.error) products.forEach(function(p){
      p.options = (opts.data || []).filter(function(o){ return o.product_id === p.id; })
        .map(function(o){ return { id: o.id, label: o.label, stock: Number(o.stock || 0), held: heldFor(p.id, o.id), price: o.price == null ? null : Number(o.price) }; });
    });
    products.forEach(function(p){ p.held = heldFor(p.id, null); });
    if (!sel.error){ sellers = {}; (sel.data || []).forEach(function(r){ sellers[r.id] = r.name; }); sellersLoaded = true; }
    if (!cfg.error && cfg.data && cfg.data.value) gymName = cfg.data.value;
  }
  function sellerName(p){ return p.retailerId ? (sellers[p.retailerId] || 'Another seller') : gymName; }

  // Download links are private to staff (sql/98); buyers get theirs after paying.
  async function loadProductFiles(){
    const { data, error } = await bnbClient.from('product_files').select('product_id, file_url');
    if (error) return;
    products.forEach(function(p){ const f = (data || []).find(function(x){ return x.product_id === p.id; }); p.fileUrl = f ? f.file_url : ''; });
  }
  async function saveProductFile(id, url){
    const { error } = url ? await bnbClient.from('product_files').upsert({ product_id: id, file_url: url, updated_at: new Date().toISOString() })
      : await bnbClient.from('product_files').delete().eq('product_id', id);
    if (error) shopToast('The download link could not be saved: ' + error.message);
  }
  // Sends only changed products and deletes removed ones (bnbTableSync,
  // main HTML) — deleting a product used to vanish locally only.
  const productsSync = bnbTableSync('products');
  function saveProducts(){
    return productsSync.save(gymRows());
  }

  let products = loadProducts();
  refreshProductsFromSupabase(); // async — replaces seed data once Supabase responds

  const TYPE_LABELS = { merch:'Merch', supplement:'Supplement', package:'Session Package', digital:'Digital / Ebook', gear:'Gear', food:'Food & Drink', other:'Other' };

  // Exposed for later build stages (booking-tab credit deduction, invoice
  // wiring) the same way BNB_USERS is exposed for cross-module reads.
  window.BNB_PRODUCTS = {
    getAll: function(){ return products.slice(); },
    getById: function(id){ return products.find(function(p){ return p.id===id; }); }
  };

  // USD prices, shown in the visitor's chosen currency (js/bells-n-barz-currency.js).
  // money() is HTML; moneyText() is for textContent.
  function money(n){ return BNB_CURRENCY.html(n, { short:true }); }
  function moneyText(n){ return BNB_CURRENCY.format(n, { short:true }); }
  function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

  let shopToastTimer = null;
  function shopToast(msg){
    let el = document.getElementById('shop-toast');
    if (!el){
      el = document.createElement('div');
      el.id = 'shop-toast';
      el.className = 'gal-toast';
      document.querySelector('.shop-scope').appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(shopToastTimer);
    shopToastTimer = setTimeout(()=> el.classList.remove('show'), 2600);
  }

  /* ---------------- MODE SWITCH ---------------- */
  const modeSwitch = document.getElementById('shop-mode-switch');
  const views = { view: document.getElementById('shop-view-shop'), admin: document.getElementById('shop-view-admin') };
  if (modeSwitch) modeSwitch.querySelectorAll('button').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const show = ()=>{
        modeSwitch.querySelectorAll('button').forEach(b=> b.classList.toggle('active', b===btn));
        Object.keys(views).forEach(k=> views[k] && views[k].classList.toggle('active', k===btn.dataset.mode));
      };
      if (btn.dataset.mode === 'admin'){
        if (typeof isSignedIn === 'function' && !isSignedIn()){ goToLoginPrompt(); return; }
        if (typeof isStaff === 'function' && !isStaff()){ showStaffOnlyToast(); return; }
        bnbLoadModule('shopAdmin').then(()=>{ show(); if (window.bnbShopAdmin) window.bnbShopAdmin.render(); }).catch(err => console.error(err));
        return;
      }
      show();
    });
  });

  /* ---------------- PUBLIC CATALOG ---------------- */
  let activeFilter = 'all';
  const FILTERS = [ ['all','All'], ['package','Coaching packages'], ['merch','Clothing & accessories'], ['supplement','Supplements'], ['gear','Equipment'], ['food','Food & Drink'], ['digital','Training programmes & ebooks'], ['other','Other'] ];
  // Kinds only retailers use; their cards appear once something's on sale.
  const OPTIONAL_FILTERS = ['food', 'other'];

  // Scroll so el sits just below the sticky site nav and this page's own
  // sticky header (both vary in height, so measure them at click time).
  function scrollBelowHeaders(el){
    if (!el) return;
    const nav = document.querySelector('.outer-header');
    const head = el.closest('.site-page') && el.closest('.site-page').querySelector('header.site');
    const offset = (nav ? nav.getBoundingClientRect().height : 0) + (head ? head.getBoundingClientRect().height : 0) + 12;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - offset, behavior: 'smooth' });
  }

  // Shop opens on its category cards (like the Gym sections); a card swaps
  // them for that category's products plus "Back to Shop".
  function openShopCategory(filter){
    if (!HAS_READER) return;
    activeFilter = filter;
    renderCatalog();
    document.getElementById('shop-view-shop').classList.add('shop-browse');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function showShopCards(){
    if (!HAS_READER) return;
    document.getElementById('shop-view-shop').classList.remove('shop-browse');
  }
  if (HAS_READER) document.getElementById('shop-back-btn').addEventListener('click', ()=>{
    document.getElementById('shop-search').value = '';
    document.getElementById('shop-search-note').hidden = true;
    showShopCards(); window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  window.bnbShopShowCards = showShopCards;
  // "Want to sell through the gym?" opens Member > My shop: the steps, and
  // (signed in) the application form or a seller code.
  if (HAS_READER) document.getElementById('shop-seller-link').addEventListener('click', function(){
    if (typeof window.switchSite === 'function') window.switchSite('gym');
    if (typeof window.switchTab === 'function') window.switchTab('myshop');
  });
  window.bnbShopOpen = openShopCategory;

  // Category cards (icon, name, item count) — same look as Blog/Gallery.
  const FILTER_ICONS = { all:'🛍️', package:'🎟️', merch:'👕', supplement:'💊', digital:'📱', gear:'🏋️', food:'🥤', other:'✨' };
  function renderTypeTabs(){
    if (!HAS_READER) return;
    const bar = document.getElementById('shop-type-tabs');
    const live = products.filter(p=>isLive(p)&&(!document.getElementById('market-stock').checked||!isPhysical(p)||availOf(p)>0));
    bar.innerHTML = FILTERS.map(function(f){
      const n = f[0] === 'all' ? live.length : live.filter(function(p){ return p.type === f[0]; }).length;
      if (!n && OPTIONAL_FILTERS.indexOf(f[0]) !== -1) return '';
      return '<button type="button" data-filter="' + f[0] + '" class="cat-card' + (activeFilter===f[0]?' active':'') + (n===0?' empty':'') + '">' +
        '<span class="cat-card-icon" aria-hidden="true">' + FILTER_ICONS[f[0]] + '</span>' +
        '<span class="cat-card-name">' + f[1] + '</span>' +
        '<span class="cat-card-count">' + n + ' item' + (n===1?'':'s') + '</span></button>';
    }).join('');
    bar.querySelectorAll('button').forEach(function(btn){
      btn.addEventListener('click', function(){
        openShopCategory(btn.dataset.filter);
      });
    });
  }

  function productCardHtml(p){
    if (p.type === 'package'){
      return '<div class="shop-pkg-card">' +
        '<div class="shop-pkg-left">' +
          '<div class="shop-pkg-badge">' + esc(p.credits||'?') + '</div>' +
          '<div><div class="shop-pkg-name">' + esc(p.name) + '</div><div class="shop-pkg-desc">' + esc(p.desc) + '</div></div>' +
        '</div>' +
        '<div class="shop-pkg-right">' +
          '<div class="shop-pkg-price">' + money(p.price) + '</div>' +
          '<button class="shop-buy-btn invoice" style="margin-top:8px;" data-buy="' + p.id + '">View package</button>' +
        '</div>' +
      '</div>';
    }
    const stock = availOf(p), reserved = stock <= 0 && stockOf(p) > 0;
    const stockHtml = reserved ? '<span class="shop-stock out">Reserved for now</span>' : stock <= 0 ? '<span class="shop-stock out">Out of stock</span>'
      : stock <= 3 ? '<span class="shop-stock low">' + stock + ' left</span>'
      : '<span class="shop-stock">' + stock + ' in stock</span>';

    if (p.type === 'digital'){
      return '<div class="shop-card">' +
        '<div class="shop-card-img">&#9733;</div>' +
        '<div class="shop-card-body">' +
          '<div class="shop-card-name">' + esc(p.name) + '</div>' +
          '<div class="shop-card-desc">' + esc(p.desc) + '</div>' +
          '<div class="shop-card-foot"><div class="shop-price">' + money(p.price) + '</div><span class="shop-stock">Download after payment</span></div>' +
          '<button class="shop-buy-btn checkout" data-buy="' + p.id + '">Buy Now</button>' +
        '</div>' +
      '</div>';
    }

    const prices = (p.options || []).map(function(o){ return o.price == null ? Number(p.price) : o.price; });
    const from = prices.length && Math.min.apply(null, prices) !== Math.max.apply(null, prices);
    return '<div class="shop-card">' +
      '<button type="button" class="shop-card-img' + (p.images.length ? ' has-photo' : '') + '" data-view="' + p.id + '" aria-label="' + esc(p.name) + ': details">' +
        (p.images.length ? '<img src="' + esc(p.images[0]) + '" alt="" loading="lazy">' : '&#9733;') + '</button>' +
      '<div class="shop-card-body">' +
        '<div class="shop-card-name">' + esc(p.name) + '</div>' +
        '<div class="shop-card-seller">Sold by ' + esc(sellerName(p)) + '</div>' +
        '<div class="shop-card-desc">' + esc(p.desc) + '</div>' +
        '<div class="shop-card-foot"><div class="shop-price">' + (from ? 'From ' + money(Math.min.apply(null, prices)) : money(prices.length ? prices[0] : p.price)) + '</div>' + stockHtml + '</div>' +
        (stock<=0
          ? '<button class="shop-buy-btn checkout" disabled>' + (reserved ? 'Reserved' : 'Sold Out') + '</button>'
          : '<button class="shop-buy-btn checkout" data-buy="' + p.id + '">Buy Now</button>') +
      '</div>' +
    '</div>';
  }

  /* ---------------- SEARCH AND SORT ---------------- */
  function searchQuery(){ const el = document.getElementById('shop-search'); return el ? el.value.trim() : ''; }
  // Every word must appear in the name, brand, category, description, details or seller.
  function matches(p, q){
    if (!q) return true;
    const hay = [p.name, p.brand, p.category, p.desc, p.details, sellerName(p), TYPE_LABELS[p.type] || p.type,({gear:'equipment',merch:'clothing accessories',digital:'training programmes programs ebooks',package:'coaching sessions'})[p.type],
      (p.options || []).map(function(o){ return o.label; }).join(' ')].join(' ').toLowerCase();
    return q.toLowerCase().split(/\s+/).every(function(w){ return hay.indexOf(w) !== -1; });
  }
  function lowestPrice(p){
    const prices = (p.options || []).map(function(o){ return o.price == null ? Number(p.price) : o.price; });
    return prices.length ? Math.min.apply(null, prices) : Number(p.price || 0);
  }
  function sortProducts(list){
    const how = (document.getElementById('shop-sort') || {}).value || '';
    const out = list.slice();
    if (how === 'price-asc') out.sort(function(a, b){ return lowestPrice(a) - lowestPrice(b); });
    if (how === 'price-desc') out.sort(function(a, b){ return lowestPrice(b) - lowestPrice(a); });
    if (how === 'name') out.sort(function(a, b){ return String(a.name).localeCompare(String(b.name)); });
    if (how === 'new') out.sort(function(a, b){ return String(b.createdAt).localeCompare(String(a.createdAt)); });
    return out;
  }
  if (HAS_READER){
    let searchTimer = null;
    document.getElementById('shop-search').addEventListener('input', function(){
      clearTimeout(searchTimer);
      searchTimer = setTimeout(function(){
        // Searching shows results straight away, across every kind.
        if (searchQuery()){ activeFilter = 'all'; document.getElementById('shop-view-shop').classList.add('shop-browse'); }
        renderCatalog();
      }, 150);
    });
    document.getElementById('shop-sort').addEventListener('change', function(){
      if (!document.getElementById('shop-view-shop').classList.contains('shop-browse')){ activeFilter = 'all'; document.getElementById('shop-view-shop').classList.add('shop-browse'); }
      renderCatalog();
    });
  }

  function renderCatalog(){
    if (!HAS_READER) return;
    renderTypeTabs(); // keeps the category card counts in step with the products
    const q = searchQuery();
    const visible = sortProducts(products.filter(function(p){ return isLive(p) && (!document.getElementById('market-stock').checked||!isPhysical(p)||availOf(p)>0) && (activeFilter==='all' || p.type===activeFilter) && matches(p, q); }));
    const body = document.getElementById('shop-catalog-body');
    document.getElementById('shop-empty-msg').style.display = visible.length ? 'none' : 'block';
    const note = document.getElementById('shop-search-note');
    note.hidden = !q;
    if (q) note.textContent = visible.length ? visible.length + ' result' + (visible.length === 1 ? '' : 's') + ' for "' + q + '"' : 'Nothing found for "' + q + '". Try another word.';

    const groups = activeFilter === 'all' ? ['package','merch','supplement','gear','food','digital','other'] : [activeFilter];
    let html = '';
    // Searching or sorting shows one list in that order, not one per kind.
    const sorted = (document.getElementById('shop-sort') || {}).value;
    if (q || sorted){
      const packs = visible.filter(function(p){ return p.type === 'package'; }), rest = visible.filter(function(p){ return p.type !== 'package'; });
      if (rest.length) html += '<div class="shop-grid">' + rest.map(productCardHtml).join('') + '</div>';
      if (packs.length) html += '<div class="shop-section-label">' + TYPE_LABELS.package + '</div><div>' + packs.map(productCardHtml).join('') + '</div>';
    }
    if (!(q || sorted)) groups.forEach(function(type){
      const items = visible.filter(function(p){ return p.type===type; });
      if (!items.length) return;
      html += '<div class="shop-section-label">' + TYPE_LABELS[type] + '</div>';
      if (type === 'package'){
        html += '<div>' + items.map(productCardHtml).join('') + '</div>';
      } else {
        html += '<div class="shop-grid">' + items.map(productCardHtml).join('') + '</div>';
      }
    });
    body.innerHTML = html;
    // All catalogue products share the order panel and basket.
    body.querySelectorAll('[data-view]').forEach(function(btn){
      btn.addEventListener('click', function(){
        const p = products.find(function(x){ return x.id===btn.dataset.view; });
        if (p) openOrderPanel(p);
      });
    });
    body.querySelectorAll('[data-buy]').forEach(function(btn){
      btn.addEventListener('click', function(){
        const p = products.find(function(x){ return x.id===btn.dataset.buy; });
        if (!p) return;
        openOrderPanel(p);
      });
    });
  }

  /* ---------------- ORDERS (merch/supplement) ---------------- */
  // One orders table for the website and app: names come from the member and product it points to.
  function rowToOrder(r){
    return {
      id: r.id, userId: r.user_id, productId: r.product_id,
      productName: (r.products && r.products.name) || 'Product', productType: (r.products && r.products.type) || '',
      buyerName: (r.users && r.users.full_name) || 'Member', buyerEmail: (r.users && r.users.email) || '',
      qty: r.quantity, total: r.amount, status: r.status || 'pending', createdAt: r.created_at,
      fulfilment: r.fulfilment || 'pickup', zone: r.delivery_zone || '', fee: Number(r.delivery_fee || 0),
      address: r.delivery_address || '', phone: r.delivery_phone || '',
      retailerId: r.retailer_id || null, optionLabel: r.option_label || '', progress: r.progress || '',
      // Basket (sql/135), refunds and sellers' problems (sql/134).
      checkoutId: r.checkout_id || null, issue: r.issue || '', refundRef: r.refund_ref || '', refundReason: r.refund_reason || '',
      // For receipts (sql/137).
      paidAt: r.paid_at || '', refundedAt: r.refunded_at || '', unitPrice: r.unit_price == null ? null : Number(r.unit_price),
      // Collection at the gym (sql/138).
      collectCode: r.collect_code || '', collectedAt: r.collected_at || ''
    };
  }
  function marketState(items,claims){
    if(!items.some(o=>o.status==='pending'))return 'closed';
    if(!claims)return 'unknown';
    const list=claims.filter(c=>items.some(o=>o.id===c.order_id||(o.checkoutId&&o.checkoutId===c.checkout_id)));
    if(list.some(c=>c.status==='pending'))return 'review';
    if(list.some(c=>c.status==='confirmed'))return 'check';
    return list.some(c=>c.status==='rejected')?'rejected':'due';
  }
  function invoiceState(i){
    return i.activated?'Applied':i.review?'Under review':!Number.isFinite(Number(i.balance))||i.balance==null?'Check with reception':Number(i.balance)<=0.005?'Paid':'Payment due';
  }
  const buyer=()=>window.BNB_USERS?.getSelf()?.id;
  let claims=null,orderVersion=0,planVersion=0;
  async function marketPlans(){
    const box=document.getElementById('market-plans');
    if(!box)return;
    const version=++planVersion,id=buyer();
    box.textContent='Loading plans…';
    const [plans,bills]=await Promise.all([
      bnbClient.from('membership_plans').select('id,name,days,description,price').eq('active',true).order('sort'),
      id?bnbClient.rpc('market_invoices'):Promise.resolve({data:[]})
    ]);
    if(version!==planVersion||id!==buyer())return;
    const invoices=bills.data||[],outstanding=invoices.some(i=>Number(i.balance)>0.005&&!i.activated);
    box.innerHTML='<p>Memberships use a separate invoice. Your plan starts or extends after the gym confirms full payment.</p>'+
     (bills.error?'<p>Could not load invoices. Check the connection and database update 157.</p>':'')+
     invoices.map(i=>'<article><small>'+esc(i.day)+' · '+invoiceState(i)+'</small><h3>'+esc(i.title)+'</h3>'+money(i.amount)+
       (invoiceState(i)==='Payment due'?'<button data-bill="'+esc(i.id)+'">Pay balance · '+esc(moneyText(i.balance))+'</button>':'')+'</article>').join('')+
     (plans.error?'<p>Plans unavailable. Contact reception.</p>':(plans.data||[]).map(p=>'<article><small>'+Number(p.days)+' days</small><h3>'+esc(p.name)+'</h3><p>'+esc(p.description)+'</p><b>'+money(p.price)+'</b>'+
       (Number(p.price)<=0?'<p>Ask at reception to activate.</p>':!outstanding&&!bills.error?'<button data-plan="'+esc(p.id)+'">'+(id?'Choose plan':'Sign in to join')+'</button>':'')+'</article>').join('')||'<p>No plans published yet. Contact reception.</p>')+
     '<p role="status"></p>';
    box.onclick=async e=>{
      const b=e.target.closest('button');
      if(!b||id!==buyer()||version!==planVersion)return;
      if(!id)return window.bnbEnterGym('login');
      const msg=box.querySelector('[role=status]');
      if(b.dataset.bill){
        b.disabled=true;
        const latest=await bnbClient.rpc('market_invoices');
        if(id!==buyer()||version!==planVersion)return;
        b.disabled=false;
        const inv=latest.data?.find(i=>i.id===b.dataset.bill);
        if(!inv||invoiceState(inv)!=='Payment due'){msg.textContent='Payment status changed or unavailable. Refresh before paying.';return}
        window.BNB_BILLING.payMembership(inv.id,inv.balance);return;
      }
      const p=plans.data.find(x=>x.id===b.dataset.plan);
      if(!p||!confirm('Create a membership invoice for '+p.name+' · '+p.days+' days · '+moneyText(p.price)+'?'))return;
      box.querySelectorAll('button').forEach(x=>x.disabled=true);
      const res=await bnbClient.rpc('market_renewal',{plan:p.id,expected:p.price,duration:p.days});
      if(id!==buyer()||version!==planVersion)return;
      if(res.error){msg.textContent=res.error.message;box.querySelectorAll('button').forEach(x=>x.disabled=false);return}
      await marketPlans();
    };
  }
  function marketInit(){
    const $=id=>document.getElementById(id),panel=$('market-membership');
    if(!panel)return;
    panel.ontoggle=()=>{if(panel.open)marketPlans()};
    $('market-refresh').onclick=()=>marketPlans();
    $('market-orders').onclick=async()=>{
      if(!buyer())return window.bnbEnterGym('login');
      $('market-orders').disabled=true;
      try{await refreshOrdersFromSupabase();scrollBelowHeaders($('shop-my-orders'))}finally{$('market-orders').disabled=false}
    };
    $('market-stock').onchange=()=>openShopCategory($('shop-view-shop').classList.contains('shop-browse')?activeFilter:'all');
    document.addEventListener('bnb-payment-submitted',()=>{
      if(panel.open)marketPlans();refreshOrdersFromSupabase();refreshProductsFromSupabase();
    });
    document.addEventListener('bnb-auth-changed',()=>{
      ++orderVersion;++planVersion;claims=null;orders=[];renderMyOrders();
      changeBasket();basketAddr.address='';basketAddr.phone='';closeBasket();closeOrderPanel();
      $('shop-basket-body').replaceChildren();$('shop-order-address').value='';$('shop-order-phone').value='';
      $('market-plans').replaceChildren();if(panel.open)marketPlans();
      refreshOrdersFromSupabase();refreshProductsFromSupabase();
    });
  }

  async function refreshOrdersFromSupabase(){
    const viewer=buyer(),revision=++orderVersion;
    if(HAS_READER&&!viewer){orders=[];renderMyOrders();return}
    const codes=HAS_READER?await bnbClient.from('mpesa_claims').select('order_id,checkout_id,status').eq('user_id',viewer):null;
    if(revision!==orderVersion||buyer()!==viewer)return;
    claims=codes?.data||null;
    const query=bnbClient.from('orders').select('*, products(name,type), users(full_name,email)');
    const {data,error}=await (HAS_READER?query.eq('user_id',viewer):query).order('created_at',{ascending:false});
    if(revision!==orderVersion||buyer()!==viewer)return;
    if(error){orders=[];if(HAS_READER)document.getElementById('shop-my-orders').textContent='Orders unavailable. Refresh before making a payment.';return}
    orders = (data || []).map(rowToOrder);
    if (typeof renderAdmin === 'function') renderAdmin();
    renderMyOrders();
    return true;
  }
  async function setOrderStatus(o, status){
    const { error } = await bnbClient.from('orders').update({ status: status }).eq('id', o.id);
    if (error) { shopToast(error.message || 'Could not update that order.'); return false; }
    o.status = status;
    return true;
  }
  let orders = [];

  /* ---------------- DELIVERY ZONES (sql/97) ---------------- */
  let zones = [];
  async function refreshZones(){
    const { data, error } = await bnbClient.from('delivery_zones').select('*').order('fee').order('name'); // cheapest first
    if (error) { console.warn('Supabase load delivery_zones failed:', error); return; }
    zones = data || [];
    if (window.bnbShopAdmin) window.bnbShopAdmin.renderZones();
  }
  function selectedZone(){
    const on = document.getElementById('shop-fulfil-delivery').checked;
    return on ? zones.find(function(z){ return z.id === document.getElementById('shop-order-zone').value; }) || null : null;
  }
  function sellerDelivers(){ return document.getElementById('shop-fulfil-seller').checked; }
  function syncFulfilment(){
    const delivery = document.getElementById('shop-fulfil-delivery').checked, seller = sellerDelivers();
    document.getElementById('shop-order-delivery-fields').style.display = delivery || seller ? '' : 'none';
    document.getElementById('shop-order-zone-field').style.display = delivery ? '' : 'none';
    updateOrderTotal();
  }
  function isPhysical(p){ return p.type !== 'digital' && p.type !== 'package'; }

  let orderPanelProduct = null;

  // Shop terms (shop-terms.html, sql/130): a tick the first time, and again
  // whenever the version in app_config changes.
  let termsVersion = null, termsAccepted = false;
  async function checkShopTerms(rowId, boxId){
    const row = document.getElementById(rowId || 'shop-order-terms-row');
    document.getElementById(boxId || 'shop-order-terms').checked = false;
    row.style.display = 'none';
    if (termsAccepted) return;
    const [ok, ver] = await Promise.all([
      bnbClient.rpc('shop_terms_ok'),
      bnbClient.from('app_config').select('value').eq('key', 'shop_terms_version').maybeSingle()
    ]);
    if (ok.error || ver.error || !ver.data) return; // terms not set up yet
    termsVersion = Number(ver.data.value);
    termsAccepted = ok.data === true;
    row.style.display = termsAccepted ? 'none' : '';
  }
  async function acceptShopTerms(rowId, boxId){
    const row = document.getElementById(rowId || 'shop-order-terms-row');
    if (row.style.display === 'none') return true;
    if (!document.getElementById(boxId || 'shop-order-terms').checked){ alert('Please read and accept the Shop terms first.'); return false; }
    const { error } = await bnbClient.rpc('accept_shop_terms', { p_version: termsVersion });
    if (error){ alert(error.message || 'Could not save that. Please try again.'); return false; }
    termsAccepted = true;
    return true;
  }

  function selectedOption(){
    const p = orderPanelProduct;
    if (!p || !p.options.length) return null;
    return p.options.find(function(o){ return o.id === document.getElementById('shop-order-option').value; }) || null;
  }
  function unitPrice(){
    const o = selectedOption();
    return o && o.price != null ? o.price : Number(orderPanelProduct.price);
  }
  function stockLeft(){
    const o = selectedOption();
    return o ? optAvail(o) : (orderPanelProduct.options.length ? 0 : availOf(orderPanelProduct));
  }
  function renderOrderSummary(){
    const p = orderPanelProduct, o = selectedOption();
    document.getElementById('shop-order-product-summary').textContent = p.name + (o ? ' (' + o.label + ')' : '') + ' — ' + moneyText(unitPrice()) + ' each';
  }
  // Photos, seller, details and specs at the top of the order panel.
  function renderProductInfo(p){
    const box = document.getElementById('shop-order-product-info');
    let html = '';
    if (p.images.length){
      html += '<div class="shop-gallery"><img class="shop-gallery-main" id="shop-gallery-main" src="' + esc(p.images[0]) + '" alt="' + esc(p.name) + '">' +
        (p.images.length > 1 ? '<div class="shop-gallery-thumbs">' + p.images.map(function(u, i){
          return '<button type="button" data-shop-img="' + i + '"' + (i === 0 ? ' class="active"' : '') + '><img src="' + esc(u) + '" alt="Photo ' + (i + 1) + '" loading="lazy"></button>';
        }).join('') + '</div>' : '') + '</div>';
    }
    html += '<div class="shop-info-name">' + esc(p.name) + '</div>' +
      '<div class="shop-info-seller">Sold by <b>' + esc(sellerName(p)) + '</b>' + (p.brand ? ' · ' + esc(p.brand) : '') + '</div>';
    if (p.desc) html += '<p class="shop-info-desc">' + esc(p.desc) + '</p>';
    if (p.details) html += '<div class="shop-info-details">' + esc(p.details).replace(/\n/g, '<br>') + '</div>';
    if (p.specs.length) html += '<table class="shop-info-specs">' + p.specs.map(function(x){
      return '<tr><th>' + esc(x.label) + '</th><td>' + esc(x.value) + '</td></tr>';
    }).join('') + '</table>';
    box.innerHTML = html;
    box.querySelectorAll('[data-shop-img]').forEach(function(b){
      b.addEventListener('click', function(){
        document.getElementById('shop-gallery-main').src = p.images[Number(b.dataset.shopImg)];
        box.querySelectorAll('[data-shop-img]').forEach(function(x){ x.classList.toggle('active', x === b); });
      });
    });
  }
  function syncOption(){
    const qtyInput = document.getElementById('shop-order-qty');
    if (isPhysical(orderPanelProduct)) qtyInput.max = Math.max(1, stockLeft());
    renderOrderSummary();
    updateOrderTotal();
  }
  function openOrderPanel(p){
    orderPanelProduct = p;
    renderProductInfo(p);
    const optField = document.getElementById('shop-order-option-field');
    optField.style.display = p.options.length ? '' : 'none';
    document.getElementById('shop-order-option').innerHTML = p.options.map(function(o){
      const left = optAvail(o);
      return '<option value="' + esc(o.id) + '"' + (left <= 0 ? ' disabled' : '') + '>' + esc(o.label) +
        (o.price != null && o.price !== Number(p.price) ? ' (' + esc(moneyText(o.price)) + ')' : '') + (left <= 0 ? (o.stock > 0 ? ' (reserved)' : ' (sold out)') : '') + '</option>';
    }).join('');
    const firstInStock = p.options.find(function(o){ return optAvail(o) > 0; });
    if (firstInStock) document.getElementById('shop-order-option').value = firstInStock.id;
    renderOrderSummary();
    const physical = isPhysical(p), live = zones.filter(function(z){ return z.active; });
    const qtyInput = document.getElementById('shop-order-qty');
    qtyInput.value = 1;
    qtyInput.max = physical ? Math.max(1, stockLeft()) : 1;
    document.getElementById('shop-order-qty-field').style.display = physical ? '' : 'none';
    document.getElementById('shop-order-fulfil').style.display = physical ? '' : 'none';
    // Each product says how it can reach the buyer (sql/128).
    const canPickup = p.pickup, canZone = p.delivery === 'gym' && live.length > 0, canSeller = p.delivery === 'retailer';
    document.getElementById('shop-fulfil-pickup-row').style.display = physical && canPickup ? '' : 'none';
    document.getElementById('shop-fulfil-delivery-row').style.display = physical && canZone ? '' : 'none';
    document.getElementById('shop-fulfil-seller-row').style.display = physical && canSeller ? '' : 'none';
    document.getElementById('shop-fulfil-seller-text').textContent = 'Delivered by ' + sellerName(p) + ' (' + moneyText(p.deliveryFee) + ')';
    document.getElementById(canPickup ? 'shop-fulfil-pickup' : canSeller ? 'shop-fulfil-seller' : 'shop-fulfil-delivery').checked = true;
    document.getElementById('shop-order-zone').innerHTML = live.map(function(z){
      return '<option value="' + esc(z.id) + '">' + esc(z.name) + ' (' + esc(moneyText(z.fee)) + ')</option>';
    }).join('');
    document.getElementById('shop-order-address').value = '';
    document.getElementById('shop-order-phone').value = '';
    syncFulfilment();
    checkShopTerms();
    document.getElementById('shop-order-panel-backdrop').classList.add('show');
  }
  function closeOrderPanel(){ document.getElementById('shop-order-panel-backdrop').classList.remove('show'); orderPanelProduct = null; }

  function updateOrderTotal(){
    if (!orderPanelProduct) return;
    const qty = Math.max(1, Number(document.getElementById('shop-order-qty').value) || 1);
    const z = selectedZone();
    const fee = z ? Number(z.fee) : sellerDelivers() ? orderPanelProduct.deliveryFee : 0;
    document.getElementById('shop-order-total').textContent = moneyText(unitPrice() * qty + fee);
  }
  if (HAS_READER) document.getElementById('shop-order-qty').addEventListener('input', updateOrderTotal);
  if (HAS_READER) document.getElementById('shop-order-zone').addEventListener('change', updateOrderTotal);
  if (HAS_READER) document.getElementById('shop-fulfil-pickup').addEventListener('change', syncFulfilment);
  if (HAS_READER) document.getElementById('shop-fulfil-delivery').addEventListener('change', syncFulfilment);
  if (HAS_READER) document.getElementById('shop-fulfil-seller').addEventListener('change', syncFulfilment);
  if (HAS_READER) document.getElementById('shop-order-option').addEventListener('change', syncOption);
  // USD/KES switch flipped while a checkout panel is open.
  document.addEventListener('bnb-currency-change', ()=>{
    if (orderPanelProduct){ renderOrderSummary(); updateOrderTotal(); }
    if (HAS_READER && document.getElementById('market-membership').open) marketPlans();
  });
  if (HAS_READER) document.getElementById('shop-order-cancel').addEventListener('click', closeOrderPanel);
  if (HAS_READER) document.getElementById('shop-order-panel-backdrop').addEventListener('click', function(e){ if (e.target.id==='shop-order-panel-backdrop') closeOrderPanel(); });

  if (HAS_READER) document.getElementById('shop-order-submit').addEventListener('click', async function(){
    const p = orderPanelProduct;
    if (!p) return;
    const purchaser=buyer();
    if(!purchaser){closeOrderPanel();window.bnbEnterGym('login');return}
    const physical = isPhysical(p), z = physical ? selectedZone() : null;
    const delivery = document.getElementById('shop-fulfil-delivery').checked;
    const seller = physical && sellerDelivers();
    const address = document.getElementById('shop-order-address').value.trim();
    const phone = document.getElementById('shop-order-phone').value.trim();
    const qty = physical ? Math.max(1, Number(document.getElementById('shop-order-qty').value) || 1) : 1;
    const opt = selectedOption();
    if (p.options.length && !opt){ alert('Choose an option first.'); return; }
    if(!Number.isInteger(qty)){alert('Use a whole quantity.');return}
    if (physical && qty > stockLeft()){ alert('Only ' + stockLeft() + ' left in stock.'); return; }
    if (physical && delivery && !z){ alert('Choose a delivery area.'); return; }
    if ((z || seller) && !address){ alert('Enter your delivery address.'); return; }
    if ((z || seller) && !phone){ alert('Enter a phone number for delivery.'); return; }

    this.disabled = true;
    if (!(await acceptShopTerms())){ this.disabled = false; return; }
    // The database works out the total, so what's shown here can't decide the price.
    const args = { p_product: p.id, p_qty: qty, p_zone: z ? z.id : null, p_address: z || seller ? address : null, p_phone: z || seller ? phone : null };
    // Only sent when used, so the call still matches before sql/128.
    if (opt) args.p_option = opt.id;
    if (seller) args.p_retailer_delivery = true;
    if(purchaser!==buyer()){this.disabled=false;return}
    const { data: id, error } = await bnbClient.rpc('place_shop_order', args);
    if(buyer()!==purchaser){this.disabled=false;return}
    this.disabled = false;
    if (error){ alert(error.message || 'Could not place that order.'); return; }
    closeOrderPanel();
    await refreshOrdersFromSupabase();
    if(purchaser!==buyer())return;
    const o = orders.find(function(x){ return x.id === id; });
    if (p.type!=='package' && p.checkoutUrl && /^https:\/\//i.test(p.checkoutUrl.trim())){
      window.open(p.checkoutUrl.trim(), '_blank', 'noopener');
      shopToast('Order placed. We\'ll mark it paid once payment lands.');
    } else if (window.BNB_BILLING && window.BNB_BILLING.payOrder && o){
      window.BNB_BILLING.payOrder(o.id, o.total, p.name);
    } else {
      shopToast('Order placed. Pay at the front desk.');
    }
  });

  /* ---------------- HOW ORDERING WORKS ---------------- */
  // Shown from the shop, a product's panel and the basket. The times come
  // from app_config (sql/136), so this always matches what really happens.
  const orderingTimes = { hold: 120, days: 3 };
  async function loadOrderingTimes(){
    const { data, error } = await bnbClient.from('app_config').select('key,value').in('key', ['shop_hold_minutes', 'shop_unpaid_days']);
    if (error) return;
    (data || []).forEach(function(r){
      if (r.key === 'shop_hold_minutes') orderingTimes.hold = Number(r.value) || 120;
      if (r.key === 'shop_unpaid_days') orderingTimes.days = Number(r.value) || 3;
    });
  }
  function holdText(){
    const m = orderingTimes.hold;
    return m % 60 === 0 ? (m / 60) + ' hour' + (m === 60 ? '' : 's') : m + ' minutes';
  }
  function howOrderingWorksHtml(){
    const steps = [
      ['Choose', 'Tap Buy now for one item, or Add to basket to order several together, from the gym and from other sellers.'],
      ['Collect or delivery', 'For each seller you choose collection at the gym or delivery (where offered). You pay one delivery fee per seller, however many of their items you buy.'],
      ['Place your order', 'Your items are reserved for ' + holdText() + ', so nobody else can buy them while you pay.'],
      ['Pay by M-Pesa', 'Pay Bill, then send the M-Pesa code from your SMS. Your items stay reserved while the gym checks it.'],
      ['Get it', 'Once your payment is confirmed, the seller gets it ready. You\'re told when it\'s at the gym to collect, or on its way.'],
      ['If it doesn\'t work out', 'Changed your mind before paying? Cancel it in Your orders. Orders not paid within ' + orderingTimes.days + ' day' + (orderingTimes.days === 1 ? '' : 's') +
        ' are cancelled for you. Something wrong with what you got? Tell the gym: refunds are in the Shop terms.']
    ];
    return '<div class="shop-scope"><ol class="myshop-steps">' + steps.map(function(x){ return '<li><b>' + esc(x[0]) + '</b><span>' + esc(x[1]) + '</span></li>'; }).join('') + '</ol>' +
      '<p class="field-hint">Full details in the <a href="shop-terms.html" target="_blank" rel="noopener">Shop terms</a>.</p></div>';
  }
  function showHowOrderingWorks(){
    if (window.BNB_UI && window.BNB_UI.modal) window.BNB_UI.modal('How ordering works', howOrderingWorksHtml());
  }
  // Any "How ordering works" link on the page (shop, product panel, basket).
  if (HAS_READER) document.addEventListener('click', function(e){
    const t = e.target.closest && e.target.closest('[data-how-ordering]');
    if (t){ e.preventDefault(); showHowOrderingWorks(); }
  });

  /* ---------------- MY ORDERS ---------------- */
  // A basket's items show together, with one payment for whatever's unpaid.
  function renderMyOrders(){
    const box = document.getElementById('shop-my-orders');
    if (!box) return;
    const me = window.BNB_USERS && window.BNB_USERS.getSelf && window.BNB_USERS.getSelf();
    const mine = me ? orders.filter(function(o){ return o.userId === me.id; }) : [];
    const groups = [], byKey = {};
    mine.forEach(function(o){
      const k = o.checkoutId || o.id;
      if (!byKey[k]){ byKey[k] = { key: k, checkout: o.checkoutId, items: [] }; groups.push(byKey[k]); }
      byKey[k].items.push(o);
    });
    box.innerHTML = !groups.length ? (me?'<p>No orders yet.</p>':'') : '<div class="shop-section-label">Your orders</div>' + groups.map(function(g){
      const stage=marketState(g.items,claims);
      const payable=['due','rejected'].includes(stage);
      const status={review:'M-Pesa code under review. Do not pay again.',unknown:'Payment status unavailable. Refresh before paying.',check:'Payment recorded. Check with reception before paying again.',rejected:'Code unmatched. Check the SMS or contact reception before retrying.',due:'Awaiting payment'}[stage]||'';
      const due = g.items.filter(function(o){ return o.status === 'pending'; });
      const dueTotal = due.reduce(function(n, o){ return n + Number(o.total || 0); }, 0);
      const paidSome = g.items.some(function(o){ return o.status === 'paid' || o.status === 'fulfilled' || o.status === 'refunded'; });
      // Items to collect at the gym: show the code (and QR) at the desk (sql/138).
      const toCollect = g.items.filter(function(o){ return o.collectCode && !o.collectedAt && (o.status === 'paid' || o.status === 'fulfilled'); });
      const notReady = toCollect.filter(function(o){ return o.retailerId && o.progress !== 'ready' && o.progress !== 'done'; });
      const collectHtml = !toCollect.length ? '' : '<div class="collect-box"><div>Collect at the gym with code</div><div class="collect-code">' + esc(toCollect[0].collectCode) + '</div>' +
        '<button type="button" class="ct-link" data-my-qr="' + esc(toCollect[0].collectCode) + '">Show QR code</button>' +
        (notReady.length ? '<div class="field-hint">' + esc(notReady.map(function(o){ return o.productName; }).join(', ')) + (notReady.length === 1 ? ' isn\'t' : ' aren\'t') + ' at the gym yet: you\'ll be told when ' + (notReady.length === 1 ? 'it\'s' : 'they\'re') + ' ready.</div>' : '') + '</div>';
      return '<div class="shop-pkg-card my-order"><div class="shop-pkg-left"><div><div class="pe-kicker">Order '+esc(g.key.slice(0,8))+' · '+esc(new Date(g.items[0].createdAt).toLocaleDateString())+'</div><p role="status">'+status+'</p>' + g.items.map(function(o){
        const paid = o.status === 'paid' || o.status === 'fulfilled';
        const state = o.status === 'refunded' ? 'Refunded' + (o.refundRef ? ' (M-Pesa ' + esc(o.refundRef) + ')' : '')
          : PROGRESS_LABELS[o.progress] && paid ? PROGRESS_LABELS[o.progress] : (ORDER_STATUS_LABELS[o.status] || esc(o.status));
        return '<div class="my-order-line"><div class="shop-pkg-name">' + esc(o.productName) + (o.optionLabel ? ' (' + esc(o.optionLabel) + ')' : '') + ' × ' + o.qty + '</div>' +
          '<div class="shop-pkg-desc">' + esc(fulfilmentText(o)) + ' · ' + state + ' · ' + moneyText(o.total) + '</div>' +
          (o.status === 'pending' && payable ? '<button type="button" class="ct-link" data-my-cancel="' + o.id + '">Cancel</button>' : '') +
          (paid && o.productType === 'digital' ? '<button class="shop-buy-btn invoice" style="margin-top:6px;" data-my-file="' + o.id + '">Download</button>' : '') +
          '</div>';
      }).join('') + collectHtml + '</div></div>' +
        '<div class="shop-pkg-right">' + (due.length && payable
          ? '<div class="shop-pkg-price">' + money(dueTotal) + '</div><button class="shop-buy-btn invoice" style="margin-top:8px;" data-my-pay="' + esc(g.key) + '" data-co="' + (g.checkout ? '1' : '') + '">Pay by M-Pesa</button>'
          : '') +
        (paidSome ? '<button class="shop-buy-btn invoice" style="margin-top:8px;" data-my-receipt="' + esc(g.key) + '">Receipt</button>' : '') + '</div></div>';
    }).join('');
    box.querySelectorAll('[data-my-pay]').forEach(b=>b.onclick=async()=>{
      const key=b.dataset.myPay,checkout=b.dataset.co==='1',viewer=buyer();
      b.disabled=true;
      if(!viewer||!await refreshOrdersFromSupabase()||viewer!==buyer())return;
      const group=orders.filter(o=>o.userId===viewer&&(checkout?o.checkoutId===key:o.id===key));
      if(!['due','rejected'].includes(marketState(group,claims)))return;
      const amount=group.filter(o=>o.status==='pending').reduce((n,o)=>n+Number(o.total),0);
      if(checkout)window.BNB_BILLING.payCheckout(key,amount);
      else window.BNB_BILLING.payOrder(key,amount,group[0].productName);
    });
    box.querySelectorAll('[data-my-qr]').forEach(function(b){ b.addEventListener('click', function(){ showCollectQr(b.dataset.myQr); }); });
    box.querySelectorAll('[data-my-receipt]').forEach(function(b){ b.addEventListener('click', function(){ showReceipt(b.dataset.myReceipt); }); });
    box.querySelectorAll('[data-my-cancel]').forEach(function(b){ b.addEventListener('click', async function(){
      const o = orders.find(function(x){ return x.id === b.dataset.myCancel; });
      if (!o || !confirm('Cancel your order for ' + o.productName + '?' + (o.checkoutId ? ' The rest of that order stays.' : ''))) return;
      const { error } = await bnbClient.rpc('cancel_my_order', { p_order: o.id });
      if (error){ shopToast(error.message || 'Could not cancel that.'); return; }
      shopToast('Cancelled.');
      refreshOrdersFromSupabase();
    }); });
    box.querySelectorAll('[data-my-file]').forEach(function(b){ b.addEventListener('click', async function(){
      const { data, error } = await bnbClient.rpc('my_digital_link', { p_order: b.dataset.myFile });
      if (error || !data){ shopToast((error && error.message) || 'That file isn\'t ready yet. Please ask the front desk.'); return; }
      window.open(data, '_blank', 'noopener');
    }); });
  }

  /* ---------------- COLLECTION CODE (sql/138) ---------------- */
  // A big code and QR for the desk's scanner (BNB-COLLECT:<code>).
  async function showCollectQr(code){
    const m = window.BNB_UI.modal('Collection code', '<div class="collect-qr"><div class="collect-qr-img">Loading…</div><div class="collect-code">' + esc(code) + '</div>' +
      '<p class="field-hint">Show this at the front desk to collect your order.</p></div>');
    try {
      await window.BNB_UI.loadScript('https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js');
      const qr = window.qrcode(0, 'M');
      qr.addData('BNB-COLLECT:' + code);
      qr.make();
      m.body.querySelector('.collect-qr-img').innerHTML = qr.createSvgTag(8, 2);
    } catch(e){ m.body.querySelector('.collect-qr-img').textContent = 'The QR code needs internet; the number works too.'; }
  }

  /* ---------------- RECEIPTS (sql/137) ---------------- */
  // A receipt for what was paid in one order or basket: the gym's details
  // (Admin > Gym details), each item and its seller, delivery, the M-Pesa
  // code, and any refunds. Printable, or saved as a PDF from the print box.
  async function showReceipt(key){
    const items = orders.filter(function(o){ return (o.checkoutId || o.id) === key && (o.status === 'paid' || o.status === 'fulfilled' || o.status === 'refunded'); });
    if (!items.length) return;
    const [cfg, claims] = await Promise.all([
      bnbClient.from('app_config').select('key,value').in('key', ['gym_name', 'gym_legal', 'gym_address', 'gym_phone', 'gym_email']),
      bnbClient.from('mpesa_claims').select('code, status, reviewed_at, order_id, checkout_id').eq('status', 'confirmed')
    ]);
    const gym = {}; (cfg.data || []).forEach(function(r){ gym[r.key] = r.value; });
    const ids = items.map(function(o){ return o.id; });
    const codes = (claims.data || []).filter(function(c){ return (c.checkout_id && c.checkout_id === items[0].checkoutId) || ids.indexOf(c.order_id) !== -1; })
      .map(function(c){ return c.code; });
    const html = receiptHtml(key, items, gym, codes);
    const m = window.BNB_UI.modal('Receipt', '<div class="receipt">' + html + '</div><button type="button" class="btn2 primary" id="receipt-print">Print or save as PDF</button>', { wide: true });
    m.body.querySelector('#receipt-print').addEventListener('click', function(){ printReceipt(html); });
  }
  function receiptHtml(key, items, gym, codes){
    const when = function(iso){ return iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''; };
    const paidAt = items.map(function(o){ return o.paidAt; }).filter(Boolean).sort()[0] || items[0].createdAt;
    const kes = function(n){ return 'KSh ' + Math.round(Number(n || 0)).toLocaleString('en-US'); };
    let total = 0, refunded = 0, rows = '', refunds = '';
    items.forEach(function(o){
      const unit = o.unitPrice != null ? o.unitPrice : (Number(o.total) - Number(o.fee || 0)) / Math.max(1, o.qty);
      const goods = unit * o.qty;
      total += Number(o.total);
      rows += '<tr><td>' + esc(o.productName) + (o.optionLabel ? ' (' + esc(o.optionLabel) + ')' : '') +
        '<div class="rc-sub">Sold by ' + esc(sellerName({ retailerId: o.retailerId })) + ' · ' + esc(fulfilmentText(o)) + '</div></td>' +
        '<td class="rc-n">' + o.qty + '</td><td class="rc-n">' + kes(unit) + '</td><td class="rc-n">' + kes(goods) + '</td></tr>';
      if (Number(o.fee) > 0) rows += '<tr><td colspan="3">Delivery' + (o.zone ? ' (' + esc(o.zone) + ')' : '') + '</td><td class="rc-n">' + kes(o.fee) + '</td></tr>';
      if (o.status === 'refunded'){
        refunded += Number(o.total);
        refunds += '<tr><td colspan="3">Refunded: ' + esc(o.productName) + (o.refundRef ? ' (M-Pesa ' + esc(o.refundRef) + ')' : '') + (o.refundedAt ? ', ' + esc(when(o.refundedAt)) : '') + '</td><td class="rc-n">−' + kes(o.total) + '</td></tr>';
      }
    });
    const name = gym.gym_name || "Belle's n' Barz";
    return '<div class="rc-head"><div class="rc-gym">' + esc(name) + '</div>' +
        (gym.gym_legal && gym.gym_legal !== name ? '<div>' + esc(gym.gym_legal) + '</div>' : '') +
        (gym.gym_address ? '<div class="rc-addr">' + esc(gym.gym_address) + '</div>' : '') +
        '<div>' + [gym.gym_phone, gym.gym_email].filter(Boolean).map(esc).join(' · ') + '</div></div>' +
      '<div class="rc-title">Receipt</div>' +
      '<div class="rc-meta"><div>No. <b>BNB-' + esc(String(key).replace(/-/g, '').slice(0, 8).toUpperCase()) + '</b></div><div>Paid ' + esc(when(paidAt)) + '</div>' +
        '<div>Customer: ' + esc(items[0].buyerName) + '</div>' +
        '<div>Payment: ' + (codes.length ? 'M-Pesa ' + codes.map(esc).join(', ') : 'at the gym') + '</div></div>' +
      '<table class="rc-table"><thead><tr><th>Item</th><th class="rc-n">Qty</th><th class="rc-n">Price</th><th class="rc-n">Amount</th></tr></thead><tbody>' + rows +
        '<tr class="rc-total"><td colspan="3">Total paid</td><td class="rc-n">' + kes(total) + '</td></tr>' + refunds +
        (refunded ? '<tr class="rc-total"><td colspan="3">Net paid</td><td class="rc-n">' + kes(total - refunded) + '</td></tr>' : '') +
      '</tbody></table>' +
      '<p class="rc-foot">Items sold by other sellers are sold by them; ' + esc(name) + ' took the payment on their behalf (see the Shop terms). ' +
        'Prices include VAT where it applies. This is a receipt, not a tax invoice.</p>';
  }
  // Prints through a hidden frame, so no pop-up is needed.
  function printReceipt(html){
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed; right:0; bottom:0; width:0; height:0; border:0;';
    document.body.appendChild(frame);
    const d = frame.contentDocument;
    d.open();
    d.write('<!doctype html><html><head><meta charset="utf-8"><title>Receipt</title><style>' +
      'body{font:11pt/1.45 Arial, Helvetica, sans-serif; color:#000; margin:14mm; max-width:170mm;}' +
      '.rc-head{text-align:center; margin-bottom:10pt;} .rc-gym{font-size:16pt; font-weight:bold;} .rc-addr{white-space:pre-line;}' +
      '.rc-title{font-size:14pt; font-weight:bold; text-align:center; margin:8pt 0; letter-spacing:.1em; text-transform:uppercase;}' +
      '.rc-meta{display:grid; grid-template-columns:1fr 1fr; gap:2pt 12pt; margin-bottom:10pt;}' +
      'table{width:100%; border-collapse:collapse;} th,td{padding:4pt 2pt; border-bottom:1px solid #ccc; text-align:left; vertical-align:top;}' +
      '.rc-n{text-align:right; white-space:nowrap;} .rc-sub{font-size:9pt; color:#444;} .rc-total td{font-weight:bold; border-top:2px solid #000;}' +
      '.rc-foot{font-size:9pt; color:#444; margin-top:12pt;}' +
      '</style></head><body>' + html + '</body></html>');
    d.close();
    setTimeout(function(){ frame.contentWindow.focus(); frame.contentWindow.print(); setTimeout(function(){ frame.remove(); }, 1000); }, 300);
  }

  /* ---------------- BASKET (sql/135) ---------------- */
  // Several items, from the gym and from sellers, ordered and paid together.
  // Kept on this device until ordered; each seller's items (and the gym's)
  // are collected or delivered together, with one delivery fee each.
  const basketKey=()=>buyer()?'bnb-basket-v2.'+buyer():'bnb-basket-v1';
  let BASKET_KEY=basketKey();
  function readBasket(k){try{const b=JSON.parse(localStorage.getItem(k));return Array.isArray(b)?b.filter(x=>x&&typeof x.product==='string'&&Number.isInteger(x.qty)&&x.qty>0):[]}catch{return []}}
  let basket=readBasket(BASKET_KEY);
  function changeBasket(){
    const next=basketKey();if(next===BASKET_KEY)return;
    const guest=BASKET_KEY==='bnb-basket-v1'?basket:[];
    BASKET_KEY=next;basket=readBasket(next);
    if(guest.length&&confirm('Move the guest basket on this device into your signed-in basket?')){
      for(const line of guest)if(!basket.some(l=>l.product===line.product&&l.option===line.option))basket.push(line);
      try{localStorage.setItem(next,JSON.stringify(basket));localStorage.removeItem('bnb-basket-v1')}catch{shopToast('Could not save the basket on this device.')}
    }
    Object.keys(basketChoices).forEach(k=>delete basketChoices[k]);renderBasketCount();
  }
  const basketChoices = {}, basketAddr = { address: '', phone: '' };
  let basketState = { total: 0, problem: '', delivering: false };
  function saveBasket(){ try { localStorage.setItem(BASKET_KEY, JSON.stringify(basket)); } catch(e){} renderBasketCount(); }
  function renderBasketCount(){
    const el = document.getElementById('shop-basket-count');
    if (el) el.textContent = basket.reduce(function(n, l){ return n + Number(l.qty || 0); }, 0);
  }
  function addToBasket(p, opt, qty){
    const line = basket.find(function(l){ return l.product === p.id && (l.option || '') === (opt ? opt.id : ''); });
    if (line) line.qty += qty; else basket.push({ product: p.id, option: opt ? opt.id : '', qty: qty });
    saveBasket();
  }
  // The basket's lines with their products; anything no longer on sale drops out.
  function basketLines(){
    return basket.map(function(l){
      const p = products.find(function(x){ return x.id === l.product; });
      if (!p || !isLive(p)) return null;
      const o = l.option ? p.options.find(function(x){ return x.id === l.option; }) : null;
      if (l.option && !o) return null;
      return { l: l, p: p, o: o, unit: o && o.price != null ? o.price : Number(p.price), left: o ? optAvail(o) : (p.options.length ? 0 : availOf(p)) };
    }).filter(Boolean);
  }
  // How every physical item from one seller (or the gym) can reach the buyer together.
  function groupChoices(items){
    const phys = items.filter(function(x){ return isPhysical(x.p); });
    if (!phys.length) return [];
    const out = [];
    if (phys.every(function(x){ return x.p.pickup; })) out.push({ v: 'pickup', label: 'Collect at the gym (free)', fee: 0 });
    if (phys.every(function(x){ return x.p.delivery === 'gym'; })) zones.filter(function(z){ return z.active; }).forEach(function(z){
      out.push({ v: 'zone:' + z.id, label: 'Deliver to ' + z.name, fee: Number(z.fee) });
    });
    if (phys.every(function(x){ return x.p.delivery === 'retailer'; })) out.push({
      v: 'seller', label: 'Delivered by ' + sellerName(phys[0].p), fee: Math.max.apply(null, phys.map(function(x){ return x.p.deliveryFee; }))
    });
    return out;
  }
  function renderBasket(){
    const box = document.getElementById('shop-basket-body');
    if(!catalogReady){box.textContent='Waiting for current stock. Reopen the basket after the catalogue loads.';document.getElementById('shop-basket-checkout').disabled=true;return}
    const lines = basketLines();
    if(lines.length!==basket.length){
      box.innerHTML='<p>Some products are unavailable or their options changed.</p><button class="btn2">Remove unavailable items</button>';
      document.getElementById('shop-basket-checkout').disabled=true;
      box.querySelector('button').onclick=()=>{basket=lines.map(x=>x.l);saveBasket();openBasket()};return;
    }
    const go = document.getElementById('shop-basket-checkout');
    if (!lines.length){ box.innerHTML = '<div class="shop-empty" style="display:block;">Your basket is empty.</div>'; go.disabled = true; return; }
    go.disabled = false;
    const groups = {}, order = [];
    lines.forEach(function(x){ const k = x.p.retailerId || 'gym'; if (!groups[k]){ groups[k] = []; order.push(k); } groups[k].push(x); });
    let html = '', total = 0, delivering = false, problem = '';
    order.forEach(function(k){
      const items = groups[k], choices = groupChoices(items);
      html += '<div class="basket-group"><div class="basket-seller">From ' + esc(sellerName(items[0].p)) + '</div>';
      items.forEach(function(x){
        const i = basket.indexOf(x.l);
        total += x.unit * x.l.qty;
        html += '<div class="basket-line">' + (x.p.images.length ? '<img src="' + esc(x.p.images[0]) + '" alt="">' : '<span class="basket-noimg">★</span>') +
          '<div class="basket-name">' + esc(x.p.name) + (x.o ? ' <span class="field-hint">(' + esc(x.o.label) + ')</span>' : '') +
            '<div class="field-hint">' + esc(moneyText(x.unit)) + ' each</div></div>' +
          '<div class="basket-qty"><button type="button" data-bq="' + i + '" data-d="-1" aria-label="One fewer">−</button><span>' + x.l.qty + '</span>' +
            '<button type="button" data-bq="' + i + '" data-d="1" aria-label="One more"' + (!isPhysical(x.p) || x.l.qty >= x.left ? ' disabled' : '') + '>+</button></div>' +
          '<div class="basket-amt">' + money(x.unit * x.l.qty) + '</div>' +
          '<button type="button" class="ct-link basket-del" data-bdel="' + i + '" aria-label="Remove ' + esc(x.p.name) + '">×</button></div>';
        if (isPhysical(x.p) && x.l.qty > x.left) problem = x.left > 0 ? 'Only ' + x.left + ' of ' + x.p.name + ' left: lower the quantity.' : x.p.name + ' has sold out: remove it.';
      });
      if (choices.length){
        if (!choices.find(function(c){ return c.v === basketChoices[k]; })) basketChoices[k] = choices[0].v;
        html += '<div class="basket-choices">' + choices.map(function(c){
          return '<label><input type="radio" name="bc-' + esc(k) + '" data-bk="' + esc(k) + '" value="' + esc(c.v) + '"' + (basketChoices[k] === c.v ? ' checked' : '') + '> ' +
            esc(c.label) + (c.fee ? ' (+' + esc(moneyText(c.fee)) + ')' : '') + '</label>';
        }).join('') + '</div>';
        const c = choices.find(function(c){ return c.v === basketChoices[k]; });
        total += c.fee;
        if (c.v !== 'pickup') delivering = true;
      } else if (items.some(function(x){ return isPhysical(x.p); })){
        problem = 'The items from ' + sellerName(items[0].p) + ' can\'t all be collected or delivered the same way. Order some of them separately.';
      }
      html += '</div>';
    });
    html += '<div id="basket-delivery"' + (delivering ? '' : ' style="display:none;"') + '>' +
      '<div class="field"><label for="basket-address">Delivery address</label><textarea id="basket-address" rows="2" placeholder="Building, street and any directions">' + esc(basketAddr.address) + '</textarea></div>' +
      '<div class="field"><label for="basket-phone">Phone number</label><input type="tel" id="basket-phone" placeholder="07XX XXX XXX" value="' + esc(basketAddr.phone) + '"></div></div>' +
      '<div class="basket-total">Total ' + money(total) + '</div>' +
      (problem ? '<div class="admin-notice">' + esc(problem) + '</div>' : '') +
      '<label id="basket-terms-row" style="display:none; font-size:14px;"><input type="checkbox" id="basket-terms"> I\'ve read and accept the <a href="shop-terms.html" target="_blank" rel="noopener">Shop terms</a></label>' +
      '<div class="field-hint">Your items are reserved for ' + esc(holdText()) + ' while you pay. <button type="button" class="ct-link" data-how-ordering>How ordering works</button></div>';
    box.innerHTML = html;
    basketState = { total: total, problem: problem, delivering: delivering };
    const keepAddr = function(){
      const a = document.getElementById('basket-address'), ph = document.getElementById('basket-phone');
      if (a) basketAddr.address = a.value; if (ph) basketAddr.phone = ph.value;
    };
    box.querySelectorAll('[data-bq]').forEach(function(b){ b.addEventListener('click', function(){
      keepAddr();
      const l = basket[Number(b.dataset.bq)];
      l.qty = Math.max(1, l.qty + Number(b.dataset.d));
      saveBasket(); renderBasket(); checkShopTerms('basket-terms-row', 'basket-terms');
    }); });
    box.querySelectorAll('[data-bdel]').forEach(function(b){ b.addEventListener('click', function(){
      keepAddr();
      basket.splice(Number(b.dataset.bdel), 1);
      saveBasket(); renderBasket(); checkShopTerms('basket-terms-row', 'basket-terms');
    }); });
    box.querySelectorAll('[data-bk]').forEach(function(r){ r.addEventListener('change', function(){
      keepAddr();
      basketChoices[r.dataset.bk] = r.value;
      renderBasket(); checkShopTerms('basket-terms-row', 'basket-terms');
    }); });
  }
  function openBasket(){
    renderBasket();
    if (document.getElementById('basket-terms')) checkShopTerms('basket-terms-row', 'basket-terms');
    document.getElementById('shop-basket-backdrop').classList.add('show');
  }
  function closeBasket(){ document.getElementById('shop-basket-backdrop').classList.remove('show'); }
  if (HAS_READER){
    document.getElementById('shop-basket-btn').addEventListener('click', openBasket);
    document.getElementById('shop-basket-close').addEventListener('click', closeBasket);
    document.getElementById('shop-basket-backdrop').addEventListener('click', function(e){ if (e.target.id === 'shop-basket-backdrop') closeBasket(); });
    document.getElementById('shop-basket-checkout').addEventListener('click', async function(){
      const purchaser=buyer();
      if(!purchaser){closeBasket();window.bnbEnterGym('login');return}
      const lines = basketLines();
      if (!lines.length||lines.length!==basket.length)return;
      if (basketState.problem){ alert(basketState.problem); return; }
      const address = (document.getElementById('basket-address') || {}).value || '', phone = (document.getElementById('basket-phone') || {}).value || '';
      if (basketState.delivering && (!address.trim() || !phone.trim())){ alert('Enter your delivery address and phone number.'); return; }
      this.disabled = true;
      if (!(await acceptShopTerms('basket-terms-row', 'basket-terms'))){ this.disabled = false; return; }
      const choices = {};
      lines.forEach(function(x){ const k = x.p.retailerId || 'gym'; if (basketChoices[k]) choices[k] = basketChoices[k]; });
      if(purchaser!==buyer()){this.disabled=false;return}
      const { data: checkout, error } = await bnbClient.rpc('place_shop_basket', {
        p_items: lines.map(function(x){ return { product: x.p.id, option: x.l.option || '', qty: x.l.qty }; }),
        p_choices: choices, p_address: basketState.delivering ? address.trim() : null, p_phone: basketState.delivering ? phone.trim() : null
      });
      this.disabled = false;
      if (error){ alert(error.message || 'Could not place that order.'); return; }
      if(buyer()!==purchaser)return;
      basket = []; saveBasket(); closeBasket();
      await refreshOrdersFromSupabase();
      if(purchaser!==buyer())return;
      const due = orders.filter(function(o){ return o.checkoutId === checkout && o.status === 'pending'; }).reduce(function(n, o){ return n + Number(o.total || 0); }, 0);
      if (due>0 && window.BNB_BILLING && window.BNB_BILLING.payCheckout) window.BNB_BILLING.payCheckout(checkout, due);
      else shopToast('Order placed. Pay at the front desk.');
    });
    // "Add to basket" in a product's panel.
    document.getElementById('shop-order-add').addEventListener('click', function(){
      const p = orderPanelProduct;
      if (!p) return;
      const physical = isPhysical(p), opt = selectedOption();
      const qty = physical ? Math.max(1, Number(document.getElementById('shop-order-qty').value) || 1) : 1;
      if (p.options.length && !opt){ alert('Choose an option first.'); return; }
      const inBasket = (basket.find(function(l){ return l.product === p.id && (l.option || '') === (opt ? opt.id : ''); }) || { qty: 0 }).qty;
      if(!Number.isInteger(qty)){alert('Use a whole quantity.');return}
      if (physical && qty + inBasket > stockLeft()){ alert('Only ' + stockLeft() + ' left' + (inBasket ? ', and ' + inBasket + ' already in your basket.' : '.')); return; }
      if (!physical && inBasket){ shopToast('Already in your basket.'); return; }
      addToBasket(p, opt, qty);
      closeOrderPanel();
      shopToast('Added to your basket.');
    });
  }

  const PROGRESS_LABELS = { ready: 'Ready to collect at the gym', sent: 'On its way', done: 'Complete' };
  function fulfilmentText(o){
    if (o.productType === 'digital') return 'Download';
    if (o.productType === 'package') return 'Session credits';
    if (o.fulfilment === 'delivery') return o.zone === 'By the seller' ? 'Delivered by the seller' : 'Delivery to ' + o.zone;
    return 'Pick up at the gym';
  }

  /* ---------------- ADMIN: ORDERS ---------------- */
  const ORDER_STATUS_LABELS = { pending:'Pending Payment', paid:'Paid', fulfilled:'Fulfilled', cancelled:'Cancelled', refunded:'Refunded' };

  // Shared with js/bells-n-barz-shop-admin.js (the editor, staff portal).
  window.BNB_SHOP_INT = {
    productToRow, gymRows, isLive, stockOf, availOf, sellerName, loadOptionsAndSellers, refreshProductsFromSupabase, refreshOrdersFromSupabase, saveProductFile, productsSync, saveProducts, TYPE_LABELS, money, moneyText, esc, shopToast, scrollBelowHeaders, renderCatalog, setOrderStatus, refreshZones, renderMyOrders, fulfilmentText, ORDER_STATUS_LABELS,
    get products(){ return products; }, set products(v){ products = v; },
    get orders(){ return orders; }, set orders(v){ orders = v; },
    get zones(){ return zones; }, set zones(v){ zones = v; },
  };

  /* ---------------- INIT ---------------- */
  if(HAS_READER)marketInit();
  refreshOrdersFromSupabase();
  refreshZones();
  renderBasketCount();
  renderTypeTabs();
  renderCatalog();

})();
