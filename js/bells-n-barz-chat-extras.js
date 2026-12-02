/* =========================================================================
   CHAT EXTRAS (sql/142) — shared by coach Messages (messages.js) and the
   Inbox's direct messages and groups (inbox.js):
     reply (quote an earlier message) · unsend within 15 minutes · report
     · day dividers · full-screen photos · mute a chat · block a member
     · search across your chats.
   Kinds: 'coach' (messages), 'dm' (dm_messages), 'group' (chat_group_messages).
   ========================================================================= */
(function(){
  const UNSEND_MINUTES = 15;
  function esc(s){ return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function toast(msg){
    const t = document.getElementById('t-toast');
    if (!t) return;
    t.textContent = msg; t.classList.add('show');
    clearTimeout(t._cx); t._cx = setTimeout(() => t.classList.remove('show'), 2800);
  }
  function snippet(m){
    if (!m) return 'an earlier message';
    if (m.deleted_at) return m.removed_by_gym ? 'a message removed by the gym' : 'an unsent message';
    if (m.body) return m.body.length > 90 ? m.body.slice(0, 90) + '…' : m.body;
    const t = m.attachment ? String(m.attachment.type || '') : '';
    return m.attachment ? (t.startsWith('image/') ? '📷 Photo' : t.startsWith('audio/') ? '🎤 Voice note' : '📎 ' + (m.attachment.name || 'File')) : '';
  }

  /* ---- Links: clickable, with a small card for the first one ----
     No page is fetched for a preview (that would need a server); the card
     shows the site's name, and YouTube links show the video's picture. */
  const URL_RE = /\b(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+\.[a-z]{2,}[^\s<>"']*)/gi;
  function trimUrl(u){ return u.replace(/[),.;:!?\]]+$/, ''); }
  function bodyHtml(text){
    const e = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    const src = String(text || '');
    let out = '', last = 0, first = null, m;
    URL_RE.lastIndex = 0;
    while ((m = URL_RE.exec(src))){
      const raw = trimUrl(m[0]), href = /^https?:/i.test(raw) ? raw : 'https://' + raw;
      let ok = true; try { new URL(href); } catch(_){ ok = false; }
      out += e(src.slice(last, m.index));
      out += ok ? '<a class="msg-link" href="' + e(href) + '" target="_blank" rel="noopener noreferrer nofollow">' + e(raw) + '</a>' : e(raw);
      if (ok && !first) first = href;
      last = m.index + raw.length; URL_RE.lastIndex = last;
    }
    out += e(src.slice(last));
    return '<div class="msg-body">' + out + '</div>' + (first ? linkCardHtml(first) : '');
  }
  function linkCardHtml(href){
    let u; try { u = new URL(href); } catch(_){ return ''; }
    const host = u.hostname.replace(/^www\./, '');
    let yt = null;
    if (/(^|\.)youtube\.com$/.test(u.hostname)) yt = u.searchParams.get('v') || (u.pathname.match(/^\/(shorts|embed)\/([\w-]{6,})/) || [])[2];
    if (u.hostname === 'youtu.be') yt = u.pathname.slice(1).split('/')[0];
    yt = yt && /^[\w-]{6,20}$/.test(yt) ? yt : null;
    const e = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    const path = (u.pathname + u.search).length > 1 ? decodeURIComponent((u.pathname + u.search)).slice(0, 60) : '';
    return '<a class="msg-link-card" href="' + e(href) + '" target="_blank" rel="noopener noreferrer nofollow">'
      + (yt ? '<img class="msg-link-thumb" src="https://i.ytimg.com/vi/' + yt + '/mqdefault.jpg" alt="" loading="lazy" referrerpolicy="no-referrer">' : '')
      + '<span class="msg-link-meta"><b>' + e(yt ? 'YouTube video' : host) + '</b>' + (path && !yt ? '<span>' + e(path) + '</span>' : '<span>' + e(host) + '</span>') + '</span></a>';
  }

  /* ---- Bubbles ---- */
  // "Today" / "Yesterday" / "Mon 1 Dec" between days.
  function dayHtml(prev, m){
    const d = new Date(m.created_at), p = prev ? new Date(prev.created_at) : null;
    if (p && p.toDateString() === d.toDateString()) return '';
    const today = new Date(), y = new Date(); y.setDate(today.getDate() - 1);
    const label = d.toDateString() === today.toDateString() ? 'Today' : d.toDateString() === y.toDateString() ? 'Yesterday'
      : d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
    return '<div class="msg-day" role="separator"><span>' + esc(label) + '</span></div>';
  }
  // The quoted message above a reply.
  function quoteHtml(m, all, nameOf){
    if (!m.reply_to) return '';
    const q = (all || []).find(x => x.id === m.reply_to);
    return '<button type="button" class="msg-quote" data-cx-jump="' + esc(m.reply_to) + '"><b>' + esc(q ? nameOf(q) : '') + '</b> ' + esc(snippet(q)) + '</button>';
  }
  // Body for an unsent / removed message (null: show the normal body).
  function deletedHtml(m){
    if (!m.deleted_at) return null;
    return '<div class="msg-body msg-deleted">' + (m.removed_by_gym ? '🚫 Removed by the gym' : '⊘ Message unsent') + '</div>';
  }
  function canUnsend(m, mine){ return mine && !m.deleted_at && (Date.now() - new Date(m.created_at).getTime()) < UNSEND_MINUTES * 60000; }
  function actionsHtml(m, mine){
    if (m.deleted_at || !m.sender_id && m.sender_is_staff === undefined) return '';
    return '<span class="msg-actions">' +
      '<button type="button" class="msg-act" data-cx-reply="' + esc(m.id) + '" title="Reply">Reply</button>' +
      (canUnsend(m, mine) ? '<button type="button" class="msg-act" data-cx-unsend="' + esc(m.id) + '" title="Unsend for everyone">Unsend</button>' : '') +
      (!mine ? '<button type="button" class="msg-act" data-cx-report="' + esc(m.id) + '" title="Report to the gym">Report</button>' : '') +
      '</span>';
  }

  /* ---- Reply bar above the compose box ---- */
  function replyBarHtml(reply, nameOf){
    if (!reply) return '';
    return '<div class="msg-replybar"><div><b>Replying to ' + esc(nameOf(reply)) + '</b><span>' + esc(snippet(reply)) + '</span></div>' +
      '<button type="button" class="msg-act" data-cx-cancel-reply aria-label="Cancel reply">×</button></div>';
  }

  /* ---- One listener per chat container ----
     ctx: { kind(), messages(), nameOf(m), setReply(m|null), refresh(), sent() } */
  function attach(root, ctx){
    if (!root || root._cx) return;
    root._cx = true;
    root.addEventListener('click', async e => {
      const t = e.target.closest('[data-cx-reply],[data-cx-unsend],[data-cx-report],[data-cx-jump],[data-cx-cancel-reply],.msg-att-img');
      if (!t || !root.contains(t)) return;
      const byId = id => (ctx.messages() || []).find(m => m.id === id);
      if (t.classList.contains('msg-att-img')){ e.preventDefault(); openPhoto(t.getAttribute('href'), t.querySelector('img') ? t.querySelector('img').alt : ''); return; }
      if (t.hasAttribute('data-cx-cancel-reply')){ ctx.setReply(null); return; }
      if (t.hasAttribute('data-cx-reply')){
        ctx.setReply(byId(t.getAttribute('data-cx-reply')));
        const input = root.querySelector('textarea.msg-input'); if (input) input.focus();
        return;
      }
      if (t.hasAttribute('data-cx-jump')){
        const el = root.querySelector('[data-msg-id="' + t.getAttribute('data-cx-jump') + '"]');
        if (el){ el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('msg-flash'); setTimeout(() => el.classList.remove('msg-flash'), 1600); }
        else toast('That message is further back.');
        return;
      }
      if (t.hasAttribute('data-cx-unsend')){
        if (!confirm('Unsend this message for everyone?')) return;
        const { error } = await bnbClient.rpc('unsend_message', { p_kind: ctx.kind(), p_id: t.getAttribute('data-cx-unsend') });
        if (error){ toast(error.message || 'Could not unsend that.'); return; }
        toast('Message unsent.');
        if (ctx.sent) ctx.sent();
        ctx.refresh();
        return;
      }
      if (t.hasAttribute('data-cx-report')){
        report(ctx.kind(), t.getAttribute('data-cx-report'));
      }
    });
  }

  function report(kind, id){
    if (!window.BNB_UI) return;
    const reasons = ['Harassment or bullying', 'Something unsafe or harmful', 'Spam or selling', 'Inappropriate content', 'Something else'];
    const m = window.BNB_UI.modal('Report this message',
      '<p>The gym\'s admins will see the message and your reason. The sender isn\'t told who reported it.</p>' +
      reasons.map((r, i) => '<label class="cx-reason"><input type="radio" name="cx-reason" value="' + esc(r) + '"' + (i === 0 ? ' checked' : '') + '> ' + esc(r) + '</label>').join('') +
      '<div class="field"><label for="cx-note">Anything to add? (optional)</label><textarea id="cx-note" rows="2" maxlength="400"></textarea></div>' +
      '<button type="button" class="btn2 primary" id="cx-send-report">Send report</button>' +
      '<p class="field-hint">You can also block a member from their chat so they can\'t message you.</p>');
    m.body.querySelector('#cx-send-report').onclick = async function(){
      const reason = m.body.querySelector('input[name="cx-reason"]:checked').value + (m.body.querySelector('#cx-note').value.trim() ? ': ' + m.body.querySelector('#cx-note').value.trim() : '');
      this.disabled = true;
      const { error } = await bnbClient.rpc('report_message', { p_kind: kind, p_id: id, p_reason: reason });
      if (error){ this.disabled = false; toast(error.message || 'Could not send that.'); return; }
      m.close();
      toast('Reported. Thank you: the gym will look at it.');
    };
  }

  /* ---- Full-screen photo ---- */
  function openPhoto(url, alt){
    const o = document.createElement('div');
    o.className = 'cx-photo';
    o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Photo');
    o.innerHTML = '<img src="' + esc(url) + '" alt="' + esc(alt) + '"><div class="cx-photo-bar"><a href="' + esc(url) + '" target="_blank" rel="noopener" download>Download</a><button type="button" aria-label="Close">×</button></div>';
    const close = () => { o.remove(); document.removeEventListener('keydown', key); };
    const key = e => { if (e.key === 'Escape') close(); };
    o.addEventListener('click', e => { if (e.target === o || e.target.tagName === 'BUTTON') close(); });
    document.addEventListener('keydown', key);
    document.body.appendChild(o);
  }

  /* ---- Mute ---- */
  async function isMuted(conv){
    const me = window.BNB_USERS && window.BNB_USERS.getSelf && window.BNB_USERS.getSelf();
    if (!me || !conv) return false;
    const { data, error } = await bnbClient.from('chat_mutes').select('until').eq('user_id', me.id).eq('conv', conv).maybeSingle();
    if (error || !data) return false;
    return !data.until || new Date(data.until) > new Date();
  }
  function muteButtonHtml(muted){
    return '<button type="button" class="btn2 small cx-mute" data-cx-mute="' + (muted ? 'off' : 'on') + '">' + (muted ? '🔕 Muted · Unmute' : '🔔 Mute') + '</button>';
  }
  // Wires the mute button inside `root`; calls done() after a change.
  function wireMute(root, conv, done){
    const btn = root && root.querySelector('[data-cx-mute]');
    if (!btn) return;
    btn.onclick = async () => {
      const me = window.BNB_USERS.getSelf();
      if (btn.dataset.cxMute === 'off'){
        await bnbClient.from('chat_mutes').delete().eq('user_id', me.id).eq('conv', conv);
        toast('Alerts back on for this chat.'); done(); return;
      }
      const m = window.BNB_UI.modal('Mute this chat',
        '<p>No alerts for new messages here. You\'ll still see them when you open the chat.</p>' +
        '<div class="cx-mute-opts"><button type="button" class="btn2" data-h="8">For 8 hours</button><button type="button" class="btn2" data-h="168">For a week</button><button type="button" class="btn2" data-h="0">Until I unmute</button></div>');
      m.body.querySelectorAll('[data-h]').forEach(b => b.onclick = async () => {
        const h = Number(b.dataset.h);
        const { error } = await bnbClient.from('chat_mutes').upsert({ user_id: me.id, conv: conv, until: h ? new Date(Date.now() + h * 3600000).toISOString() : null });
        m.close();
        toast(error ? 'Could not mute that.' : 'Muted.');
        done();
      });
    };
  }

  /* ---- Block (direct messages with members) ---- */
  let blockedIds = null;
  async function blocked(refresh){
    if (blockedIds && !refresh) return blockedIds;
    const { data, error } = await bnbClient.rpc('my_blocks');
    blockedIds = new Set(error ? [] : (data || []).map(r => r.user_id));
    return blockedIds;
  }
  async function setBlocked(userId, name, block){
    if (block && !confirm('Block ' + name + '? Neither of you will be able to send the other direct messages. They aren\'t told. You can unblock them any time.')) return false;
    const { error } = await bnbClient.rpc('block_user', { p_user: userId, p_block: block });
    if (error){ toast(error.message || 'Could not do that.'); return false; }
    await blocked(true);
    toast(block ? name + ' is blocked.' : name + ' is unblocked.');
    return true;
  }

  /* ---- Search across your chats ---- */
  // Draws results into `box`; onOpen({kind, conv_id}) opens the chat.
  let searchTimer = null;
  function search(q, box, onOpen){
    clearTimeout(searchTimer);
    if (!box) return;
    if (q.trim().length < 2){ box.innerHTML = ''; return; }
    searchTimer = setTimeout(async () => {
      const { data, error } = await bnbClient.rpc('search_my_messages', { p_q: q.trim() });
      if (error){ box.innerHTML = ''; return; }
      const rows = data || [];
      const kindLabel = { coach: 'Coaching chat', dm: 'Direct message', group: 'Group' };
      box.innerHTML = rows.length ? rows.map((r, i) => '<button type="button" class="cx-hit" data-i="' + i + '"><b>' + esc(r.sender) + '</b> <small>' + esc(kindLabel[r.kind] || '') + ' · ' +
          esc(new Date(r.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })) + '</small><span>' + esc(r.body.length > 120 ? r.body.slice(0, 120) + '…' : r.body) + '</span></button>').join('')
        : '<div class="field-hint">No messages found for "' + esc(q.trim()) + '".</div>';
      box.querySelectorAll('[data-i]').forEach(b => b.onclick = () => onOpen(rows[Number(b.dataset.i)]));
    }, 250);
  }

  window.bnbChatX = { bodyHtml, dayHtml, quoteHtml, deletedHtml, actionsHtml, replyBarHtml, attach, isMuted, muteButtonHtml, wireMute,
    blocked, setBlocked, search, snippet, openPhoto };
})();
