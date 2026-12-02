/* Admin > Documents (sql/145): private write-ups kept in the database, not in
   the public code repository — security reviews, plans, agreements. Admins
   only. Each document is Markdown: write or paste it, or add a .md file.
   Shown formatted, with Print / Save PDF. */
(function(){
  const esc = s => String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const toast = m => { if (window.BNB_UI) window.BNB_UI.toast(m); };
  let docs = [], open = null, editing = null;

  /* A small Markdown reader: headings, bold, italics, code, links, lists, tables, rules, quotes. Text is escaped first. */
  function inline(s){
    return esc(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  }
  function md(text){
    const lines = String(text || '').replace(/\r/g, '').split('\n');
    let out = '', i = 0;
    while (i < lines.length){
      const l = lines[i];
      if (!l.trim()){ i++; continue; }
      let m;
      if ((m = l.match(/^(#{1,4})\s+(.*)$/))){ const n = m[1].length + 1; out += '<h' + n + '>' + inline(m[2]) + '</h' + n + '>'; i++; continue; }
      if (/^\s*(---|\*\*\*)\s*$/.test(l)){ out += '<hr>'; i++; continue; }
      if (/^\s*\|/.test(l)){
        const rows = [];
        while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(lines[i++]);
        const cells = r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
        const body = rows.filter(r => !/^\s*\|?\s*:?-{2,}/.test(r));
        out += '<table class="sd-table"><thead><tr>' + cells(body[0]).map(c => '<th>' + inline(c) + '</th>').join('') + '</tr></thead><tbody>' +
          body.slice(1).map(r => '<tr>' + cells(r).map(c => '<td>' + inline(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
        continue;
      }
      if (/^\s*([-*]|\d+\.)\s+/.test(l)){
        const ordered = /^\s*\d+\./.test(l), items = [];
        while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*]|\d+\.)\s+/, ''));
        out += (ordered ? '<ol>' : '<ul>') + items.map(t => '<li>' + inline(t) + '</li>').join('') + (ordered ? '</ol>' : '</ul>');
        continue;
      }
      if (/^>\s?/.test(l)){
        const q = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) q.push(lines[i++].replace(/^>\s?/, ''));
        out += '<blockquote>' + inline(q.join(' ')) + '</blockquote>';
        continue;
      }
      const p = [];
      while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\s*\||\s*([-*]|\d+\.)\s|>|\s*---\s*$)/.test(lines[i])) p.push(lines[i++]);
      out += '<p>' + p.map(inline).join('<br>') + '</p>';
    }
    return out;
  }

  async function load(){
    const { data, error } = await bnbClient.from('staff_documents').select('id,title,body,updated_at').order('updated_at', { ascending: false });
    if (error){ docs = null; return error; }
    docs = data || []; return null;
  }
  const when = iso => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

  async function render(){
    const box = document.getElementById('staff-docs-body');
    if (!box) return;
    if (editing) return drawEditor(box);
    if (open){
      const d = (docs || []).find(x => x.id === open);
      if (d){
        box.innerHTML = '<div class="sd-bar"><button type="button" class="btn2" data-sd-back>← All documents</button>' +
          '<button type="button" class="btn2" data-sd-edit>Edit</button><button type="button" class="btn2 primary" data-sd-print>Print / Save PDF</button>' +
          '<button type="button" class="btn2 danger" data-sd-del>Delete</button></div>' +
          '<article class="sd-doc">' + md(d.body) + '<p class="field-hint">Last changed ' + esc(when(d.updated_at)) + '</p></article>';
        box.querySelector('[data-sd-back]').onclick = () => { open = null; render(); };
        box.querySelector('[data-sd-edit]').onclick = () => { editing = { id: d.id, title: d.title, body: d.body }; render(); };
        box.querySelector('[data-sd-print]').onclick = () => {
          document.body.classList.add('sd-printing');
          const done = () => { document.body.classList.remove('sd-printing'); window.removeEventListener('afterprint', done); };
          window.addEventListener('afterprint', done); window.print(); setTimeout(done, 1500);
        };
        box.querySelector('[data-sd-del]').onclick = async () => {
          if (!confirm('Delete "' + d.title + '"? This can\'t be undone.')) return;
          const { error } = await bnbClient.from('staff_documents').delete().eq('id', d.id);
          if (error) return toast(error.message);
          open = null; await load(); render(); toast('Deleted.');
        };
        return;
      }
      open = null;
    }
    box.innerHTML = '<div class="field-hint">Loading…</div>';
    const err = await load();
    if (err){
      box.innerHTML = '<div class="admin-notice">' + (/staff_documents/.test(err.message || '') ? 'Run <code>sql/145-staff-documents.sql</code> in Supabase to switch Documents on.' : 'Could not load documents: ' + esc(err.message)) + '</div>';
      return;
    }
    box.innerHTML = '<div class="admin-notice">Private write-ups for admins only: security reviews, plans, agreements. They\'re kept in the database, not in the website\'s public code.</div>' +
      '<div class="sd-bar"><button type="button" class="btn2 primary" data-sd-new>New document</button>' +
      '<label class="btn2 sd-file">Add a .md file<input type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" hidden></label></div>' +
      (docs.length ? '<div class="sd-list">' + docs.map(d => '<button type="button" class="weight-card sd-item" data-sd-open="' + esc(d.id) + '"><b>' + esc(d.title) + '</b><span class="field-hint">' + esc(when(d.updated_at)) + '</span></button>').join('') + '</div>'
        : '<div class="empty-msg">No documents yet.</div>');
    box.querySelectorAll('[data-sd-open]').forEach(b => b.onclick = () => { open = b.dataset.sdOpen; render(); });
    box.querySelector('[data-sd-new]').onclick = () => { editing = { title: '', body: '' }; render(); };
    box.querySelector('.sd-file input').onchange = async e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      if (f.size > 400000) return toast('That file is too big for a document.');
      const body = await f.text();
      const h = body.match(/^#\s+(.+)$/m);
      editing = { title: (h ? h[1] : f.name.replace(/\.(md|markdown|txt)$/i, '')).slice(0, 200), body };
      render();
    };
  }

  function drawEditor(box){
    box.innerHTML = '<div class="sd-edit"><label class="t-field">Title<input type="text" maxlength="200" data-sd-title value="' + esc(editing.title) + '"></label>' +
      '<label class="t-field">Text (Markdown: # Heading, **bold**, - list, | table |)<textarea rows="18" data-sd-body>' + esc(editing.body) + '</textarea></label>' +
      '<div class="sd-bar"><button type="button" class="btn2 primary" data-sd-save>Save</button><button type="button" class="btn2" data-sd-cancel>Cancel</button></div></div>';
    box.querySelector('[data-sd-cancel]').onclick = () => { editing = null; render(); };
    box.querySelector('[data-sd-save]').onclick = async () => {
      const title = box.querySelector('[data-sd-title]').value.trim(), body = box.querySelector('[data-sd-body]').value;
      if (!title) return toast('Give it a title.');
      const q = editing.id ? bnbClient.from('staff_documents').update({ title, body }).eq('id', editing.id).select('id')
                           : bnbClient.from('staff_documents').insert([{ title, body }]).select('id');
      const { data, error } = await q;
      if (error) return toast(error.message);
      open = data && data[0] ? data[0].id : editing.id || null; editing = null;
      await load(); render(); toast('Saved.');
    };
  }

  window.bnbStaffDocsOnTabShown = () => { editing = null; render(); };
  // The tab is only offered to admins (the database refuses everyone else anyway).
  function syncPlate(){
    const me = window.BNB_USERS && window.BNB_USERS.getSelf && window.BNB_USERS.getSelf();
    const admin = !!(me && me.roles && me.roles.includes('admin'));
    document.querySelectorAll('[data-docs-plate]').forEach(p => { p.hidden = !admin; });
    return !!me;
  }
  document.addEventListener('bnb-auth-changed', () => setTimeout(syncPlate, 500));
  let tries = 0;
  const t = setInterval(() => { if (syncPlate() || ++tries > 40) clearInterval(t); }, 750);
})();
