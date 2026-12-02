/* =========================================================================
   Seller agreements (sql/128 retailer_contracts): showing one, signing it
   with a typed name and a drawn signature, printing it, and the scanned
   paper copy. Shared by Admin > Shop > Agreements (market-admin.js) and
   Member > My shop (myshop.js).
   ========================================================================= */
(function(){
  function esc(s){ return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

  // The small bit of Markdown the agreements use: # and ## headings,
  // **bold**, and paragraphs (single line breaks kept).
  function renderMarkdown(md){
    return String(md || '').replace(/\r/g, '').trim().split(/\n{2,}/).map(function(block){
      const lines = block.split('\n');
      return lines.map(function(line){
        const inline = esc(line).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
        if (/^## /.test(line)) return '<h3>' + inline.slice(3) + '</h3>';
        if (/^# /.test(line)) return '<h2>' + inline.slice(2) + '</h2>';
        return '<p>' + inline + '</p>';
      }).join('');
    }).join('');
  }

  // {{retailer_name}} etc. from the seller's details (sql/129).
  function fill(text, retailer){
    const vars = {
      retailer_name: retailer.name || '',
      contact_name: retailer.contact_name || '',
      date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
      commission: String(Number(retailer.commission_pct || 0)),
      payout_schedule: retailer.payout_schedule || 'monthly',
      payout_phone: retailer.payout_phone || '(to be given)'
    };
    return String(text || '').replace(/\{\{\s*(\w+)\s*\}\}/g, function(m, k){ return k in vars ? vars[k] : m; });
  }

  function when(iso){
    if (!iso) return '';
    return new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  const STATUS = { draft: 'Draft (only the gym sees it)', sent: 'Sent, waiting for signatures', signed: 'Signed by both', void: 'Cancelled' };

  function signatureBlock(who, name, sig, at){
    return '<div class="ct-sig">' +
      '<div class="ct-sig-who">' + esc(who) + '</div>' +
      (at ? '<img class="ct-sig-img" src="' + esc(sig) + '" alt="Signature of ' + esc(name) + '">' +
            '<div class="ct-sig-name">' + esc(name) + '</div><div class="ct-sig-at">Signed ' + esc(when(at)) + '</div>'
          : '<div class="ct-sig-empty">Not signed yet</div>') +
      '</div>';
  }

  // The agreement as HTML: wording, then both signatures.
  function documentHtml(c, retailerName){
    return '<div class="ct-doc">' + renderMarkdown(c.body) + '</div>' +
      '<div class="ct-sigs">' +
        signatureBlock('For ' + (retailerName || 'the seller'), c.retailer_name, c.retailer_signature, c.retailer_signed_at) +
        signatureBlock('For the gym', c.gym_name, c.gym_signature, c.gym_signed_at) +
      '</div>' +
      (c.body_sha256 ? '<div class="ct-hash">Fingerprint of the signed wording (SHA-256): ' + esc(c.body_sha256) + '</div>' : '');
  }

  // Prints through a hidden frame, so no pop-up is needed.
  function print(c, retailerName){
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed; right:0; bottom:0; width:0; height:0; border:0;';
    document.body.appendChild(frame);
    const d = frame.contentDocument;
    d.open();
    d.write('<!doctype html><html><head><meta charset="utf-8"><title>' + esc(c.title) + '</title><style>' +
      'body{font:12pt/1.5 Georgia, "Times New Roman", serif; color:#000; margin:18mm;}' +
      'h2{font-size:18pt; margin:0 0 10pt;} h3{font-size:13pt; margin:16pt 0 6pt;} p{margin:0 0 6pt;}' +
      '.ct-sigs{display:flex; gap:24pt; margin-top:28pt; page-break-inside:avoid;} .ct-sig{flex:1; border-top:1px solid #000; padding-top:6pt;}' +
      '.ct-sig-who{font-weight:bold; margin-bottom:6pt;} .ct-sig-img{max-width:220px; max-height:90px; display:block;}' +
      '.ct-sig-empty{height:70px; color:#666;} .ct-sig-at,.ct-hash{font-size:9pt; color:#444;} .ct-hash{margin-top:18pt; word-break:break-all;}' +
      '</style></head><body>' + documentHtml(c, retailerName) + '</body></html>');
    d.close();
    setTimeout(function(){
      frame.contentWindow.focus();
      frame.contentWindow.print();
      setTimeout(function(){ frame.remove(); }, 1000);
    }, 300);
  }

  // A full-screen sheet. actions: [{ label, primary, onClick(close) }].
  function sheet(title, innerHtml, actions){
    const wrap = document.createElement('div');
    wrap.className = 'shop-scope ct-overlay';
    wrap.innerHTML = '<div class="ct-sheet" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      '<div class="ct-sheet-head"><h2>' + esc(title) + '</h2><button type="button" class="ct-close" aria-label="Close">×</button></div>' +
      '<div class="ct-sheet-body">' + innerHtml + '</div>' +
      '<div class="panel-actions ct-actions"></div></div>';
    const close = function(){ wrap.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = function(e){ if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    wrap.querySelector('.ct-close').addEventListener('click', close);
    wrap.addEventListener('click', function(e){ if (e.target === wrap) close(); });
    const bar = wrap.querySelector('.ct-actions');
    (actions || []).forEach(function(a){
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn2' + (a.primary ? ' primary' : '');
      b.textContent = a.label;
      b.addEventListener('click', function(){ a.onClick(close, b); });
      bar.appendChild(b);
    });
    if (!actions || !actions.length) bar.remove();
    document.body.appendChild(wrap);
    return { el: wrap, close: close };
  }

  // Shows an agreement. opts: { retailerName, actions }.
  function view(c, opts){
    opts = opts || {};
    const head = '<div class="ct-status">' + esc(STATUS[c.status] || c.status) +
      (c.scan_uploaded_at ? ' · signed paper copy uploaded ' + esc(when(c.scan_uploaded_at)) : '') + '</div>';
    return sheet(c.title, head + documentHtml(c, opts.retailerName), opts.actions);
  }

  // Typed full name + drawn signature. Resolves { name, png } or null.
  function askSignature(title, intro){
    return new Promise(function(resolve){
      let done = false;
      const s = sheet(title,
        '<p class="ct-intro">' + esc(intro) + '</p>' +
        '<div class="field"><label for="ct-name">Your full name</label><input type="text" id="ct-name" maxlength="80" autocomplete="name"></div>' +
        '<div class="field"><label>Draw your signature</label><canvas class="ct-pad" id="ct-pad" width="600" height="200"></canvas>' +
        '<div class="field-hint">Use your finger, a stylus or the mouse. <button type="button" class="ct-link" id="ct-clear">Clear</button></div></div>',
        [
          { label: 'Cancel', onClick: function(close){ close(); } },
          { label: 'Sign', primary: true, onClick: function(close){
              const name = document.getElementById('ct-name').value.trim();
              if (name.length < 3){ alert('Type your full name.'); return; }
              if (!drawn){ alert('Draw your signature first.'); return; }
              done = true;
              resolve({ name: name, png: pad.toDataURL('image/png') });
              close();
            } }
        ]);
      // Resolve null if the sheet is closed any other way.
      const obs = new MutationObserver(function(){ if (!document.body.contains(s.el)){ obs.disconnect(); if (!done) resolve(null); } });
      obs.observe(document.body, { childList: true });

      const pad = document.getElementById('ct-pad'), ctx = pad.getContext('2d');
      let drawn = false, last = null;
      ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#111';
      function clear(){ ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, pad.width, pad.height); drawn = false; }
      clear();
      function at(e){ const r = pad.getBoundingClientRect(); return { x: (e.clientX - r.left) * pad.width / r.width, y: (e.clientY - r.top) * pad.height / r.height }; }
      pad.addEventListener('pointerdown', function(e){ pad.setPointerCapture(e.pointerId); last = at(e); e.preventDefault(); });
      pad.addEventListener('pointermove', function(e){
        if (!last) return;
        const p = at(e);
        ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
        last = p; drawn = true;
      });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(function(t){ pad.addEventListener(t, function(){ last = null; }); });
      document.getElementById('ct-clear').addEventListener('click', clear);
      document.getElementById('ct-name').focus();
    });
  }

  async function sign(c, intro){
    const s = await askSignature('Sign: ' + c.title, intro ||
      'By signing you agree to everything in this agreement. Your typed name, drawn signature and the time are saved with the exact wording.');
    if (!s) return null;
    const { data, error } = await bnbClient.rpc('sign_contract', { p_id: c.id, p_name: s.name, p_signature: s.png });
    if (error){ alert(error.message || 'Could not save your signature.'); return null; }
    return data;
  }

  // The signed paper copy: PDF or photo, into the seller's private folder.
  function uploadScan(c){
    return new Promise(function(resolve){
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'application/pdf,image/jpeg,image/png';
      input.addEventListener('change', async function(){
        const f = input.files && input.files[0];
        if (!f){ resolve(false); return; }
        if (f.size > 15 * 1024 * 1024){ alert('That file is over 15 MB. Scan it at a lower quality, or take a photo instead.'); resolve(false); return; }
        const ext = f.type === 'application/pdf' ? 'pdf' : f.type === 'image/png' ? 'png' : 'jpg';
        const path = c.retailer_id + '/' + c.id + '-' + Date.now() + '.' + ext;
        const up = await bnbClient.storage.from('retailer-contracts').upload(path, f, { contentType: f.type });
        if (up.error){ alert('Upload failed: ' + up.error.message); resolve(false); return; }
        const { error } = await bnbClient.rpc('attach_contract_scan', { p_id: c.id, p_path: path });
        if (error){ alert(error.message); resolve(false); return; }
        resolve(true);
      });
      input.click();
    });
  }
  async function openScan(c){
    // Opened first, so the browser doesn't block it as a pop-up.
    const w = window.open('', '_blank');
    const { data, error } = await bnbClient.storage.from('retailer-contracts').createSignedUrl(c.scan_path, 120);
    if (error || !data){ if (w) w.close(); alert('Could not open the scan: ' + ((error && error.message) || 'not found')); return; }
    if (w) w.location = data.signedUrl; else location.href = data.signedUrl;
  }

  window.BNB_CONTRACT = { renderMarkdown, fill, view, sheet, sign, print, uploadScan, openScan, when, STATUS, esc };
})();
