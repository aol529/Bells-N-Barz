/* =========================================================================
   SHOP EDITOR — staff portal (Admin > Shop): products, orders and delivery
   areas. Loaded on demand after js/bells-n-barz-shop.js, whose shared
   pieces come from BNB_SHOP_INT.
   ========================================================================= */
(function(){
  const I = window.BNB_SHOP_INT;
  if (!I) return;
  const { productToRow, gymRows, sellerName, refreshProductsFromSupabase, saveProductFile, productsSync, saveProducts, TYPE_LABELS, money, moneyText, esc, shopToast, scrollBelowHeaders, renderCatalog, setOrderStatus, refreshZones, renderMyOrders, fulfilmentText, ORDER_STATUS_LABELS } = I;

  /* ---------------- ADMIN CRUD ---------------- */
  function statusPillHtml(active){
    return active ? '<span class="status-pill active">Active</span>' : '<span class="status-pill hidden">Hidden</span>';
  }

  // Products are admin-only (sql/80-shop-admin-only.sql); other staff see
  // them and handle orders.
  function isAdmin(){
    const me = window.BNB_USERS && window.BNB_USERS.getSelf && window.BNB_USERS.getSelf();
    return !!(me && me.roles && me.roles.includes('admin'));
  }

  function stockReport(items){
    const rows=[];
    for(const p of items.filter(p=>PHYSICAL(p.type)&&p.active)){
      for(const o of p.options?.length?p.options:[p]){
        const stock=Number(o.stock)||0,held=Number(o.held)||0;
        rows.push({id:p.id,title:p.name+(o===p?'':' · '+o.label),stock,held,left:Math.max(0,stock-held)});
      }
    }
    return rows.sort((a,b)=>a.left-b.left);
  }
  function supply(items,admin){
    const box=document.getElementById('market-supply'),panel=document.getElementById('market-admin');
    if(!box||!panel)return;
    const rows=stockReport(items),low=rows.filter(x=>x.left<=3);
    box.innerHTML='<div class="pe-kicker">Gym inventory · active products and options</div><h3>'+rows.filter(x=>!x.left).length+' unavailable · '+low.filter(x=>x.left).length+' low · '+rows.reduce((n,x)=>n+x.held,0)+' units held</h3>'+
      '<button class="btn2">Refresh stock</button><details><summary>Stock by item</summary>'+rows.map(x=>'<p><b>'+esc(x.title)+'</b> · '+x.left+' available · '+x.held+' held · '+x.stock+' on hand</p>').join('')+'</details>';
    box.querySelector('button').onclick=()=>refreshProductsFromSupabase();
    panel.hidden=!admin;
    if(!admin){panel.open=false;document.getElementById('market-editor').replaceChildren();return}
    panel.ontoggle=()=>{if(panel.open)planEditor()};
  }
  async function planEditor(){
    const box=document.getElementById('market-editor');
    if(!isAdmin())return;
    box.textContent='Loading plans…';
    const res=await bnbClient.from('membership_plans').select('*').order('sort');
    if(!isAdmin())return;
    if(res.error){box.textContent='Plans unavailable. Check database permissions.';return}
    const base=window.BNB_CURRENCY.base();
    box.innerHTML='<p>Publish a new plan for a price or duration change. Hiding an older plan preserves its invoice history.</p>'+
     res.data.map(p=>'<article><b>'+esc(p.name)+'</b> · '+p.days+' days · '+money(p.price)+'<button class="btn2" data-plan="'+esc(p.id)+'">'+(p.active?'Hide':'Publish')+'</button></article>').join('')+
     '<form><label>Plan name<input required name="title" maxlength="70"></label><label>Days<input type="number" name="days" min="1" max="1100" required></label>'+
     '<label>Price in '+esc(base)+'<input name="price" type="number" min="1" step="'+(base==='KES'?'1':'0.01')+'" required></label>'+
     '<label>Description<textarea name="description" maxlength="400"></textarea></label><button class="btn2">Publish plan</button></form><p role="status"></p>';
    const finish=res=>{if(res.error||!res.data?.length){box.querySelector('[role=status]').textContent='Unable to save. Refresh and check your permissions.';box.querySelectorAll('button').forEach(b=>b.disabled=false)}else planEditor()};
    box.querySelectorAll('[data-plan]').forEach(b=>b.onclick=async()=>{
      const p=res.data.find(x=>x.id===b.dataset.plan);
      if(!confirm(b.textContent+' '+p.name+'?'))return;
      b.disabled=true;finish(await bnbClient.from('membership_plans').update({active:!p.active}).eq('id',p.id).eq('active',p.active).select('id'));
    });
    box.querySelector('form').onsubmit=async e=>{
      e.preventDefault();const f=e.currentTarget,v=Object.fromEntries(new FormData(f));
      if(base!==window.BNB_CURRENCY.base()){planEditor();return}
      if(!v.title.trim()||!confirm('Publish '+v.title+' for '+base+' '+v.price+' · '+v.days+' days?'))return;
      f.querySelector('button').disabled=true;
      finish(await bnbClient.from('membership_plans').insert({name:v.title.trim(),price:Number(v.price),days:Number(v.days),description:v.description.trim(),active:true}).select('id'));
    };
  }

  function renderAdminTable(){
    updateAdminCounts();
    const admin = isAdmin();
    document.getElementById('shop-admin-only-note').style.display = admin ? 'none' : '';
    document.getElementById('shop-new-product-btn').style.display = admin ? '' : 'none';
    // Approvals, Sellers, Payouts and Agreements are for admins only.
    document.querySelectorAll('#shop-admin-subtabs [data-admin-only]').forEach(function(c){ c.style.display = admin ? '' : 'none'; });
    if (admin) countApprovals();
    const tbody = document.getElementById('shop-admin-tbody');
    // The gym's own products. Retailers' products are in Approvals.
    const mine = gymProducts();
    supply(mine,admin);
    if (!mine.length){
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:30px 0; color:var(--muted);">No products yet — add your first one above.</td></tr>';
      return;
    }
    tbody.innerHTML = mine.map(function(p){
      const secondary = p.type === 'package' ? (p.credits||0) + ' credits'
        : p.type === 'digital' ? ((p.fileUrl && p.fileUrl.trim()) ? 'Link set' : 'Link not set')
        : I.stockOf(p) + ' in stock' + (p.options && p.options.length ? ' (' + p.options.length + ' options)' : '');
      return '<tr>' +
        '<td>' + (p.images && p.images.length ? '<img class="shop-admin-thumb" src="' + esc(p.images[0]) + '" alt="">' : '') + esc(p.name) + '</td>' +
        '<td>' + TYPE_LABELS[p.type] + '</td>' +
        '<td class="mono">' + money(p.price) + '</td>' +
        '<td>' + secondary + '</td>' +
        '<td>' + statusPillHtml(p.active) + '</td>' +
        '<td><div class="row-actions">' + (admin ?
          '<button data-edit="' + p.id + '">Edit</button>' +
          '<button data-del="' + p.id + '">Delete</button>' : '') +
        '</div></td>' +
      '</tr>';
    }).join('');
    tbody.querySelectorAll('[data-edit]').forEach(function(b){ b.addEventListener('click', function(){ openProductPanel(b.dataset.edit); }); });
    tbody.querySelectorAll('[data-del]').forEach(function(b){ b.addEventListener('click', function(){ deleteProduct(b.dataset.del); }); });
  }

  let editingProductId = null;
  // Sellers' products and changes waiting for approval (sql/128).
  let countingApprovals = null;
  function countApprovals(){
    if (countingApprovals) return;
    countingApprovals = Promise.all([
      bnbClient.from('products').select('id', { count: 'exact', head: true }).not('retailer_id', 'is', null).eq('status', 'pending'),
      bnbClient.from('product_changes').select('product_id', { count: 'exact', head: true }).not('submitted_at', 'is', null),
      bnbClient.from('seller_applications').select('id', { count: 'exact', head: true }).eq('status', 'pending')
    ]).then(function(r){
      const n = (r[0].count || 0) + (r[1].count || 0), el = document.getElementById('shop-admin-approvals-count');
      if (el && !r[0].error && !r[1].error) el.textContent = n ? n + ' waiting' : '';
      const a = document.getElementById('shop-admin-retailers-count');
      if (a && !r[2].error) a.textContent = r[2].count ? r[2].count + ' applied' : '';
    }).finally(function(){ setTimeout(function(){ countingApprovals = null; }, 30000); });
  }
  function gymProducts(){ return I.products.filter(function(p){ return !p.retailerId; }); }

  // Photos, options and specs being edited (written back on Save).
  let fImages = [], fOptions = [], fSpecs = [];
  const PHYSICAL = function(type){ return type !== 'package' && type !== 'digital'; };
  function readRows(){
    fOptions = Array.from(document.querySelectorAll('#shop-f-options [data-opt-row]')).map(function(r){
      return { id: r.dataset.optRow, label: r.querySelector('[data-k="label"]').value.trim(), stock: r.querySelector('[data-k="stock"]').value, price: r.querySelector('[data-k="price"]').value };
    });
    fSpecs = Array.from(document.querySelectorAll('#shop-f-specs [data-spec-row]')).map(function(r){
      return { label: r.querySelector('[data-k="label"]').value.trim(), value: r.querySelector('[data-k="value"]').value.trim() };
    });
  }
  function renderRows(){
    document.getElementById('shop-f-photos').innerHTML = fImages.map(function(u, i){
      return '<div class="myshop-photo"><img src="' + esc(u) + '" alt="Photo ' + (i + 1) + '">' +
        (i ? '<button type="button" data-cover="' + i + '" title="Make main photo">★</button>' : '') +
        '<button type="button" data-drop-img="' + i + '" title="Remove">×</button></div>';
    }).join('') + (fImages.length < 6 ? '<label class="myshop-photo add"><input type="file" accept="image/*" multiple id="shop-f-photo-input" hidden>+ Add</label>' : '');
    document.getElementById('shop-f-options').innerHTML = fOptions.map(function(o, i){
      return '<div class="myshop-row" data-opt-row="' + esc(o.id || '') + '">' +
        '<input type="text" data-k="label" maxlength="40" placeholder="e.g. Large, or Chocolate" value="' + esc(o.label) + '" aria-label="Option ' + (i + 1) + '">' +
        '<input type="number" data-k="stock" min="0" step="1" placeholder="Stock" value="' + esc(o.stock == null ? '' : o.stock) + '" aria-label="Stock">' +
        '<input type="number" data-k="price" min="0" step="1" placeholder="Price if different" value="' + esc(o.price == null ? '' : o.price) + '" aria-label="Price if different">' +
        '<button type="button" class="ct-link" data-drop-opt="' + i + '" aria-label="Remove option">×</button></div>';
    }).join('');
    document.getElementById('shop-f-specs').innerHTML = fSpecs.map(function(x, i){
      return '<div class="myshop-row" data-spec-row>' +
        '<input type="text" data-k="label" maxlength="40" placeholder="e.g. Weight" value="' + esc(x.label) + '" aria-label="Detail name">' +
        '<input type="text" data-k="value" maxlength="200" placeholder="e.g. 2 kg" value="' + esc(x.value) + '" aria-label="Detail">' +
        '<button type="button" class="ct-link" data-drop-spec="' + i + '" aria-label="Remove">×</button></div>';
    }).join('');
    syncFieldsForType();
  }
  document.getElementById('shop-panel-backdrop').addEventListener('click', function(e){
    const t = e.target.closest('[data-drop-img],[data-cover],[data-drop-opt],[data-drop-spec]');
    if (!t) return;
    readRows();
    if (t.dataset.dropImg != null) fImages.splice(Number(t.dataset.dropImg), 1);
    if (t.dataset.cover != null) fImages.unshift(fImages.splice(Number(t.dataset.cover), 1)[0]);
    if (t.dataset.dropOpt != null) fOptions.splice(Number(t.dataset.dropOpt), 1);
    if (t.dataset.dropSpec != null) fSpecs.splice(Number(t.dataset.dropSpec), 1);
    renderRows();
  });
  document.getElementById('shop-f-add-option').addEventListener('click', function(){ readRows(); fOptions.push({ id: '', label: '', stock: 0, price: '' }); renderRows(); });
  document.getElementById('shop-f-add-spec').addEventListener('click', function(){ readRows(); fSpecs.push({ label: '', value: '' }); renderRows(); });
  document.getElementById('shop-f-photos').addEventListener('change', async function(e){
    if (e.target.id !== 'shop-f-photo-input') return;
    readRows();
    const files = Array.from(e.target.files || []).slice(0, 6 - fImages.length);
    if (files.length) shopToast('Uploading ' + files.length + ' photo' + (files.length === 1 ? '' : 's') + '…');
    for (const f of files){
      try { fImages.push(await uploadGymPhoto(f)); }
      catch (err){ alert('A photo could not be uploaded: ' + (err.message || err)); }
    }
    renderRows();
  });
  // Shrinks a photo to at most 1600 px on its long side (JPEG) and uploads
  // it to product-images/gym/ (sql/128). Returns its public link.
  async function uploadGymPhoto(file){
    if (!/^image\//.test(file.type)) throw new Error('that file isn\'t a picture');
    const bmp = await createImageBitmap(file).catch(function(){ throw new Error('that picture can\'t be read here; try a JPEG or PNG'); });
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const cv = document.createElement('canvas');
    cv.width = Math.round(bmp.width * scale); cv.height = Math.round(bmp.height * scale);
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.drawImage(bmp, 0, 0, cv.width, cv.height);
    const blob = await new Promise(function(r){ cv.toBlob(r, 'image/jpeg', 0.85); });
    const path = 'gym/' + window.BNB_UUID() + '.jpg';
    const { error } = await bnbClient.storage.from('product-images').upload(path, blob, { contentType: 'image/jpeg' });
    if (error) throw error;
    return bnbClient.storage.from('product-images').getPublicUrl(path).data.publicUrl;
  }
  // Options: changed in place, new ones added, dropped ones switched off
  // (past orders point at them), like a seller's (bnb_write_product).
  async function saveOptions(productId, opts){
    const { data: existing, error: loadErr } = await bnbClient.from('product_options').select('id').eq('product_id', productId);
    if (loadErr) throw loadErr;
    const keep = [];
    for (let i = 0; i < opts.length; i++){
      const o = opts[i];
      const row = { product_id: productId, label: o.label, stock: Math.max(0, parseInt(o.stock, 10) || 0),
        price: o.price === '' || o.price == null ? null : Math.max(0, Math.round(Number(o.price))), sort: i + 1, active: true };
      if (o.id){
        const { error } = await bnbClient.from('product_options').update(row).eq('id', o.id);
        if (error) throw error;
        keep.push(o.id);
      } else {
        const { data, error } = await bnbClient.from('product_options').insert([row]).select('id').single();
        if (error) throw error;
        keep.push(data.id);
      }
    }
    const drop = (existing || []).map(function(r){ return r.id; }).filter(function(id){ return keep.indexOf(id) === -1; });
    if (drop.length){
      const { error } = await bnbClient.from('product_options').update({ active: false }).in('id', drop);
      if (error) throw error;
    }
  }

  function syncFieldsForType(){
    const type = document.getElementById('shop-f-type').value;
    const physical = PHYSICAL(type), hasOptions = document.querySelectorAll('#shop-f-options [data-opt-row]').length > 0;
    document.getElementById('shop-f-options-wrap').style.display = physical ? '' : 'none';
    document.getElementById('shop-f-specs-wrap').style.display = physical ? '' : 'none';
    document.getElementById('shop-f-fulfil-wrap').style.display = physical ? '' : 'none';
    document.getElementById('shop-f-stock-wrap').style.display = (!physical || hasOptions) ? 'none' : '';
    document.getElementById('shop-f-credits-wrap').style.display = (type==='package') ? '' : 'none';
    document.getElementById('shop-f-checkout-wrap').style.display = (type==='package' || type==='digital') ? 'none' : '';
    document.getElementById('shop-f-download-wrap').style.display = (type==='digital') ? '' : 'none';
  }
  document.getElementById('shop-f-type').addEventListener('change', syncFieldsForType);

  function openProductPanel(id){
    if (!isAdmin()){ shopToast('Only admins can add or change products.'); return; }
    editingProductId = id || null;
    const p = id ? I.products.find(function(x){ return x.id===id; }) : null;
    document.getElementById('shop-panel-title').textContent = p ? 'Edit Product' : 'Add Product';
    document.getElementById('shop-f-type').value = p ? p.type : 'merch';
    document.getElementById('shop-f-name').value = p ? p.name : '';
    document.getElementById('shop-f-desc').value = p ? p.desc : '';
    document.getElementById('shop-f-price').value = p ? p.price : '';
    document.getElementById('shop-f-stock').value = p ? (p.stock!=null?p.stock:'') : '';
    document.getElementById('shop-f-credits').value = p ? (p.credits!=null?p.credits:'') : '';
    document.getElementById('shop-f-checkout').value = p ? (p.checkoutUrl||'') : '';
    document.getElementById('shop-f-download').value = p ? (p.fileUrl||'') : '';
    document.getElementById('shop-f-active').value = (!p || p.active) ? '1' : '0';
    document.getElementById('shop-f-brand').value = p ? (p.brand || '') : '';
    document.getElementById('shop-f-category').value = p ? (p.category || '') : '';
    document.getElementById('shop-f-details').value = p ? (p.details || '') : '';
    document.getElementById('shop-f-pickup').checked = !p || p.pickup !== false;
    document.getElementById('shop-f-delivery').checked = !p || p.delivery !== 'none';
    fImages = p && p.images ? p.images.slice() : [];
    fOptions = p && p.options ? p.options.map(function(o){ return { id: o.id, label: o.label, stock: o.stock, price: o.price }; }) : [];
    fSpecs = p && p.specs ? p.specs.map(function(x){ return { label: x.label, value: x.value }; }) : [];
    renderRows();
    document.getElementById('shop-panel-backdrop').classList.add('show');
  }
  function closeProductPanel(){ document.getElementById('shop-panel-backdrop').classList.remove('show'); editingProductId = null; }

  function saveProduct(){
    const type = document.getElementById('shop-f-type').value;
    const name = document.getElementById('shop-f-name').value.trim();
    if (!name){ alert('Give the product a name.'); return; }
    const price = Number(document.getElementById('shop-f-price').value) || 0;
    readRows();
    // The options it had before this edit, so dropping them all still switches them off.
    const hadOptions = editingProductId ? ((I.products.find(function(x){ return x.id === editingProductId; }) || {}).options || []) : [];
    const physical = PHYSICAL(type);
    const opts = physical ? fOptions.filter(function(o){ return o.label; }) : [];
    const pickup = document.getElementById('shop-f-pickup').checked, delivery = document.getElementById('shop-f-delivery').checked;
    if (physical && !pickup && !delivery){ alert('Choose at least one way for buyers to get it.'); return; }
    const data = {
      type: type,
      name: name,
      desc: document.getElementById('shop-f-desc').value.trim(),
      price: price,
      active: document.getElementById('shop-f-active').value === '1',
      brand: document.getElementById('shop-f-brand').value.trim(),
      category: document.getElementById('shop-f-category').value.trim(),
      details: document.getElementById('shop-f-details').value,
      images: fImages.slice(),
      specs: physical ? fSpecs.filter(function(x){ return x.label; }) : [],
      pickup: !physical || pickup, delivery: physical && !delivery ? 'none' : 'gym',
      options: opts.map(function(o){ return { id: o.id, label: o.label, stock: Math.max(0, parseInt(o.stock, 10) || 0), price: o.price === '' || o.price == null ? null : Number(o.price) }; })
    };
    if (type === 'package'){
      data.credits = Math.max(1, Number(document.getElementById('shop-f-credits').value) || 1);
    } else if (type === 'digital'){
      data.fileUrl = document.getElementById('shop-f-download').value.trim();
    } else {
      data.stock = opts.length ? 0 : Math.max(0, Number(document.getElementById('shop-f-stock').value) || 0);
      data.checkoutUrl = document.getElementById('shop-f-checkout').value.trim();
    }
    if (editingProductId){
      const idx = I.products.findIndex(function(x){ return x.id===editingProductId; });
      if (idx !== -1) I.products[idx] = Object.assign({ id: editingProductId }, data);
    } else {
      I.products.push(Object.assign({ id: window.BNB_UUID() }, data));
    }
    const saved = editingProductId ? I.products.find(function(x){ return x.id===editingProductId; }) : I.products[I.products.length - 1];
    Promise.resolve(saveProducts()).then(async function(ok){
      if (type === 'digital') saveProductFile(saved.id, data.fileUrl);
      if (ok === false) return;
      // Options need the product saved first; then everything is re-read.
      if (opts.length || hadOptions.length){
        try { await saveOptions(saved.id, opts); }
        catch (err){ alert('The product saved, but its options could not be: ' + (err.message || err)); }
      }
      await I.refreshProductsFromSupabase();
    });
    closeProductPanel();
    renderAdminTable();
    renderCatalog();
  }

  function deleteProduct(id){
    const p = I.products.find(function(x){ return x.id===id; });
    if (!p || !isAdmin()) return;
    if (!confirm('Delete "' + p.name + '"? This cannot be undone.')) return;
    I.products = I.products.filter(function(x){ return x.id !== id; });
    saveProducts();
    renderAdminTable();
    renderCatalog();
  }

  document.getElementById('shop-new-product-btn').addEventListener('click', function(){ openProductPanel(null); });
  document.getElementById('shop-f-cancel').addEventListener('click', closeProductPanel);
  document.getElementById('shop-f-save').addEventListener('click', saveProduct);
  document.getElementById('shop-panel-backdrop').addEventListener('click', function(e){ if (e.target.id==='shop-panel-backdrop') closeProductPanel(); });


  function orderStatusPillHtml(status){
    const cls = status==='paid' ? 'active' : status==='fulfilled' ? 'active' : (status==='cancelled' || status==='refunded') ? 'hidden' : '';
    return '<span class="status-pill ' + cls + '">' + ORDER_STATUS_LABELS[status] + '</span>';
  }
  function fmtOrderDate(iso){
    try { return new Date(iso).toLocaleDateString(undefined, { month:'short', day:'numeric', year:'numeric' }); }
    catch(e){ return ''; }
  }

  function renderOrdersTable(){
    updateAdminCounts();
    const tbody = document.getElementById('shop-orders-tbody');
    if (!I.orders.length){
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:30px 0; color:var(--muted);">No orders yet.</td></tr>';
      return;
    }
    const sorted = I.orders.slice().sort(function(a,b){ return new Date(b.createdAt) - new Date(a.createdAt); });
    tbody.innerHTML = sorted.map(function(o){
      let actions = '';
      if (o.status === 'pending'){
        actions = '<button data-mark-paid="' + o.id + '">Mark Paid</button><button data-cancel-order="' + o.id + '">Cancel</button>';
      } else if (o.status === 'paid'){
        actions = '<button data-mark-fulfilled="' + o.id + '">Mark Fulfilled</button>';
      }
      // Refunds are admin-only (sql/134): the gym sends the money back first.
      if ((o.status === 'paid' || o.status === 'fulfilled') && isAdmin()) actions += '<button data-refund-order="' + o.id + '">Refund</button>';
      return '<tr>' +
        '<td>' + esc(o.buyerName) + '<div class="field-hint">' + esc(o.buyerEmail) + '</div></td>' +
        '<td>' + esc(o.productName) + (o.optionLabel ? ' (' + esc(o.optionLabel) + ')' : '') +
          '<div class="field-hint">' + (o.retailerId ? 'Sold by ' + esc(sellerName({ retailerId: o.retailerId })) + ' · ' : '') + esc(fulfilmentText(o)) +
          (o.fulfilment === 'delivery' ? ' · fee ' + moneyText(o.fee) + '<br>' + esc(o.address) + '<br>' + esc(o.phone) : '') + '</div></td>' +
        '<td>' + o.qty + '</td>' +
        '<td class="mono">' + money(o.total) + '</td>' +
        '<td>' + orderStatusPillHtml(o.status) +
          (o.checkoutId ? '<div class="field-hint">Basket ' + esc(o.checkoutId.slice(0, 6)) + '</div>' : '') +
          (o.collectCode ? '<div class="field-hint">' + (o.collectedAt ? 'Collected' : 'To collect, code ' + esc(o.collectCode)) + '</div>' : '') +
          (o.issue && o.status !== 'refunded' ? '<div class="order-issue">Seller can\'t supply: ' + esc(o.issue) + '</div>' : '') +
          (o.status === 'refunded' ? '<div class="field-hint">' + esc(o.refundReason) + (o.refundRef ? ' · M-Pesa ' + esc(o.refundRef) : '') + '</div>' : '') + '</td>' +
        '<td>' + fmtOrderDate(o.createdAt) + '</td>' +
        '<td><div class="row-actions">' + actions + '</div></td>' +
      '</tr>';
    }).join('');
    tbody.querySelectorAll('[data-mark-paid]').forEach(function(b){ b.addEventListener('click', function(){ markOrderPaid(b.dataset.markPaid); }); });
    tbody.querySelectorAll('[data-mark-fulfilled]').forEach(function(b){ b.addEventListener('click', function(){ markOrderFulfilled(b.dataset.markFulfilled); }); });
    tbody.querySelectorAll('[data-cancel-order]').forEach(function(b){ b.addEventListener('click', function(){ cancelOrder(b.dataset.cancelOrder); }); });
    tbody.querySelectorAll('[data-refund-order]').forEach(function(b){ b.addEventListener('click', function(){ refundOrder(b.dataset.refundOrder); }); });
  }

  // Stock only decrements here — the moment payment is actually confirmed —
  // not when the order is first placed. Keeps an unpaid "reservation" from
  // blocking someone else from buying the last unit. shop_take_order_stock
  // (sql/128) takes it from the order's option when it has one, and works
  // for coaches and the front desk, who can't edit products.
  async function markOrderPaid(id){
    const o = I.orders.find(function(x){ return x.id===id; });
    if (!o) return;
    const p = I.products.find(function(x){ return x.id===o.productId; });
    const physical = p && p.type !== 'package' && p.type !== 'digital';
    if (!await setOrderStatus(o, 'paid')) return;
    if (physical){
      const { error } = await bnbClient.rpc('shop_take_order_stock', { p_order: o.id });
      if (error){ console.error('shop_take_order_stock failed:', error); shopToast('Order marked paid, but the stock could not be updated. Ask an admin to check it.'); }
      await refreshProductsFromSupabase();
    }
    renderOrdersTable();
    renderMyOrders();
    renderAdminTable();
    renderCatalog();
    shopToast(physical ? 'Marked paid — stock updated.' : 'Marked paid.');
  }

  async function markOrderFulfilled(id){
    const o = I.orders.find(function(x){ return x.id===id; });
    if (!o) return;
    if (!await setOrderStatus(o, 'fulfilled')) return;
    renderOrdersTable();
    shopToast('Marked fulfilled.');
  }

  // An unpaid order is cancelled, not deleted (sql/134): it stays on record.
  async function cancelOrder(id){
    const o = I.orders.find(function(x){ return x.id===id; });
    if (!o) return;
    const reason = prompt('Cancel this unpaid order for ' + o.buyerName + '? Stock was never taken, so nothing needs putting back.\n\nReason (sent to them, optional):', '');
    if (reason === null) return;
    const { error } = await bnbClient.rpc('cancel_shop_order', { p_order: id, p_reason: reason });
    if (error){ shopToast(error.message || 'Could not cancel that order.'); return; }
    o.status = 'cancelled';
    renderOrdersTable();
    renderMyOrders();
    shopToast('Cancelled; ' + o.buyerName + ' has been told.');
  }

  // A paid order refunded in full (sql/134). The money goes back by M-Pesa
  // from the gym first; this records it, tells the buyer (and the seller),
  // and takes it out of the seller's sales.
  function refundOrder(id){
    const o = I.orders.find(function(x){ return x.id===id; });
    if (!o || !window.BNB_UI) return;
    const m = window.BNB_UI.modal('Refund ' + o.productName,
      '<p>' + esc(o.buyerName) + ' · ' + esc(o.productName) + (o.optionLabel ? ' (' + esc(o.optionLabel) + ')' : '') + ' × ' + o.qty + '</p>' +
      '<p>Refund: <b>' + money(o.total) + '</b>' + (o.fee ? ' (including the ' + moneyText(o.fee) + ' delivery fee)' : '') + '. Send it by M-Pesa first, then record it here.</p>' +
      (o.issue ? '<div class="admin-notice">The seller says: ' + esc(o.issue) + '</div>' : '') +
      '<div class="field"><label for="rf-ref">M-Pesa code of the refund</label><input type="text" id="rf-ref" maxlength="20" style="text-transform:uppercase"></div>' +
      '<div class="field"><label for="rf-reason">Reason (the buyer sees this)</label><input type="text" id="rf-reason" maxlength="300" value="' + esc(o.issue ? 'The seller couldn\'t supply it.' : '') + '"></div>' +
      '<label class="field"><input type="checkbox" id="rf-restock"' + (o.status === 'paid' ? ' checked' : '') + '> Put it back in stock (it never left, or came back unused)</label>' +
      (o.retailerId ? '<div class="field-hint">It comes out of ' + esc(sellerName({ retailerId: o.retailerId })) + '\'s sales. If they were already paid for it, their next payout is that much less.</div>' : '') +
      '<div class="field-hint" id="rf-msg"></div><button type="button" class="btn2 primary" id="rf-go">Record refund</button>');
    m.body.querySelector('#rf-go').addEventListener('click', async function(){
      const reason = m.body.querySelector('#rf-reason').value.trim();
      if (reason.length < 3){ m.body.querySelector('#rf-msg').textContent = 'Say why it\'s being refunded.'; return; }
      this.disabled = true;
      const { error } = await bnbClient.rpc('refund_shop_order', { p_order: id, p_ref: m.body.querySelector('#rf-ref').value,
        p_reason: reason, p_restock: m.body.querySelector('#rf-restock').checked });
      this.disabled = false;
      if (error){ m.body.querySelector('#rf-msg').textContent = error.message; return; }
      m.close();
      shopToast('Refund recorded; ' + o.buyerName + ' has been told.');
      await I.refreshOrdersFromSupabase();
      await I.refreshProductsFromSupabase();
      renderOrdersTable();
    });
  }

  /* ---------------- HAND OVER AT THE DESK (sql/138) ---------------- */
  // The buyer's 6-digit code, typed or scanned (a USB scanner types
  // BNB-COLLECT:<code> and Enter). Shows what's waiting, then hands it over.
  async function findCollection(){
    const input = document.getElementById('shop-collect-code'), out = document.getElementById('shop-collect-result');
    const code = input.value.replace(/\D/g, '');
    if (code.length !== 6){ out.innerHTML = '<div class="field-hint">A collection code is 6 digits.</div>'; return; }
    const { data, error } = await bnbClient.rpc('find_collection', { p_code: code });
    if (error){ out.innerHTML = '<div class="admin-notice">' + esc(error.message) + '</div>'; return; }
    if (!data || !data.length){ out.innerHTML = '<div class="admin-notice">Nothing is waiting to be collected with code ' + esc(code) + '. It may already have been collected.</div>'; return; }
    const missing = data.filter(function(r){ return !r.ready; });
    out.innerHTML = '<div class="ma-card"><div class="ma-card-head"><b>' + esc(data[0].buyer) + '</b> · code ' + esc(code) + '</div>' +
      data.map(function(r){
        return '<div>' + esc(r.product) + (r.option_label ? ' (' + esc(r.option_label) + ')' : '') + ' × ' + r.quantity +
          ' <span class="field-hint">from ' + esc(r.seller) + '</span>' + (r.ready ? '' : ' <span class="order-issue">not brought in yet</span>') + '</div>';
      }).join('') +
      (missing.length ? '<div class="admin-notice">The seller hasn\'t marked ' + (missing.length === 1 ? 'one item' : missing.length + ' items') + ' as brought to the gym. Only hand over what you have.</div>' : '') +
      '<div class="panel-actions"><button class="btn2 primary" id="shop-collect-go">Hand over ' + (data.length === 1 ? 'it' : 'all ' + data.length) + '</button></div></div>';
    document.getElementById('shop-collect-go').addEventListener('click', async function(){
      if (missing.length && !confirm('Some items are marked as not brought in yet. Hand over everything anyway?')) return;
      this.disabled = true;
      const { data: n, error } = await bnbClient.rpc('hand_over_collection', { p_code: code });
      if (error){ this.disabled = false; out.innerHTML += '<div class="admin-notice">' + esc(error.message) + '</div>'; return; }
      out.innerHTML = '<div class="admin-notice">Handed over ' + n + ' item' + (n === 1 ? '' : 's') + '. ' + esc(data[0].buyer) + ' has been told.</div>';
      input.value = '';
      await I.refreshOrdersFromSupabase();
      renderOrdersTable();
      input.focus();
    });
  }
  document.getElementById('shop-collect-find').addEventListener('click', findCollection);
  document.getElementById('shop-collect-code').addEventListener('keydown', function(e){ if (e.key === 'Enter'){ e.preventDefault(); findCollection(); } });

  // Counts on the Admin Products / Orders cards.
  function updateAdminCounts(){
    const p = document.getElementById('shop-admin-products-count');
    const o = document.getElementById('shop-admin-orders-count');
    const n = gymProducts().length;
    if (p) p.textContent = n + ' product' + (n===1?'':'s');
    if (o) o.textContent = I.orders.length + ' order' + (I.orders.length===1?'':'s');
  }

  const adminSubtabs = document.getElementById('shop-admin-subtabs');
  adminSubtabs.querySelectorAll('button').forEach(function(btn){
    btn.addEventListener('click', function(){
      adminSubtabs.querySelectorAll('button').forEach(function(b){ b.classList.toggle('active', b===btn); });
      const tab = btn.dataset.adminTab;
      ['products', 'orders', 'delivery', 'approvals', 'retailers', 'payouts', 'agreements'].forEach(function(t){
        const el = document.getElementById('shop-admin-' + t + '-panel');
        if (el) el.style.display = t === tab ? '' : 'none';
      });
      if (tab === 'orders') renderOrdersTable();
      if (tab === 'delivery') renderZonesTable();
      // Retailers, approvals, payouts and agreements (js/bells-n-barz-market-admin.js).
      if (['approvals', 'retailers', 'payouts', 'agreements'].indexOf(tab) !== -1)
        bnbLoadModule('marketAdmin').then(function(){ window.bnbMarketAdmin.show(tab); }).catch(function(e){ console.error(e); });
      scrollBelowHeaders(document.getElementById('shop-admin-' + tab + '-panel'));
    });
  });

  /* ---------------- DELIVERY ZONES ADMIN ---------------- */
  function renderZonesTable(){
    const tbody = document.getElementById('shop-zones-tbody');
    if (!tbody) return;
    const admin = isAdmin();
    document.getElementById('shop-zone-form').style.display = admin ? '' : 'none';
    tbody.innerHTML = !I.zones.length ? '<tr><td colspan="4" style="text-align:center; padding:30px 0; color:var(--muted);">No delivery areas yet. Until you add one, buyers can only pick up at the gym.</td></tr>' :
      I.zones.map(function(z){
        return '<tr><td>' + esc(z.name) + '</td><td class="mono">' + money(z.fee) + '</td><td>' + statusPillHtml(z.active) + '</td><td><div class="row-actions">' + (admin ?
          '<button data-zone-edit="' + z.id + '">Edit</button><button data-zone-toggle="' + z.id + '">' + (z.active ? 'Hide' : 'Show') + '</button><button data-zone-del="' + z.id + '">Delete</button>' : '') +
          '</div></td></tr>';
      }).join('');
    tbody.querySelectorAll('[data-zone-edit]').forEach(function(b){ b.addEventListener('click', function(){
      const z = I.zones.find(function(x){ return x.id === b.dataset.zoneEdit; });
      editingZoneId = z.id;
      document.getElementById('shop-zone-name').value = z.name;
      document.getElementById('shop-zone-fee').value = z.fee;
      syncZoneKes();
      document.getElementById('shop-zone-save').textContent = 'Save changes';
    }); });
    tbody.querySelectorAll('[data-zone-toggle]').forEach(function(b){ b.addEventListener('click', async function(){
      const z = I.zones.find(function(x){ return x.id === b.dataset.zoneToggle; });
      const { error } = await bnbClient.from('delivery_zones').update({ active: !z.active }).eq('id', z.id);
      if (error){ shopToast(error.message); return; }
      refreshZones();
    }); });
    tbody.querySelectorAll('[data-zone-del]').forEach(function(b){ b.addEventListener('click', async function(){
      const z = I.zones.find(function(x){ return x.id === b.dataset.zoneDel; });
      if (!confirm('Delete "' + z.name + '"? Past orders keep their area and fee.')) return;
      const { error } = await bnbClient.from('delivery_zones').delete().eq('id', z.id);
      if (error){ shopToast(error.message); return; }
      refreshZones();
    }); });
  }
  let editingZoneId = null;
  function syncZoneKes(){
    const usd = Number(document.getElementById('shop-zone-fee').value) || 0;
    const rate = (window.BNB_CURRENCY && window.BNB_CURRENCY.rate()) || 129;
    // Stored in shillings (sql/127): the number typed is the fee, nothing to convert.
    document.getElementById('shop-zone-kes').textContent = rate === 1 ? '' : 'About KSh ' + Math.round(usd * rate).toLocaleString('en-US');
  }
  document.getElementById('shop-zone-fee').addEventListener('input', syncZoneKes);
  document.getElementById('shop-zone-save').addEventListener('click', async function(){
    const name = document.getElementById('shop-zone-name').value.trim();
    const fee = Number(document.getElementById('shop-zone-fee').value);
    if (!name){ alert('Name the delivery area.'); return; }
    if (!(fee >= 0)){ alert('Enter the fee.'); return; }
    const row = { name: name, fee: fee };
    const { error } = editingZoneId ? await bnbClient.from('delivery_zones').update(row).eq('id', editingZoneId)
      : await bnbClient.from('delivery_zones').insert([row]);
    if (error){ shopToast(error.message); return; }
    editingZoneId = null;
    document.getElementById('shop-zone-name').value = '';
    document.getElementById('shop-zone-fee').value = '';
    syncZoneKes();
    this.textContent = 'Add area';
    refreshZones();
  });


  window.bnbShopAdmin = {
    render(){ renderAdminTable(); renderOrdersTable(); renderZonesTable(); },
    renderZones: renderZonesTable,
    openProductPanel: openProductPanel
  };
  window.bnbShopAdmin.render();
})();
