(function(){
  const memberBody = document.getElementById('messages-body');
  const staffBody = document.getElementById('coach-messages-body');

  if (!memberBody && !staffBody) return; // Messages not present on this page

  function esc(s){ return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
  function escAttr(s){ return String(s||'').replace(/"/g,'&quot;'); }

  // "Alice is typing…" line under the thread (window.bnbTyping, shell).
  function typingLineHtml(id){ return `<div class="msg-typing" id="${id}" hidden aria-live="polite"></div>`; }
  function showTyping(id, text){
    const el = document.getElementById(id);
    if (!el) return;
    el.hidden = !text;
    el.innerHTML = text ? esc(text) + '<span class="dots" aria-hidden="true"><span></span><span></span><span></span></span>' : '';
  }
  // Read receipt under my last message: "Sent", or "Seen <when>" once the
  // other side has opened the thread since (sql/56). Hidden when the last
  // message isn't mine, or before sql/56 (no read time to go on).
  function receiptLineHtml(id){ return `<div class="msg-receipt" id="${id}" hidden></div>`; }
  function showReceipt(id, state, seenLabel){
    const el = document.getElementById(id);
    if (!el) return;
    if (!state || !state.myLastAt || state.otherReadAt === undefined){ el.hidden = true; return; }
    const seen = state.otherReadAt && new Date(state.otherReadAt) >= new Date(state.myLastAt);
    el.hidden = false;
    el.classList.toggle('seen', !!seen);
    el.textContent = seen ? seenLabel + ' ' + fmtWhen(state.otherReadAt) : 'Sent';
  }
  // Has the other side written since I last opened this thread?
  function hasUnseen(messages, fromStaff, myReadAt){
    const theirs = messages.filter(m => m.sender_is_staff === fromStaff);
    const last = theirs[theirs.length - 1];
    return !!last && (!myReadAt || new Date(last.created_at) > new Date(myReadAt));
  }
  function markThreadRead(threadId){
    // Errors are expected until sql/56 adds this function.
    bnbClient.rpc('mark_message_thread_read', { p_thread_id: threadId }).then(() => {});
  }
  function wireTypingInput(input, typing, role){
    if (!typing) return;
    input.addEventListener('input', () => { input.value.trim() ? typing.notify(role) : typing.stop(role); });
    input.addEventListener('blur', () => typing.stop(role));
  }
  const memberTyping = window.bnbTyping ? window.bnbTyping() : null;
  const staffTyping = window.bnbTyping ? window.bnbTyping() : null;

  function isStaffSelf(me){
    return !!(me && me.roles && me.roles.some(r => ['admin','trainer','staff'].includes(r)));
  }

  function fmtWhen(iso){
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, {month:'short', day:'numeric'}) + ' ' +
           d.toLocaleTimeString(undefined, {hour:'numeric', minute:'2-digit'});
  }

  // reactions: { messageId: [{user_id, emoji}] }, or null before sql/58
  // (then bubbles get no reaction button).
  function messageListHtml(messages, meIsStaff, reactions, meId){
    if (!messages.length) return '<div class="empty-msg">No messages yet — say hello.</div>';
    const X = window.bnbChatX;
    return messages.map((m, i) => {
      const mine = m.sender_is_staff === meIsStaff;
      const who = m.sender_is_staff ? 'Staff' : 'Member';
      const gone = X ? X.deletedHtml(m) : null;
      // Unsend is only for the person who sent it, not their colleagues.
      return (X ? X.dayHtml(messages[i - 1], m) : '') + `<div class="msg-bubble ${mine ? 'mine' : 'theirs'}" data-msg-id="${escAttr(m.id)}">
        <div class="msg-meta">${esc(who)} &middot; ${esc(fmtWhen(m.created_at))}${X ? X.actionsHtml(m, m.sender_id === meId) : ''}</div>
        ${X ? X.quoteHtml(m, messages, q => q.sender_is_staff ? 'Staff' : 'Member') : ''}
        ${gone !== null ? gone : (m.body ? (window.bnbChatX ? window.bnbChatX.bodyHtml(m.body) : `<div class="msg-body">${esc(m.body)}</div>`) : '')}
        ${!gone && m.attachment && window.bnbAttach ? window.bnbAttach.bubbleHtml(m.attachment) : ''}
        ${!gone && reactions && window.bnbReactions ? window.bnbReactions.bubbleExtrasHtml(reactions[m.id], meId) : ''}
      </div>`;
    }).join('');
  }
  // Replies (sql/142): the message being answered in each view.
  let memberReply = null, staffReply = null, memberMsgs = [], staffMsgs = [];
  function replyBar(id, reply){
    const box = document.getElementById(id);
    if (box && window.bnbChatX) box.innerHTML = window.bnbChatX.replyBarHtml(reply, q => q.sender_is_staff ? 'Staff' : 'the member');
  }
  // Reactions for a set of messages, grouped by message; null if the
  // table isn't there yet (sql/58).
  async function loadReactions(ids){
    if (!ids.length) return {};
    const { data, error } = await bnbClient.from('message_reactions').select('message_id, user_id, emoji').in('message_id', ids);
    if (error) return null;
    const map = {};
    (data || []).forEach(r => { (map[r.message_id] = map[r.message_id] || []).push(r); });
    return map;
  }
  let memberReactions = null, staffReactions = null;
  // Picked-but-not-sent files, kept across re-renders (auto-refresh).
  let memberPending = null;
  const staffPending = {}; // member id -> picked file
  const memberAttach = { get: () => memberPending, set: v => { memberPending = v; } };
  const staffAttach = { get: () => staffPending[selectedMemberId] || null,
                        set: v => { if (v) staffPending[selectedMemberId] = v; else delete staffPending[selectedMemberId]; } };
  // Upload a picked file (if any) and send; returns true when sent.
  async function sendWithAttachment(sendBtn, body, state, memberId, replyId){
    const pending = state.get();
    if (!body && !pending) return false;
    const me = window.BNB_USERS && window.BNB_USERS.getSelf && window.BNB_USERS.getSelf();
    sendBtn.disabled = true;
    const label = sendBtn.textContent;
    const fail = msg => {
      sendBtn.disabled = false; sendBtn.textContent = label;
      const t = document.getElementById('t-toast');
      if (t){ t.textContent = msg; t.classList.add('show'); setTimeout(()=>t.classList.remove('show'), 3000); }
      return false;
    };
    const args = { p_member_id: memberId, p_body: body };
    if (replyId) args.p_reply_to = replyId;
    if (pending){
      sendBtn.textContent = 'Uploading…';
      try { args.p_attachment = await window.bnbAttach.upload(pending, me.id); }
      catch(err){ console.error('Upload failed:', err); return fail((err && err.message) || 'Could not upload that file — check your connection and try again.'); }
    }
    const { error } = await bnbClient.rpc('send_message', args);
    if (error){
      console.error('Supabase send_message failed:', error);
      // The message stays in the box, so Send tries again.
      return fail(!navigator.onLine || /fetch|network/i.test(error.message || '') ? 'Not sent: no connection. Your message is still here; tap Send to try again.'
        : (error.message || 'Could not send — check your connection and try again.'));
    }
    sendBtn.disabled = false; sendBtn.textContent = label;
    state.set(null);
    return true;
  }
  function selfId(){ const me = window.BNB_USERS && window.BNB_USERS.getSelf && window.BNB_USERS.getSelf(); return me ? me.id : null; }

  /* ---------------- MEMBER VIEW ---------------- */
  let memberRenderSeq = 0;
  let memberSignature = '';

  // Deleted for this member only (sql/96); staff keep the thread.
  async function hideMemberMessages(ids){
    const { error } = await bnbClient.rpc('hide_messages', { p_kind: 'coach', p_ids: ids });
    if (error) { console.error('Supabase hide_messages failed:', error); return; }
    renderMemberView();
  }
  if (memberBody && window.bnbSwipeDelete) window.bnbSwipeDelete(memberBody, '.msg-bubble[data-msg-id]', el => hideMemberMessages([el.getAttribute('data-msg-id')]));

  async function renderMemberView(){
    if (!memberBody) return;
    const seq = ++memberRenderSeq;
    const me = window.BNB_USERS && window.BNB_USERS.getSelf && window.BNB_USERS.getSelf();
    if (!me){ memberBody.innerHTML = '<div class="empty-msg">Sign in to message staff.</div>'; return; }

    // Auto-refresh redraws the view, so keep a half-written message.
    const prevInput = document.getElementById('msg-member-input');
    const draft = prevInput ? { text: prevInput.value, focused: document.activeElement === prevInput,
      start: prevInput.selectionStart, end: prevInput.selectionEnd } : null;

    const { data: thread, error: threadErr } = await bnbClient
      .from('message_threads').select('*').eq('member_id', me.id).maybeSingle();
    if (threadErr) { console.error('Supabase load message_threads failed:', threadErr); return; }
    if (seq !== memberRenderSeq) return; // a newer render started meanwhile
    memberSignature = thread ? thread.id + '@' + thread.updated_at : '';

    let messages = [];
    let receipt = null, markedAt = undefined;
    if (thread){
      const { data, error } = await bnbClient
        .from('messages').select('*').eq('thread_id', thread.id).order('created_at', { ascending: true });
      if (error) { console.error('Supabase load messages failed:', error); return; }
      if (seq !== memberRenderSeq) return;
      // Deleted for this member only (sql/96); staff keep the thread.
      const hides = await bnbClient.from('message_hides').select('message_id').eq('user_id', me.id).eq('kind', 'coach');
      if (seq !== memberRenderSeq) return;
      const hidden = new Set(hides.error ? [] : (hides.data || []).map(r => r.message_id));
      messages = (data || []).filter(m => !hidden.has(m.id));
      memberReactions = await loadReactions(messages.map(m => m.id));
      if (seq !== memberRenderSeq) return;
      const last = messages[messages.length - 1];
      receipt = { myLastAt: last && last.sender_is_staff === false ? last.created_at : null, otherReadAt: thread.staff_read_at };
      // Opening it with a staff reply I haven't seen: mark it read.
      if (memberBody.offsetParent && document.visibilityState === 'visible' && hasUnseen(messages, true, thread.member_read_at)){
        markThreadRead(thread.id);
        markedAt = last.created_at;
      }
    }

    memberMsgs = messages;
    // "Usually replies within …" from the member's coach (sql/142), and mute.
    const X = window.bnbChatX;
    const muted = X && thread ? await X.isMuted('coach:' + thread.id) : false;
    let replyTime = '';
    if (me.trainerId){
      const { data: cp } = await bnbClient.from('coach_profiles').select('*').eq('user_id', me.trainerId).maybeSingle();
      if (cp && cp.reply_time) replyTime = 'Your coach usually replies ' + cp.reply_time + '.';
    }
    if (seq !== memberRenderSeq) return;
    memberBody.innerHTML = `
      <div class="day-head"><h2>Messages — Staff</h2></div>
      <div class="day-focus">A direct line to your coaches and admin — any staff member can see and reply here.${replyTime ? ' ' + esc(replyTime) : ''}</div>
      <div class="cx-head">${X && thread ? X.muteButtonHtml(muted) : ''}${messages.length ? '<button type="button" class="btn2" id="msg-member-clear">Clear chat</button>' : ''}</div>
      <div class="msg-thread" id="msg-member-thread">${messageListHtml(messages, false, memberReactions, me.id)}</div>
      ${receiptLineHtml('msg-member-receipt')}
      ${typingLineHtml('msg-member-typing')}
      <div id="msg-member-replybar"></div>
      ${window.bnbAttach ? window.bnbAttach.pendingHtml('msg-member') : ''}
      <div class="msg-compose">
        ${window.bnbAttach ? window.bnbAttach.composeExtrasHtml('msg-member') : ''}
        <textarea class="msg-input" id="msg-member-input" placeholder="Write a message to staff..."></textarea>
        <button class="weight-submit" id="msg-member-send" type="button">Send</button>
      </div>
    `;

    const input = document.getElementById('msg-member-input');
    const sendBtn = document.getElementById('msg-member-send');
    const threadEl = document.getElementById('msg-member-thread');
    threadEl.scrollTop = threadEl.scrollHeight;
    threadEl.querySelectorAll('.msg-bubble[data-msg-id]').forEach(b => {
      const meta = b.querySelector('.msg-meta');
      if (!meta) return;
      const del = document.createElement('button');
      del.type = 'button'; del.className = 'msg-hide-link'; del.textContent = 'Delete'; del.title = 'Delete for me';
      del.addEventListener('click', () => hideMemberMessages([b.getAttribute('data-msg-id')]));
      meta.appendChild(del);
    });
    const clearBtn = document.getElementById('msg-member-clear');
    if (clearBtn) clearBtn.addEventListener('click', () => {
      if (window.confirm('Clear this chat? It only goes from your view; staff keep their copy.')) hideMemberMessages(messages.map(m => m.id));
    });
    // Staff stay anonymous here ("Staff"), same as the message labels.
    if (memberTyping) memberTyping.join(thread ? 'msg:' + thread.id : null, me.id,
      who => showTyping('msg-member-typing', who ? 'Staff is typing' : ''),
      payload => { if (receipt && payload.role === 'staff'){ receipt.otherReadAt = payload.at; showReceipt('msg-member-receipt', receipt, 'Seen by staff'); } },
      async messageId => {
        const fresh = await loadReactions([messageId]);
        if (!fresh || !memberReactions) return;
        memberReactions[messageId] = fresh[messageId] || [];
        window.bnbReactions.redraw(memberBody, messageId, memberReactions[messageId], me.id);
      },
      () => renderMemberView());
    showReceipt('msg-member-receipt', receipt, 'Seen by staff');
    if (X){
      X.attach(memberBody, { kind: () => 'coach', messages: () => memberMsgs, nameOf: q => q.sender_is_staff ? 'Staff' : 'You',
        setReply: m => { memberReply = m || null; replyBar('msg-member-replybar', memberReply); }, refresh: () => renderMemberView(),
        sent: () => { if (memberTyping) memberTyping.sent(); } });
      if (thread) X.wireMute(memberBody, 'coach:' + thread.id, () => renderMemberView());
    }
    replyBar('msg-member-replybar', memberReply);
    if (memberTyping && markedAt !== undefined) memberTyping.read('member', markedAt);
    if (draft && draft.text){
      input.value = draft.text;
      if (draft.focused){ input.focus(); input.setSelectionRange(draft.start, draft.end); }
    }

    if (window.bnbAttach){ window.bnbAttach.wire('msg-member', memberAttach); window.bnbAttach.fill(memberBody); }
    sendBtn.addEventListener('click', async () => {
      if (!await sendWithAttachment(sendBtn, input.value.trim(), memberAttach, null, memberReply && memberReply.id)) return;
      memberReply = null;
      if (memberTyping){ memberTyping.stop('member'); memberTyping.sent(); }
      input.value = '';
      renderMemberView();
    });
    wireTypingInput(input, memberTyping, 'member');
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); sendBtn.click(); }
    });
  }

  /* ---------------- STAFF VIEW ---------------- */
  let selectedMemberId = null;
  let staffRenderSeq = 0;
  let staffSignature = '';

  async function renderStaffView(){
    if (!staffBody) return;
    const seq = ++staffRenderSeq;
    const me = window.BNB_USERS && window.BNB_USERS.getSelf && window.BNB_USERS.getSelf();
    if (!me || !isStaffSelf(me)){ staffBody.innerHTML = ''; return; }

    // Auto-refresh redraws the whole view, so keep a half-written reply
    // (and its caret) for the member it was being written to.
    const prevInput = document.getElementById('msg-staff-input');
    const draft = prevInput ? { memberId: selectedMemberId, text: prevInput.value, focused: document.activeElement === prevInput,
      start: prevInput.selectionStart, end: prevInput.selectionEnd } : null;

    if (window.BNB_MESSAGES_PENDING_MEMBER){
      selectedMemberId = window.BNB_MESSAGES_PENDING_MEMBER;
      window.BNB_MESSAGES_PENDING_MEMBER = null;
    }

    const { data: threads, error: threadsErr } = await bnbClient
      .from('message_threads').select('*').order('updated_at', { ascending: false });
    if (threadsErr) { console.error('Supabase load message_threads failed:', threadsErr); return; }
    if (seq !== staffRenderSeq) return; // a newer render started meanwhile
    staffSignature = threadSignature(threads || []);

    const members = (window.BNB_USERS && window.BNB_USERS.getMembers && window.BNB_USERS.getMembers()) || [];
    const nameFor = (id) => { const u = members.find(x => x.id === id); return u ? u.fullName : 'Unknown member'; };

    if ((threads || []).length && !selectedMemberId){
      selectedMemberId = threads[0].member_id;
    }

    const listHtml = (threads || []).length
      ? threads.map(t => `
        <div class="msg-thread-row ${t.member_id === selectedMemberId ? 'active' : ''}" data-member-id="${escAttr(t.member_id)}">
          <span class="msg-thread-name">${esc(nameFor(t.member_id))}</span>
          ${t.last_sender_is_staff === false ? '<span class="msg-needs-reply">Needs reply</span>' : ''}
        </div>
      `).join('')
      : '<div class="empty-msg">No member messages yet.</div>';

    let detailHtml = '<div class="empty-msg">Select a member to view their thread.</div>';
    let messages = [];
    let receipt = null, markedAt = undefined;
    if (selectedMemberId){
      const selectedThread = (threads || []).find(t => t.member_id === selectedMemberId);
      if (selectedThread){
        const { data, error } = await bnbClient
          .from('messages').select('*').eq('thread_id', selectedThread.id).order('created_at', { ascending: true });
        if (error) { console.error('Supabase load messages failed:', error); return; }
        if (seq !== staffRenderSeq) return;
        messages = data || [];
        staffMsgs = messages;
        staffReactions = await loadReactions(messages.map(m => m.id));
        if (seq !== staffRenderSeq) return;
        const last = messages[messages.length - 1];
        receipt = { myLastAt: last && last.sender_is_staff ? last.created_at : null, otherReadAt: selectedThread.member_read_at };
        if (staffBody.offsetParent && document.visibilityState === 'visible' && hasUnseen(messages, false, selectedThread.staff_read_at)){
          markThreadRead(selectedThread.id);
          markedAt = last.created_at;
        }
      }
      // Compose box shows even with no existing thread yet — lets staff
      // proactively start a conversation (e.g. via the Roster "Message"
      // button) rather than only replying to members who already wrote in.
      const openT = (threads || []).find(t => t.member_id === selectedMemberId);
      const mutedStaff = window.bnbChatX && openT ? await window.bnbChatX.isMuted('coach:' + openT.id) : false;
      if (seq !== staffRenderSeq) return;
      detailHtml = `
        <div class="cx-head">${window.bnbChatX && openT ? window.bnbChatX.muteButtonHtml(mutedStaff) : ''}</div>
        <div class="msg-thread" id="msg-staff-thread">${messageListHtml(messages, true, staffReactions, me.id)}</div>
        ${receiptLineHtml('msg-staff-receipt')}
        ${typingLineHtml('msg-staff-typing')}
        <div id="msg-staff-replybar"></div>
        ${window.bnbAttach ? window.bnbAttach.pendingHtml('msg-staff') : ''}
        <div class="msg-compose">
          ${window.bnbAttach ? window.bnbAttach.composeExtrasHtml('msg-staff') : ''}
          <textarea class="msg-input" id="msg-staff-input" placeholder="Message ${escAttr(nameFor(selectedMemberId))}..."></textarea>
          <button class="weight-submit" id="msg-staff-send" type="button">Send</button>
        </div>
      `;
    }

    staffBody.innerHTML = `
      <div class="msg-staff-layout">
        <div class="msg-thread-list">${listHtml}</div>
        <div class="msg-thread-detail">${detailHtml}</div>
      </div>
    `;

    staffBody.querySelectorAll('.msg-thread-row').forEach(row => {
      row.addEventListener('click', () => {
        selectedMemberId = row.getAttribute('data-member-id');
        staffReply = null;
        renderStaffView();
      });
    });

    const threadEl = document.getElementById('msg-staff-thread');
    if (threadEl) threadEl.scrollTop = threadEl.scrollHeight;
    const openThread = (threads || []).find(t => t.member_id === selectedMemberId);
    if (staffTyping) staffTyping.join(openThread ? 'msg:' + openThread.id : null, me.id,
      who => showTyping('msg-staff-typing', !who ? '' : who.role === 'staff' ? 'Another staff member is typing' : nameFor(selectedMemberId) + ' is typing'),
      payload => { if (receipt && payload.role === 'member'){ receipt.otherReadAt = payload.at; showReceipt('msg-staff-receipt', receipt, 'Seen'); } },
      async messageId => {
        const fresh = await loadReactions([messageId]);
        if (!fresh || !staffReactions) return;
        staffReactions[messageId] = fresh[messageId] || [];
        window.bnbReactions.redraw(staffBody, messageId, staffReactions[messageId], me.id);
      },
      () => renderStaffView());
    showReceipt('msg-staff-receipt', receipt, 'Seen');
    if (window.bnbChatX){
      window.bnbChatX.attach(staffBody, { kind: () => 'coach', messages: () => staffMsgs, nameOf: q => q.sender_is_staff ? 'Staff' : nameFor(selectedMemberId),
        setReply: m => { staffReply = m || null; replyBar('msg-staff-replybar', staffReply); }, refresh: () => renderStaffView(),
        sent: () => { if (staffTyping) staffTyping.sent(); } });
      if (openThread) window.bnbChatX.wireMute(staffBody, 'coach:' + openThread.id, () => renderStaffView());
    }
    replyBar('msg-staff-replybar', staffReply);
    if (staffTyping && markedAt !== undefined) staffTyping.read('staff', markedAt);

    const newInput = document.getElementById('msg-staff-input');
    if (draft && newInput && draft.memberId === selectedMemberId && draft.text){
      newInput.value = draft.text;
      if (draft.focused){ newInput.focus(); newInput.setSelectionRange(draft.start, draft.end); }
    }

    const sendBtn = document.getElementById('msg-staff-send');
    if (sendBtn){
      const input = document.getElementById('msg-staff-input');
      if (window.bnbAttach){ window.bnbAttach.wire('msg-staff', staffAttach); window.bnbAttach.fill(staffBody); }
      sendBtn.addEventListener('click', async () => {
        if (!await sendWithAttachment(sendBtn, input.value.trim(), staffAttach, selectedMemberId, staffReply && staffReply.id)) return;
        staffReply = null;
        if (staffTyping){ staffTyping.stop('staff'); staffTyping.sent(); }
        input.value = '';
        renderStaffView();
      });
      wireTypingInput(input, staffTyping, 'staff');
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); sendBtn.click(); }
      });
    }
  }

  /* ---------------- MEMBER AUTO-REFRESH ----------------
     While Member > Messages is on screen, check every 15 seconds whether
     staff have replied (the thread's updated_at moves) and redraw only
     then. */
  if (memberBody){
    setInterval(async () => {
      // offsetParent is null while Messages (or the Member tab) is hidden.
      if (document.visibilityState !== 'visible' || !memberBody.offsetParent) return;
      const me = window.BNB_USERS && window.BNB_USERS.getSelf && window.BNB_USERS.getSelf();
      if (!me) return;
      const { data, error } = await bnbClient.from('message_threads').select('id, updated_at').eq('member_id', me.id).maybeSingle();
      if (error) return;
      if ((data ? data.id + '@' + data.updated_at : '') !== memberSignature) renderMemberView();
    }, 15 * 1000);
  }

  /* ---------------- STAFF AUTO-REFRESH ----------------
     While Coach > Messages is on screen, check every 15 seconds and redraw
     only if a thread changed (a new message bumps its updated_at, and a
     member writing in for the first time adds a thread). */
  function threadSignature(threads){ return threads.map(t => t.id + '@' + t.updated_at).join('|'); }
  if (staffBody){
    setInterval(async () => {
      // offsetParent is null while the section (or the Coach tab) is hidden.
      if (document.visibilityState !== 'visible' || !staffBody.offsetParent) return;
      const me = window.BNB_USERS && window.BNB_USERS.getSelf && window.BNB_USERS.getSelf();
      if (!me || !isStaffSelf(me)) return;
      const { data, error } = await bnbClient.from('message_threads').select('id, updated_at').order('updated_at', { ascending: false });
      if (error) return;
      if (threadSignature(data || []) !== staffSignature) renderStaffView();
    }, 15 * 1000);
  }

  // Reaction clicks (one listener per view; the containers stay put).
  if (window.bnbReactions){
    const toggle = (id, emoji) => bnbClient.rpc('toggle_message_reaction', { p_message_id: id, p_emoji: emoji });
    if (memberBody) window.bnbReactions.attach(memberBody, {
      meId: selfId, toggle,
      list: id => (memberReactions && memberReactions[id]) || [],
      set: (id, list) => { if (memberReactions) memberReactions[id] = list; },
      changed: id => { if (memberTyping) memberTyping.reacted(id); }
    });
    if (staffBody) window.bnbReactions.attach(staffBody, {
      meId: selfId, toggle,
      list: id => (staffReactions && staffReactions[id]) || [],
      set: (id, list) => { if (staffReactions) staffReactions[id] = list; },
      changed: id => { if (staffTyping) staffTyping.reacted(id); }
    });
  }

  window.bnbMessagesOnTabShown = renderMemberView;
  window.bnbMessagesStaffOnTabShown = renderStaffView;

  if (memberBody) renderMemberView();
  if (staffBody) renderStaffView();
})();
