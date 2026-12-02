/* Admin > Chat reports (sql/142): messages members reported. An admin
   removes the message for everyone, or leaves it; the people who reported
   it are told either way. */
(function(){
  function esc(s){ return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function toast(msg){
    const t = document.getElementById('t-toast');
    if (!t) return;
    t.textContent = msg; t.classList.add('show');
    clearTimeout(t._cr); t._cr = setTimeout(() => t.classList.remove('show'), 2600);
  }
  const KIND = { coach: 'Coaching chat', dm: 'Direct message', group: 'Group chat' };

  async function render(){
    const box = document.getElementById('chat-reports-body');
    if (!box) return;
    box.innerHTML = '<div class="field-hint">Loading…</div>';
    const { data, error } = await bnbClient.rpc('open_message_reports');
    if (error){ box.innerHTML = '<div class="admin-notice">Could not load reports: ' + esc(error.message) + '</div>'; return; }
    const rows = data || [];
    let html = '<div class="admin-notice">Messages members reported in chat. <b>Remove</b> takes it away for everyone (it shows as "Removed by the gym"); <b>Leave it</b> keeps it. ' +
      'Either way the people who reported it are told; the sender is never told who reported it. For repeated problems, talk to the person, or archive their account in Admin &gt; Users.</div>';
    if (!rows.length) html += '<div class="empty-msg">Nothing to review. 👍</div>';
    html += rows.map(r =>
      '<div class="weight-card cr-card"><div class="cr-head"><b>' + esc(r.sender) + '</b> <span class="field-hint">' + esc(KIND[r.kind] || r.kind) + ' · ' +
        esc(new Date(r.created_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) + '</span></div>' +
      '<blockquote class="cr-body">' + esc(r.body || '(no text)') + '</blockquote>' +
      '<div class="field-hint">Reported by ' + esc(r.reporter) + (Number(r.reports) > 1 ? ' and ' + (Number(r.reports) - 1) + ' other' + (Number(r.reports) > 2 ? 's' : '') : '') +
        (r.reason ? ': ' + esc(r.reason) : '') + '</div>' +
      '<div class="cr-actions"><button class="btn2 primary" data-cr="' + esc(r.id) + '" data-remove="1">Remove message</button>' +
      '<button class="btn2" data-cr="' + esc(r.id) + '" data-remove="0">Leave it</button></div></div>').join('');
    box.innerHTML = html;
    box.querySelectorAll('[data-cr]').forEach(b => b.onclick = async () => {
      const remove = b.dataset.remove === '1';
      if (remove && !confirm('Remove this message for everyone in that chat?')) return;
      b.disabled = true;
      const { error } = await bnbClient.rpc('resolve_message_report', { p_report: b.dataset.cr, p_remove: remove });
      if (error){ b.disabled = false; toast(error.message || 'Could not do that.'); return; }
      toast(remove ? 'Removed. The reporter has been told.' : 'Left as it is. The reporter has been told.');
      render();
    });
  }
  window.bnbChatReportsOnTabShown = render;
})();
