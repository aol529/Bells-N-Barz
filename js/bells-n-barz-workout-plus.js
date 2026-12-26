/* =========================================================================
   BELLE'S N' BARZ — WORKOUT PLUS
   The member Live Session's gym-floor helpers, matching the Android app (3.1):
     - Last time + a suggested weight and reps for each exercise (double
       progression: reach the top of the rep range, then add weight), the
       plates per side for bar lifts, and a Fill sets button. Ticking an
       empty set logs the suggestion.
     - How-to guides from exercise_guides (sql/105): muscles, cues, the usual
       mistake and a video. Admins and coaches (trainer) edit them in place.
     - Finish workout: time, sets, kg moved, records, and a picture to share.
     - Rest over: a system notification when the tab is in the background,
       and the screen kept awake while logging.
   Loaded after lift-tools.js and before training-core.js, which calls in.
   ========================================================================= */
(function(){
  const UI = window.BNB_UI, L = window.BNB_LIFT;
  const esc = UI.esc;

  /* ---------------- SUGGESTIONS ---------------- */
  const RANGE = /(\d+)\s*[–-]\s*(\d+)/, TIMED = /sec|min|\bs\b/i;
  function step(w){ return w < 10 ? 1 : 2.5; }
  function suggest(last, reps){
    if (!last) return null;
    reps = String(reps || '');
    if (TIMED.test(reps)) return { wt: last.wt, reps: null, why: 'Same weight as last time' };
    const r = reps.match(RANGE), one = reps.match(/\d+/);
    const lo = r ? +r[1] : (one ? +one[0] : null), hi = r ? +r[2] : lo;
    if (lo == null) return { wt: last.wt, reps: last.reps, why: 'Match last time, then beat it' };
    if (last.reps >= hi) return { wt: last.wt + step(last.wt), reps: lo, why: 'You hit ' + hi + ' reps last time. Add weight.' };
    const next = Math.min(hi, Math.max(lo, last.reps + 1));
    return { wt: last.wt, reps: next, why: 'Same weight, go for ' + next + ' reps' };
  }
  const BARBELL = /barbell|bench press|squat|deadlift|overhead press|military press|bent.over row|hip thrust|\bRDL\b/i;
  const NOT_BAR = /dumbbell|\bDB\b|goblet|kettlebell|\bKB\b|machine|smith|cable|band|split squat|cossack|sumo squat|deep squat|landmine|bodyweight|jump/i;
  function onBar(name){ return BARBELL.test(name) && !NOT_BAR.test(name); }
  function platesLine(name, wt){
    if (!onBar(name) || !(wt > 20) || !window.BNB_PLATES || (window.BNB_MORE && window.BNB_MORE.unit() === 'lb')) return '';
    const p = window.BNB_PLATES.platesFor(wt, 20, [25, 20, 15, 10, 5, 2.5, 1.25]);
    return p && p.plates.length && !p.left ? 'Each side: ' + p.plates.join(' + ') : '';
  }

  /* The best set of the latest earlier session of this lift. history is the
     member's sessions before today; key() is training-core's liftKey. */
  function lastSession(history, key, name){
    const k = key(name || '');
    if (!k) return null;
    const sorted = history.slice().sort((a, b) => b.dateIso < a.dateIso ? -1 : 1);
    for (const h of sorted){
      const ex = (h.exercises || []).find(e => key(e.name || '') === k);
      if (!ex) continue;
      let best = null, bestScore = -1;
      (ex.sets || []).forEach(s => {
        if (s && s.type === 'w') return; // warm-ups don't set the bar
        const wt = L.parseWt(s.wt), reps = L.parseReps(s.reps) || 1;
        if (wt == null || wt <= 0) return;
        const score = wt * (1 + reps / 30);
        if (score > bestScore){ bestScore = score; best = { wt, reps, date: h.dateIso }; }
      });
      if (best) return best;
    }
    return null;
  }

  function prettyDate(iso){
    try { return new Date(iso + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }); }
    catch(e){ return iso; }
  }

  /* Adds "Last time" and "Try …" under an exercise; returns the suggestion
     (or null) so the set rows can show it and log it. */
  // Logger comparisons use confirmed weighted sets. Old logs without a
  // completion flag can supply a baseline, but never trigger a load increase.
  function weighted(set){
    if(!set||set.done===false||set.type==='w')return null;
    const raw=String(set.wt||'').trim();
    if(!/^\d+(?:[.,]\d+)?(?:\s*kg)?$/i.test(raw)||
       !/^\d+$/.test(String(set.reps||'').trim()))return null;
    const wt=L.parseWt(raw),reps=L.parseReps(set.reps);
    return wt>0&&Number.isFinite(wt)&&reps>0?{wt,reps}:null;
  }
  function topSet(sets){
    return sets.reduce((best,s)=>!best||s.wt>best.wt||(s.wt===best.wt&&s.reps>best.reps)?s:best,null);
  }
  function baseline(history,key,name){
    const id=key(name||'');
    if(!id)return null;
    const sessions=[];
    for(const h of history){
      const raw=(h.exercises||[]).filter(ex=>key(ex.name||'')===id)
        .flatMap(ex=>ex.sets||[]).filter(s=>s&&s.type!=='w');
      const sets=raw.map(weighted).filter(Boolean);
      if(sets.length)sessions.push({date:h.dateIso,sets,raw});
    }
    if(!sessions.length)return null;
    sessions.sort((a,b)=>b.date.localeCompare(a.date));
    const last=sessions[0],all=sessions.flatMap(s=>s.sets);
    return {...last,top:topSet(last.sets),record:topSet(all),all};
  }
  function progression(base,prescription,count){
    const range=String(prescription||'').trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
    if(!range)return null;
    const lo=Number(range[1]),hi=Number(range[2]||lo);
    if(!lo||hi<lo||!Number.isSafeInteger(hi))return null;
    const {raw,sets,top}=base;
    const ready=count>0&&raw.length>=count&&sets.length===raw.length&&
      raw.every(s=>s.done===true&&!s.type)&&sets.every(s=>s.wt===top.wt&&s.reps>=hi);
    if(ready)return {wt:top.wt+step(top.wt),reps:lo,
      why:'All '+sets.length+' working sets reached '+hi+' reps. Try the next load at '+lo+' reps.'};
    if(sets.some(s=>s.wt!==top.wt))return null;
    const low=Math.min(...sets.map(s=>s.reps));
    const target=Math.min(hi,low+1);
    return {wt:top.wt,reps:target,why:low<hi?'Keep the load and build from your lowest set of '+low+' reps.':
      'Repeat the target until all planned working sets are confirmed.'};
  }
  // Conservative review: compare full, ordinary sets at one load on distinct dates.
  // Never infer readiness from a best set, incomplete row, or missing effort information.
  function progressionReview(history,key,name,prescription,count,today=new Date()){
    const text=String(prescription||'').trim();
    const hold=/\b(?:hold|hang|wall sit|horse stance|plank)\b/i.test(name);
    const range=text.match(hold?/^(\d+)(?:\s*[-–]\s*(\d+))?\s*(?:s|sec|secs|seconds)$/i:/^(\d+)(?:\s*[-–]\s*(\d+))?(?:\s*(?:\/|per\s+|each\s+)?\s*(?:side|leg|arm|each))?$/i);
    const no=(kind,why)=>({kind,why});
    if(!range||!Number.isInteger(count)||count<1||count>30||
       (!hold&&/jump|plyometric|explosive|\bfast\b|speed work|push press|swing/i.test(name)))
      return no('manual','Use the original prescription; this scheme needs a manual review.');
    const lo=Number(range[1]),hi=Number(range[2]||lo);
    if(lo<1||hi<lo||hi>(hold?300:50))return no('manual','Use the original prescription; this scheme needs a manual review.');
    const id=key(name||''); if(!id)return no('manual','Use the original prescription; this scheme needs a manual review.');
    const dateKey=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
    const cutoff=new Date(today);cutoff.setDate(cutoff.getDate()-42);
    const from=dateKey(cutoff),to=dateKey(today),dates=new Map();
    for(const h of history){
      if(!/^\d{4}-\d{2}-\d{2}$/.test(h.dateIso||'')||h.dateIso<from||h.dateIso>=to)continue;
      for(const ex of h.exercises||[]){
        if(key(ex.name||'')!==id)continue;
        const raw=(ex.sets||[]).filter(s=>s&&s.type!=='w');
        if(!raw.length)continue;
        const list=dates.get(h.dateIso)||[];
        list.push({raw,presc:String(ex.presc||'')}); dates.set(h.dateIso,list);
      }
    }
    const sessions=[...dates].sort((a,b)=>b[0].localeCompare(a[0])).slice(0,3);
    if(!sessions.length)return no('insufficient','Log completed working sets before reviewing progression.');
    const parse=([date,entries])=>{
      if(entries.length!==1)return null; // multiple sessions on one date are ambiguous
      const {raw,presc}=entries[0];
      if(raw.length!==count||raw.some(s=>s.done!==true||s.type))return null;
      // A hold must have a logged duration prescription; never reinterpret historical reps as seconds.
      if(hold&&!/\b(?:s|sec|secs|seconds)\b/i.test(presc))return null;
      if(!hold&&/\b(?:s|sec|secs|seconds|min|minutes)\b/i.test(presc))return null;
      const sets=raw.map(s=>{
        const weight=String(s.wt??'').trim(), reps=String(s.reps??'').trim();
        const bw=/^(?:bw|bodyweight)$/i.test(weight)||(hold&&weight==='');
        if((!bw&&!/^\d+(?:[.,]\d+)?(?:\s*kg)?$/i.test(weight))||!/^\d+$/.test(reps))return null;
        const wt=bw?0:Number(weight.replace(/\s*kg$/i,'').replace(',','.'));
        const n=Number(reps), rir=String(s.rir??'').trim();
        return Number.isFinite(wt)&&wt>=0&&n>0&&n<=(hold?600:100)?{wt,n,rir:/^[0-4]$/.test(rir)?Number(rir):null}:null;
      });
      if(sets.some(s=>!s)||sets.some(s=>s.wt!==sets[0].wt))return null;
      return {date,wt:sets[0].wt,low:Math.min(...sets.map(s=>s.n)),fresh:!sets.some(s=>s.rir!==null&&s.rir<2)};
    };
    const [last,prior,third]=sessions.map(parse);
    if(!last)return no('manual','Latest sets are incomplete, mixed-load, or not comparable. Review manually.');
    const same=s=>s&&s.wt===last.wt;
    const comparable= same(prior);
    // Last time's numbers again: also what an increase falls back to when it is paused.
    const repeat=why=>({kind:'maintain',why,...(last.wt>0?{wt:last.wt,reps:Math.min(hi,Math.max(lo,last.low))}:{})});
    if(last.low<lo){
      if(comparable&&prior.low<lo){
        return no(same(third)&&third.low<lo?'deload':'reduce',same(third)&&third.low<lo?
          'Short of the range three times running. Consider a lighter week.':
          'Short of the range twice running. Consider less weight or fewer sets.');
      }
      return repeat('Short of the range last time. Same weight, aim for the bottom of it.');
    }
    if(hold){
      if(hi>lo&&last.low<hi&&comparable&&prior.low>=last.low){
        const n=Math.min(hi,last.low+5);
        return no('duration','Try '+n+' seconds if the last holds felt steady.');
      }
      return no('maintain','Repeat the same hold, steady to the end.');
    }
    if(last.low>=hi){
      if(comparable&&prior.low>=hi&&last.fresh&&prior.fresh&&last.wt>0){
        return {kind:'load',why:'Top of the range twice running. Add a little weight.',wt:last.wt+step(last.wt),reps:lo,keep:{wt:last.wt,reps:hi}};
      }
      return repeat(last.fresh?'Top of the range. Do it once more, then add weight.':'Last time was hard. Repeat it before adding more.');
    }
    if(last.fresh){
      const n=Math.min(hi,last.low+1);
      if(last.wt>0)return {kind:'reps',why:'Same weight, one more rep than your lowest set.',wt:last.wt,reps:n,keep:{wt:last.wt,reps:last.low}};
      return no('reps','Try '+n+' reps this time.');
    }
    return repeat('Last time was hard. Repeat it before adding more.');
  }
  function compare(exDiv,name,reps,history,key,onFill,count){
    const base=baseline(history,key,name);
    const rawReview=progressionReview(history,key,name,reps,count);
    const intel=window.BNB_RECOVERY_INTEL;
    const cycle=window.BNB_PERIODIZATION;
    const gated=()=>{const re=intel?intel.gate(rawReview,intel.current(history)):rawReview;return cycle?cycle.gate(re,cycle.current()):re};
    const review=gated(),quiet=review.kind==='manual'||review.kind==='insufficient';
    if(!base&&quiet)return null;
    // No target of its own (mixed loads, 'each side' schemes, a missed range): last time's top set, never an increase.
    const plan=review.wt!=null?review:base?{wt:base.top.wt,reps:base.top.reps,why:review.why}:null;
    const fmt=s=>L.fmtW(s.wt)+' × '+s.reps;
    const box=document.createElement('div');
    box.className='wp-extras lift-compare';
    const notes=[quiet?'Same as your top set last time.':review.why,plan&&platesLine(name,plan.wt)].filter(Boolean).join(' · ');
    const status={load:'Consider more load',reps:'Consider more reps',duration:'Consider longer holds',maintain:'Maintain',reduce:'Review load',deload:'Review deload',manual:'Repeat last time',insufficient:'Repeat last time'}[review.kind];
    box.innerHTML='<details><summary>Progression · '+esc(status)+(base?' · '+esc(fmt(base.top)):'')+'</summary>'+
      (base?'<div>'+esc(prettyDate(base.date))+' · '+esc(base.sets.map(fmt).join(' / '))+'</div>'+
      '<div>Previous best · '+esc(fmt(base.record))+'</div>':'')+'<p>'+esc(notes)+'</p></details>'+
      (plan?'<div class="wp-try"><b>Try '+esc(fmt(plan))+'</b><button type="button" class="btn2 wp-fill">Fill sets</button></div>':'')+
      '<output aria-live="polite"></output>';
    if(plan)box.querySelector('.wp-fill').onclick=()=>{
      // Re-check on click in case the diary changed in another tab or the date rolled over.
      if(gated().kind!==review.kind){
        box.querySelector('.wp-fill').disabled=true;
        box.querySelector('.wp-try b').textContent='Recovery or cycle changed · review before progressing';
        return;
      }
      onFill(plan);
    };
    exDiv.appendChild(box);
    const output=box.querySelector('output');
    function refresh(){
      const sets=[];
      for(const row of exDiv.querySelectorAll('.ls-set')){
        if(!row.querySelector('input[type=checkbox]')?.checked||row.querySelector('.wm-type-w'))continue;
        const [weight,reps]=row.querySelectorAll('input[type=text]');
        if(!weight||!reps)continue;
        const wt=window.BNB_MORE?.fromInput(weight.value)??weight.value;
        const set=weighted({wt,reps:reps.value});
        if(set)sets.push(set);
      }
      const today=topSet(sets);
      const delta=today&&base?comparison(base,today):'';
      const text=today&&base?'Today · '+fmt(today)+' · '+delta:'';
      if(output.textContent!==text)output.textContent=text;
      output.classList.toggle('lift-record',delta.includes('PR'));
    }
    exDiv.addEventListener('change',refresh);
    exDiv.addEventListener('input',refresh);
    exDiv.addEventListener('click',e=>{if(e.target.closest('.wm-type'))refresh()});
    queueMicrotask(refresh);
    return plan;
  }
  function comparison(base,today){
    // Compare at display precision to avoid lb conversion round-trip records.
    const same=s=>L.fmtW(s.wt)===L.fmtW(today.wt);
    const delta=today.wt-base.top.wt;
    let result;
    if(same(base.top)){
      const diff=today.reps-base.top.reps;
      result=diff?(diff>0?'+':'−')+Math.abs(diff)+' rep'+(Math.abs(diff)===1?'':'s'):'Matched last';
    }else result=(delta>0?'+':'−')+L.fmtW(Math.abs(delta))+' vs last';
    const previous=base.all.filter(same);
    if(today.wt>base.record.wt&&!same(base.record))result+=' · Load PR';
    else if(previous.length&&previous.every(s=>today.reps>s.reps))result+=' · Rep PR';
    return result;
  }

  function extras(exDiv, name, reps, history, key, onFill, count){
    if(count!==undefined)return compare(exDiv,name,reps,history,key,onFill,count);
    const last = lastSession(history, key, name);
    if (!last) return null;
    const s = suggest(last, reps);
    const box = document.createElement('div');
    box.className = 'wp-extras';
    const plates = platesLine(name, s.wt);
    box.innerHTML = '<div class="wp-last">Last time: ' + esc(L.fmtW(last.wt)) + ' × ' + last.reps + ', ' + esc(prettyDate(last.date)) + '</div>' +
      '<div class="wp-try"><div><b>Try ' + esc(L.fmtW(s.wt)) + (s.reps ? ' × ' + s.reps : '') + '</b>' +
      '<span>' + esc([s.why, plates].filter(Boolean).join(' · ')) + '</span></div>' +
      '<button type="button" class="btn2 wp-fill">Fill sets</button></div>';
    box.querySelector('.wp-fill').onclick = () => onFill(s);
    exDiv.appendChild(box);
    return s;
  }

  /* ---------------- HOW-TO GUIDES ---------------- */
  function guideKey(name){
    return String(name || '').split(' — ')[0].split(' - ')[0].split('(')[0]
      .trim().toLowerCase().replace(/\s+/g, ' ').replace(/s$/, '');
  }
  const starterGuides=index(window.BNB_STARTER_GUIDES||[]);
  let guides = null, loading = null;
  const GUIDE_CACHE = 'bnb-exercise-guides-v1';
  try { const c = JSON.parse(localStorage.getItem(GUIDE_CACHE)); if (Array.isArray(c)) guides = index(c); } catch(e){}
  function index(rows){ const m = new Map(); rows.forEach(r => m.set(guideKey(r.name), r)); return m; }
  // Loads once per page, then redraws the logger so the buttons appear.
  function loadGuides(redraw){
    if (loading || typeof bnbClient === 'undefined') return loading;
    loading = bnbClient.from('exercise_guides').select('id,name,muscles,cues,mistakes,video_url,images').order('name').then(({ data, error }) => {
      if (error){ console.warn('Exercise guides not loaded:', error.message); return; }
      guides = index(data || []);
      try { localStorage.setItem(GUIDE_CACHE, JSON.stringify(data || [])); } catch(e){}
      if (redraw) redraw();
    });
    return loading;
  }
  function canEdit(){
    const me = window.BNB_USERS && window.BNB_USERS.getSelf && window.BNB_USERS.getSelf();
    return !!(me && me.roles && (me.roles.includes('admin') || me.roles.includes('trainer')));
  }
  function ytSearch(name){
    return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(String(name).split('(')[0].trim() + ' exercise tutorial');
  }

  // A small "How to" button in the exercise's header.
  function howToButton(exHead, name, redraw, equipment){
    const input=exHead.querySelector('.cs-freeform-name');
    if (!input && !String(name || '').trim()) return;
    const current=()=>String(input?input.value:name||'').trim();
    const b=document.createElement('button');
    b.type='button'; b.className='wp-howto';
    function sync(){
      const key=guideKey(current()),live=guides?.get(key),starter=starterGuides.get(key);
      const media=window.BNB_MEDIA.mediaFor(live,starter);
      b.hidden=!current();
      b.textContent=media.loop?'▶ Demo':'How to';
      b.setAttribute('aria-label','Exercise guide for '+current());
      b.classList.toggle('wp-howto-pic',!!media.photos.length);
      if(media.photos.length){
        const pic=document.createElement('img');pic.loading='lazy';pic.alt='';pic.src=media.photos[0];b.prepend(pic);
      }
    }
    input?.addEventListener('change',sync);
    input?.addEventListener('input',()=>{b.hidden=!current()});
    exHead.addEventListener('change',sync);
    b.onclick=()=>openGuide(current(),redraw,equipment);
    exHead.append(b);sync();
  }

  function openGuide(name,redraw,equipment){
    const key=guideKey(name),live=guides?.get(key),starter=starterGuides.get(key);
    const g=live||starter;
    if(!g&&canEdit())return editGuide(name,null,redraw);
    const cues=String(g?.cues||'').split('\n').map(c=>c.trim()).filter(Boolean);
    const html='<div class="em-media"></div>'+
      (g?.muscles?'<div class="wp-lbl">Works</div><p><b>'+esc(g.muscles)+'</b></p>':'')+
      (equipment?'<div class="wp-lbl">Equipment</div><p>'+esc(equipment)+'</p>':'')+
      (cues.length?'<div class="wp-lbl">How to</div><ol class="wp-cues">'+cues.map(c=>'<li>'+esc(c)+'</li>').join('')+'</ol>':'')+
      (g?.mistakes?'<div class="wp-lbl">Watch out for</div><p class="wp-muted">'+esc(g.mistakes)+'</p>':'')+
      (!g?'<p>No local guide for this exercise yet.</p>':'')+
      '<p class="wp-actions"><a class="btn2" target="_blank" rel="noopener noreferrer" href="'+esc(ytSearch(name))+'">Search YouTube</a>'+
      (canEdit()?'<button type="button" class="btn2" data-wp-edit>'+(live?'Edit guide':'Add coach guide')+'</button>':'')+'</p>';
    let dispose;
    const m=UI.modal(g?.name||name,html,{wide:true,onClose:()=>dispose?.()});
    dispose=window.BNB_MEDIA.mount(m.body.querySelector('.em-media'),name,window.BNB_MEDIA.mediaFor(live,starter));
    const edit=m.body.querySelector('[data-wp-edit]');
    if(edit)edit.onclick=()=>{m.close();editGuide(name,live||null,redraw)};
  }

  const MAX_PICS = 4, PIC_BUCKET = 'exercise-images';
  // A phone photo, upright and at most 1600 px, as JPEG.
  function shrinkPhoto(file){
    return new Promise((resolve, reject) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(b => b ? resolve(b) : reject(new Error('Could not read that picture.')), 'image/jpeg', 0.85);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That file isn\'t a picture.')); };
      img.src = url;
    });
  }

  function editGuide(name, g, redraw){
    const clean = String(name).split(' — ')[0].split('(')[0].trim();
    const m = UI.modal(g ? 'Edit guide' : 'New guide',
      '<div class="wp-form">' +
      '<label>Exercise name<input type="text" data-f="name" maxlength="120"></label>' +
      '<label>Muscles worked<input type="text" data-f="muscles" maxlength="300"></label>' +
      '<label>Cues, one per line<textarea data-f="cues" rows="5" maxlength="2000"></textarea></label>' +
      '<label>Common mistake<textarea data-f="mistakes" rows="2" maxlength="1000"></textarea></label>' +
      '<label>Video link (https://…)<input type="url" data-f="video_url"></label>' +
      '<div class="wp-lbl">Photos (up to ' + MAX_PICS + ')</div><div class="wp-pics wp-pics-edit" data-pics></div>' +
      '<label class="btn2 wp-addpic">Add a photo<input type="file" accept="image/*" data-addpic hidden></label>' +
      '<p class="wp-err" hidden></p>' +
      '<p class="wp-actions"><button type="button" class="btn2 primary" data-wp-save>Save guide</button> ' +
      (g ? '<button type="button" class="btn2 danger" data-wp-del>Delete</button>' : '') + '</p></div>');
    const f = k => m.body.querySelector('[data-f="' + k + '"]');
    f('name').value = g ? g.name : clean;
    ['muscles', 'cues', 'mistakes', 'video_url'].forEach(k => f(k).value = (g && g[k]) || '');
    const err = m.body.querySelector('.wp-err');
    function fail(msg){ err.textContent = msg; err.hidden = false; }
    // Photos: the guide's own, plus any the coach adds here (uploaded straight away, saved with the guide).
    let pics = ((g && g.images) || []).slice();
    const picsEl = m.body.querySelector('[data-pics]'), addEl = m.body.querySelector('[data-addpic]');
    function drawPics(){
      picsEl.innerHTML = pics.map((u, i) => '<span><img alt="" src="' + esc(u) + '"><button type="button" data-rm="' + i + '" aria-label="Remove photo">×</button></span>').join('') ||
        '<p class="wp-muted">No photos yet.</p>';
      picsEl.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { pics.splice(+b.dataset.rm, 1); drawPics(); });
      addEl.parentElement.style.display = pics.length >= MAX_PICS ? 'none' : '';
    }
    drawPics();
    addEl.onchange = async () => {
      const file = addEl.files && addEl.files[0]; addEl.value = '';
      if (!file) return;
      err.hidden = true; addEl.parentElement.firstChild.textContent = 'Uploading…';
      try {
        const blob = await shrinkPhoto(file);
        const path = 'guide/' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8) + '.jpg';
        const { error } = await bnbClient.storage.from(PIC_BUCKET).upload(path, blob, { contentType: 'image/jpeg' });
        if (error) throw error;
        pics.push(bnbClient.storage.from(PIC_BUCKET).getPublicUrl(path).data.publicUrl);
        drawPics();
      } catch(e){ fail('Couldn\'t upload: ' + (e.message || e)); }
      addEl.parentElement.firstChild.textContent = 'Add a photo';
    };
    async function done(){ loading = null; await loadGuides(); if (redraw) redraw(); m.close(); }
    m.body.querySelector('[data-wp-save]').onclick = async () => {
      const row = { name: f('name').value.trim(), muscles: f('muscles').value.trim(), cues: f('cues').value.trim(),
        mistakes: f('mistakes').value.trim(), video_url: f('video_url').value.trim() || null, images: pics };
      if (!row.name) return fail('Give the exercise a name.');
      if (row.video_url && !/^https:\/\//i.test(row.video_url)) return fail('The video link must start with https://');
      const q = g ? bnbClient.from('exercise_guides').update(row).eq('id', g.id) : bnbClient.from('exercise_guides').insert([row]);
      const { error } = await q;
      if (error) return fail(/duplicate/i.test(error.message) ? 'There is already a guide with that name.' : 'Couldn\'t save: ' + error.message);
      await done();
    };
    const del = m.body.querySelector('[data-wp-del]');
    if (del) del.onclick = async () => {
      if (del.dataset.sure !== '1'){ del.dataset.sure = '1'; del.textContent = 'Tap again to delete'; return; }
      const { error } = await bnbClient.from('exercise_guides').delete().eq('id', g.id);
      if (error) return fail('Couldn\'t delete: ' + error.message);
      await done();
    };
  }

  /* ---------------- SESSION TIME + SCREEN AWAKE ---------------- */
  function today(){ const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function markStart(day){
    try {
      const k = 'bnb-mls-start-' + day, v = localStorage.getItem(k);
      if (!v || v.split('|')[0] !== today()) localStorage.setItem(k, today() + '|' + Date.now());
    } catch(e){}
    wake();
  }
  function startedAt(day){
    try { const v = (localStorage.getItem('bnb-mls-start-' + day) || '').split('|'); return v[0] === today() ? +v[1] : null; } catch(e){ return null; }
  }
  let lock = null, wanted = false;
  async function wake(){
    wanted = true;
    if (lock || !('wakeLock' in navigator) || document.hidden) return;
    try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } catch(e){}
  }
  function sleep(){ wanted = false; if (lock) lock.release().catch(() => {}); lock = null; }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && wanted) wake(); });

  /* Rest over while the member is in another tab or app: a system
     notification, if they allowed alerts (Profile > Alerts). Phones may
     pause a background page, so this is best effort; the Android app's
     alarm is the reliable one. */
  async function restDone(label){
    if (!document.hidden || !('Notification' in window) || Notification.permission !== 'granted') return;
    const opts = { body: 'Next set' + (label ? ': ' + label : '') + '. Get under the bar.', tag: 'bnb-rest', renotify: true, icon: 'icon-192.png', vibrate: [200, 100, 200] };
    try {
      const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
      if (reg && reg.showNotification){ await reg.showNotification('Rest over', opts); return; }
    } catch(e){}
    try { new Notification('Rest over', opts); } catch(e){}
  }

  /* ---------------- FINISH ---------------- */
  function kg(n){
    const lb = window.BNB_MORE && window.BNB_MORE.unit() === 'lb';
    const v = lb ? n * 2.20462 : n;
    return (v >= 1000 ? Math.round(v).toLocaleString('en').replace(/,/g, ' ') : L.fmtKg(v)) + (lb ? ' lb' : ' kg');
  }

  /* exercises: the day's snapshot ({name, sets:[{done,wt,reps}]}); bests:
     training-core's bestsFrom() before today, keyed by key(). */
  function summarize(exercises, bests, key, started){
    let sets = 0, reps = 0, load = 0, count = 0;
    const tops = [];
    exercises.forEach(ex => {
      let any = false, best = null, bestScore = -1;
      (ex.sets || []).forEach(s => {
        if (!s.done || s.type === 'w') return; // warm-ups aren't counted
        any = true; sets++;
        const r = L.parseReps(s.reps) || 0, w = L.parseWt(s.wt) || 0;
        reps += r; load += w * r;
        if (w > 0){ const sc = w * (1 + Math.max(r, 1) / 30); if (sc > bestScore){ bestScore = sc; best = { wt: w, reps: Math.max(r, 1) }; } }
      });
      if (any) count++;
      if (!best) return;
      const prev = bests[key(ex.name || '')];
      const e = L.e1rm(best.wt, best.reps);
      const record = !!prev && (best.wt > prev.wt || (e != null && e > prev.e1 + 0.01));
      tops.push({ name: ex.name, wt: best.wt, reps: best.reps, record, score: bestScore });
    });
    const mins = started ? Math.floor((Date.now() - started) / 60000) : null;
    return { exercises: count, sets, reps, kg: load, minutes: mins >= 1 && mins <= 240 ? mins : null,
      records: tops.filter(t => t.record), tops: tops.sort((a, b) => b.score - a.score) };
  }

  function stats(s){
    return [s.minutes != null ? [Math.floor(s.minutes / 60) + ':' + String(s.minutes % 60).padStart(2, '0'), 'Time'] : null,
      [String(s.exercises), 'Exercises'], [String(s.sets), 'Sets'], [kg(s.kg), 'Moved']].filter(Boolean);
  }

  function finish(s, title, note){
    if (window.BNB_REST) window.BNB_REST.stop();
    sleep();
    if (!s.sets){
      UI.modal('Nothing ticked yet', '<p>Tick each set as you finish it. Then this shows your time, sets, kilos moved and any records.</p>');
      return;
    }
    const line = t => esc(t.name) + ': ' + esc(L.fmtW(t.wt)) + ' × ' + t.reps;
    const others = s.tops.filter(t => !t.record).slice(0, 3);
    const m = UI.modal(s.records.length ? 'Session done. New records.' : 'Session done.',
      '<p class="wp-muted">' + esc(title) + '</p>' +
      '<div class="wp-stats">' + stats(s).map(([v, l]) => '<div><b>' + esc(v) + '</b><span>' + esc(l) + '</span></div>').join('') + '</div>' +
      (s.records.length ? '<div class="wp-lbl">Records</div><p>' + s.records.map(line).join('<br>') + '</p>' : '') +
      (others.length ? '<div class="wp-lbl">Top sets</div><p class="wp-muted">' + others.map(line).join('<br>') + '</p>' : '') +
      '<p class="wp-muted">' + esc(note || 'Saved to your history. Eat, sleep, come back stronger.') + '</p>' +
      '<p class="wp-actions"><button type="button" class="btn2 primary" data-wp-share>Share</button></p>');
    m.body.querySelector('[data-wp-share]').onclick = () => share(s, title);
  }

  /* Draws the session as a 1080 × 1350 picture, then the phone's share
     sheet where there is one, otherwise a download. */
  async function share(s, title){
    const c = document.createElement('canvas');
    c.width = 1080; c.height = 1350;
    const x = c.getContext('2d');
    const gold = '#E8B923', text = '#F2EFE6', muted = '#9A968C';
    try { await document.fonts.ready; } catch(e){}
    const head = '"Oswald", "Arial Narrow", sans-serif', body = '"IBM Plex Sans", Arial, sans-serif';
    function t(str, px, y, size, color, font, weight){ x.font = (weight || 600) + ' ' + size + 'px ' + font; x.fillStyle = color; x.fillText(str, px, y); }
    x.fillStyle = '#111111'; x.fillRect(0, 0, 1080, 1350);
    x.fillStyle = gold; x.fillRect(0, 0, 1080, 14);
    await new Promise(res => {
      const img = new Image();
      img.onload = () => { x.drawImage(img, 80, 90, 120, 120); res(); };
      img.onerror = res;
      img.src = 'icon-192.png';
    });
    t('BELLE\'S N\' BARZ', 230, 170, 64, text, head);
    t(new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase(), 80, 300, 34, muted, body, 500);
    t(String(title).toUpperCase().slice(0, 28), 80, 380, 72, gold, head);
    stats(s).forEach(([v, l], i) => {
      const px = 80 + (i % 2) * 480, y = 540 + Math.floor(i / 2) * 200;
      t(v, px, y, 96, text, head);
      t(l.toUpperCase(), px, y + 50, 30, muted, body, 500);
    });
    let y = 980;
    const lines = s.records.map(r => ['★ ' + r.name + '  ' + L.fmtW(r.wt) + ' × ' + r.reps, gold])
      .concat(s.tops.filter(r => !r.record).map(r => [r.name + '  ' + L.fmtW(r.wt) + ' × ' + r.reps, text]));
    if (lines.length){ t(s.records.length ? 'NEW RECORDS' : 'TOP SETS', 80, y, 30, muted, body, 500); y += 70; }
    lines.slice(0, 4).forEach(([str, col]) => { t(str.slice(0, 42), 80, y, 44, col, body, 500); y += 66; });

    const caption = 'Session done at Belle\'s n\' Barz: ' + s.sets + ' sets, ' + kg(s.kg) + ' moved' +
      (s.records.length ? ', ' + s.records.length + ' new record' + (s.records.length > 1 ? 's' : '') : '') + '.';
    return deliver(c, 'bells-n-barz-session.png', caption);
  }

  /* The month as one 1080 × 1350 picture: sessions, sets, kg moved, a
     calendar with the training days filled in, and the month's records.
     m comes from training-core (monthSummary): { label, year, month,
     days:Set of day numbers, sessions, sets, kg, records:[{name,wt,reps}] }. */
  async function shareMonth(m){
    const c = document.createElement('canvas');
    c.width = 1080; c.height = 1350;
    const x = c.getContext('2d');
    const gold = '#E8B923', text = '#F2EFE6', muted = '#9A968C', dim = '#2A2925';
    try { await document.fonts.ready; } catch(e){}
    const head = '"Oswald", "Arial Narrow", sans-serif', body = '"IBM Plex Sans", Arial, sans-serif';
    function t(str, px, y, size, color, font, weight, align){ x.font = (weight || 600) + ' ' + size + 'px ' + font; x.fillStyle = color; x.textAlign = align || 'left'; x.fillText(str, px, y); }
    x.fillStyle = '#111111'; x.fillRect(0, 0, 1080, 1350);
    x.fillStyle = gold; x.fillRect(0, 0, 1080, 14);
    await new Promise(res => {
      const img = new Image();
      img.onload = () => { x.drawImage(img, 80, 80, 100, 100); res(); };
      img.onerror = res;
      img.src = 'icon-192.png';
    });
    t('BELLE\'S N\' BARZ', 205, 150, 56, text, head);
    t('MY MONTH', 80, 260, 34, muted, body, 500);
    t(String(m.label).toUpperCase(), 80, 340, 76, gold, head);
    [[String(m.sessions), m.sessions === 1 ? 'Session' : 'Sessions'], [String(m.sets), 'Sets'], [kg(m.kg), 'Moved']].forEach(([v, l], i) => {
      const px = 80 + i * 320;
      t(v, px, 470, 84, text, head);
      t(l.toUpperCase(), px, 515, 28, muted, body, 500);
    });
    // Calendar, Monday first.
    const first = new Date(m.year, m.month, 1), daysIn = new Date(m.year, m.month + 1, 0).getDate();
    const lead = (first.getDay() + 6) % 7, cell = 120, gx = 80 + (920 - cell * 7) / 2, gy = 590;
    ['M','T','W','T','F','S','S'].forEach((d, i) => t(d, gx + i * cell + cell / 2, gy, 26, muted, body, 500, 'center'));
    for (let d = 1; d <= daysIn; d++){
      const k = lead + d - 1, cx = gx + (k % 7) * cell + cell / 2, cy = gy + 50 + Math.floor(k / 7) * 78 + 26;
      const on = m.days.has(d);
      x.beginPath(); x.arc(cx, cy, 30, 0, Math.PI * 2); x.fillStyle = on ? gold : dim; x.fill();
      t(String(d), cx, cy + 9, 26, on ? '#111111' : muted, body, on ? 700 : 500, 'center');
    }
    let y = gy + 50 + Math.ceil((lead + daysIn) / 7) * 78 + 70;
    if (m.records.length){
      t('NEW RECORDS', 80, y, 30, muted, body, 500); y += 62;
      m.records.slice(0, Math.max(1, Math.floor((1300 - y) / 60))).forEach(r => {
        t(('★ ' + r.name + '  ' + L.fmtW(r.wt) + ' × ' + r.reps).slice(0, 42), 80, y, 42, gold, body, 500); y += 60;
      });
    }
    x.textAlign = 'left';
    const caption = 'My month at Belle\'s n\' Barz: ' + m.sessions + ' session' + (m.sessions === 1 ? '' : 's') + ', ' + m.sets + ' sets, ' + kg(m.kg) + ' moved' +
      (m.records.length ? ', ' + m.records.length + ' new record' + (m.records.length > 1 ? 's' : '') : '') + '.';
    return deliver(c, 'bells-n-barz-month.png', caption);
  }

  // The phone's share sheet where there is one, otherwise a download.
  async function deliver(c, name, caption){
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    if (!blob) return UI.toast('Couldn\'t make the picture on this browser.');
    const file = new File([blob], name, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })){
      try { await navigator.share({ files: [file], text: caption }); return; } catch(e){ if (e && e.name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = file.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    UI.toast('Picture saved. Share it from your downloads.');
  }

  window.BNB_PLUS = { progressionReview, suggest, onBar, extras, guideKey, liveGuide:name=>guides?.get(guideKey(name)), loadGuides, howToButton, markStart, startedAt, restDone, summarize, finish, stats, share, shareMonth };
})();
