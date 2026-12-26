
/* =========================================================================
   BELLE'S N' BARZ — PROGRAM DATA / ADMIN CRUD / LOGSHEET / PDF+ODT EXPORT
   ========================================================================= */
(function(){

  const DEFAULT_PROGRAM = {"mon": [{"name": "Block A", "exercises": [{"name": "Incline Barbell Bench Press", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "4", "reps": "8\u201310"}, {"name": "Chest Supported Dumbbell Row", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "4", "reps": "8\u201310"}]}, {"name": "Block B", "exercises": [{"name": "Decline Dumbbell Bench Press", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "10"}, {"name": "T-Bar Row", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "10"}]}, {"name": "Block C", "exercises": [{"name": "Flat Dumbbell Bench Press", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "10"}, {"name": "Barbell Row", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "8\u201310"}]}, {"name": "Block D", "exercises": [{"name": "Cable Flyes", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "12\u201315"}, {"name": "Single-Arm Dumbbell Row", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "10 /side"}]}], "tue": [{"name": "Block A", "exercises": [{"name": "Heel Elevated Goblet Squats (later Zercher Squats)", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "4", "reps": "8\u201310"}, {"name": "Sumo Squats", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "10\u201312"}]}, {"name": "Block B", "exercises": [{"name": "Landmine Static Split Squats (or Walking Lunges)", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "10 /leg"}, {"name": "Leg Extensions", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "15"}]}, {"name": "Block C", "exercises": [{"name": "Pendulum Leg Press", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "12\u201315"}, {"name": "Cossack Squats", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "10 /leg"}]}, {"name": "Block DNew \u2014 v2.8", "exercises": [{"name": "Seated Dumbbell Hip Adduction", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "15"}, {"name": "Standing Cable Hip Flexion", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "12\u201315"}]}, {"name": "Block E", "exercises": [{"name": "Copenhagen Plank", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "20\u201330 sec /side"}, {"name": "Lying Leg Curls", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "2", "reps": "12\u201315"}]}, {"name": "Block F \u2014 Accessory", "exercises": [{"name": "Standing Calf Raises", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "15\u201320"}]}], "wed": [], "thu": [{"name": "Block A", "exercises": [{"name": "Military Press (alt: Arnold Press)", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "4", "reps": "6\u20138"}, {"name": "Curls \u2014 E-Z Bar Standing / Incline Bench (alternate variations)", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "10\u201312"}]}, {"name": "Block B", "exercises": [{"name": "Shrugs", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "12\u201315"}]}, {"name": "Block C", "exercises": [{"name": "Lateral Flyes", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "12\u201315"}, {"name": "Front Raises (alt: High Rows)", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "12\u201315"}]}, {"name": "Block D", "exercises": [{"name": "Weighted Pull-ups (alt: Weighted Chin-ups)", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "4", "reps": "6\u20138"}, {"name": "Lateral Raises", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "15"}]}, {"name": "Block E", "exercises": [{"name": "Wide Cable Lat Pulldowns", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "10\u201312"}, {"name": "Rear Delt Flyes", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "15"}]}, {"name": "Block F", "exercises": [{"name": "Pullovers (alt: Straight-arm Pulldowns)", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "12\u201315"}, {"name": "Face Pulls", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "15"}]}], "fri": [{"name": "Block A", "exercises": [{"name": "Romanian Deadlifts", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "4", "reps": "8\u201310"}, {"name": "Reverse Lunges (alt: Bulgarian Split Squats)", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "10 /leg"}]}, {"name": "Block B", "exercises": [{"name": "Hip Thrusts (alt: Stiff Leg Deadlifts)", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "4", "reps": "10"}, {"name": "Leg Curls \u2014 Lying / Standing / Seated (alternate variations)", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "12\u201315"}]}, {"name": "Block C", "exercises": [{"name": "Step Ups", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "10 /leg"}, {"name": "Hip Abductions", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "15"}]}, {"name": "Block D", "exercises": [{"name": "Nordic Curls", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "4", "reps": "3\u20135"}, {"name": "Seated Calf Raises", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "15\u201320"}]}, {"name": "Block E", "exercises": [{"name": "Back Extensions", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "12\u201315"}]}], "sat": [{"name": "Block A", "exercises": [{"name": "Push-ups", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "15\u201320"}, {"name": "Dips (alt: Bench Dips)", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "10\u201312"}]}, {"name": "Block B", "exercises": [{"name": "Overhead Tricep Extensions", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "12"}, {"name": "Spider Curls (alt: Preacher Curls)", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "10\u201312"}]}, {"name": "Block C", "exercises": [{"name": "Cable Tricep Kickbacks", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "15"}, {"name": "Incline Bench Curls", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "3", "reps": "10\u201312"}]}], "sun": [{"name": "Movement Practice", "exercises": [{"name": "Deep Squat Hold", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "", "reps": "90 sec"}, {"name": "Dead Hang", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "", "reps": "60\u201390 sec"}]}, {"name": "Core Finisher (New \u2014 v1.6.1)", "exercises": [{"name": "Cable Crunches", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "2", "reps": "10\u201312"}, {"name": "Back Extensions", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "2", "reps": "10\u201312"}, {"name": "Cable Side Bends", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "2", "reps": "10\u201312 /side"}]}, {"name": "Breath Work", "exercises": [{"name": "Box Breathing", "rest": "", "tempo": "", "equipment": "", "alternates": "", "sets": "", "reps": "\u2014"}]}]};
  const DAY_META = {"mon": {"title": "Monday \u2014 Rows & Bench Presses", "duration": "~80 min", "hold": "Dead Hang"}, "tue": {"title": "Tuesday \u2014 Quads, Adductors & Hip Flexors", "duration": "~80 min", "hold": "Horse Stance"}, "wed": {"title": "Wednesday \u2014 Rest", "duration": "Rest Day", "hold": "\u2014"}, "thu": {"title": "Thursday \u2014 Vertical Push & Pull", "duration": "~65 min", "hold": "Scapular Hang"}, "fri": {"title": "Friday \u2014 Glutes, Hamstrings & Low Back", "duration": "~60 min", "hold": "Single-Leg Glute Bridge Hold"}, "sat": {"title": "Saturday \u2014 Chest & Arms", "duration": "~50 min", "hold": "Push-up Plank Hold"}, "sun": {"title": "Sunday \u2014 Recovery", "duration": "~35 min", "hold": "Box Breathing"}};
  const DAY_ORDER = ["mon","tue","wed","thu","fri","sat","sun"];
  const PROGRAM_KEY = "bnb-perform-program-v1";

  function clone(o){ return JSON.parse(JSON.stringify(o)); }

  let programRowId = null; // the Supabase row id for this user's program, once known

  // A guest's chosen ready-made program, kept in this browser (GUEST
  // PROGRAM & BACKUP below). { id, name, data } or null for the manual's week.
  const GUEST_PROGRAM_KEY = 'bnb-guest-program-v1';
  function loadGuestProgram(){
    try { const g = JSON.parse(localStorage.getItem(GUEST_PROGRAM_KEY) || 'null'); return validWeek(g?.data) ? g : null; }
    catch(e){ return null; }
  }
  function guestProgramData(){ const g = loadGuestProgram(); return g ? clone(g.data) : clone(DEFAULT_PROGRAM); }
  const programOwner=()=>window.BNB_USERS?.getSelf?.()?.id||null;
  const programCache=id=>'bnb-last-program-v1:'+id;
  let currentProgramOwner=programOwner(),programRequest=0;
  function validWeek(week){
    return DAY_ORDER.every(day=>Array.isArray(week?.[day])&&week[day].every(block=>
      block&&Array.isArray(block.exercises)&&block.exercises.every(ex=>typeof ex?.name==='string')));
  }
  function loadProgram(){
    if(!currentProgramOwner)return guestProgramData();
    try{
      const saved=JSON.parse(localStorage.getItem(programCache(currentProgramOwner)));
      if(validWeek(saved))return saved;
    }catch{}
    return clone(DEFAULT_PROGRAM);
  }
  function cacheProgram(id,data){
    try{localStorage.setItem(programCache(id),JSON.stringify(data))}catch{}
  }
  async function refreshProgramFromSupabase(){
    const id=programOwner(),request=++programRequest;
    if(currentProgramOwner!==id){
      if(currentProgramOwner){
        try{localStorage.removeItem(programCache(currentProgramOwner))}catch{}
      }
      currentProgramOwner=id;programRowId=null;
      programData=loadProgram();
      // Let the live log switch owners before the new programme is rendered.
      queueMicrotask(()=>{if(id===currentProgramOwner)rerenderProgramViews()});
    }
    if(!id||!navigator.onLine)return;
    try{
      const {data,error}=await bnbClient.from('programs').select('*').eq('owner_id',id);
      if(request!==programRequest||programOwner()!==id||error||!Array.isArray(data))return;
      if(data.length&&!validWeek(data[0].data))return;
      programRowId=data[0]?.id||null;
      const next=data[0]?.data||clone(DEFAULT_PROGRAM);
      cacheProgram(id,next);
      if(JSON.stringify(programData)===JSON.stringify(next))return;
      programData=next;rerenderProgramViews();
    }catch(e){console.warn('Programme refresh unavailable',e)}
  }
  window.addEventListener('online',refreshProgramFromSupabase);
  // Everything drawn from programData: the Manual's day pages, Today's
  // Program, and both Live Sessions.
  function rerenderProgramViews(){
    renderAllPerform();
    renderTodayProgram();
    renderMlsDay();
    if (typeof window.bnbCoachRerender === 'function') window.bnbCoachRerender(); // coach Live Session (staff.html)
    window.bnbHomeDay?.();   // home "Today's workout" (js/performance.js)
    if (typeof window.bnbMemberTodayRender === 'function') window.bnbMemberTodayRender();
  }
  document.addEventListener('bnb-auth-changed', refreshProgramFromSupabase);
  function saveProgram(){
    const me = window.BNB_USERS && window.BNB_USERS.getSelf && window.BNB_USERS.getSelf();
    if (!me) return; // guest / nobody logged in — local-only for this session
    (async () => {
      try {
        const row = { owner_id: me.id, name: 'Default Program', data: programData, updated_at: new Date().toISOString() };
        if (programRowId) row.id = programRowId;
        const { data, error } = await bnbClient.from('programs').upsert([row], { onConflict: 'owner_id' }).select();
        if (error) throw error;
        if (programOwner()===me.id && data?.[0]){
          programRowId=data[0].id;
          cacheProgram(me.id,row.data);
        }
      } catch(e){
        console.warn('Supabase save programs failed:', e);
      }
    })();
  }

  let programData = loadProgram();
  refreshProgramFromSupabase(); // async — replaces default start once Supabase responds

  function ytLink(name){
    const clean = name.split('(')[0].trim();
    return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(clean + ' exercise tutorial');
  }

  function prescString(ex){
    if (ex.sets && ex.reps) return ex.sets + ' × ' + ex.reps;
    if (ex.reps) return ex.reps;
    if (ex.sets) return ex.sets + ' sets';
    return '';
  }

  function metaLine(ex){
    const parts = [];
    if (ex.load) parts.push('Load ' + ex.load);
    if (ex.rest) parts.push('Rest ' + ex.rest);
    if (ex.tempo) parts.push('Tempo ' + ex.tempo);
    if (ex.equipment) parts.push('Equip: ' + ex.equipment);
    if (ex.alternates) parts.push('Alt: ' + ex.alternates);
    return parts.join(' &nbsp;•&nbsp; ');
  }

  /* ---------------- RENDER: PERFORM BLOCKS (Mon–Sun tabs) ---------------- */
  function renderPerform(day){
    const container = document.querySelector('.perform-render[data-day="' + day + '"]');
    if (!container) return;
    container.innerHTML = dayStatsLine(programData[day]);
    const blocks = (programData[day] || []);
    blocks.forEach(block => {
      const table = document.createElement('table');
      table.className = 'block';
      const cap = document.createElement('caption');
      cap.textContent = block.name;
      table.appendChild(cap);
      block.exercises.forEach(ex => {
        const tr = document.createElement('tr');
        const tdName = document.createElement('td');
        const a = document.createElement('a');
        a.href = ytLink(ex.name);
        a.target = '_blank'; a.rel = 'noopener';
        a.textContent = ex.name;
        tdName.appendChild(a);
        const demo=document.createElement('a');
        demo.className='manual-demo';
        demo.href=a.href;
        demo.target='_blank';
        demo.rel='noopener';
        demo.textContent='Find video ↗';
        demo.setAttribute('aria-label','Search YouTube for '+ex.name+' technique (new tab)');
        tdName.appendChild(demo);
        const cues = [
          ['Load',ex.load], ['Rest',ex.rest], ['Tempo',ex.tempo],
          ['Equipment',ex.equipment], ['Alternatives',ex.alternates]
        ];
        for(const [label,value] of cues){
          if(!value)continue;
          const cue=document.createElement('span');
          cue.className=label==='Rest'?'manual-rest':'manual-extra';
          cue.textContent=' '+label+' '+value;
          tdName.appendChild(cue);
        }
        const tdPresc = document.createElement('td');
        tdPresc.textContent = prescString(ex);
        tdPresc.dataset.label=ex.sets&&ex.reps?'Sets × reps':ex.sets?'Volume':'Target';
        tr.appendChild(tdName); tr.appendChild(tdPresc);
        table.appendChild(tr);
      });
      container.appendChild(table);
    });
    window.bnbBlocks?.mount(container);
  }
  function renderAllPerform(){ DAY_ORDER.forEach(renderPerform); window.bnbManual?.refreshWorkouts(); }

  // Today's Program preview on Overview (phone-width only, see CSS) — the
  // same block/exercise data and rendering the weekday tabs use via
  // renderPerform, just targeting a dedicated container instead of the
  // per-weekday .perform-render element (renderPerform's own querySelector
  // only ever finds the first match for a given day, so a second copy of
  // that same [data-day] element couldn't coexist with the real one).
  function renderTodayProgram(){
    const titleEl = document.getElementById('overview-today-title');
    const blocksEl = document.getElementById('overview-today-blocks');
    const viewFullEl = document.getElementById('overview-today-viewfull');
    if (!titleEl || !blocksEl) return;

    const idx = new Date().getDay(); // 0=Sun..6=Sat
    const todayKey = DAY_ORDER[idx === 0 ? 6 : idx - 1];
    const meta = DAY_META[todayKey];

    titleEl.textContent = 'Today — ' + meta.title.split('—')[1].trim() + ' (' + meta.duration + ')';
    if (viewFullEl) viewFullEl.onclick = (e) => { e.preventDefault(); if (typeof switchTab === 'function') switchTab(todayKey); };

    const blocks = programData[todayKey] || [];
    blocksEl.innerHTML = dayStatsLine(blocks);
    if (!blocks.length){
      const p = document.createElement('p');
      p.style.cssText = 'color:var(--muted);font-size:14px;';
      p.textContent = 'Rest day — no Perform blocks scheduled.';
      blocksEl.appendChild(p);
      return;
    }
    blocks.forEach(block => {
      const table = document.createElement('table');
      table.className = 'block';
      const cap = document.createElement('caption');
      cap.textContent = block.name;
      table.appendChild(cap);
      block.exercises.forEach(ex => {
        const tr = document.createElement('tr');
        const tdName = document.createElement('td');
        const a = document.createElement('a');
        a.href = ytLink(ex.name);
        a.target = '_blank'; a.rel = 'noopener';
        a.textContent = ex.name;
        tdName.appendChild(a);
        const tdPresc = document.createElement('td');
        tdPresc.textContent = prescString(ex);
        tr.appendChild(tdName); tr.appendChild(tdPresc);
        table.appendChild(tr);
      });
      blocksEl.appendChild(table);
    });
  }

  function esc(s){
    return String(s??'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
  }

  /* ============================== LOGSHEET =============================== */
  /* ------------------------------- PDF EXPORT ------------------------------ */
  // Outside libraries are checked against these hashes (subresource integrity), so a
  // tampered copy on the CDN is refused instead of run.
  const SRI = { "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.3/dist/umd/supabase.js": "sha384-BWcjm9OdFth9TbhCxZPdm+gAOUMAzQy9nmTs12ioXdCcbVnJaPMn+fMUoQCLt60R", "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js": "sha384-lQXOAyZwHXE55JFyrOMB7nY2Wv+m5ZWNtJcHrd1rceRQXAYNLak8ukN5TjBTcIwz", "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js": "sha384-JcnsjUPPylna1s1fvi1u12X5qjY5OL56iySh75FdtrwhO/SWXgMjoVqcKyIIWOLk", "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js": "sha384-+mbV2IY1Zk/X1p/nWllGySJSUN8uMs+gUAN10Or95UBH0fpj6GfKgPmgC5EXieXG" };
  function loadScript(src){
    return new Promise((resolve,reject)=>{
      const s = document.createElement('script');
      if (SRI[src]){ s.integrity = SRI[src]; s.crossOrigin = 'anonymous'; }
      s.src = src; s.onload = resolve; s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  let jsPdfLoaded = false;
  async function ensureJsPdf(){
    if (jsPdfLoaded || (window.jspdf && window.jspdf.jsPDF)) { jsPdfLoaded = true; return; }
    await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
    jsPdfLoaded = true;
  }

  /* jsPDF's built-in fonts (Helvetica/Courier/Times) only support WinAnsi
     encoding — there's no ★ glyph, so doc.text('★ ...') silently substitutes
     the wrong character (renders as '&'). Draw an actual 5-point star as a
     small filled vector instead, so it's guaranteed correct regardless of
     font/encoding. Returns the x-position where text should resume. */
  function drawPdfStar(doc, x, yBaseline, color, size){
    size = size || 5;
    const cx = x + size, cy = yBaseline - size*0.62;
    const outerR = size, innerR = size * 0.42;
    const pts = [];
    for (let i=0;i<10;i++){
      const angle = (Math.PI/5)*i - Math.PI/2;
      const r = i%2===0 ? outerR : innerR;
      pts.push([cx + r*Math.cos(angle), cy + r*Math.sin(angle)]);
    }
    const deltas = [];
    for (let i=1;i<pts.length;i++) deltas.push([pts[i][0]-pts[i-1][0], pts[i][1]-pts[i-1][1]]);
    doc.setFillColor(...color);
    doc.lines(deltas, pts[0][0], pts[0][1], [1,1], 'F', true);
    return x + size*2 + 6;
  }

  /* Renders one exercise's sets as a row of small chips instead of a single
     monospace bracket string. Each chip is a dot (filled = logged, hollow =
     not done) plus a wt × reps label. A set that's checked done but is
     missing weight or reps gets a rust underline so it reads as flagged at a
     glance, rather than looking identical to a fully-logged set. Wraps to a
     new line if it would run past the right margin. Returns the y position
     after the row. */
  function drawPdfSetChips(doc, sets, startX, startY, rightEdge, colors){
    const dotR = 2.6;
    let sx = startX, y = startY;
    sets.forEach(s=>{
      const notDone = !s.done;
      const flagged = s.done && (!s.wt || !s.reps);
      const color = notDone ? colors.muted : (flagged ? colors.rust : colors.green);
      const label = (s.wt || '\u2014') + ' \u00d7 ' + (s.reps || '\u2014');
      doc.setFont('helvetica', flagged ? 'bold' : 'normal'); doc.setFontSize(9);
      const w = doc.getTextWidth(label);
      const chipW = dotR*2 + 4 + w + 14;
      if (sx + chipW - 14 > rightEdge){ sx = startX; y += 15; }
      doc.setFillColor(...color); doc.setDrawColor(...color);
      doc.circle(sx + dotR, y - dotR*0.9, dotR, notDone ? 'S' : 'F');
      sx += dotR*2 + 4;
      doc.setTextColor(...color);
      doc.text(label, sx, y);
      if (flagged){
        doc.setDrawColor(...colors.rust); doc.setLineWidth(0.6);
        doc.line(sx, y+2, sx+w, y+2);
      }
      sx += w + 14;
    });
    return y;
  }

  /* ------------------------------- ODT EXPORT ------------------------------ */
  let jsZipLoaded = false;
  async function ensureJsZip(){
    if (jsZipLoaded || window.JSZip) { jsZipLoaded = true; return; }
    await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');
    jsZipLoaded = true;
  }

  function xmlEsc(s){
    return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  function buildOdtContentXml(snap){
    let body = '';
    body += `<text:h text:style-name="Title">${xmlEsc(snap.title)}</text:h>`;
    body += `<text:p text:style-name="Sub">${xmlEsc(snap.duration)}  ·  Date: ${xmlEsc(snap.date||'____________')}  ·  Bodyweight: ${xmlEsc(snap.bw||'______')}</text:p>`;
    snap.blocks.forEach(block=>{
      body += `<text:h text:style-name="BlockHead">${xmlEsc(block.name.toUpperCase())}</text:h>`;
      block.exercises.forEach(ex=>{
        body += `<text:p text:style-name="ExName">${xmlEsc(ex.name)}  —  ${xmlEsc(ex.presc)}</text:p>`;
        if (ex.meta) body += `<text:p text:style-name="ExMeta">${xmlEsc(ex.meta)}</text:p>`;
        const line = ex.sets.map((s,i)=> 'Set '+(i+1)+' ['+(s.done?'X':' ')+']  Wt: '+(s.wt||'____')+'  Reps: '+(s.reps||'____')).join('   |   ');
        body += `<text:p text:style-name="SetLine">${xmlEsc(line)}</text:p>`;
      });
    });
    body += `<text:h text:style-name="BlockHead">SIGNATURE HOLD</text:h>`;
    body += `<text:p text:style-name="ExName">${xmlEsc(snap.hold)}</text:p>`;
    body += `<text:h text:style-name="BlockHead">SESSION NOTES / RPE</text:h>`;
    body += `<text:p text:style-name="ExMeta">${xmlEsc(snap.notes || '(none logged)')}</text:p>`;

    return `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
  xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"
  xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"
  xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"
  office:version="1.2">
  <office:automatic-styles>
    <style:style style:name="Title" style:family="paragraph"><style:text-properties fo:font-weight="bold" fo:font-size="20pt"/></style:style>
    <style:style style:name="Sub" style:family="paragraph"><style:text-properties fo:font-size="10pt" fo:color="#6b6355"/></style:style>
    <style:style style:name="BlockHead" style:family="paragraph"><style:text-properties fo:font-weight="bold" fo:font-size="12pt" fo:color="#8a7350"/></style:style>
    <style:style style:name="ExName" style:family="paragraph"><style:text-properties fo:font-weight="bold" fo:font-size="11pt"/></style:style>
    <style:style style:name="ExMeta" style:family="paragraph"><style:text-properties fo:font-style="italic" fo:font-size="9pt" fo:color="#6b6355"/></style:style>
    <style:style style:name="SetLine" style:family="paragraph"><style:text-properties fo:font-family="Courier New" fo:font-size="9pt"/></style:style>
  </office:automatic-styles>
  <office:body><office:text>${body}</office:text></office:body>
</office:document-content>`;
  }

  /* ---- Freeform: start from the program, swap via alternatives ----
     Freeform opens with the day's program exercises already listed (the
     "general idea"), each with blank sets matching its prescription. Next to
     every name is a small ⇄ dropdown: the program exercise first, then its
     known alternatives — the program's own Alternates field, any "(alt: …)"
     in the name, and the movement family below. Families are checked in
     order, so the more specific ones (decline press, leg curl, split squat)
     sit above the general ones (bench press, curl, squat). */
  const EXERCISE_FAMILIES = [
    [/decline[\w\s-]*\b(bench|press)\b/, ['Decline Barbell Bench Press', 'Decline Dumbbell Press', 'Decline Smith Machine Press', 'Decline Machine Press', 'Chest Dips', 'High-to-Low Cable Fly']],
    [/incline[\w\s-]*\bpress\b/, ['Incline Barbell Bench Press', 'Incline Dumbbell Press', 'Incline Smith Machine Press', 'Incline Machine Press', 'Low-to-High Cable Fly', 'Landmine Press']],
    [/close.?grip/, ['Close-Grip Bench Press', 'Close-Grip Smith Machine Press', 'JM Press', 'Diamond Push-up', 'Parallel Bar Dips']],
    [/bench press|chest press|floor press/, ['Barbell Bench Press', 'Dumbbell Bench Press', 'Smith Machine Bench Press', 'Machine Chest Press', 'Floor Press', 'Push-up']],
    [/rear delt|reverse fl|face pull|pull.?apart/, ['Rear Delt Dumbbell Fly', 'Reverse Pec Deck', 'Cable Rear Delt Fly', 'Face Pull', 'Band Pull-Apart']],
    [/lateral (raise|fl)/, ['Dumbbell Lateral Raise', 'Cable Lateral Raise', 'Machine Lateral Raise', 'Lean-Away Lateral Raise']],
    [/\bfl(y|ies|yes)\b|cross ?over|pec deck/, ['Cable Fly', 'Dumbbell Fly', 'Pec Deck', 'Cable Crossover', 'Svend Press']],
    [/push.?ups?\b/, ['Push-up', 'Knee Push-up', 'Incline Push-up', 'Decline Push-up', 'Weighted Push-up']],
    [/\bdips?\b/, ['Parallel Bar Dips', 'Assisted Dip Machine', 'Bench Dips', 'Weighted Dips']],
    [/upright row/, ['Barbell Upright Row', 'Cable Upright Row', 'Dumbbell Upright Row', 'Dumbbell Lateral Raise']],
    [/(single|one).?arm[\w\s-]*row/, ['Single-Arm Dumbbell Row', 'Single-Arm Cable Row', 'Kroc Row', 'Meadows Row']],
    [/\brows?\b/, ['Barbell Row', 'Dumbbell Row', 'Chest-Supported Dumbbell Row', 'Seated Cable Row', 'T-Bar Row', 'Machine Row', 'Pendlay Row', 'Inverted Row']],
    [/pullover|straight.?arm/, ['Dumbbell Pullover', 'Straight-Arm Cable Pulldown', 'Machine Pullover', 'Rope Pullover']],
    [/pull.?ups?\b|chin.?ups?\b|chinups|pulldown/, ['Pull-up', 'Chin-up', 'Weighted Pull-up', 'Assisted Pull-up', 'Wide-Grip Lat Pulldown', 'Close-Grip Lat Pulldown', 'Single-Arm Lat Pulldown']],
    [/military press|overhead press|shoulder press|arnold|behind the neck|scott press|vertical push/, ['Standing Military Press', 'Seated Dumbbell Shoulder Press', 'Arnold Press', 'Machine Shoulder Press', 'Landmine Press', 'Push Press']],
    [/front raise/, ['Dumbbell Front Raise', 'Cable Front Raise', 'Plate Front Raise', 'Barbell Front Raise']],
    [/shrug/, ['Barbell Shrug', 'Dumbbell Shrug', 'Trap Bar Shrug', 'Cable Shrug', 'Smith Machine Shrug']],
    [/leg curl|hamstring curl|nordic/, ['Lying Leg Curl', 'Seated Leg Curl', 'Standing Leg Curl', 'Nordic Curl', 'Stability Ball Leg Curl', 'Sliding Leg Curl']],
    [/wrist curl|wrist roller/, ['Barbell Wrist Curl', 'Dumbbell Wrist Curl', 'Reverse Wrist Curl', 'Wrist Roller']],
    [/hammer|reverse curl/, ['Hammer Curl', 'Rope Hammer Curl', 'Cross-Body Hammer Curl', 'Reverse EZ-Bar Curl']],
    [/preacher|spider|concentration/, ['Preacher Curl', 'Machine Preacher Curl', 'Spider Curl', 'Concentration Curl']],
    [/\bcurls?\b/, ['Barbell Curl', 'EZ-Bar Curl', 'Dumbbell Curl', 'Incline Dumbbell Curl', 'Cable Curl', 'Preacher Curl', 'Hammer Curl']],
    [/skull|french press|extension.*tricep|tricep.*extension|overhead[\w\s-]*extension/, ['Overhead Dumbbell Extension', 'Overhead Cable Extension', 'EZ-Bar Skull Crusher', 'Dumbbell Skull Crusher', 'French Press']],
    [/pushdown|kickback/, ['Rope Pushdown', 'Straight-Bar Pushdown', 'Reverse-Grip Pushdown', 'Cable Kickback', 'Dumbbell Kickback']],
    [/split squat|lunge|step.?ups?\b|stepup/, ['Bulgarian Split Squat', 'Static Split Squat', 'Walking Lunge', 'Reverse Lunge', 'Step-up', 'Landmine Split Squat']],
    [/leg press/, ['Leg Press', 'Pendulum Squat', 'Hack Squat', 'Belt Squat', 'Smith Machine Squat']],
    [/squat/, ['Back Squat', 'Front Squat', 'Goblet Squat', 'Hack Squat', 'Smith Machine Squat', 'Zercher Squat', 'Leg Press']],
    [/leg extension/, ['Leg Extension', 'Single-Leg Extension', 'Sissy Squat', 'Reverse Nordic', 'Spanish Squat']],
    [/romanian|stiff.?leg|straight.?leg deadlift|good morning|\brdl\b/, ['Romanian Deadlift', 'Dumbbell Romanian Deadlift', 'Stiff-Leg Deadlift', 'Single-Leg Romanian Deadlift', 'Good Morning', 'Cable Pull-Through']],
    [/deadlift/, ['Conventional Deadlift', 'Sumo Deadlift', 'Trap Bar Deadlift', 'Rack Pull', 'Deficit Deadlift']],
    [/hip thrust|glute bridge|hip raise/, ['Barbell Hip Thrust', 'Smith Machine Hip Thrust', 'Machine Hip Thrust', 'Single-Leg Hip Thrust', 'Glute Bridge', 'Cable Pull-Through']],
    [/abduct/, ['Machine Hip Abduction', 'Cable Hip Abduction', 'Banded Lateral Walk', 'Side-Lying Leg Raise']],
    [/adduct|copenhagen/, ['Machine Hip Adduction', 'Seated Dumbbell Hip Adduction', 'Cable Hip Adduction', 'Copenhagen Plank']],
    [/calf|calves/, ['Standing Calf Raise', 'Seated Calf Raise', 'Leg Press Calf Raise', 'Smith Machine Calf Raise', 'Single-Leg Calf Raise', 'Donkey Calf Raise']],
    [/back extension|hyperextension/, ['45° Back Extension', 'Reverse Hyperextension', 'Good Morning', 'Bird Dog']],
    [/crunch/, ['Cable Crunch', 'Machine Crunch', 'Decline Crunch', 'Ab Wheel Rollout']],
    [/leg raise|knee.?ups?\b|knee raise/, ['Hanging Leg Raise', 'Hanging Knee Raise', "Captain's Chair Knee Raise", 'Lying Leg Raise', 'Reverse Crunch']],
    [/side bend/, ['Cable Side Bend', 'Dumbbell Side Bend', 'Suitcase Carry', 'Pallof Press']],
    [/plank/, ['Front Plank', 'Side Plank', 'RKC Plank', 'Ab Wheel Rollout', 'Dead Bug']],
    [/hip flex/, ['Standing Cable Hip Flexion', 'Hanging Knee Raise', 'Banded Psoas March', 'Lying Leg Raise']]
  ];
  const ALT_IN_NAME = /\s*\((?:alt|or)[:.]?\s+([^)]+)\)/i;

  // "Military Press (alt: Arnold Press)" → name "Military Press", alts ["Arnold Press"].
  function splitAltFromName(name){
    const m = String(name || '').match(ALT_IN_NAME);
    if (!m) return { name: String(name || '').trim(), alts: [] };
    return { name: String(name).replace(ALT_IN_NAME, '').trim(), alts: m[1].split(/\s*[\/,]\s*/).filter(Boolean) };
  }

  // The program's free-text Alternates field, when it's a list of named
  // exercises (not "Coach picks any …" guidance).
  function namedAlternates(text){
    const t = String(text || '').trim();
    if (!t || /\b(any|coach|choose|picks?)\b/i.test(t)) return [];
    return t.split(/\s*,\s*/).filter(s => s && s.length <= 60);
  }
  // Launch the existing full-screen timer with an explicit workout prescription.
  function prescriptionTimer(parent, group, reps, sets, rest){
    const tabata = /\btabata\b/i.test(group || '');
    const timed = String(reps || '').trim().match(/^(\d+)(?:[–-](\d+))?\s*(sec(?:onds?)?s?|min(?:utes?)?s?)$/i);
    if (!tabata && !timed) return;
    const seconds = timed ? Number(timed[1]) * (/^min/i.test(timed[3]) ? 60 : 1) : 20;
    if (seconds < 1 || seconds > 3600) return;
    const link = document.createElement('a');
    link.className = 'wm-link-btn'; link.target = '_blank'; link.rel = 'noopener';
    link.textContent = tabata ? 'Open Tabata timer' : 'Open timed effort';
    link.href = 'timer.html?' + new URLSearchParams({work:tabata?20:seconds, rest:tabata?10:0, cycles:tabata?8:1});
    parent.appendChild(link);
  }

  function exerciseAlternatives(base, programAlts){
    const { name, alts } = splitAltFromName(base);
    const plain = name.toLowerCase().replace(/\([^)]*\)/g, ' ');
    const family = (/\b(hold|hang|breath|breathing|stretch|mobility)\b/.test(plain) ? null
      : EXERCISE_FAMILIES.find(([re]) => re.test(plain)));
    const out = [], seen = new Set();
    const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/e?s$/, '');
    [name, ...alts, ...namedAlternates(programAlts), ...(family ? family[1] : [])].forEach(n => {
      const k = norm(n);
      if (n && k && !seen.has(k)){ seen.add(k); out.push(n); }
    });
    return out;
  }

  // A day's program as a freeform list: one entry per exercise, sets left
  // blank to match the prescription. base/baseAlts keep the dropdown's list
  // fixed to the program exercise even after it's been swapped. swapOf(b, e)
  // returns any swap already picked in Program mode for that log, so a
  // switch to Freeform keeps it; seed is the name it started with.
  function freeformFromProgram(day, swapOf, source=programData){
    const list = [];
    (source[day] || []).forEach((block, bIdx) => (block.exercises || []).forEach((ex, eIdx) => {
      if (!ex || !String(ex.name || '').trim()) return;
      const nSets = Math.min(parseInt(ex.sets, 10) || 3, 10);
      const start = (swapOf && swapOf(bIdx, eIdx)) || splitAltFromName(ex.name).name;
      const tok = blockToken(block.name);
      const sep = /^\d/.test(tok) ? '.' : '';
      list.push({
        name: start, seed: start,
        base: ex.name, baseAlts: ex.alternates || '', presc: prescString(ex),
        ...(ex.builder ? {builder:true,rest:ex.rest,target:ex.target||''}:{}),
        group: block.name || '', label: tok ? tok + sep + (eIdx + 1) : '',
        sets: Array.from({ length: nSets }, () => ({ wt:'', reps:'', done:false }))
      });
    }));
    return list;
  }

  /* The ⇄ dropdown: a compact icon with a native <select> laid over it, so
     phones get their own picker. Returns null when there's nothing to pick. */
  function buildAltPicker(ex, onPick){
    const opts = exerciseAlternatives(ex.base || ex.name, ex.baseAlts);
    if (opts.length < 2) return null;
    const wrap = document.createElement('label');
    wrap.className = 'ff-alt';
    wrap.title = 'Swap for an alternative';
    const sel = document.createElement('select');
    sel.setAttribute('aria-label', 'Alternatives for ' + (ex.name || 'this exercise'));
    const cur = (ex.name || '').trim();
    if (cur && !opts.some(o => o.toLowerCase() === cur.toLowerCase())){
      sel.add(new Option(cur + ' (current)', cur, true, true));
    }
    opts.forEach((o, i) => {
      const opt = new Option(i === 0 && ex.base ? o + (ex.from === 'workout' ? ' — original' : ' — program') : o, o);
      if (o.toLowerCase() === cur.toLowerCase()) opt.selected = true;
      sel.add(opt);
    });
    sel.onchange = () => onPick(sel.value);
    const icon = document.createElement('span');
    icon.className = 'ff-alt-icon';
    icon.textContent = '⇄';
    wrap.appendChild(icon);
    wrap.appendChild(sel);
    return wrap;
  }

  /* Name row for one freeform exercise: name input, ⇄ alternatives, and
     the prescription underneath when it came from the program. A typed-in
     exercise with no program base gets its dropdown once the name is set. */
  function buildFreeformNameRow(ex, exHead, save){
    if (ex.label){
      const tag = document.createElement('span');
      tag.className = 'crud-ex-label';
      tag.textContent = ex.label;
      exHead.appendChild(tag);
    }
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'cs-freeform-name';
    nameInput.placeholder = 'Exercise name…';
    nameInput.value = ex.name || '';
    nameInput.oninput = ()=>{ ex.name = nameInput.value; save(); };
    exHead.appendChild(nameInput);
    let picker = null;
    const placePicker = ()=>{
      const next = buildAltPicker(ex, val => { ex.name = val; nameInput.value = val; save(); placePicker(); });
      if (picker) picker.remove();
      picker = next;
      if (picker) nameInput.after(picker);
    };
    placePicker();
    if (!ex.base) nameInput.onchange = placePicker;
    return nameInput;
  }

  /* Program mode: same ⇄ dropdown, but the program itself never changes —
     the pick is stored per day/exercise in that log (swapKey) and shows as
     the exercise's name there, in exports and in history. Picking the
     program exercise again clears it. */
  function programExName(ex, swapped){ return swapped || ex.name; }
  function fillProgramExHead(exHead, ex, swapped, onPick){
    const cur = swapped || splitAltFromName(ex.name).name;
    exHead.innerHTML = `<div class="ls-ex-name">${esc(programExName(ex, swapped))}${swapped ? `<span class="ls-ex-swapped">swapped from ${esc(splitAltFromName(ex.name).name)}</span>` : ''}</div>`;
    const picker = buildAltPicker({ name: cur, base: ex.name, baseAlts: ex.alternates }, val => {
      onPick(val.toLowerCase() === splitAltFromName(ex.name).name.toLowerCase() ? '' : val);
    });
    if (picker) exHead.appendChild(picker);
    const presc = document.createElement('div');
    presc.className = 'ls-ex-presc';
    presc.textContent = prescString(ex);
    exHead.appendChild(presc);
  }

  // Local date as YYYY-MM-DD (toISOString would give the UTC date).
  function localIsoDate(d){
    d = d || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /* Rest timer after a ticked set: the exercise's own Rest from the
     program when it has one, otherwise the default (js/bells-n-barz-lift-tools.js). */
  function startRest(ex, name){
    if (!window.BNB_REST) return;
    window.BNB_REST.start(ex ? window.BNB_LIFT.parseRest(ex.rest) : null, name ? splitAltFromName(name).name || name : '', true);
  }

  function slugify(s){ return String(s||'').trim().replace(/[^\w]+/g,'_').replace(/^_+|_+$/g,'') || 'Unnamed_Trainee'; }

  function buildSessionMarkdown(snap){
    let out = `# ${snap.title}\n\n`;
    out += `**Trainee:** ${snap.trainee}  \n`;
    out += `**Date:** ${snap.date || '____________'}  \n`;
    out += `**Bodyweight:** ${snap.bw || '______'}  \n`;
    out += `**Duration:** ${snap.duration}\n\n`;
    snap.blocks.forEach(block=>{
      out += `## ${block.name}\n\n`;
      block.exercises.forEach(ex=>{
        out += `**${ex.name}**`;
        if (ex.presc) out += ` — _${ex.presc}_`;
        if (ex.meta) out += `  \n${ex.meta}`;
        out += '\n\n';
        out += '| Set | Done | Weight | Reps |\n|---|---|---|---|\n';
        ex.sets.forEach((s,i)=>{
          out += `| S${i+1} | ${s.done?'x':' '} | ${s.wt||'—'} | ${s.reps||'—'} |\n`;
        });
        out += '\n';
      });
    });
    out += `**Signature Hold:** ${snap.hold}\n\n`;
    out += `## Session Notes / RPE\n\n${snap.notes || '_(none logged)_'}\n`;
    return out;
  }

  function buildSessionText(snap){
    let out = "BELLE'S N' BARZ — LIVE SESSION LOG\n";
    out += "===================================\n\n";
    out += `Trainee:     ${snap.trainee}\n`;
    out += `Day:         ${snap.title}\n`;
    out += `Date:        ${snap.date || '____________'}\n`;
    out += `Bodyweight:  ${snap.bw || '______'}\n`;
    out += `Duration:    ${snap.duration}\n\n`;
    snap.blocks.forEach(block=>{
      out += `-- ${block.name.toUpperCase()} --\n`;
      block.exercises.forEach(ex=>{
        out += ex.presc ? `${ex.name}  (${ex.presc})\n` : `${ex.name}\n`;
        if (ex.meta) out += `  ${ex.meta}\n`;
        ex.sets.forEach((s,i)=>{
          out += `  S${i+1} [${s.done?'x':' '}] ${s.wt||'__'} / ${s.reps||'__'}\n`;
        });
        out += '\n';
      });
    });
    out += `Signature Hold: ${snap.hold}\n\n`;
    out += `SESSION NOTES / RPE\n${snap.notes || '(none logged)'}\n`;
    return out;
  }

  function downloadTextFile(filename, content, mime){
    const blob = new Blob([content], {type: mime});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  }

  /* ========================= MEMBER — LIVE SESSION LOG ========================= */
  /* Replaces the old flat Session Log ("Sesh"). Shares the same mode toggle
     (Day's Program / Freeform), dynamic set add/remove, and PDF/md/txt export
     as the Coach Live Session above — same live-logging tool, single member
     instead of 5 trainee slots. No slot switcher, no trainee field.

     "Signed in" is silent and inferred, not asked for: this app has no real
     login, so we reuse the same self-member selection Schedule/Billing/Coach
     already rely on (window.BNB_USERS.getSignedInMember). If a real member
     record is selected, sets saved here can also be committed to a
     date-stamped history + progress graph for that member. If there's no
     member to be signed in as, the live logger still works fully — it just
     behaves like the coach's model: one live slot per day-of-week, overwritten
     each week, export-to-file if you want a copy — nothing is retained as
     long-term history for a guest. */
  const MLS_KEY = "bnb-member-livesession-v1";
  const MLS_PENDING_KEY = "bnb-member-livesession-pending-v1";
  let mlsDay = (function(){
    const idx = new Date().getDay(); // 0=Sun..6=Sat
    return DAY_ORDER[idx===0 ? 6 : idx-1];
  })();

  /* Resilience buffer: every edit is written to localStorage synchronously
     (see saveMlsStore below), so typed-but-unsynced data survives a reload
     or a dropped connection instead of vanishing with whatever was still
     in-flight to Supabase. MLS_PENDING_KEY tracks whether the local copy
     has edits Supabase hasn't confirmed yet, so a refresh from the server
     never clobbers data the member just typed. */
  const liveOwner=()=>mlsSignedInMember()?.id||'guest';
  let liveId=liveOwner(),liveEpoch=0,liveRevision=0,liveBusy=false,liveUnsafe=false,guestUnsafe=false;
  let livePending=false,historyOut=null;
  const localDisk={
    getItem:k=>localStorage.getItem(k),
    setItem:(k,v)=>localStorage.setItem(k,v),
    removeItem:k=>localStorage.removeItem(k)
  };
  const liveKey=()=>MLS_KEY+':'+liveId;
  function loadMlsStore(){
    livePending=false;
    try{
      const saved=JSON.parse(localStorage.getItem(liveKey())||'null');
      if(saved){livePending=!!saved.pending;return saved.data||{}}
      // Never assign an old unlabelled member draft to a different account.
      const legacy=localStorage.getItem(MLS_KEY);
      if(legacy&&liveId==='guest'&&!localStorage.getItem(MLS_PENDING_KEY)&&
         !Object.keys(localStorage).some(k=>k.startsWith('bnb-member-livesession-base-v1:')))return JSON.parse(legacy);
    }catch{liveUnsafe=true}
    return {};
  }
  function persistMlsStoreLocal(){
    try{
      localStorage.setItem(liveKey(),JSON.stringify({data:mlsStore,pending:livePending}));
      liveUnsafe=false;
    }catch{liveUnsafe=true}
  }
  function isMlsPending(){return livePending}
  function setMlsPending(flag){livePending=flag;persistMlsStoreLocal()}
  /* Two devices, one record (Dec 2026): the phone app and this page both
     save the whole live store to mls_live_store. So neither wipes the
     other's sets, each keeps the last copy it agreed with the server (the
     "base") and sends a key-by-key merge: keys changed here since the base
     win, every other key is taken from the server's current copy. The app
     does the same (WorkoutLocal.merge). */
  const MLS_BASE_KEY = "bnb-member-livesession-base-v1:";
  function mlsBase(ownerId){
    try { const raw = localStorage.getItem(MLS_BASE_KEY + ownerId); return raw ? JSON.parse(raw) : null; }
    catch(e){ return null; }
  }
  function setMlsBase(ownerId, store){
    try { localStorage.setItem(MLS_BASE_KEY + ownerId, JSON.stringify(store || {})); } catch(e){}
  }
  function mergeMlsStores(base, mine, server){
    if (!base) return Object.assign({}, server, mine); // retain untouched server keys
    const out = {}, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    new Set([...Object.keys(mine || {}), ...Object.keys(server || {}), ...Object.keys(base)]).forEach(k => {
      const v = same((mine || {})[k], base[k]) ? (server || {})[k] : (mine || {})[k];
      if (v !== undefined) out[k] = v;
    });
    return out;
  }

  let mlsSaveStatus = isMlsPending() ? 'offline' : 'idle'; // idle|saving|saved|offline
  function setMlsSaveStatus(status){
    mlsSaveStatus = status;
    renderMlsSaveStatus();
  }
  function renderMlsSaveStatus(){
    const h=historyOut?.state()||{},guest=liveId==='guest',online=navigator.onLine;
    const n=(h.count||0)+Number(livePending);
    const unsafe=liveUnsafe||h.unsafe||(guest&&guestUnsafe);
    const busy=liveBusy||h.running;
    const text=unsafe?'Storage problem · export before leaving':
      guest?(Object.keys(mlsStore).length?'Guest log · saved locally':'Guest log · browser only'):
      n?(busy?'Syncing':!online?'Waiting for connection':h.failed||mlsSaveStatus==='offline'?'Sync failed':'Waiting to sync')+' · '+n+' pending':
      mlsSaveStatus==='saved'?'Workout log synced':'No pending workout edits';
    for(const el of document.querySelectorAll('[data-workout-state],#mls-save-status')){
      const message=(online?'':'Offline · ')+text;
      if(el.textContent!==message)el.textContent=message;
      el.dataset.warning=String(!!unsafe||!!n);
    }
    for(const b of document.querySelectorAll('[data-workout-retry]')){
      b.hidden=!(n||unsafe);b.disabled=busy||(!online&&!unsafe);
    }
    for(const b of document.querySelectorAll('[data-workout-restore]'))b.hidden=!guest;
  }
  function retryWorkouts(){
    if(liveId!==liveOwner())return;
    if(liveUnsafe)persistMlsStoreLocal();
    if(guestUnsafe&&liveId==='guest')autoCommitMlsDayToHistory();
    if(navigator.onLine){
      if(isMlsPending())pushMlsStoreToSupabase(mlsSignedInMember());
      const q=historyOut;
      if(q)q.flush().then(()=>{if(q===historyOut&&!q.state().running)refreshMlsHistoryFromSupabase()});
    }
    renderMlsSaveStatus();
  }
  async function refreshMlsStoreFromSupabase(){
    const owner = mlsSignedInMember();
    // Nothing to load until someone is signed in — and not for a seed
    // placeholder ('u1') still standing in before the real users load.
    if (!owner || String(owner.id).length !== 36) return;
    const epoch=liveEpoch,revision=liveRevision;
    if(owner.id!==liveId||!navigator.onLine)return;
    if(livePending)return retryWorkouts();
    let reply;
    try{reply=await bnbClient.from('mls_live_store').select('*').eq('owner_id', owner.id)}catch{return}
    if(epoch!==liveEpoch||revision!==liveRevision||liveOwner()!==owner.id)return;
    const {data,error}=reply;
    if (error) { console.error('Supabase load mls_live_store failed:', error); return; }
    if (isMlsPending()){
      // This device has edits Supabase hasn't confirmed yet (e.g. it was
      // offline when they were made) — push those instead of overwriting
      // them with what might be stale server data.
      pushMlsStoreToSupabase(owner);
      return;
    }
    if (data && data.length && data[0].data) {
      mlsStore = data[0].data;
      setMlsBase(owner.id, mlsStore);
      persistMlsStoreLocal();
      if (typeof renderMlsDay === 'function') renderMlsDay();
    }
  }

  let mlsSyncTimer = null;
  let mlsHistoryAutoTimer = null;
  function saveMlsStore(){
    if(liveOwner()!==liveId)return;
    liveRevision++;
    if(liveId==='guest')persistMlsStoreLocal();
    const owner = mlsSignedInMember();
    if (!owner) {
      setMlsSaveStatus('idle'); // guest — local-only, nothing to sync
      clearTimeout(mlsHistoryAutoTimer);
      mlsHistoryAutoTimer = setTimeout(() => {mlsHistoryAutoTimer=null;autoCommitMlsDayToHistory()}, 2500);
      return;
    }
    setMlsPending(true);
    setMlsSaveStatus('saving');
    clearTimeout(mlsSyncTimer);
    mlsSyncTimer = setTimeout(() => pushMlsStoreToSupabase(owner), 600);
    clearTimeout(mlsHistoryAutoTimer);
    mlsHistoryAutoTimer = setTimeout(() => {mlsHistoryAutoTimer=null;autoCommitMlsDayToHistory()}, 2500);
  }
  async function pushMlsStoreToSupabase(owner){
    if(!owner||owner.id!==liveId||liveId!==liveOwner()||!livePending||liveBusy||!navigator.onLine||String(owner.id).length!==36)return;
    const epoch=liveEpoch;
    const current=()=>epoch===liveEpoch&&owner.id===liveOwner();
    liveBusy=true;renderMlsSaveStatus();
    try {
      // Read the server's copy first and merge (see mergeMlsStores).
      const sending = JSON.parse(JSON.stringify(mlsStore));
      const { data: rows, error: readError } = await bnbClient.from('mls_live_store').select('data').eq('owner_id', owner.id);
      if(!current())return;
      if (readError) throw readError;
      const server = (rows && rows[0] && rows[0].data) || {};
      const merged = mergeMlsStores(mlsBase(owner.id), sending, server);
      const { error } = await bnbClient.from('mls_live_store')
        .upsert([{ owner_id: owner.id, data: merged, updated_at: new Date().toISOString() }], { onConflict: 'owner_id' });
      if (error) throw error;
      if(!current())return;
      setMlsBase(owner.id, merged);
      // Anything typed while this was going up stays on top, still waiting.
      const typedMeanwhile = JSON.stringify(mlsStore) !== JSON.stringify(sending);
      mlsStore = typedMeanwhile ? mergeMlsStores(sending, mlsStore, merged) : merged;
      persistMlsStoreLocal();
      if (JSON.stringify(merged) !== JSON.stringify(sending) && typeof renderMlsDay === 'function') renderMlsDay();
      setMlsPending(typedMeanwhile);
      setMlsSaveStatus(typedMeanwhile ? 'saving' : 'saved');
      if (typedMeanwhile) saveMlsStore();
    } catch(e){
      console.warn('Supabase save mls_live_store failed:', e);
      if(current())setMlsSaveStatus('offline');
    }finally{
      if(current()){liveBusy=false;renderMlsSaveStatus()}
    }
  }
  let mlsStore = loadMlsStore();
  try{
    const warning=document.getElementById('workout-legacy');
    if(warning&&localStorage.getItem(MLS_PENDING_KEY)==='1'&&localStorage.getItem(MLS_KEY))warning.hidden=false;
  }catch{}
  // The prep checklist above Perform and the session sheet (js/bells-n-barz-prep.js).
  if (window.BNB_PREP) window.BNB_PREP.init({
    store: () => mlsStore,
    save: () => saveMlsStore(),
    today: () => localIsoDate(),
    // A set ticked today (last week's ticks stay in the store): the session has moved on to Perform.
    performStarted: day => !!(window.BNB_PLUS && window.BNB_PLUS.startedAt(day)),
    // Phones show one stage at a time; Perform (mode row + blocks) only on its own tab.
    showPerform: on => !document.getElementById('wv-bar') && ['mls-mode-row', 'mls-blocks'].forEach(id => { const el = document.getElementById(id); if (el) el.classList.toggle('pp-hide', !on); })
  });
  // Set types, notes, routines, kg/lb and the progress card (js/bells-n-barz-workout-more.js).
  if (window.BNB_MORE) window.BNB_MORE.init({
    store: () => mlsStore,
    save: () => saveMlsStore(),
    rerender: renderMlsDay,
    liftKey: n => liftKey(n),
    // The newest saved session (not a coach's), for "Repeat last workout".
    lastSession: () => {
      const member = mlsOwner();
      if (!member) return null;
      const h = memberHistory(member).filter(x => x.mode !== 'coach' && (x.exercises || []).length).sort((a, b) => b.dateIso.localeCompare(a.dateIso))[0];
      if (!h) return null;
      const d = new Date(h.dateIso + 'T12:00:00');
      return { exercises: h.exercises, label: d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) };
    }
  });
  refreshMlsStoreFromSupabase(); // async — reconciles with the server once it responds
  // That first call usually runs before the Supabase session is restored
  // and fails; try again once sign-in has finished (and on every later
  // sign-in), same as the program (refreshProgramFromSupabase).
  document.addEventListener('bnb-auth-changed',()=>{
    if(liveOwner()!==liveId){
      clearTimeout(mlsSyncTimer);clearTimeout(mlsHistoryAutoTimer);mlsHistoryAutoTimer=null;
      liveId=liveOwner();liveEpoch++;liveRevision=0;liveBusy=false;liveUnsafe=false;
      mlsStore=loadMlsStore();mlsSaveStatus=livePending?'offline':'idle';
      startHistory();
      if(document.getElementById('mls-date'))renderMlsDay();
    }else if(historyOut)refreshMlsHistoryFromSupabase();
    refreshMlsStoreFromSupabase();renderMlsSaveStatus();
  });
  window.addEventListener('online',retryWorkouts);
  window.addEventListener('offline',renderMlsSaveStatus);
  function flushHistoryTimer(){
    if(mlsHistoryAutoTimer&&liveOwner()===liveId){
      clearTimeout(mlsHistoryAutoTimer);mlsHistoryAutoTimer=null;autoCommitMlsDayToHistory();
    }
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flushHistoryTimer()});
  window.addEventListener('pagehide',flushHistoryTimer);
  function mlsKey(...rest){ return rest.join(':'); }

  /* One-time migration: LOGSHEET used to be a separate tab/store with the
     identical day:block:exercise:set:field key shape. Fold any legacy data
     into the merged Live Session store (without overwriting anything already
     there) so nobody's previously-logged sets disappear when LOGSHEET goes
     away, then retire the old key. */
  (function migrateLegacyLogsheet(){
    const OLD_LOG_KEY = "bnb-logsheet-v1";
    try {
      const raw = localStorage.getItem(OLD_LOG_KEY);
      if (!raw) return;
      const legacy = JSON.parse(raw);
      let changed = false;
      Object.keys(legacy).forEach(k=>{
        if (!(k in mlsStore)) { mlsStore[k] = legacy[k]; changed = true; }
      });
      if (changed) saveMlsStore();
      localStorage.removeItem(OLD_LOG_KEY);
    } catch(e){ /* nothing to migrate */ }
  })();

  // The person actually signed in, or null. (It used to fall back to
  // getSignedInMember()'s legacy pick, the first member on the list, which
  // would have filed a guest's workouts under someone else now that Workout
  // is open to everyone.)
  function mlsSignedInMember(){
    const self = window.BNB_USERS && window.BNB_USERS.getSelf && window.BNB_USERS.getSelf();
    return self ? { id: self.id, name: self.fullName || self.name || 'You' } : null;
  }
  /* Free Workout for everyone (2026-12-07): someone not signed in still gets
     a history, records and progress, kept in this browser only (like
     Cham-Chuma keeps everything on the phone). mlsOwner() is the signed-in
     member, or this browser's guest. Guest history lives in localStorage
     under MLS_GUEST_HISTORY_KEY and moves into the account at sign-in
     (offerGuestHistoryMove). The live log's sync to Supabase stays
     signed-in only (mlsSignedInMember). */
  const MLS_GUEST = { id: 'guest', name: 'You', isGuest: true };
  const MLS_GUEST_HISTORY_KEY = 'bnb-guest-workout-history-v1';
  function mlsOwner(){ return mlsSignedInMember() || MLS_GUEST; }
  function loadGuestHistory(){
    try { const a = JSON.parse(localStorage.getItem(MLS_GUEST_HISTORY_KEY) || '[]'); return Array.isArray(a) ? a : []; }
    catch(e){ return []; }
  }
  function saveGuestHistory(arr){
    try { localStorage.setItem(MLS_GUEST_HISTORY_KEY, JSON.stringify(arr));guestUnsafe=false;renderMlsSaveStatus();return true; }
    catch(e){ guestUnsafe=true;renderMlsSaveStatus();if (window.BNB_UI) window.BNB_UI.toast('This browser could not save your workout. Is it in private mode?', 4000); }
  }

  function mlsModeKey(day){ return mlsKey(day, 'mode'); }
  function getMlsMode(day){ return mlsStore[mlsModeKey(day)] === 'freeform' ? 'freeform' : 'program'; }
  function setMlsMode(day, mode){ mlsStore[mlsModeKey(day)] = mode; saveMlsStore(); }

  function mlsFreeformKey(day){ return mlsKey(day, 'freeform'); }
  function blankMlsFreeformExercise(){ return { name:'', sets:[{ wt:'', reps:'', done:false }] }; }
  function getMlsFreeformExercises(day){
    try {
      const arr = JSON.parse(mlsStore[mlsFreeformKey(day)] || 'null');
      if (Array.isArray(arr) && arr.length) return arr;
    } catch(e){ /* fall through to default below */ }
    const seeded = freeformFromProgram(day, (b, e) => mlsStore[mlsKey(day, b, e, 'swap')]);
    return seeded.length ? seeded : [ blankMlsFreeformExercise() ];
  }
  function saveMlsFreeformExercises(day, arr){
    mlsStore[mlsFreeformKey(day)] = JSON.stringify(arr);
    saveMlsStore();
  }

  function mlsHistoryToRow(h){
    return {
      id: (h.id && h.id.length === 36) ? h.id : undefined,
      member_id: h.memberId, date_iso: h.dateIso, display_date: h.displayDate,
      day: h.day, mode: h.mode, bw: h.bw, notes: h.notes, exercises: h.exercises || [],
      prep: h.prep || null, start_time: h.startTime || null
    };
  }
  function rowToMlsHistory(r){
    return {
      id: r.id, memberId: r.member_id, dateIso: r.date_iso, displayDate: r.display_date||'',
      day: r.day, mode: r.mode, bw: r.bw||'', notes: r.notes||'', exercises: r.exercises || [],
      prep: r.prep || null, startTime: r.start_time || ''
    };
  }

  // A queue only holds changed history entries, never a snapshot of the roster.
  function historyQueue(id,storage,send,notify){
    const key='bnb-workout-outbox-v1:'+id;
    let work=new Map(),running=false,failed=false,unsafe=false,closed=false,version=0;
    try{
      const saved=JSON.parse(storage.getItem(key)||'[]');
      for(const op of saved)if(op.owner===id&&op.id&&(!op.entry||op.entry.memberId===id))work.set(op.id,op);
    }catch{unsafe=true}
    function persist(){
      try{
        if(work.size)storage.setItem(key,JSON.stringify([...work.values()]));
        else storage.removeItem(key);
        unsafe=false;
      }catch{unsafe=true}
      notify();
    }
    function stage(before,after){
      const mine=list=>new Map(list.filter(h=>h.memberId===id&&h.id).map(h=>[h.id,h]));
      const a=mine(before),b=mine(after);
      for(const uid of new Set([...a.keys(),...b.keys()])){
        if(JSON.stringify(a.get(uid))===JSON.stringify(b.get(uid)))continue;
        work.set(uid,{owner:id,id:uid,entry:b.get(uid)||null});
      }
      version++;persist();
    }
    async function flush(){
      if(closed||running||!work.size)return;
      running=true;failed=false;notify();
      const rejected=new Set();
      try{
        while(!closed){
          const op=[...work.values()].find(o=>!rejected.has(o));
          if(!op)break;
          try{
            await send(op);
            if(closed)break;
            if(work.get(op.id)===op){work.delete(op.id);version++;persist()}
          }catch{rejected.add(op)}
        }
      }finally{
        running=false;failed=work.size>0;
        if(!closed)notify();
      }
    }
    function overlay(rows){
      const all=new Map(rows.map(h=>[h.id,h]));
      for(const o of work.values())if(o.entry)all.set(o.id,o.entry);else all.delete(o.id);
      return [...all.values()];
    }
    return {stage,flush,overlay,close(){closed=true},state:()=>({count:work.size,failed,running,unsafe,version})};
  }
  async function sendHistory(op){
    if(String(op.owner).length!==36||op.owner!==liveOwner()||liveId!==op.owner)throw Error('Account changed');
    if(!op.entry){
      const {error}=await bnbClient.from('mls_history').delete().eq('id',op.id).eq('member_id',op.owner);
      if(error)throw error;
      return;
    }
    const row=mlsHistoryToRow(op.entry);
    if(!row.id)throw Error('Missing workout identifier');
    if(op.entry.finishedAt)row.finished_at=op.entry.finishedAt;
    for(let i=0;i<4;i++){
      if(op.owner!==liveOwner())throw Error('Account changed');
      const {error}=await bnbClient.from('mls_history').upsert([row]);
      if(!error)return;
      const field=['prep','start_time','finished_at'].find(k=>k in row&&error.message?.includes(k));
      if(!field)throw error;
      delete row[field];
    }
    throw Error('Workout upload failed');
  }
  let mlsHistoryCache=null,historyLoaded=false;
  function startHistory(){
    historyOut?.close();
    historyLoaded=false;
    historyOut=liveId==='guest'?null:historyQueue(liveId,localDisk,sendHistory,renderMlsSaveStatus);
    mlsHistoryCache=historyOut?.overlay([])||null;
    renderMlsSaveStatus();
    if(historyOut){
      refreshMlsHistoryFromSupabase();
      if(navigator.onLine)historyOut.flush();
    }
  }
  function loadMlsHistory(){
    if(!mlsSignedInMember())return loadGuestHistory();
    return liveId===liveOwner()?(mlsHistoryCache||[]).slice():[];
  }
  async function refreshMlsHistoryFromSupabase(){
    const q=historyOut;
    if(!q||liveId!==liveOwner())return;
    const version=q.state().version;
    try{
      const {data,error}=await bnbClient.from('mls_history').select('*');
      if(error||q!==historyOut||liveOwner()!==liveId)return;
      if(version!==q.state().version)return refreshMlsHistoryFromSupabase();
      mlsHistoryCache=q.overlay((data||[]).map(rowToMlsHistory));
      historyLoaded=true;
      document.dispatchEvent(new Event('member-history-ready'));
      renderMlsHistoryTable();renderGuestMoveOffer();renderMlsGraphOptions();renderMlsGraph();
    }catch(e){console.warn('History refresh unavailable',e)}
  }
  function markFinished(memberId,day,dateIso){
    autoCommitMlsDayToHistory();
    if(memberId!==liveOwner())return;
    saveMlsHistoryArr(loadMlsHistory().map(h=>h.memberId===memberId&&h.day===day&&h.dateIso===dateIso&&h.mode!=='coach'&&!h.independent?{...h,finishedAt:new Date().toISOString()}:h));
  }
  function saveMlsHistoryArr(arr){
    if(!mlsSignedInMember())return saveGuestHistory(arr);
    if(!historyOut||liveOwner()!==liveId)return false;
    historyOut.stage(mlsHistoryCache||[],arr);
    mlsHistoryCache=arr;
    if(navigator.onLine)historyOut.flush();
    return !historyOut.state().unsafe;
  }
  startHistory();
  function renderMlsDayTabs(){
    const bar = document.getElementById('mls-day-tabs');
    if (!bar) return;
    const focusDay=bar.contains(document.activeElement);
    bar.innerHTML = '';
    const select = document.createElement('select');
    select.className = 'day-tabs-dropdown';
    select.setAttribute('aria-label', 'Select day for this session');
    DAY_ORDER.forEach(d=>{
      const opt = document.createElement('option');
      opt.value = d;
      opt.textContent = DAY_META[d].title.split('—')[0].trim();
      if (d===mlsDay) opt.selected = true;
      select.appendChild(opt);
    });
    select.onchange = ()=>{ flushHistoryTimer(); mlsDay = select.value; renderMlsDayTabs(); renderMlsDay(); };
    bar.appendChild(select);
    DAY_ORDER.forEach(d=>{
      const b = document.createElement('button');
      b.className = 'subtab-btn' + (d===mlsDay ? ' active' : '');
      b.textContent = DAY_META[d].title.split('—')[0].trim();
      b.type='button';
      b.dataset.short=d.slice(0,3);
      b.setAttribute('aria-label',b.textContent);
      b.setAttribute('aria-pressed',String(d===mlsDay));
      b.onclick = ()=>{ flushHistoryTimer(); mlsDay = d; renderMlsDayTabs(); renderMlsDay(); };
      bar.appendChild(b);
    });
    if(focusDay){
      const control=select.offsetWidth?select:bar.querySelector('.active');
      control?.focus({preventScroll:true});
    }
  }

  /* Which part of a session a block is, from its name: its head takes that
     part's colour (--c-prep, --c-cond, --c-mob); anything else is a main
     lift block in the theme's accent. Same words as BlockKind.kt in the app. */
  function blockKind(name){
    const n = String(name || '').toLowerCase();
    if (/warm|ramp|prep|movement practice|activation/.test(n)) return 'prep';
    if (/mobil|stretch|cool|recover|breath|flexib|yoga/.test(n)) return 'mob';
    if (/cardio|interval|finisher|condition|emom|amrap|metcon|circuit|hiit|tabata|engine/.test(n)) return 'cond';
    return '';
  }

  function renderMlsProgramBlocks(wrap, day){
    const blocks = programData[day] || [];
    wrap.insertAdjacentHTML('beforeend', dayStatsLine(blocks));
    blocks.forEach((block, bIdx)=>{
      const bDiv = document.createElement('div');
      bDiv.className = 'ls-block';
      const head = document.createElement('div');
      head.className = 'ls-block-head';
      head.textContent = block.name;
      const kind = blockKind(block.name);   // colours the head: prep, conditioning or mobility
      if (kind) bDiv.classList.add('k-' + kind);
      if (window.BNB_MORE && window.BNB_MORE.isSuperset(block.name)){
        bDiv.classList.add('wm-superset');
        head.insertAdjacentHTML('beforeend', ' <span class="wm-superset-tag">⛓ one set of each, then rest</span>');
      }
      bDiv.appendChild(head);

      block.exercises.forEach((ex, eIdx)=>{
        const nSets = parseInt(ex.sets, 10) || 3;
        const exDiv = document.createElement('div');
        exDiv.className = 'ls-exercise';
        const exHead = document.createElement('div');
        exHead.className = 'ls-ex-head';
        const swapKey = mlsKey(day,bIdx,eIdx,'swap');
        fillProgramExHead(exHead, ex, mlsStore[swapKey], val => {
          if (val) mlsStore[swapKey] = val; else delete mlsStore[swapKey];
          saveMlsStore(); renderMlsDay();
        });
        exDiv.appendChild(exHead);
        prescriptionTimer(exDiv, block.name, ex.reps, ex.sets, ex.rest);
        const MORE = window.BNB_MORE;
        const ml = metaLine(ex);
        if (ml){
          const metaDiv = document.createElement('div');
          metaDiv.className = 'ls-ex-meta';
          metaDiv.innerHTML = ml;
          exDiv.appendChild(metaDiv);
        }
        // Last time, what to try today, and the how-to (js/bells-n-barz-workout-plus.js).
        const PLUS = window.BNB_PLUS, exName = programExName(ex, mlsStore[swapKey]);
        if (PLUS) PLUS.howToButton(exHead, exName, renderMlsDay, mlsStore[swapKey]?null:ex.equipment);
        const sug = PLUS ? PLUS.extras(exDiv, exName, ex.reps, mlsPriorHistory(), liftKey, sg => {
          for (let s = 0; s < nSets; s++) if(!mlsStore[mlsKey(day,bIdx,eIdx,s,'done')] && mlsStore[mlsKey(day,bIdx,eIdx,s,'type')]!=='w') fillFromSuggestion(sg, mlsKey(day,bIdx,eIdx,s,'wt'), mlsKey(day,bIdx,eIdx,s,'reps'));
          saveMlsStore(); renderMlsDay();
        }, nSets) : null;
        if (MORE){
          MORE.noteRow(exDiv, exName);
          const work = sug ? sug.wt : window.BNB_LIFT.parseWt(mlsStore[mlsKey(day,bIdx,eIdx,0,'wt')]);
          MORE.warmupRow(exDiv, exName, work);
        }
        const superset = MORE && MORE.isSuperset(block.name);
        const setsDiv = document.createElement('div');
        setsDiv.className = 'ls-sets';
        for(let s=0; s<nSets; s++){
          const doneKey = mlsKey(day,bIdx,eIdx,s,'done');
          const wtKey = mlsKey(day,bIdx,eIdx,s,'wt');
          const repsKey = mlsKey(day,bIdx,eIdx,s,'reps');
          const setDiv = document.createElement('div');
          setDiv.className = 'ls-set' + (mlsStore[doneKey] ? ' done' : '');
          setDiv.innerHTML = `
            <input type="checkbox" ${mlsStore[doneKey] ? 'checked' : ''}>
            <span class="ls-set-label">S${s+1}</span>
            <input type="text" inputmode="decimal" placeholder="${sug ? esc(MORE ? MORE.fmtNum(sug.wt) : window.BNB_LIFT.fmtKg(sug.wt)) : (MORE ? MORE.placeholder() : 'wt or BW')}" value="${esc(MORE ? MORE.toInput(mlsStore[wtKey]||'') : (mlsStore[wtKey]||''))}">
            <span class="ls-slash">/</span>
            <input type="text" inputmode="numeric" placeholder="${sug && sug.reps ? sug.reps : 'reps'}" value="${esc(mlsStore[repsKey]||'')}">
          `;
          const cb = setDiv.querySelector('input[type=checkbox]');
          const inputs = setDiv.querySelectorAll('input[type=text]');
          cb.onchange = ()=>{
            // Ticking an empty set means "did what was suggested".
            if (cb.checked && sug && mlsStore[mlsKey(day,bIdx,eIdx,s,'type')]!=='w'){
              fillFromSuggestion(sug, wtKey, repsKey);
              inputs[0].value = MORE ? MORE.toInput(mlsStore[wtKey] || '') : (mlsStore[wtKey] || ''); inputs[1].value = mlsStore[repsKey] || '';
            }
            mlsStore[doneKey]=cb.checked; setDiv.classList.toggle('done', cb.checked); if (!cb.checked) setDiv.classList.remove('pr'); saveMlsStore();
            if (cb.checked){
              if (window.BNB_PLUS) window.BNB_PLUS.markStart(mlsDay);
              autoMlsStartTime(mlsDay);
              const name = programExName(ex, mlsStore[swapKey]);
              const names = block.exercises.map((x, i) => splitAltFromName(programExName(x, mlsStore[mlsKey(day,bIdx,i,'swap')])).name);
              const nextEl = () => { if(window.bnbViews?.manualFocus())return; const all = bDiv.querySelectorAll('.ls-exercise'); const n = all[eIdx + 1]; if (n) { window.bnbViews?.reveal(n); n.scrollIntoView({ behavior:window.BnbFeedback.motion()?'smooth':'instant', block: 'center' }); } };
              if (!(superset && MORE.afterTick(names, eIdx, s, nextEl))) startRest(ex, name);
              if (mlsStore[mlsKey(day,bIdx,eIdx,s,'type')] !== 'w') { if (checkForPr(name, mlsStore[wtKey], mlsStore[repsKey])) setDiv.classList.add('pr'); }
            }
          };
          inputs[0].oninput = ()=>{ mlsStore[wtKey]=MORE ? MORE.fromInput(inputs[0].value) : inputs[0].value; saveMlsStore(); };
          inputs[1].oninput = ()=>{ mlsStore[repsKey]=inputs[1].value; saveMlsStore(); };
          if (MORE) MORE.decorateSet(setDiv, s, k => mlsStore[mlsKey(day,bIdx,eIdx,s,k)], (k, v) => {
            const key = mlsKey(day,bIdx,eIdx,s,k);
            if (v == null) delete mlsStore[key]; else mlsStore[key] = v;
            saveMlsStore();
          });
          setsDiv.appendChild(setDiv);
        }
        exDiv.appendChild(setsDiv);
        bDiv.appendChild(exDiv);
      });
      wrap.appendChild(bDiv);
    });
  }

  function renderMlsFreeformBlocks(wrap, day){
    const list = getMlsFreeformExercises(day);

    const MORE = window.BNB_MORE;
    if (MORE && mlsSignedInMember()) MORE.routinesBar(wrap, list, fresh => { saveMlsFreeformExercises(day, fresh.length ? fresh : [ blankMlsFreeformExercise() ]); renderMlsDay(); });
    const bDiv = document.createElement('div');
    bDiv.className = 'ls-block';
    const head = document.createElement('div');
    head.className = 'ls-block-head';
    head.textContent = 'Freeform';
    bDiv.appendChild(head);

    list.forEach((ex, eIdx)=>{
      if (!ex.sets || !ex.sets.length) ex.sets = [{ wt:'', reps:'', done:false }];
      const groupHead = freeformGroupHead(list, eIdx);
      if (groupHead) bDiv.appendChild(groupHead);
      const exDiv = document.createElement('div');
      exDiv.className = 'ls-exercise cs-freeform-exercise';
      exDiv.dataset.group=ex.group||'Freeform';   // js/workout-views.js phases

      const exHead = document.createElement('div');
      exHead.className = 'ls-ex-head cs-freeform-ex-head';

      buildFreeformNameRow(ex, exHead, ()=> saveMlsFreeformExercises(day, list));
      const PLUS = window.BNB_PLUS;
      if (PLUS) PLUS.howToButton(exHead, ex.name, renderMlsDay);

      const removeExBtn = document.createElement('button');
      removeExBtn.type = 'button';
      removeExBtn.className = 'cs-freeform-remove-ex';
      removeExBtn.title = 'Remove exercise';
      removeExBtn.textContent = '✕';
      removeExBtn.onclick = ()=>{
        if (list.length <= 1){
          list[eIdx] = blankMlsFreeformExercise();
        } else {
          list.splice(eIdx, 1);
        }
        saveMlsFreeformExercises(day, list);
        renderMlsDay();
      };
      if (MORE && eIdx < list.length - 1){
        const linked = MORE.isSuperset(ex.group) && list[eIdx + 1].group === ex.group;
        const linkBtn = document.createElement('button');
        linkBtn.type = 'button';
        linkBtn.className = 'cs-freeform-remove-ex wm-link-btn' + (linked ? ' on' : '');
        linkBtn.title = linked ? 'Unlink from the next exercise' : 'Superset with the next exercise';
        linkBtn.setAttribute('aria-label', linkBtn.title);
        linkBtn.textContent = '⛓';
        linkBtn.onclick = () => { MORE.toggleLink(list, eIdx); saveMlsFreeformExercises(day, list); renderMlsDay(); };
        exHead.appendChild(linkBtn);
      }
      exHead.appendChild(removeExBtn);
      exDiv.appendChild(exHead);
      if (MORE && MORE.isSuperset(ex.group)) exDiv.classList.add('wm-in-superset');
      if (ex.presc){
        const prescDiv = document.createElement('div');
        prescDiv.className = 'ls-ex-presc cs-freeform-presc';
        prescDiv.textContent = (ex.from === 'workout' ? 'Plan: ' : 'Program: ') + ex.presc + (ex.builder?' · Rest '+ex.rest+(ex.target?' · '+ex.target:''):'');
        exDiv.appendChild(prescDiv);
      }
      prescriptionTimer(exDiv, ex.group, String(ex.presc || "").split("×").pop(), ex.sets.length, ex.rest);
      function fillSet(set, sg){
        if (set.done || set.type === 'w') return; // the suggestion is for working sets not yet done
        if (!String(set.wt || '').trim()) set.wt = window.BNB_LIFT.fmtKg(sg.wt);
        if (!String(set.reps || '').trim() && sg.reps) set.reps = String(sg.reps);
      }
      const sug = PLUS ? PLUS.extras(exDiv, ex.name, String(ex.presc || '').split('×')[1] || '', mlsPriorHistory(), liftKey, sg => {
        ex.sets.forEach(st => fillSet(st, sg));
        saveMlsFreeformExercises(day, list); renderMlsDay();
      }, ex.sets.filter(st=>st.type!=='w').length) : null;

      if (MORE){
        MORE.noteRow(exDiv, ex.name);
        const firstWork = ex.sets.find(x => x.type !== 'w');
        const work = sug ? sug.wt : window.BNB_LIFT.parseWt(firstWork && firstWork.wt);
        if (!ex.sets.some(x => x.type === 'w')) MORE.warmupRow(exDiv, ex.name, work, ramp => {
          ex.sets = ramp.map(w => ({ wt: window.BNB_LIFT.fmtKg(w.wt), reps: String(w.reps), done: false, type: 'w' })).concat(ex.sets);
          saveMlsFreeformExercises(day, list); renderMlsDay();
        });
      }
      const setsDiv = document.createElement('div');
      setsDiv.className = 'ls-sets';
      ex.sets.forEach((set, sIdx)=>{
        const setDiv = document.createElement('div');
        setDiv.className = 'ls-set' + (set.done ? ' done' : '');
        setDiv.innerHTML = `
          <input type="checkbox" ${set.done ? 'checked' : ''}>
          <span class="ls-set-label">S${sIdx+1}</span>
          <input type="text" inputmode="decimal" placeholder="${sug && set.type !== 'w' ? esc(MORE ? MORE.fmtNum(sug.wt) : window.BNB_LIFT.fmtKg(sug.wt)) : (MORE ? MORE.placeholder() : 'wt or BW')}" value="${esc(MORE ? MORE.toInput(set.wt||'') : (set.wt||''))}">
          <span class="ls-slash">/</span>
          <input type="text" inputmode="numeric" placeholder="${sug && sug.reps ? sug.reps : 'reps'}" value="${esc(set.reps||'')}">
        `;
        const cb = setDiv.querySelector('input[type=checkbox]');
        const inputs = setDiv.querySelectorAll('input[type=text]');
        cb.onchange = ()=>{
          if (cb.checked && sug){ fillSet(set, sug); inputs[0].value = MORE ? MORE.toInput(set.wt || '') : (set.wt || ''); inputs[1].value = set.reps || ''; }
          set.done = cb.checked; setDiv.classList.toggle('done', cb.checked); if (!cb.checked) setDiv.classList.remove('pr'); saveMlsFreeformExercises(day, list);
          if (cb.checked){
            if (PLUS) PLUS.markStart(mlsDay);
            autoMlsStartTime(mlsDay);
            // Superset: straight on to the next exercise in the group; rest after the last.
            let handled = false;
            if (MORE && MORE.isSuperset(ex.group)){
              let a = eIdx; while (a > 0 && list[a - 1].group === ex.group) a--;
              let z = eIdx; while (z < list.length - 1 && list[z + 1].group === ex.group) z++;
              const round = list.slice(a,z+1).filter(x=>!ex.builder||x.sets.length>sIdx);
              const names = round.map(x=>x.name||'the next exercise');
              const pos=round.indexOf(ex),nextIndex=list.indexOf(round[pos+1]);
              handled = MORE.afterTick(names,pos,sIdx,()=>{
                if(window.bnbViews?.manualFocus())return;
                const all=bDiv.querySelectorAll('.cs-freeform-exercise');
                if(all[nextIndex]){window.bnbViews?.reveal(all[nextIndex]);all[nextIndex].scrollIntoView({behavior:window.BnbFeedback.motion()?'smooth':'instant',block:'center'})}
              });
            }
            if (!handled) startRest(ex.builder?ex:null, ex.name);
            if (set.type !== 'w' && checkForPr(ex.name, set.wt, set.reps)) setDiv.classList.add('pr');
          }
        };
        inputs[0].oninput = ()=>{ set.wt = MORE ? MORE.fromInput(inputs[0].value) : inputs[0].value; saveMlsFreeformExercises(day, list); };
        inputs[1].oninput = ()=>{ set.reps = inputs[1].value; saveMlsFreeformExercises(day, list); };
        if (MORE) MORE.decorateSet(setDiv, sIdx, k => set[k], (k, v) => {
          if (v == null) delete set[k]; else set[k] = v;
          saveMlsFreeformExercises(day, list);
        });

        if (ex.sets.length > 1){
          const rmSetBtn = document.createElement('button');
          rmSetBtn.type = 'button';
          rmSetBtn.className = 'cs-freeform-remove-set';
          rmSetBtn.title = 'Remove this set';
          rmSetBtn.textContent = '−';
          rmSetBtn.onclick = ()=>{
            ex.sets.splice(sIdx, 1);
            saveMlsFreeformExercises(day, list);
            renderMlsDay();
          };
          setDiv.appendChild(rmSetBtn);
        }
        setsDiv.appendChild(setDiv);
      });
      exDiv.appendChild(setsDiv);

      const addSetBtn = document.createElement('button');
      addSetBtn.type = 'button';
      addSetBtn.className = 'btn2 cs-freeform-add-set';
      addSetBtn.textContent = '+ Add Set';
      addSetBtn.onclick = ()=>{
        ex.sets.push({ wt:'', reps:'', done:false });
        saveMlsFreeformExercises(day, list);
        renderMlsDay();
      };
      exDiv.appendChild(addSetBtn);

      bDiv.appendChild(exDiv);
    });

    wrap.appendChild(bDiv);

    const addExBtn = document.createElement('button');
    addExBtn.type = 'button';
    addExBtn.className = 'btn2 primary cs-freeform-add-ex';
    addExBtn.textContent = '+ Add Exercise';
    addExBtn.onclick = ()=>{
      list.push(blankMlsFreeformExercise());
      saveMlsFreeformExercises(day, list);
      renderMlsDay();
      const names = wrap.querySelectorAll('.cs-freeform-name');
      if (names.length) names[names.length-1].focus();
    };
    wrap.appendChild(addExBtn);
  }

  /* Guest vs signed-in only changes what's shown below the logger — the
     logger itself (mode toggle, sets, export) is identical either way. */
  function updateMlsIdentityUI(){
    const guestNotice = document.getElementById('mls-guest-notice');
    const signedInNotice = document.getElementById('mls-signedin-notice');
    const historySection = document.getElementById('mls-history-section');
    const graphSection = document.getElementById('mls-graph-section');
    if (!guestNotice) return;
    const member = mlsSignedInMember();
    guestNotice.style.display = member ? 'none' : 'block';
    signedInNotice.style.display = member ? 'block' : 'none';
    if (member) document.getElementById('mls-signedin-name').textContent = member.name;
    historySection.style.display = '';
    graphSection.style.display = '';
    renderMlsSaveStatus();
    renderMlsHistoryTable();
    renderMlsGraphOptions();
    renderMlsGraph();
    renderGuestMoveOffer();
    renderGuestTools();
  }
  // Opening Live Session on a rest day (no program, not logging Freeform):
  // there's nothing to log, so go to how the week is going instead.
  function mlsTabShown(){
    updateMlsIdentityUI();
    const today = (function(){ const i = new Date().getDay(); return DAY_ORDER[i === 0 ? 6 : i - 1]; })();
    if (mlsDay !== today) return;
    if ((programData[today] || []).length || getMlsMode(today) === 'freeform') return;
    const card = document.getElementById('mls-more-progress');
    if (card && card.style.display !== 'none') setTimeout(() => card.scrollIntoView({ behavior:window.BnbFeedback.motion()?'smooth':'instant', block: 'start' }), 300);
  }
  window.mlsOnTabShown = mlsTabShown;

  /* "Started at" in Session details: kept as "YYYY-MM-DD|HH:MM" so last
     week's time never shows on a new day. Fills in with the time of the
     first tick (a Prep drill or a set); the member can change it. Saved with the session
     (mls_history.start_time, sql/150) so My stats counts each session. */
  function mlsStartTime(day){
    const v = String(mlsStore[mlsKey(day,'meta','start')] || '').split('|');
    return v[0] === localIsoDate() && /^\d{2}:\d{2}$/.test(v[1] || '') ? v[1] : '';
  }
  function setMlsStartTime(day, hhmm){
    if (/^\d{2}:\d{2}$/.test(hhmm || '')) mlsStore[mlsKey(day,'meta','start')] = localIsoDate() + '|' + hhmm;
    else delete mlsStore[mlsKey(day,'meta','start')];
  }
  function autoMlsStartTime(day){
    if (mlsStartTime(day)) return;
    const d = new Date();
    setMlsStartTime(day, String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'));
    const el = document.getElementById('mls-start'); if (el && day === mlsDay) el.value = mlsStartTime(day);
    saveMlsStore();
  }

  window.bnbMlsAutoStart = autoMlsStartTime;   // Prep ticks (js/bells-n-barz-prep.js)

  function checkIn(day){
    const raw=mlsStore[mlsKey(day,'checkin')];
    const entry=typeof raw==='string'&&raw.split('|');
    const valid=entry&&entry[0]===localIsoDate();
    const effort=valid&&/^(?:[1-9]|10)$/.test(entry[1])?Number(entry[1]):0;
    const feeling=valid&&['Fresh','Steady','Tired','Drained'].includes(entry[2])?entry[2]:'';
    const text=[effort?'RPE '+effort+'/10':'',feeling].filter(Boolean).join(' · ');
    return {effort,feeling,text};
  }
  function sessionNotes(day){
    return [checkIn(day).text,mlsStore[mlsKey(day,'notes')]].filter(Boolean).join(' — ');
  }
  function renderCheckIn(){
    const slider=document.getElementById('finish-rpe');
    if(!slider)return;
    const {effort,feeling,text}=checkIn(mlsDay);
    const rating=effort?effort+'/10':'Unrated';
    slider.value=effort;
    slider.setAttribute('aria-valuetext',rating);
    document.getElementById('finish-effort').textContent=rating;
    document.getElementById('finish-feel').value=feeling;
    document.getElementById('finish-badge').textContent=text;
    document.getElementById('finish-feedback').textContent=
      feeling==='Drained'||feeling==='Tired'||effort>=9?'What felt hardest? Note it below and check how you feel before your next session.':
      text?'What worked well today? Leave yourself a reminder.':'';
  }
  function saveCheckIn(){
    const effort=document.getElementById('finish-rpe').value;
    const feeling=document.getElementById('finish-feel').value;
    const key=mlsKey(mlsDay,'checkin');
    if(effort==='0'&&!feeling)delete mlsStore[key];
    else mlsStore[key]=[localIsoDate(),effort,feeling].join('|');
    renderCheckIn();
    saveMlsStore();
  }

  function renderMlsDay(){
    const dateEl = document.getElementById('mls-date');
    if (!dateEl) return;
    renderCheckIn();
    dateEl.value = mlsStore[mlsKey(mlsDay,'meta','date')] || '';
    document.getElementById('mls-bw').value = mlsStore[mlsKey(mlsDay,'meta','bw')] || '';
    const startEl = document.getElementById('mls-start'); if (startEl) startEl.value = mlsStartTime(mlsDay);
    document.getElementById('mls-notes').value = mlsStore[mlsKey(mlsDay,'notes')] || '';

    const mode = getMlsMode(mlsDay);
    document.getElementById('mls-mode-program').classList.toggle('active', mode === 'program');
    document.getElementById('mls-mode-freeform').classList.toggle('active', mode === 'freeform');

    const wrap = document.getElementById('mls-blocks');
    wrap.innerHTML = '';
    if(window.BNB_RECOVERY_INTEL){
      const r=window.BNB_RECOVERY_INTEL.current(window.BNB_TRAINING?.history()||[]);
      const banner=document.createElement('div');banner.className='wp-extras';
      const flagged=['rest','lighter','review'].includes(r.kind);
      banner.innerHTML=(flagged?'<div><b>'+esc(r.title)+'</b></div><p>'+esc(r.why)+'</p>':'')+(r.reviewOn?'<p>'+esc((r.reviewDue?'Review due: ':'Review planned for: ')+r.reviewOn)+'</p>':'')+'<button type="button" class="btn2" data-advanced="review">Review recovery</button>';
      if(flagged||r.reviewOn)wrap.appendChild(banner); // only when there is something to act on
    }
    if(window.BNB_PERIODIZATION){
      const c=window.BNB_PERIODIZATION.current();
      const banner=document.createElement('div');banner.className='wp-extras';
      banner.innerHTML='<div><b>'+esc(c.title)+'</b></div>'+
        (c.week?'<p>'+esc(c.week.from)+' – '+esc(c.week.to)+(c.week.target!==null?' · Set reference guide: '+c.week.target:'')+'</p>':'')+
        (c.blocked?'<p>'+esc(c.kind==='deload'?'Planned deload: increases paused.':'Cycle review required before increasing targets.')+'</p>':'')+
        '<button type="button" class="btn2" data-advanced="plan">Cycle planning</button>';
      if(c.kind!=='none')wrap.appendChild(banner);
    }
    if (mode === 'freeform') renderMlsFreeformBlocks(wrap, mlsDay);
    else renderMlsProgramBlocks(wrap, mlsDay);
    if (window.BNB_PREP){
      window.BNB_PREP.render(document.getElementById('mls-prep'), mlsDay);
      window.BNB_PREP.holdRow(wrap, mlsDay);
    }

    updateMlsIdentityUI();
  }

  // Set type (w/d/f) and reps in reserve go into history only when set.
  function withExtras(o, type, rir){
    if (type) o.type = type;
    if (rir != null && rir !== '') o.rir = String(rir);
    return o;
  }

  /* Same shape as the Coach Live Session's snapshotSessionDay(), minus the
     trainee/slot concept, so it can reuse the same md/txt export builders. */
  // Keep an explicit programme-seeded prescription when its exercise name has not changed.
  // Blank/ad-hoc rows do not gain a guessed rep/time unit.
  function freeformHistoryPrescription(ex){
    const seed=String(ex.seed||'').trim().toLowerCase(),name=String(ex.name||'').trim().toLowerCase();
    return ex.builder||seed&&seed===name?String(ex.presc||''):'';
  }
  function snapshotMlsDay(day){
    const meta = DAY_META[day];
    const mode = getMlsMode(day);
    let blocks;
    if (mode === 'freeform'){
      const list = getMlsFreeformExercises(day).filter(ex => (ex.name||'').trim());
      blocks = [{
        name: 'Freeform',
        exercises: list.map(ex => ({
          name: ex.name,
          presc: freeformHistoryPrescription(ex),
          meta: ex.builder?'Rest '+ex.rest:'',
          group: ex.group || undefined,
          sets: (ex.sets||[]).map(s => withExtras({ done: !!s.done, wt: s.wt||'', reps: s.reps||'' }, s.type, s.rir))
        }))
      }];
    } else {
      blocks = (programData[day]||[]).map((block,bIdx)=>({
        name: block.name,
        exercises: block.exercises.map((ex,eIdx)=>{
          const nSets = parseInt(ex.sets,10) || 3;
          const sets = [];
          for(let s=0;s<nSets;s++){
            sets.push(withExtras({
              done: !!mlsStore[mlsKey(day,bIdx,eIdx,s,'done')],
              wt: mlsStore[mlsKey(day,bIdx,eIdx,s,'wt')] || '',
              reps: mlsStore[mlsKey(day,bIdx,eIdx,s,'reps')] || ''
            }, mlsStore[mlsKey(day,bIdx,eIdx,s,'type')], mlsStore[mlsKey(day,bIdx,eIdx,s,'rir')]));
          }
          return { name: programExName(ex, mlsStore[mlsKey(day,bIdx,eIdx,'swap')]), presc: prescString(ex), meta: metaLine(ex).replace(/&nbsp;/g,' ').replace(/•/g,'|'), sets };
        })
      }));
    }
    return {
      title: meta.title, duration: meta.duration, hold: meta.hold,
      date: mlsStore[mlsKey(day,'meta','date')]||'', bw: mlsStore[mlsKey(day,'meta','bw')]||'', start: mlsStartTime(day),
      notes: sessionNotes(day), mode, blocks,
      prep: window.BNB_PREP ? window.BNB_PREP.snapshot(day) : null
    };
  }

  /* Guests: export-to-file only, nothing retained beyond this device's live
     slot. Signed-in members: committing to history is automatic, not an
     extra step — every time saveMlsStore settles (see the debounce there),
     the current day's live log is upserted into that member's history for
     today's date. Re-running this for the same member+day+date updates the
     existing row instead of appending a new one, so editing a set after the
     first auto-commit corrects today's entry rather than duplicating it. */
  function mlsUuid(){
    return crypto.randomUUID ? crypto.randomUUID() :
      'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c=>{
        const r = Math.random()*16|0; return (c==='x'?r:(r&0x3|0x8)).toString(16);
      });
  }
  function autoCommitMlsDayToHistory(){
    const member = mlsOwner(); // guests: this browser's history
    const day = mlsDay;
    const snap = snapshotMlsDay(day);
    const exercises = snap.blocks.flatMap(b => b.exercises).filter(ex => ex.sets.some(s => s.wt || s.reps || s.done));
    if (!exercises.length && !snap.prep) return; // nothing logged yet — don't create an empty history row
    const dateIso = localIsoDate();
    const history = loadMlsHistory();
    const existing = history.find(h => h.memberId === member.id && h.day === day && h.dateIso === dateIso && h.mode !== 'coach' && !h.independent);
    const entry = {
      finishedAt:existing?.finishedAt,
      id: existing ? existing.id : mlsUuid(),
      memberId: member.id, dateIso, displayDate: snap.date || '',
      day, mode: snap.mode, bw: snap.bw, notes: snap.notes, exercises, prep: snap.prep, startTime: snap.start || ''
    };
    const nextHistory = existing
      ? history.map(h => h.id === entry.id ? entry : h)
      : history.concat([entry]);
    saveMlsHistoryArr(nextHistory);
    historyStart=0;
    renderMlsHistoryTable();
    renderMlsGraphOptions();
    renderMlsGraph();
  }

  function mlsHistoryRowHtml(h){
    const exList = (h.exercises||[]).map(ex=>ex.name).filter(Boolean).join(', ') || '—';
    const dayTitle = (DAY_META[h.day]||{}).title ? DAY_META[h.day].title.split('—')[0].trim() : (h.day||'');
    return `<tr>
      <td class="mono">${esc(h.displayDate || h.dateIso)}</td>
      <td>${esc(dayTitle)}</td>
      <td>${h.mode==='coach' ? 'With coach' : h.mode==='freeform' ? 'Freeform' : "Day's Program"}</td>
      <td>${esc(exList)}</td>
      <td>${h.notes ? esc(h.notes) : '—'}</td>
      <td><button type="button" class="btn2 pp-open-sheet" data-sheet="${esc(h.id)}" title="Open the session sheet">Sheet</button> <button type="button" class="sesh-del-btn" data-id="${esc(h.id)}" title="Delete">×</button></td>
    </tr>`;
  }

  let historyOwner, historyStart=0;
  function renderMlsHistoryTable(){
    const pages=document.getElementById('history-pages');
    if(pages)pages.hidden=true;
    const member = mlsOwner();
    const table = document.getElementById('mls-history-table');
    const empty = document.getElementById('mls-history-empty');
    const body = document.getElementById('mls-history-body');
    if (!table) return;
    body.innerHTML = '';
    if (!member){ table.style.display='none'; empty.style.display='none'; return; }
    const history = loadMlsHistory().filter(h=>h.memberId===member.id).sort((a,b)=> b.dateIso.localeCompare(a.dateIso));
    if (!history.length){ table.style.display='none'; empty.style.display='block'; return; }
    table.style.display=''; empty.style.display='none';
    const size=5;
    if(historyOwner!==member.id)historyStart=0;
    historyOwner=member.id;
    historyStart=Math.min(historyStart,Math.floor((history.length-1)/size)*size);
    if(pages && history.length>size){
      pages.hidden=false;
      const prev=document.getElementById('history-prev'),next=document.getElementById('history-next');
      prev.disabled=historyStart===0;
      next.disabled=historyStart+size>=history.length;
      prev.onclick=()=>{historyStart-=size;renderMlsHistoryTable()};
      next.onclick=()=>{historyStart+=size;renderMlsHistoryTable()};
      document.getElementById('history-range').textContent=
        (historyStart+1)+'–'+Math.min(historyStart+size,history.length)+' of '+history.length;
    }
    body.innerHTML=(pages?history.slice(historyStart,historyStart+size):history).map(mlsHistoryRowHtml).join('');
    body.querySelectorAll('[data-sheet]').forEach(btn => btn.onclick = () => {
      const h = loadMlsHistory().find(x => x.id === btn.dataset.sheet);
      if (!h || !window.BNB_PREP) return;
      const title = (DAY_META[h.day] || {}).title || h.day;
      window.BNB_PREP.openSheet({ title, dateLabel: new Date(h.dateIso + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }),
        prep: h.prep, exercises: h.exercises, notes: h.notes, bw: h.bw });
    });
    body.querySelectorAll('.sesh-del-btn').forEach(btn=>{
      btn.onclick = ()=>{
        const remaining = loadMlsHistory().filter(x=>x.id!==btn.dataset.id);
        saveMlsHistoryArr(remaining);
        renderMlsHistoryTable();
        renderMlsGraphOptions();
        renderMlsGraph();
      };
    });
  }

  /* Signed in with workouts still in this browser from before: offer to
     add them to the account (skipping any day already logged there). */
  /* ---------------- GUEST PROGRAM & BACKUP ----------------
     Free Workout, like Cham-Chuma: a guest can pick a ready-made program
     (the coach preset library, loaded on demand) and back up / restore
     their log as a file. Members' programs stay with their coach. */
  function renderGuestTools(){
    const box = document.getElementById('mls-guest-tools');
    if (!box) return;
    const guest = !mlsSignedInMember();
    box.style.display = guest ? '' : 'none';
    if (!guest) return;
    const g = loadGuestProgram();
    document.getElementById('mls-guest-program-name').textContent = g ? g.name : "The Belle's n' Barz week";
  }
  function useGuestProgram(p){
    try {
      if (p) localStorage.setItem(GUEST_PROGRAM_KEY, JSON.stringify({ id: p.id, name: p.name, data: p.data }));
      else localStorage.removeItem(GUEST_PROGRAM_KEY);
    } catch(e){ guestUnsafe=true;renderMlsSaveStatus();if (window.BNB_UI) window.BNB_UI.toast('This browser could not save that. Is it in private mode?', 4000); return; }
    programData = guestProgramData();
    rerenderProgramViews();
    renderGuestTools();
    const picker = document.getElementById('mls-program-picker'); if (picker) picker.hidden = true;
    if (window.BNB_UI) window.BNB_UI.toast((p ? p.name : "The Belle's n' Barz week") + ' is your program now.', 3000);
  }
  async function openProgramPicker(){
    const picker = document.getElementById('mls-program-picker');
    if (!picker) return;
    if (!picker.hidden){ picker.hidden = true; return; }
    picker.hidden = false;
    picker.innerHTML = '<p class="field-hint">Loading programs…</p>';
    try { if (!window.BNB_PROGRAM_PRESETS && window.bnbLoadModule) await window.bnbLoadModule('programPresets'); }
    catch(e){ picker.innerHTML = '<p class="field-hint">Could not load the programs. Check your connection and try again.</p>'; return; }
    const list = window.BNB_PROGRAM_PRESETS || [];
    const cur = (loadGuestProgram() || {}).id || '';
    const days = data => DAY_ORDER.filter(d => (data[d] || []).length).length;
    picker.innerHTML = '<div class="mls-pp-head"><b>Pick a program</b> <span class="field-hint">' + (list.length + 1) + ' to choose from. Your log and history stay as they are.</span></div>' +
      '<div class="mls-pp-list">' +
      '<div class="mls-pp-item' + (cur ? '' : ' on') + '"><div><b>The Belle\'s n\' Barz week</b><p>The Training Manual\'s own program, 6 training days.</p></div><button type="button" class="btn2" data-pp="">' + (cur ? 'Use this' : 'In use') + '</button></div>' +
      list.map((p, i) => '<div class="mls-pp-item' + (p.id === cur ? ' on' : '') + '"><div><b>' + esc(p.name) + '</b> <span class="field-hint">' + days(p.data) + ' training days</span>' +
        '<p>' + esc(String(p.description || '').slice(0, 220)) + (String(p.description || '').length > 220 ? '…' : '') + '</p></div>' +
        '<button type="button" class="btn2" data-pp="' + i + '">' + (p.id === cur ? 'In use' : 'Use this') + '</button></div>').join('') +
      '</div>';
    picker.querySelectorAll('[data-pp]').forEach(b => b.onclick = () => {
      const i = b.dataset.pp;
      useGuestProgram(i === '' ? null : list[+i]);
    });
  }
  /* ---------------- MONTH PICTURE ----------------
     "Share my month" on the History heading: this month's sessions, sets,
     kg moved, training days and records, drawn by BNB_PLUS.shareMonth.
     Early in a month with nothing logged yet, it shows last month. */
  function monthSummary(){
    const L = window.BNB_LIFT;
    const hist = memberHistory(mlsOwner());
    const now = new Date();
    let y = now.getFullYear(), mo = now.getMonth();
    const pre = (yy, mm) => yy + '-' + String(mm + 1).padStart(2, '0');
    if (!hist.some(h => String(h.dateIso).startsWith(pre(y, mo)))){ mo--; if (mo < 0){ mo = 11; y--; } }
    const p = pre(y, mo), inMonth = hist.filter(h => String(h.dateIso).startsWith(p));
    const days = new Set(), m = { year: y, month: mo, days, sessions: inMonth.length, sets: 0, kg: 0, records: [],
      label: new Date(y, mo, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) };
    inMonth.forEach(h => {
      days.add(parseInt(String(h.dateIso).slice(8, 10), 10));
      (h.exercises || []).forEach(ex => (ex.sets || []).forEach(st => {
        if (!st || st.type === 'w' || st.done === false) return;
        const r = L.parseReps(st.reps), w = L.parseWt(st.wt);
        if (!r && w == null) return;
        m.sets++; m.kg += (w || 0) * (r || 0);
      }));
    });
    const before = bestsFrom(hist, p + '-01'), after = bestsFrom(hist.filter(h => h.dateIso < p + '-32'));
    Object.keys(after).forEach(k => {
      const a = after[k], b = before[k];
      if (String(a.wtDate || '').startsWith(p) && b && a.wt > b.wt) m.records.push({ name: a.name, wt: a.wt, reps: a.wtReps });
    });
    m.records.sort((a, b) => b.wt - a.wt);
    return m;
  }
  async function shareMyMonth(){
    const m = monthSummary();
    if (!m.sessions){ if (window.BNB_UI) window.BNB_UI.toast('Log a workout first, then share your month.', 3500); return; }
    if (!window.BNB_PLUS || !window.BNB_PLUS.shareMonth) return;
    await window.BNB_PLUS.shareMonth(m);
  }

  /* The whole history as an e-book (js/bells-n-barz-booklet.js), saved
     as a download. A guest's book has no name on it. */
  function saveBooklet(){
    const owner = mlsOwner(), history = memberHistory(owner);
    if (!history.length){ if (window.BNB_UI) window.BNB_UI.toast('Log a workout first, then save your booklet.', 3500); return; }
    if (!window.BNB_BOOKLET) return;
    const name = owner === MLS_GUEST ? '' : (owner.name === 'You' ? '' : owner.name);
    const blob = window.BNB_BOOKLET.epub(history, name, 'Belle\'s n\' Barz');
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = window.BNB_BOOKLET.fileName(history); document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    if (window.BNB_UI) window.BNB_UI.toast('📖 Booklet saved. Open it in Google Play Books, Apple Books or any e-book app.', 5000);
  }

  function missingDays(live,current){
    if(!live||typeof live!=='object'||Array.isArray(live))return [];
    return DAY_ORDER.filter(day=>{
      const prefix=day+':';
      if(Object.keys(current).some(k=>k.startsWith(prefix)))return false;
      const entries=Object.entries(live).filter(([k])=>k.startsWith(prefix));
      if(!entries.length)return false;
      return entries.every(([k,v])=>{
        if(k===prefix+'freeform'){
          try{
            const list=JSON.parse(v);
            return Array.isArray(list)&&list.every(e=>e&&typeof e.name==='string'&&Array.isArray(e.sets)&&e.sets.every(x=>x&&typeof x==='object'));
          }catch{return false}
        }
        return typeof v==='boolean'||typeof v==='number'||typeof v==='string';
      });
    });
  }
  function restoreMissingDays(live){
    const days=missingDays(live,mlsStore);
    if(!days.length||!confirm('Restore live workout data for '+days.join(', ').toUpperCase()+'? Existing days will be kept.'))return 0;
    for(const [k,v] of Object.entries(live))if(k.includes(':')&&days.includes(k.split(':')[0]))mlsStore[k]=v;
    liveRevision++;persistMlsStoreLocal();renderMlsSaveStatus();
    return liveUnsafe?0:days.length;
  }
  document.querySelectorAll('[data-workout-retry]').forEach(b=>b.onclick=retryWorkouts);
  document.querySelectorAll('[data-workout-restore]').forEach(b=>b.onclick=()=>{
    if(liveOwner()==='guest')document.getElementById('mls-restore-file')?.click();
  });
  document.querySelectorAll('[data-workout-export]').forEach(b=>b.onclick=()=>{
    if(liveId!==liveOwner())return;
    flushHistoryTimer();
    if(liveId==='guest')return backupGuestLog();
    const copy={app:'bnb-member-export',savedAt:new Date().toISOString(),live:mlsStore,history:memberHistory(mlsOwner())};
    downloadTextFile('BnB-member-'+localIsoDate()+'.json',JSON.stringify(copy,null,2),'application/json');
  });
  const prepareButton=document.getElementById('workout-prepare');
  if(prepareButton)prepareButton.onclick=async()=>{
    const status=document.getElementById('workout-ready');
    window.BnbFeedback.busy(prepareButton,true);status.dataset.feedback='busy';status.textContent='Checking offline files…';
    let timer;
    try{
      const ok=await Promise.race([window.bnbPrepareOffline?.(),new Promise(r=>{timer=setTimeout(()=>r(false),60000)})]);
      status.dataset.feedback=ok?'success':'error';
      status.textContent=ok?'Core site files verified. Media and account data depend on what you have opened.':'Could not verify all files. Reconnect and try again.';
    }catch{status.dataset.feedback='error';status.textContent='Offline files unavailable. Try again online.'}
    finally{clearTimeout(timer);window.BnbFeedback.busy(prepareButton,false)}
  };
  // Explicit portable training profile. Keep the existing workout export/legacy guest restore.
  const portableStatus=message=>{const el=document.getElementById('profile-backup-status');if(el)el.textContent=message;};
  function portableSnapshot(){
    const V=window.BNB_TRAINING_PORTABILITY,P=window.BNB_PERIODIZATION,M=window.BNB_MULTI_CYCLE,R=window.BNB_RECOVERY_INTEL;
    if(liveId!==liveOwner()||currentProgramOwner!==programOwner()||P.key()!=='bnb.periodization.v1.'+liveId)throw Error('Account or programme changing. Reopen and try again.');
    flushHistoryTimer();
    const owner=liveId,guest=owner==='guest';
    const keys={program:GUEST_PROGRAM_KEY,history:MLS_GUEST_HISTORY_KEY,draft:liveKey(),recovery:R.key(),cycle:P.key(),archive:M.key()};
    const raw={};for(const [k,v] of Object.entries(keys))raw[k]=localStorage.getItem(v);
    const read=(k,fallback)=>raw[k]===null?fallback:JSON.parse(raw[k]);
    const stored=guest?read('program',null):null;
    const history=guest?read('history',[]):memberHistory(mlsOwner());
    if(!Array.isArray(history)||guest&&stored!==null&&!validWeek(stored.data))throw Error('Unreadable programme or history. Keep your old backup.');
    const all={schema:V.SCHEMA,version:1,source:'web',owner,createdOn:localIsoDate(),
      program:{name:guest?(stored?.name||'Gym programme'):'Member programme',custom:guest?!!stored:true,data:programData,
        titles:stored?.titles||Object.fromEntries(DAY_ORDER.map(d=>[d,DAY_META[d].title]))},
      history,recovery:read('recovery',{}),cycle:read('cycle',null),archive:read('archive',M.empty()),draft:mlsStore};
    const checked=V.normalize(all,localIsoDate(),true);
    if(!checked.data)throw Error(checked.error);
    return {data:checked.data,keys,raw,history,store:clone(mlsStore),revision:liveRevision,owner,guest};
  }
  document.getElementById('profile-backup')?.addEventListener('click',()=>{
    try{
      const snap=portableSnapshot();
      if(!snap.guest&&!confirm('Export available local/account training data? Member history may be incomplete while offline or loading. Keep this private JSON file securely.'))return;
      downloadTextFile('BnB-training-profile-'+localIsoDate()+'.json',JSON.stringify(snap.data),'application/json');
      portableStatus('Training profile exported. '+snap.data.history.length+' available workout records. Keep the private file in a safe location.');
    }catch(e){portableStatus(e.message||'Could not prepare training backup.')}
  });
  document.getElementById('profile-restore')?.addEventListener('click',()=>document.getElementById('profile-file')?.click());
  document.getElementById('profile-file')?.addEventListener('change',async e=>{
    const file=e.target.files?.[0];e.target.value='';if(!file)return;
    const owner=liveOwner();
    if(file.size>16000000){portableStatus('Training backup exceeds size limit.');return}
    try{
      const V=window.BNB_TRAINING_PORTABILITY,parsed=V.parse(await file.text(),localIsoDate());
      if(!parsed.data)throw Error(parsed.error);
      if(owner!==liveOwner())throw Error('Account changed. Nothing restored.');
      const snap=portableSnapshot(),m=V.merge(snap.data,parsed.data,localIsoDate());
      if(!m.data)throw Error(m.error);
      const next=m.data,s=m.summary,changes=[];
      function stage(name,value){const after=JSON.stringify(value);if(after!==snap.raw[name])changes.push({key:snap.keys[name],before:snap.raw[name],after})}
      if(snap.guest){
        if(s.historyAdded){
          const ids=new Set(snap.history.map(h=>h.id));
          const added=next.history.filter(h=>!ids.has(h.id)).map(h=>({...h,memberId:'guest',finishedAt:h.finishedAt||undefined}));
          stage('history',snap.history.concat(added));
        }
        // Existing raw draft keys can include unsupported metadata. Never import into such a day.
        let newStore=clone(snap.store),days=0;
        for(const d of DAY_ORDER){
          const ks=Object.keys(next.draft).filter(k=>k.startsWith(d+':')&&!(k in snap.data.draft));if(!ks.length)continue;
          if(Object.keys(snap.store).some(k=>k.startsWith(d+':'))){s.draftSkipped=true;continue}
          for(const k of ks)newStore[k]=next.draft[k];days++;
        }
        s.draftDays=days;
        if(s.program==='restored'&&Object.keys(snap.store).length&&!V.equal(snap.data.program?.data,next.program?.data)){
          // Changing position-based programme data could remap old set ticks.
          s.program='conflict';s.draftSkipped=s.draftSkipped||days>0;s.draftDays=0;newStore=clone(snap.store);
        }
        if(s.program==='restored')stage('program',{id:'imported-profile',name:next.program.name,data:next.program.data,titles:next.program.titles});
        if(s.draftDays)stage('draft',{data:newStore,pending:false});
      }
      if(s.recoveryAdded){
        const r=snap.raw.recovery===null?{}:JSON.parse(snap.raw.recovery);
        for(const [d,row] of Object.entries(next.recovery))if(!(d in r))r[d]=d==='reviewOn'?row:{...(row.check||{}),done:row.done};
        stage('recovery',r);
      }
      if(s.cycle==='restored')stage('cycle',next.cycle);
      if(s.archiveAdded)stage('archive',next.archive);
      const preview=V.summaryText(s);
      portableStatus(preview);
      if(!changes.length){portableStatus(preview+'\nNo changes needed or allowed.');return}
      if(!confirm('Restore into this '+(snap.guest?'guest':'member')+' profile?\n\n'+preview+'\n\nExisting records are kept. Keep your backup; review restored draft dates before editing.'))return;
      if(liveRevision!==snap.revision||JSON.stringify(mlsStore)!==JSON.stringify(snap.store)||currentProgramOwner!==programOwner())throw Error('Workout or programme changed. Preview again.');
      const result=V.writeBatch(localStorage,changes,()=>liveId===snap.owner&&liveOwner()===snap.owner);
      if(!result.ok)throw Error(result.error);
      if(snap.guest){
        if(s.draftDays){mlsStore=JSON.parse(localStorage.getItem(snap.keys.draft)).data;liveRevision++;liveUnsafe=false;}
        if(s.program==='restored')programData=guestProgramData();
        rerenderProgramViews();renderGuestTools();renderMlsHistoryTable();renderMlsGraphOptions();renderMlsGraph();
      }
      window.BNB_TC?.renderMlsDay?.();window.bnbRefreshPerformance?.();
      portableStatus(preview+'\nRestore complete. Existing records were preserved.');
    }catch(e){portableStatus('Restore stopped: '+(e.message||'Invalid file or storage failure'))}
  });
  function backupGuestLog(){
    if(liveOwner()!=='guest'||liveId!=='guest')return;
    flushHistoryTimer();
    const data = { app: 'bells-n-barz-workout', version: 1, savedAt: new Date().toISOString(),
      history: loadGuestHistory(), program: loadGuestProgram(), live: mlsStore };
    const day = localIsoDate();
    downloadTextFile('BnB-workout-backup-' + day + '.json', JSON.stringify(data), 'application/json');
  }
  function restoreGuestLog(file){
    if(file.size>16000000){window.BNB_UI?.toast('Backup is too large.',4000);return}
    const reader = new FileReader();
    reader.onload = () => {
      if(liveOwner()!=='guest'||liveId!=='guest')return;
      let d;
      try { d = JSON.parse(reader.result); } catch(e){ d = null; }
      if (!d || d.app !== 'bells-n-barz-workout' || !Array.isArray(d.history)){
        if (window.BNB_UI) window.BNB_UI.toast("That isn't a Belle's n' Barz workout backup.", 4000);
        return;
      }
      const have = loadGuestHistory();
      const ids = new Set(have.map(h => h.id));
      const slots=new Set(have.filter(h=>!h.independent).map(h=>h.dateIso+'|'+h.day+'|'+(h.mode==='coach')));
      const add=d.history.filter(h=>{
        if(!h||!h.id||!h.dateIso||ids.has(h.id))return false;
        const slot=h.dateIso+'|'+h.day+'|'+(h.mode==='coach');if(!h.independent&&slots.has(slot))return false;
        ids.add(h.id);if(!h.independent)slots.add(slot);return true;
      }).map(h=>Object.assign({},h,{memberId:MLS_GUEST.id}));
      const valid=add.every(h=>typeof h.dateIso==='string'&&Array.isArray(h.exercises)&&h.exercises.every(e=>e&&typeof e.name==='string'&&Array.isArray(e.sets)&&e.sets.every(x=>x&&typeof x==='object')));
      if(!valid)return window.BNB_UI?.toast('Invalid workout entries. Nothing restored.',4000);
      if(!saveGuestHistory(have.concat(add)))return;
      const restored=restoreMissingDays(d.live);
      if (validWeek(d.program?.data) && !loadGuestProgram()){
        try { localStorage.setItem(GUEST_PROGRAM_KEY, JSON.stringify(d.program)); } catch(e){}
        programData = guestProgramData(); rerenderProgramViews();
      }
      renderGuestTools(); renderMlsHistoryTable(); renderMlsGraphOptions(); renderMlsGraph();
      if(liveUnsafe)return window.BNB_UI?.toast('Live log could not be saved locally. Keep your backup.',5000);
      if(restored){renderMlsDay();window.BNB_UI?.toast('Restored '+restored+' live days and '+add.length+' history entries.',4000);return}
      if (window.BNB_UI) window.BNB_UI.toast(add.length ? 'Restored ' + add.length + ' workout' + (add.length === 1 ? '' : 's') + '.' : 'No new history entries. Existing live days were kept.', 3500);
    };
    reader.onerror=()=>window.BNB_UI?.toast('Could not read the backup.',4000);
    reader.readAsText(file);
  }

  function renderGuestMoveOffer(){
    const el = document.getElementById('mls-guest-move');
    if (!el) return;
    const me = mlsSignedInMember(), n = loadGuestHistory().length;
    const show = !!me && String(me.id).length === 36 && n > 0 && historyLoaded;
    el.style.display = show ? '' : 'none';
    if (show) el.querySelector('[data-n]').textContent = n + (n === 1 ? ' workout' : ' workouts');
  }
  function moveGuestHistoryToAccount(){
    const me = mlsSignedInMember();
    const guest = loadGuestHistory();
    if (!me || !guest.length || !historyLoaded) return;
    const have = loadMlsHistory();
    const fresh = guest
      .filter(g => !have.some(h => h.memberId === me.id && h.dateIso === g.dateIso && h.day === g.day && h.mode !== 'coach'))
      .map(g => Object.assign({}, g, { id: mlsUuid(), memberId: me.id }));
    if (fresh.length && !saveMlsHistoryArr(have.concat(fresh)))return;
    try { localStorage.removeItem(MLS_GUEST_HISTORY_KEY); } catch(e){}
    if (window.BNB_UI) window.BNB_UI.toast(fresh.length ? 'Added ' + fresh.length + ' workout' + (fresh.length === 1 ? '' : 's') + ' to your account.' : 'Those days were already in your account.', 3500);
    renderMlsHistoryTable(); renderMlsGraphOptions(); renderMlsGraph(); renderGuestMoveOffer();
  }

  function renderMlsGraphOptions(){
    const exSel = document.getElementById('mls-graph-exercise');
    if (!exSel) return;
    const member = mlsOwner();
    const prevVal = exSel.value;
    exSel.innerHTML = '';
    if (!member) return;
    // One entry per lift (see liftKey), labelled without its "(alt: …)".
    const names = new Map();
    loadMlsHistory().filter(h=>h.memberId===member.id).forEach(h=>(h.exercises||[]).forEach(ex=>{
      const key = liftKey(ex.name||'');
      if (key && !names.has(key)) names.set(key, splitAltFromName(ex.name).name);
    }));
    [...names.values()].sort().forEach(n=>{
      const o = document.createElement('option'); o.value = n; o.textContent = n; exSel.appendChild(o);
    });
    if ([...names.values()].includes(prevVal)) exSel.value = prevVal;
  }

  /* ---------------- PERSONAL RECORDS ----------------
     Worked out from the member's saved history: per exercise, the heaviest
     set and the best estimated one-rep max (Epley, sets of 1–12 reps).
     Names are matched without their "(alt: …)" part and case, so a
     program exercise and the same lift typed in Freeform count together.
     Sets logged as BW have no number and don't count. */
  function liftKey(name){ return splitAltFromName(name).name.toLowerCase().replace(/\s+/g, ' ').trim(); }
  function memberHistory(member){ return loadMlsHistory().filter(h => h.memberId === member.id); }
  // The signed-in member's sessions before today, for "Last time" and suggestions.
  function mlsPriorHistory(){
    const member = mlsOwner();
    if (!member) return [];
    const todayIso = localIsoDate();
    return memberHistory(member).filter(h => h.dateIso < todayIso);
  }
  function fillFromSuggestion(sg, wtKey, repsKey){
    if (!String(mlsStore[wtKey] || '').trim()) mlsStore[wtKey] = window.BNB_LIFT.fmtKg(sg.wt);
    if (!String(mlsStore[repsKey] || '').trim() && sg.reps) mlsStore[repsKey] = String(sg.reps);
  }
  function bestsFrom(history, beforeIso){
    const L = window.BNB_LIFT, bests = {};
    history.forEach(h => {
      if (beforeIso && h.dateIso >= beforeIso) return;
      (h.exercises || []).forEach(ex => {
        const key = liftKey(ex.name || '');
        if (!key) return;
        (ex.sets || []).forEach(st => {
          if (!st || st.type === 'w' || st.done === false) return; // warm-ups aren't records
          const wt = L.parseWt(st.wt), reps = L.parseReps(st.reps);
          if (wt == null || !reps) return;
          const b = bests[key] || (bests[key] = { name: splitAltFromName(ex.name).name, wt: -Infinity, wtReps: 0, e1: -Infinity });
          if (wt > b.wt || (wt === b.wt && reps > b.wtReps)){ b.wt = wt; b.wtReps = reps; b.wtDate = h.dateIso; }
          const e = L.e1rm(wt, reps);
          if (e != null && e > b.e1){ b.e1 = e; b.e1Wt = wt; b.e1Reps = reps; b.e1Date = h.dateIso; }
        });
      });
    });
    return bests;
  }

  /* A ticked set that beats everything before today gets a toast. The
     first time an exercise is logged there's nothing to beat, so no toast;
     each record is celebrated once per visit. */
  const prAnnounced = {};
  function checkForPr(name, wtStr, repsStr){
    const member = mlsOwner(), L = window.BNB_LIFT;
    if (!member || !L) return;
    const key = liftKey(name || ''), wt = L.parseWt(wtStr), reps = L.parseReps(repsStr);
    if (!key || wt == null || !reps) return;
    const prev = bestsFrom(memberHistory(member), localIsoDate())[key];
    if (!prev) return;
    const recordKey=JSON.stringify([member.id,localIsoDate(),key]);
    const seen = prAnnounced[recordKey] || { wt: prev.wt, e1: prev.e1 };
    const e = L.e1rm(wt, reps);
    let msg = '';
    if (wt > seen.wt && L.fmtW(wt)!==L.fmtW(seen.wt)) msg = '🏆 New PR! ' + prev.name + ' ' + L.fmtW(wt) + ' × ' + reps + ' (best was ' + L.fmtW(prev.wt) + ')';
    else if (e != null && e > seen.e1 + 0.01) msg = '🏆 New PR! ' + prev.name + ' ' + L.fmtW(wt) + ' × ' + reps + ', est. 1RM ' + L.fmtW(e);
    if (!msg) return false;
    prAnnounced[recordKey] = { wt: Math.max(seen.wt, wt), e1: Math.max(seen.e1, e == null ? -Infinity : e) };
    window.BNB_UI.toast(msg, 5000);
    if (navigator.vibrate) navigator.vibrate(80);
    return true;
  }

  function renderMlsPrBoard(){
    const el = document.getElementById('mls-pr-board');
    if (!el) return;
    const member = mlsOwner(), L = window.BNB_LIFT;
    const bests = member && L ? Object.values(bestsFrom(memberHistory(member))) : [];
    if (!bests.length){ el.innerHTML = ''; return; }
    bests.sort((a, b) => a.name.localeCompare(b.name));
    const day = iso => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(2, 4) : '';
    el.innerHTML = '<h3 class="pr-head">Personal Records</h3>' +
      '<table class="weight-history-table pr-table"><thead><tr><th>Exercise</th><th>Heaviest set</th><th>Best est. 1RM</th></tr></thead><tbody>' +
      bests.map(b => '<tr><td>' + esc(b.name) + '</td>' +
        '<td class="mono">' + L.fmtW(b.wt) + ' × ' + b.wtReps + ' <span class="field-hint">' + day(b.wtDate) + '</span></td>' +
        '<td class="mono">' + (b.e1 > 0 ? L.fmtW(b.e1) + ' <span class="field-hint">' + L.fmtW(b.e1Wt) + ' × ' + b.e1Reps + ', ' + day(b.e1Date) + '</span>' : '—') + '</td></tr>').join('') +
      '</tbody></table><div class="field-hint">Est. 1RM is a guide (Epley formula, from sets of 12 reps or fewer), not a max to test.</div>';
  }

  /* Line chart in the same visual language as the Weight tab's
     .weight-chart-svg. Per saved session, for the chosen exercise:
       top    — the heaviest set
       e1rm   — the best estimated one-rep max
       volume — total weight × reps across its sets
     Sets logged as BW have no number, so they're left out rather than
     counted as 0. */
  const GRAPH_METRICS = { top: 'Heaviest set', e1rm: 'Estimated 1RM', volume: 'Volume (weight × reps)' };
  function renderMlsGraph(){
    if (window.bnbRefreshPerformance) window.bnbRefreshPerformance();   // js/performance.js
    const member=mlsOwner(),rows=memberHistory(member);
    renderMlsPrBoard();
    if (window.BNB_MORE){
      window.BNB_MORE.renderProgress(document.getElementById('mls-more-progress'), member ? rows : null);
      // Streak strips at the top of Workout and the member Today card.
      window.BNB_MORE.renderStrip(document.getElementById('mls-streak-strip'), member ? rows : null);
      document.querySelectorAll('[data-today-strip]').forEach(el => window.BNB_MORE.renderStrip(el, member && !member.isGuest ? rows : null));
    }
    // My stats charts, members only (js/bells-n-barz-my-stats.js).
    if (window.BNB_STATS){
      window.BNB_STATS.render(document.getElementById('mls-my-stats'), member && !member.isGuest ? rows : null);
    }
    const svg = document.getElementById('mls-graph-svg');
    const empty = document.getElementById('mls-graph-empty');
    const exSel = document.getElementById('mls-graph-exercise');
    if (!svg || !exSel) return;
    const metricSel = document.getElementById('mls-graph-metric');
    if (metricSel && !metricSel.options.length){
      metricSel.innerHTML = Object.keys(GRAPH_METRICS).map(k => '<option value="' + k + '">' + GRAPH_METRICS[k] + '</option>').join('');
      metricSel.onchange = renderMlsGraph;
    }
    const metric = metricSel ? metricSel.value : 'top';
    const exName = exSel.value;
    if (!member || !exName){ svg.style.display='none'; empty.style.display='block'; return; }

    const L = window.BNB_LIFT, key = liftKey(exName);
    const history = rows.slice().sort((a,b)=> a.dateIso.localeCompare(b.dateIso));
    const byDate = {};
    history.forEach(h=>{
      (h.exercises||[]).forEach(ex=>{
        if (liftKey(ex.name||'') !== key) return;
        let v = null;
        (ex.sets||[]).forEach(st=>{
          if (st && st.type === 'w') return;
          const wt = L.parseWt(st.wt), reps = L.parseReps(st.reps);
          if (wt == null) return;
          const val = metric === 'e1rm' ? L.e1rm(wt, reps) : metric === 'volume' ? (reps ? wt * reps : null) : wt;
          if (val == null) return;
          v = metric === 'volume' ? (v || 0) + val : (v === null || val > v ? val : v);
        });
        // Two entries on one day (your own log and a coach's) make one point.
        if (v !== null) byDate[h.dateIso] = metric === 'volume' ? (byDate[h.dateIso] || 0) + v : Math.max(byDate[h.dateIso] == null ? -Infinity : byDate[h.dateIso], v);
      });
    });
    const points = Object.keys(byDate).sort().map(d => ({ date: d, wt: byDate[d] }));

    if (points.length < 2){ svg.style.display='none'; empty.style.display='block'; return; }
    empty.style.display='none'; svg.style.display='block';

    const W=bnbChartWidth(svg),H=230,padL=50,padR=20,padT=20,padB=36;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    const ys = points.map(p=>p.wt);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const yRange = (maxY - minY) || 1;
    const xStep = (W-padL-padR) / Math.max(points.length-1,1);
    const xAt = i => padL + i*xStep;
    const yAt = v => H-padB - ((v-minY)/yRange)*(H-padT-padB);
    // Chart values follow the kg/lb choice; the data stays in kg.
    const toU = v => (window.BNB_MORE && window.BNB_MORE.unit() === 'lb') ? v * 2.20462 : v;
    const fmt = v => metric === 'volume' ? Math.round(toU(v)).toLocaleString() : toU(v).toFixed(1);

    let gridSvg = '';
    for(let i=0;i<=4;i++){
      const gy = padT + i*((H-padT-padB)/4);
      gridSvg += `<line class="grid-line" x1="${padL}" y1="${gy}" x2="${W-padR}" y2="${gy}"></line>`;
      const val = maxY - i*(yRange/4);
      gridSvg += `<text class="axis-label" x="${padL-8}" y="${gy+3}" text-anchor="end">${fmt(val)}</text>`;
    }
    const pathD = points.map((p,i)=> (i===0?'M':'L') + xAt(i).toFixed(1) + ',' + yAt(p.wt).toFixed(1)).join(' ');
    const dots = points.map((p,i)=> `<circle class="data-dot" cx="${xAt(i).toFixed(1)}" cy="${yAt(p.wt).toFixed(1)}" r="3.5"><title>${esc(p.date)}: ${fmt(p.wt)}</title></circle>`).join('');
    const xLabels = points.map((p,i)=> (i===0 || i===points.length-1 || i===Math.floor(points.length/2))
      ? `<text class="axis-label" x="${xAt(i).toFixed(1)}" y="${H-12}" text-anchor="middle">${esc(p.date.slice(5))}</text>`
      : '').join('');

    svg.innerHTML = gridSvg + `<path class="data-line" d="${pathD}"></path>` + dots + xLabels;
  }

  function saveMlsAs(format){
    const snap = snapshotMlsDay(mlsDay);
    const member = mlsSignedInMember();
    snap.trainee = member ? member.name : 'Guest';
    const fileBase = 'BnB_Session_' + slugify(snap.trainee) + '_' + snap.title.replace(/[^\w]+/g,'_');

    if (format === 'md'){
      downloadTextFile(fileBase + '.md', buildSessionMarkdown(snap), 'text/markdown');
      return;
    }
    if (format === 'txt'){
      downloadTextFile(fileBase + '.txt', buildSessionText(snap), 'text/plain');
      return;
    }

    // PDF — same rendering approach as the Coach Live Session's export.
    (async ()=>{
      const btn = document.getElementById('mls-save-pdf');
      const orig = btn.textContent; btn.textContent = 'Building PDF…'; btn.disabled = true;
      try {
        await ensureJsPdf();
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF({ unit:'pt', format:'letter' });
        const gold = [201,169,79], ink = [20,18,16], muted = [110,102,88];
        const green = [15,110,86], rust = [153,60,29];
        const pageW = doc.internal.pageSize.getWidth();
        let y = 40;

        doc.setProperties({ title: "Belle's n' Barz \u2014 " + snap.title + ' \u2014 ' + (snap.trainee || 'Session') });

        doc.setFont('helvetica','bold'); doc.setFontSize(10); doc.setTextColor(...gold);
        doc.text("BELLE'S N' BARZ  •  LIVE SESSION LOG", 40, y);
        doc.setFontSize(20); doc.setTextColor(...ink);
        y += 26; doc.text(snap.title, 40, y);
        doc.setFont('helvetica','normal'); doc.setFontSize(10); doc.setTextColor(...muted);
        y += 16; doc.text('Logged by: ' + snap.trainee, 40, y);
        y += 14; doc.text(snap.duration + '   ·   Date: ' + (snap.date||'____________') + '   ·   Bodyweight: ' + (snap.bw||'______'), 40, y);
        y += 10; doc.setDrawColor(...gold); doc.line(40, y, pageW-40, y);
        y += 20;

        snap.blocks.forEach(block=>{
          if (y > 700){ doc.addPage(); y = 40; }
          doc.setFillColor(20,18,16); doc.rect(40, y-12, pageW-80, 18, 'F');
          doc.setFont('helvetica','bold'); doc.setFontSize(10.5); doc.setTextColor(255,255,255);
          doc.text(block.name.toUpperCase(), 46, y+1);
          y += 20;
          block.exercises.forEach(ex=>{
            if (y > 700){ doc.addPage(); y = 40; }
            doc.setFont('helvetica','bold'); doc.setFontSize(10.5); doc.setTextColor(...ink);
            doc.text(ex.name, 44, y);
            if (ex.presc){
              doc.setFont('helvetica','italic'); doc.setFontSize(8.5); doc.setTextColor(...muted);
              doc.text(ex.presc, pageW-44, y, {align:'right'});
            }
            y += 12;
            if (ex.meta){
              doc.setFont('helvetica','italic'); doc.setFontSize(7.5); doc.setTextColor(...muted);
              doc.text(ex.meta, 44, y);
              y += 11;
            }
            y = drawPdfSetChips(doc, ex.sets, 44, y, pageW-44, { green, rust, muted });
            y += 16;
          });
          y += 6;
        });

        if (y > 680){ doc.addPage(); y = 40; }
        doc.setFont('helvetica','bold'); doc.setFontSize(10); doc.setTextColor(...ink);
        const holdTextX2 = drawPdfStar(doc, 40, y, gold);
        doc.text('Signature Hold: ' + snap.hold, holdTextX2, y);
        y += 20;
        doc.setFont('helvetica','bold'); doc.setFontSize(9); doc.setTextColor(...muted);
        doc.text('SESSION NOTES / RPE', 40, y);
        y += 14;
        doc.setDrawColor(200,195,180); doc.rect(40, y-10, pageW-80, 50);
        doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.setTextColor(...ink);
        doc.text(doc.splitTextToSize(snap.notes || '', pageW-96), 46, y+2);

        doc.save(fileBase + '.pdf');
      } catch(err){
        alert('PDF export needs an internet connection the first time (to load the PDF library). Please check your connection and try again.');
        console.error(err);
      } finally {
        btn.textContent = orig; btn.disabled = false;
      }
    })();
  }

  function wireMlsOnce(){
    const dateEl = document.getElementById('mls-date');
    if (!dateEl || dateEl.dataset.wired) return;
    dateEl.dataset.wired = '1';
    dateEl.addEventListener('input', e=>{ mlsStore[mlsKey(mlsDay,'meta','date')]=e.target.value; saveMlsStore(); });
    document.getElementById('mls-bw').addEventListener('input', e=>{ mlsStore[mlsKey(mlsDay,'meta','bw')]=e.target.value; saveMlsStore(); });
    const startEl = document.getElementById('mls-start');
    if (startEl) startEl.addEventListener('change', e=>{ setMlsStartTime(mlsDay, e.target.value); saveMlsStore(); });
    document.getElementById('finish-rpe')?.addEventListener('input',saveCheckIn);
    document.getElementById('finish-feel')?.addEventListener('change',saveCheckIn);
    document.getElementById('mls-notes').addEventListener('input', e=>{ mlsStore[mlsKey(mlsDay,'notes')]=e.target.value; saveMlsStore(); });

    document.getElementById('mls-clear').onclick = ()=>{
      const dayTitle = DAY_META[mlsDay].title.split('—')[0].trim();
      if(!confirm("Clear this day's live log — sets, weight, reps and notes for " + dayTitle + "? Anything already saved to History is untouched.")) return;
      const prefix = mlsDay + ':';
      Object.keys(mlsStore).forEach(k=>{ if (k.startsWith(prefix)) delete mlsStore[k]; });
      saveMlsStore();
      renderMlsDay();
    };

    document.getElementById('mls-save-pdf').onclick = ()=> saveMlsAs('pdf');
    const finishBtn = document.getElementById('mls-finish');
    if (finishBtn && window.BNB_PLUS) finishBtn.onclick = ()=>{
      const snap = snapshotMlsDay(mlsDay);
      const member = mlsOwner();
      const bests = member ? bestsFrom(memberHistory(member), localIsoDate()) : {};
      const exercises = snap.blocks.flatMap(b => b.exercises);
      const sum = window.BNB_PLUS.summarize(exercises, bests, liftKey, window.BNB_PLUS.startedAt(mlsDay));
      if (window.BNB_PREP && (sum.sets || snap.prep)){
        // The session sheet: prep, Perform, hold and notes in the manual's order.
        if (window.BNB_REST) window.BNB_REST.stop();
        const stats = window.BNB_PLUS.stats(sum);
        const rating=checkIn(mlsDay);
        if(rating.effort)stats.push([rating.effort+'/10','RPE']);
        if(rating.feeling)stats.push([rating.feeling,'After training']);
        window.BNB_PREP.openSheet({
          title: snap.title || mlsDay,
          dateLabel: new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }),
          prep: snap.prep, exercises, notes: snap.notes, bw: snap.bw, stats,
          records: new Set(sum.records.map(r => r.name))
        }, {
          compact: true,
          heading: sum.records.length ? 'Session done. New records.' : 'Session done.',
          lead: member.isGuest ? 'Saved in this browser. Join the gym to keep it in your account and share it with a coach.' : 'Saved to your history. Eat, sleep, come back stronger.',
          onShare: sum.sets ? () => window.BNB_PLUS.share(sum, snap.title || mlsDay) : null
        });
      } else window.BNB_PLUS.finish(sum, snap.title || mlsDay, member.isGuest ? 'Saved in this browser. Join the gym to keep it in your account.' : null);
      if (!member.isGuest && (sum.sets || snap.prep)) markFinished(member.id, mlsDay, localIsoDate());
      if (member.isGuest) autoCommitMlsDayToHistory();
    };
    if (window.BNB_PLUS) window.BNB_PLUS.loadGuides(renderMlsDay);
    document.getElementById('mls-save-md').onclick = ()=> saveMlsAs('md');
    document.getElementById('mls-save-txt').onclick = ()=> saveMlsAs('txt');

    // Keep the parent member panel visible when printing a nested workout.
    const sessionOptions=document.getElementById('session-options');
    let restoreCollapsed=false;
    window.addEventListener('beforeprint',()=>{
      if(sessionOptions && !sessionOptions.open){
        restoreCollapsed=true;
        sessionOptions.open=true;
      }
    });
    window.addEventListener('afterprint',()=>{
      if(restoreCollapsed)sessionOptions.open=false;
      restoreCollapsed=false;
    });
    document.getElementById('mls-print').onclick=()=>window.print();

    document.getElementById('mls-save-odt').onclick = async ()=>{
      const btn = document.getElementById('mls-save-odt');
      const orig = btn.textContent; btn.textContent = 'Building ODT…'; btn.disabled = true;
      try {
        await ensureJsZip();
        const snap = snapshotMlsDay(mlsDay);
        const member = mlsSignedInMember();
        const fileBase = 'BnB_Session_' + slugify(member ? member.name : 'Guest') + '_' + snap.title.replace(/[^\w]+/g,'_');
        const zip = new JSZip();
        zip.file('mimetype', 'application/vnd.oasis.opendocument.text', {compression:"STORE"});
        zip.file('META-INF/manifest.xml', `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:version="1.2" manifest:media-type="application/vnd.oasis.opendocument.text"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`);
        zip.file('content.xml', buildOdtContentXml(snap));
        const blob = await zip.generateAsync({type:'blob', mimeType:'application/vnd.oasis.opendocument.text'});
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = fileBase + '.odt'; a.click();
        URL.revokeObjectURL(url);
      } catch(err){
        alert('ODT export needs an internet connection the first time (to load the zip library). Please check your connection and try again.');
        console.error(err);
      } finally {
        btn.textContent = orig; btn.disabled = false;
      }
    };

    document.getElementById('mls-mode-program').onclick = ()=>{ setMlsMode(mlsDay, 'program'); renderMlsDay(); };
    document.getElementById('mls-mode-freeform').onclick = ()=>{ setMlsMode(mlsDay, 'freeform'); renderMlsDay(); };

    const monthBtn = document.getElementById('mls-month-btn');
    if (monthBtn) monthBtn.addEventListener('click', shareMyMonth);
    const bookBtn = document.getElementById('mls-booklet-btn');
    if (bookBtn) bookBtn.addEventListener('click', saveBooklet);
    const ppBtn = document.getElementById('mls-guest-program-btn');
    if (ppBtn) ppBtn.addEventListener('click', openProgramPicker);
    const bkBtn = document.getElementById('mls-backup-btn');
    if (bkBtn) bkBtn.addEventListener('click', backupGuestLog);
    const rsBtn = document.getElementById('mls-restore-btn'), rsFile = document.getElementById('mls-restore-file');
    if (rsBtn && rsFile){
      rsBtn.addEventListener('click', () => rsFile.click());
      rsFile.addEventListener('change', () => { if (rsFile.files[0]) restoreGuestLog(rsFile.files[0]); rsFile.value = ''; });
    }
    const moveBtn = document.getElementById('mls-guest-move-btn');
    if (moveBtn) moveBtn.addEventListener('click', moveGuestHistoryToAccount);
    const joinLink = document.getElementById('mls-guest-join');
    if (joinLink) joinLink.addEventListener('click', e => { e.preventDefault(); if (window.bnbEnterGym) window.bnbEnterGym('signup'); });

    document.getElementById('mls-history-clear-btn').addEventListener('click', ()=>{
      const member = mlsOwner();
      if (!member) return;
      if (!confirm("Clear all of your saved session history? This can't be undone.")) return;
      saveMlsHistoryArr(loadMlsHistory().filter(h=>h.memberId!==member.id));
      renderMlsHistoryTable();
      renderMlsGraphOptions();
      renderMlsGraph();
    });

    document.getElementById('mls-graph-exercise').addEventListener('change', renderMlsGraph);
  }

  // Read-only cross-module export — lets the Coach Dashboard's Client
  // Progress panel chart a specific member's logged exercise loads without
  // duplicating the history storage or its parsing logic. Mirrors exactly
  // what renderMlsGraph() already computes for the member's own view above.
  window.BNB_MLS = {
    getExerciseNames: function(memberId){
      const names = {};
      loadMlsHistory().filter(h=>h.memberId===memberId).forEach(h=>{
        (h.exercises||[]).forEach(ex=>{ if ((ex.name||'').trim()) names[ex.name.trim()] = true; });
      });
      return Object.keys(names).sort();
    },
    getExerciseSeries: function(memberId, exerciseName){
      const history = loadMlsHistory().filter(h=>h.memberId===memberId).sort((a,b)=> a.dateIso.localeCompare(b.dateIso));
      const points = [];
      history.forEach(h=>{
        (h.exercises||[]).forEach(ex=>{
          if ((ex.name||'').trim().toLowerCase() !== (exerciseName||'').trim().toLowerCase()) return;
          let maxWt = null;
          (ex.sets||[]).forEach(s=>{
            const n = parseFloat(s.wt);
            if (!isNaN(n) && (maxWt===null || n>maxWt)) maxWt = n;
          });
          if (maxWt !== null) points.push({ date: h.dateIso, wt: maxWt });
        });
      });
      return points;
    },
    // Read-only — used by the Coach Dashboard's "Today's Program" marker
    // to compare a member's assigned exercises for a given date against
    // what they actually logged. Returns null if nothing was logged that
    // day; otherwise the session's mode ('program' or 'freeform') plus
    // its exercises, so the caller can tell a real name-match apart from
    // a freeform entry that was never tied to the assigned program.
    getLoggedExercisesForDate: function(memberId, dateIso){
      const row = loadMlsHistory().find(h => h.memberId === memberId && h.dateIso === dateIso);
      return row ? { mode: row.mode, exercises: row.exercises || [] } : null;
    }
  };

  function parseWorkoutText(text){
    const variants = [];
    let cur = null;
    const tidyHeading = h => {
      const t = h.replace(/:\s*$/, '').replace(/^i?f\s+your\s+goal\s+is\s+/i, '').trim();
      return t.charAt(0).toUpperCase() + t.slice(1);
    };
    let block = '';
    String(text || '').split(/\r?\n/).forEach(raw => {
      let line = raw.replace(/^\s*(?:[-*•▪◦]|\d+[.)])\s*/, '').trim();
      if (!line) return;
      if (/:\s*$/.test(line)){
        // "Block A:", "A:", "Superset 1:", "Circuit 2:" start a block in
        // the current version; any other heading starts a new version.
        const bn = blockHeadingName(line.replace(/:\s*$/, ''));
        if (bn){
          if (!cur){ cur = { name: 'Workout', exercises: [] }; variants.push(cur); }
          block = bn;
          return;
        }
        cur = { name: tidyHeading(line), exercises: [] }; variants.push(cur); block = ''; return;
      }
      // "A1. Back Squat" / "B2) RDL": Block A / Block B, prefix dropped.
      const ab = line.match(/^([A-Z])(\d{1,2})\s*[.):-]\s*(.+)$/);
      if (ab){ block = 'Block ' + ab[1]; line = ab[3].trim(); }
      let name = line, presc = '';
      const colon = line.match(/^(.+?)\s*(?::|\s[–—-]\s)\s*(.+)$/);
      const inline = line.match(/^(.*?[a-z)])\s+(\d+\s*[x×*]\s*\S.*)$/i);
      if (colon){ name = colon[1]; presc = colon[2]; }
      else if (inline){ name = inline[1]; presc = inline[2]; }
      const m = presc.match(/(\d+)\s*[x×*]\s*\d/) || presc.match(/(\d+)\s*sets?\b/i);
      const sets = Math.min(Math.max(m ? parseInt(m[1], 10) : 3, 1), 10);
      if (!cur){ cur = { name: 'Workout', exercises: [] }; variants.push(cur); }
      cur.exercises.push({ name: name.trim().slice(0, 120), presc: presc.trim().slice(0, 200), sets, block });
    });
    return variants.filter(v => v.exercises.length);
  }

  /* Blocks inside a version: each exercise row carries `block` (its block's
     name, '' when the version isn't split). Consecutive rows with the same
     name make one block — the "Insert block here" breaks in the editor.
     Names like "Block A", "B", "Superset 2" give the A1, A2… labels. */
  function blockHeadingName(text){
    const t = String(text || '').trim();
    const m = t.match(/^(block|superset|circuit|part|section|round)\s*([a-z]|\d{1,2})$/i);
    if (m) return m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase() + ' ' + m[2].toUpperCase();
    if (/^[a-z]$/i.test(t)) return 'Block ' + t.toUpperCase();
    // Named sections of one workout, not alternative versions of it.
    if (/^(warm[\s-]?up|cool[\s-]?down|finisher|core|conditioning|mobility|activation|accessor(y|ies)|main( lifts?| sets?)?|metcon|wod|cardio|abs)$/i.test(t)){
      return t.charAt(0).toUpperCase() + t.slice(1);
    }
    return '';
  }
  // "Block A", "B", "Superset 2", or a longer name ending in one of those
  // ("Leg day — Block A") → "A" / "B" / "2".
  function blockToken(name){
    const t = String(name || '').trim();
    const m = t.match(/^(?:(?:block|superset|circuit|part|section|round)\s*)?([a-z]|\d{1,2})$/i) ||
              t.match(/(?:^|\s)(?:block|superset|circuit|part|section|round)\s+([a-z]|\d{1,2})$/i);
    return m ? m[1].toUpperCase() : '';
  }
  // One exercise as editor fields. Already structured: filled out with any
  // missing fields. Saved from text ({ name, presc, sets }): "3 x 8 @ 80kg,
  // rest 90s" splits into Sets 3 / Reps 8 / Load 80kg / Rest 90s, anything
  // else stays in Reps. A line whose "3 * 15" ended up in the name (saved
  // before "*" was understood) is split back out first.
  function structuredExercise(ex){
    const base = { name:'', sets:'', reps:'', load:'', rest:'', tempo:'', equipment:'', alternates:'', block:'' };
    if (ex && 'reps' in ex){
      const out = Object.assign(base, ex);
      delete out.presc;
      return out;
    }
    let name = String((ex && ex.name) || '').trim(), presc = String((ex && ex.presc) || '').trim();
    if (!presc){
      const re = parseWorkoutText(name)[0];
      if (re && re.exercises[0] && re.exercises[0].presc){ name = re.exercises[0].name; presc = re.exercises[0].presc; }
    }
    const out = Object.assign(base, { name, block: (ex && ex.block) || '' });
    let rest = presc;
    const restM = rest.match(/,?\s*rest\s*:?\s*(\d+(?:\.\d+)?(?:\s*[-–]\s*\d+)?\s*(?:s|secs?|seconds?|m|mins?|minutes?)\b)/i) ||
                  rest.match(/,?\s*(\d+(?:\.\d+)?(?:\s*[-–]\s*\d+)?\s*(?:s|secs?|seconds?|mins?|minutes?))\s+rest\b/i);
    if (restM){ out.rest = restM[1].trim(); rest = rest.replace(restM[0], ''); }
    const loadM = rest.match(/\s*@\s*(\d+(?:\.\d+)?\s*(?:kg|kgs|lbs?|%)?)/i) || rest.match(/\s+(\d+(?:\.\d+)?\s*(?:kg|kgs|lbs?))\b/i);
    if (loadM){ out.load = loadM[1].trim(); rest = rest.replace(loadM[0], ''); }
    const sx = rest.match(/^\s*(\d+)\s*[x×*]\s*(.+)$/i);
    if (sx){ out.sets = sx[1]; out.reps = sx[2].trim(); }
    else {
      const sm = rest.match(/(\d+)\s*sets?\b/i);
      out.sets = sm ? sm[1] : String((ex && ex.sets) || '');
      out.reps = rest.trim();
    }
    out.reps = out.reps.replace(/[,;]\s*$/, '').replace(/^\((.*)\)$/, '$1').trim();
    return out;
  }
  // Freeform: a heading where a block starts (group set by a split workout
  // or the program's blocks).
  function freeformGroupHead(list, eIdx){
    const g = list[eIdx].group;
    if (!g || (eIdx > 0 && list[eIdx - 1].group === g)) return null;
    const h = document.createElement('div');
    h.className = 'ff-group-head';
    h.textContent = g;
    return h;
  }

  /* Summary for a list of rows (a version, a block, a day):
       exercises — rows with a name.
       sets      — the Sets fields added up (blank, e.g. a hold, is 1).
       rest      — each row's Rest × its sets, counting the rest after the
                   last set too (the move to the next exercise). With no
                   Rest set: 2½ min for 1–5 reps, 90 s for 6–12, 60 s for
                   13+ or timed/distance work.
       minutes   — work + rest. Work per set is reps × the tempo's seconds
                   (3-1-1 or 3010 = 5 s / 4 s; X = 1 s) or ~3 s a rep, the
                   time written in for timed work ("60s"), or ~45 s for
                   distance ("24m"). A rep counts for 20 s at most. */
  function workoutStats(variant){
    let exercises = 0, sets = 0, restSec = 0, seconds = 0;
    const secs = (num, unit) => num * (/^m/i.test(unit) ? 60 : 1);
    (variant.exercises || []).map(structuredExercise).forEach(ex => {
      if (!String(ex.name).trim()) return;
      exercises++;
      const n = Math.min(parseInt(ex.sets, 10) || 1, 10);
      sets += n;
      const r = String(ex.reps || '').toLowerCase().trim();
      const timeM = r.match(/^(\d+(?:\.\d+)?)(?:\s*[-–]\s*(\d+(?:\.\d+)?))?\s*(s|secs?|seconds?|mins?|minutes?)\b/);
      const distM = r.match(/^(\d+(?:\.\d+)?)\s*(m|meters?|metres?|yd|yards?|km)\b/);
      const repM = r.match(/^(\d+)(?:\s*[-–]\s*(\d+))?/);
      const tempoText = String(ex.tempo || '').trim();
      const phases = /^[\dx]{3,4}$/i.test(tempoText) ? tempoText.split('') : tempoText.split(/[-–\/\s]+/);
      const tempoSec = Math.min(phases.map(t => /^x$/i.test(t.trim()) ? 1 : parseFloat(t)).filter(x => x >= 0).reduce((a, b) => a + b, 0), 20);
      let repsPerSet = null, workSec;
      if (timeM) workSec = secs(timeM[2] ? (parseFloat(timeM[1]) + parseFloat(timeM[2])) / 2 : parseFloat(timeM[1]), timeM[3]);
      else if (distM) workSec = 45;
      else if (repM){
        repsPerSet = repM[2] ? (parseInt(repM[1], 10) + parseInt(repM[2], 10)) / 2 : parseInt(repM[1], 10);
        workSec = repsPerSet * (tempoSec || 3);
      } else workSec = 30;
      const restM = String(ex.rest || '').toLowerCase().match(/(\d+(?:\.\d+)?)(?:\s*[-–]\s*(\d+(?:\.\d+)?))?\s*(s|secs?|seconds?|m|mins?|minutes?|'|")?/);
      const rest = restM ? secs(restM[2] ? (parseFloat(restM[1]) + parseFloat(restM[2])) / 2 : parseFloat(restM[1]), restM[3] === "'" ? 'm' : (restM[3] || (parseFloat(restM[1]) <= 5 ? 'm' : 's')))
        : repsPerSet === null ? 60 : repsPerSet <= 5 ? 150 : repsPerSet <= 12 ? 90 : 60;
      restSec += n * rest;
      seconds += n * (workSec + rest);
    });
    return { exercises, sets, restMinutes: Math.round(restSec / 60), minutes: Math.round(seconds / 60) };
  }
  // "9 exercises · 29 sets · ≈ 57 min · ≈ 31 min rest"
  function workoutStatsText(st){
    return st.exercises + ' exercise' + (st.exercises === 1 ? '' : 's') + ' · ' + st.sets + ' set' + (st.sets === 1 ? '' : 's') +
      ' · ≈ ' + st.minutes + ' min · ≈ ' + st.restMinutes + ' min rest';
  }
  // One short line for client-facing day views; nothing on a rest day.
  function dayStatsLine(blocks){
    const st = workoutStats({ exercises: (blocks || []).flatMap(b => b.exercises || []) });
    return st.exercises ? '<div class="day-stats-line">' + workoutStatsText(st) + '</div>' : '';
  }
  // Today's workout from the program, for the member Today card
  // (js/bells-n-barz-today.js).
  window.BNB_TRAINING = {
    today(){
      const idx = new Date().getDay();
      const day = DAY_ORDER[idx === 0 ? 6 : idx - 1];
      const blocks = programData[day] || [];
      const meta = DAY_META[day] || {};
      return { day, title: meta.title || '', duration: meta.duration || '',
        exercises: blocks.flatMap(b => (b.exercises || []).map(e => splitAltFromName(e.name).name)).filter(Boolean) };
    },
    // The signed-in member's (or guest's) saved sessions, for the streak strip.
    history(){ const m = mlsOwner(); return m ? memberHistory(m) : null; },
    // JS weekday numbers (0 = Sunday) the program has exercises on, for the week card.
    plannedDays(){
      return DAY_ORDER.map((d, i) => ((programData[d] || []).some(b => (b.exercises || []).length) ? (i + 1) % 7 : -1)).filter(n => n >= 0);
    }
  };

  // Shared with js/bells-n-barz-coach.js (staff.html only), which runs after
  // this file. programData and mlsDay change, so they're getters/setters.
  // The pointer is local to this browser. Set data stays in the logger.
  const resumeKey=()=>'bnb-resume-v1:'+mlsOwner().id;
  function resumeDay(){
    try{
      const entry=JSON.parse(localStorage.getItem(resumeKey()));
      if(entry?.date===localIsoDate() && DAY_ORDER.includes(entry.day) &&
         entry.mode===getMlsMode(entry.day) &&
         snapshotMlsDay(entry.day).blocks.some(b=>b.exercises.some(e=>e.sets.some(s=>s.done))))return entry.day;
    }catch{}
    return null;
  }
  document.getElementById('mls-blocks')?.addEventListener('change',event=>{
    if(!event.target.matches('.ls-set input[type=checkbox]'))return;
    try{
      if(event.target.checked)localStorage.setItem(resumeKey(),JSON.stringify({
        date:localIsoDate(),day:mlsDay,mode:getMlsMode(mlsDay)
      }));
    }catch{}
  },true);
  document.getElementById('mls-finish')?.addEventListener('click',()=>{
    try{if(resumeDay()===mlsDay)localStorage.removeItem(resumeKey())}catch{}
  });
  window.BNB_TC = {
    isFreeformDay:day=>getMlsMode(day)==='freeform',
    resumeDay,
    resumeHomeDay(day){
      flushHistoryTimer();
      mlsDay=day;
      renderMlsDayTabs();
      renderMlsDay();
    },
    // Home "Today's workout" / Recovery (js/performance.js): open a day in the
    // log, optionally with a custom list of blocks added as a freeform workout.
    canStartRecovery(day){
      if(!DAY_ORDER.includes(day))return false;
      if(mlsStore[mlsFreeformKey(day)])return false;
      return !(programData[day]||[]).some((b,bi)=>(b.exercises||[]).some((ex,ei)=>
        !!mlsStore[mlsKey(day,bi,ei,'swap')]||Array.from({length:Math.min(100,parseInt(ex.sets,10)||3)},(_,si)=>si).some(si=>
          ['done','wt','reps','rir','type'].some(field=>!!mlsStore[mlsKey(day,bi,ei,si,field)]))));
    },
    openHomeDay(day, custom){
      if(!DAY_ORDER.includes(day))return false;
      flushHistoryTimer();
      const key=mlsFreeformKey(day);
      if(custom){
        const prior=mlsStore[key]?getMlsFreeformExercises(day).filter(e=>e.name||e.sets.some(x=>x.wt||x.reps||x.done)):[];
        if(custom.length && prior.length && !confirm('Add these exercises to your existing freeform workout? Your logged sets will stay in place.'))return false;
        const fresh=freeformFromProgram(day,null,{[day]:custom});
        const list=prior.concat(fresh);
        mlsStore[key]=JSON.stringify(list.length?list:[blankMlsFreeformExercise()]);
      }
      mlsDay=day;
      // Opening a screen is not a logged session.
      mlsStore[mlsModeKey(day)]=custom?'freeform':'program';
      renderMlsDayTabs();renderMlsDay();return true;
    },
    DEFAULT_PROGRAM, DAY_META, DAY_ORDER, clone, prescString, metaLine, renderAllPerform, renderTodayProgram, esc, ensureJsPdf, drawPdfStar, drawPdfSetChips, splitAltFromName, freeformFromProgram, buildAltPicker, buildFreeformNameRow, programExName, fillProgramExHead, localIsoDate, startRest, slugify, buildSessionMarkdown, buildSessionText, downloadTextFile, getMlsMode, setMlsMode, getMlsFreeformExercises, saveMlsFreeformExercises, refreshMlsHistoryFromSupabase, renderMlsDayTabs, renderMlsDay, liftKey, memberHistory, bestsFrom, parseWorkoutText, blockToken, structuredExercise, freeformGroupHead, workoutStats,
    get programData(){ return programData; }, set programData(v){ programData = v; },
    get mlsDay(){ return mlsDay; }, set mlsDay(v){ mlsDay = v; }
  };

  /* -------------------------------- INIT ---------------------------------- */
  // The coach's parts (Program Builder, coach Live Session, Workouts to Try)
  // are in js/bells-n-barz-coach.js, loaded on staff.html only.
  renderAllPerform();
  renderTodayProgram();
  renderMlsDayTabs();
  renderMlsDay();
  wireMlsOnce();

})();

