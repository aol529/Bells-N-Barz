(()=> {
  const P=window.BNB_PERIODIZATION,C=window.BNB_CYCLE_PERFORMANCE;
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function open({show,body,view="plan"}){
    const account=P.key();let initial=P.read();
    let saved=P.normalize(initial),draft=saved?{start:saved.start,reference:saved.reference??'',blocks:saved.blocks.map(b=>({...b}))}:{start:P.localDate(),reference:'',blocks:[{goal:'hypertrophy',weeks:3}]},editing=!saved,selected=0,message='',reviewing=view==='review'&&!!saved,scope=null,archiving=view==='archive';
    const history=()=>window.BNB_TRAINING?.history()||[];
    const recover=()=>window.BNB_RECOVERY_INTEL.current(history());
    const date=()=>P.localDate();
    const archive=window.BNB_MULTI_CYCLE_UI.create({account,body,paint,getPlan:()=>saved,history,diary:C.diary,date,
      notify:m=>{message=m;paint()},copyStructure:p=>{draft={start:date(),reference:'',blocks:p.blocks.map(b=>({...b}))};archiving=false;editing=true;message='Previous block structure copied to draft. Review and save when ready.';paint()}});
    function sync(){window.BNB_TC?.renderMlsDay?.();window.bnbRefreshPerformance?.()}
    const fmt=n=>Number(n.toFixed(2)).toLocaleString();
    function results(report){
      const m=report.summary,goal=report.goal;
      const names={strength:'Matched load',reps:'Matched-load rep floor',hold:'Recorded hold floor'};
      const unit=t=>t.metric==='strength'?' kg':t.metric==='hold'?' s':' reps';
      const metric=t=>esc(names[t.metric])+(t.weight!==null?' · '+(t.weight===0?'0 kg external':fmt(t.weight)+' kg'):'');
      const goalNote=goal==='strength'?'Strength trends compare uniform loads at the same recorded reps and RIR.':goal==='hypertrophy'?'Repetition and weighted-volume logs describe training, not measured muscle growth.':goal==='power'?'Power-labelled movement sets describe exposure. Velocity or jump-height outcomes are not recorded; power change cannot be inferred.':goal==='endurance'?'Rep floors support matched-load comparisons. Recorded hold floors are not effort-matched or a measure of cardiovascular endurance.':'Recorded strength, rep and hold benchmarks describe comparable logged performance; no body composition, speed or aerobic outcomes are inferred.';
      const max=Math.max(1,...report.weekly.flatMap(w=>[w.actual.sets,w.target||0]));
      return '<article><h3>Cycle performance review</h3><label>Review period<select id="cy-scope"><option value="">Whole macrocycle</option>'+
        saved.blocks.map((b,i)=>'<option value="'+i+'" '+(scope===i?'selected':'')+'>Block '+(i+1)+' · '+P.goals[b.goal]+'</option>').join('')+'</select></label>'+
        '<p>'+esc(report.from)+' – '+esc(report.to)+' · '+(report.complete?'Ended':'In progress / upcoming')+'</p>'+
        '<div class="rc-line"><span>Completed working sets</span><b>'+m.sets+'</b></div>'+
        '<div class="rc-line"><span>Recorded training days</span><b>'+m.days+'</b></div>'+
        '<div class="rc-line"><span>Ended weeks with logs</span><b>'+report.withLogs+' / '+report.closed+'</b></div>'+
        (report.reference?'<div class="rc-line"><span>Ended weeks · logged / guide</span><b>'+report.reference.recorded+' / '+report.reference.guide+'</b></div>':'')+
        '<div class="rc-line"><span>Weighted rep volume (known only)</span><b>'+fmt(m.kgReps)+' kg·reps</b></div><small>'+m.weightedSets+' measurable weighted rep sets; '+m.repSets+' explicit rep sets, excluding special sets.</small>'+
        (goal===null||goal==='power'?'<div class="rc-line"><span>Power movement-name sets</span><b>'+m.powerSets+'</b></div>':'')+
        (goal===null||goal==='endurance'?'<div class="rc-line"><span>Explicit hold time</span><b>'+m.holdSeconds+' s ('+m.holdSets+' sets)</b></div>':'')+
        '<div class="rc-line"><span>Recovery check-ins flagged</span><b>'+m.flags+' / '+m.checks+'</b></div>'+
        '<small>Only available logs are counted. Missing records do not prove inactivity or non-adherence. Guides are not quotas.</small></article>'+
        '<article><h3>Weekly logged sets vs guide</h3><div class="cycle-legend"><span>Logged</span><span>Guide</span></div>'+
        report.weekly.map(w=>'<div class="cycle-review-week"><b>Week '+w.week+' · '+esc(P.phases[w.phase].name)+'</b><small>'+esc(w.from)+' – '+esc(w.to)+' · '+(w.status==='closed'?'Ended':w.status==='partial'?'To date':'Upcoming')+'</small>'+
          '<div class="rc-line"><span>Recorded</span><b>'+(w.status==='future'?'—':w.actual.sets)+'</b></div><div class="cycle-bar" aria-hidden="true"><span style="width:'+Math.min(100,w.actual.sets/max*100)+'%"></span></div>'+
          '<div class="rc-line"><span>Reference</span><b>'+(w.target??'—')+'</b></div><div class="cycle-bar guide" aria-hidden="true"><span style="width:'+Math.min(100,(w.target||0)/max*100)+'%"></span></div></div>').join('')+'</article>'+
        '<article><h3>Goal-specific benchmarks</h3><p>'+esc(goalNote)+'</p>'+
        (report.trends.length?report.trends.map(t=>'<div class="cycle-review-week"><b>'+esc(t.name)+'</b><small>'+metric(t)+'</small><div class="rc-line"><span>'+esc(t.from)+' → '+esc(t.to)+'</span><b>'+fmt(t.first)+unit(t)+' → '+fmt(t.last)+unit(t)+'</b></div>'+
          '<small>'+t.days+' distinct comparable days · '+t.blocks+' loading block(s) · '+(t.delta>0?'+':'')+fmt(t.delta)+unit(t)+(t.flat?' · Last 3 matched dates unchanged: review plateau possibility':'')+'</small><small>'+esc(t.prescription)+' · '+t.count+' sets'+(t.matchedReps?' · Reps '+esc(t.matchedReps.join('/')):'')+(t.rir?' · RIR '+esc(t.rir.join('/')):' · effort unmatched')+'</small></div>').join(''):'<p>No comparable benchmark series in this period.</p>')+
        '<small>Only ordinary completed sets, matching prescription and set count, with comparable resistance or per-set RIR as applicable. Planned deload observations are excluded from trends.</small></article>'+
        '<article><h3>Next block / cycle review</h3><p>'+esc(report.advice.text)+'</p><button id="cy-export" type="button" class="btn2">Export this review (JSON)</button></article>';
    }
    function paint(){
      if(P.key()!==account){show('Training cycles','<p>Account changed. Close and reopen the planner.</p>');return}
      const current=P.state(saved,date()),weeks=saved?P.schedule(saved):[];
      if(saved&&selected===0)selected=current.week?.week||(current.kind==='complete'?weeks.length:1);
      let contents='<div id="cycle-planner"><p>Plan 1–4 training blocks. Each has 2–6 loading weeks and one deload week. Your daily programme and logged sets stay unchanged.</p>'+
        (message?'<p role="status">'+esc(message)+'</p>':'');
      contents+='<div class="pe-actions"><button id="cy-archive">'+(archiving?'Back to planner':'Cycle history')+'</button></div>';
      if(initial?.invalid&&!saved)contents+='<p>Stored cycle could not be read. Save a valid replacement or clear the invalid record.</p>';
      if(archiving){contents+=archive.render()}
      else if(saved&&!editing){
        const week=weeks.find(w=>w.week===selected)||weeks[0],totals=P.totals(history(),week,date());
        contents+='<article><h3>'+esc(current.title)+'</h3><p>'+esc(saved.start)+' – '+esc(weeks.at(-1).to)+' · '+saved.blocks.length+(saved.blocks.length===1?' block · ':' blocks · ')+weeks.length+' weeks</p>'+
          (current.kind==='transition'?'<p>Review your goal, last block and recovery before approving this block. Missed weeks are not automatically made up.</p><button id="cy-approve" '+(recover().kind!=='ready'?'disabled':'')+'>Approve current block</button>'+(recover().kind!=='ready'?'<p>Complete today’s recovery check-in and resolve caution flags first.</p>':''):current.kind==='deload'?'<p>Planned deload: increases paused. Use the existing recovery tools to preview lighter work.</p>':current.kind==='complete'?'<p>Review outcomes before replacing or clearing the cycle.</p>':'')+
          '<div class="pe-actions"><button id="cy-review">'+(reviewing?'Back to plan':'Review results')+'</button><button id="cy-edit">Edit / replace cycle</button><button id="cy-clear">Clear cycle</button></div></article>';
        if(reviewing){contents+=results(C.review(saved,history(),C.diary(),date(),scope,recover()));}
        else contents+=
          '<article><label>Microcycle<select id="cy-week">'+weeks.map(w=>'<option value="'+w.week+'" '+(w.week===week.week?'selected':'')+'>Week '+w.week+' · '+P.goals[w.goal]+' · '+P.phases[w.phase].name+'</option>').join('')+'</select></label>'+
          '<h3>'+esc(week.from)+' – '+esc(week.to)+'</h3><p>'+esc(P.phases[week.phase].cue)+' '+(week.phase!=='deload'?esc(P.cues[week.goal]):'')+'</p>'+
          '<div class="rc-line"><span>Optional logged-set reference guide</span><b>'+ (week.target===null?'Not set':week.target+' ('+week.factor+'%)')+'</b></div>'+
          '<div class="rc-line"><span>Recorded completed working sets</span><b>'+totals.sets+'</b></div><p>'+totals.days+' logged training day'+(totals.days===1?'':'s')+'. Missing logs do not prove inactivity. The reference guide is not a quota or a load/intensity prescription.</p></article>'+
          '<article><h3>Macrocycle schedule</h3>'+saved.blocks.map((b,i)=>{
            const block=weeks.filter(w=>w.block===i);
            return '<div class="cycle-block"><b>'+esc(P.goals[b.goal])+' · Block '+(i+1)+'</b><small>'+esc(block[0].from)+' – '+esc(block.at(-1).to)+'</small><div class="cycle-weeks">'+block.map(w=>'<button type="button" data-cy-week="'+w.week+'" aria-pressed="'+(w.week===week.week)+'">W'+w.week+' <small>'+esc(P.phases[w.phase].name)+'</small></button>').join('')+'</div></div>';
          }).join('')+'</article>';
      }else{
        contents+='<form id="cy-form"><label>Start date<input required type="date" name="start" min="2000-01-01" max="2100-12-31" value="'+esc(draft.start)+'"></label>'+
          '<label>Established weekly logged-set reference (optional)<input type="number" name="reference" min="1" max="500" step="1" value="'+esc(draft.reference)+'" placeholder="Leave blank for no set guide"></label>'+
          '<small>Use an already tolerated workload. Guides never exceed this reference; they are not targets to chase.</small>'+
          draft.blocks.map((b,i)=>'<article class="cycle-block"><h3>Block '+(i+1)+'</h3><label>Training emphasis<select name="goal'+i+'">'+Object.entries(P.goals).map(([g,n])=>'<option value="'+g+'" '+(b.goal===g?'selected':'')+'>'+n+'</option>').join('')+'</select></label>'+
          '<label>Loading weeks<select name="weeks'+i+'">'+[2,3,4,5,6].map(n=>'<option '+(b.weeks===n?'selected':'')+'>'+n+'</option>').join('')+'</select></label><small>Plus one planned deload week.</small>'+
          (draft.blocks.length>1?'<button type="button" data-cy-remove="'+i+'">Remove block</button>':'')+'</article>').join('')+
          '<div class="pe-actions">'+(draft.blocks.length<4?'<button type="button" id="cy-add">Add block</button>':'')+'<button class="pe-primary" type="submit">Save cycle</button>'+(saved?'<button type="button" id="cy-cancel">Cancel edit</button>':initial?.invalid?'<button type="button" id="cy-clear">Clear invalid cycle</button>':'')+'</div></form>';
      }
      contents+='<p>Stored locally for this account/browser. Calendar phases are advisory, not a clinical readiness assessment.</p></div>';
      show('Training cycles',contents);
      const $=id=>body.querySelector('#cy-'+id),form=$('form');
      $('archive')?.addEventListener('click',()=>{if(form&&!archiving)readForm();archiving=!archiving;message='';paint()});
      if(archiving){archive.bind();return}
      const save=p=>{
        // Re-read to prevent a stale dialog from overwriting a cycle changed elsewhere.
        if(P.key()!==account||JSON.stringify(P.read())!==JSON.stringify(saved||initial)){message='Cycle or account changed. Close and reopen the planner.';paint();return false}
        if(!P.write(p,account)){message='Could not save the cycle.';paint();return false}
        saved=p;initial=p;scope=null;reviewing=false;sync();return true;
      };
      function readForm(){
        const f=new FormData(form);
        draft={start:String(f.get('start')||''),reference:String(f.get('reference')||''),blocks:draft.blocks.map((_,i)=>({goal:String(f.get('goal'+i)),weeks:Number(f.get('weeks'+i))}))};
      }
      if(form){
        $('add')?.addEventListener('click',()=>{readForm();draft.blocks.push({goal:'strength',weeks:3});paint()});
        body.querySelectorAll('[data-cy-remove]').forEach(b=>b.onclick=()=>{readForm();draft.blocks.splice(+b.dataset.cyRemove,1);paint()});
        $('cancel')?.addEventListener('click',()=>{editing=false;paint()});
        form.onsubmit=e=>{e.preventDefault();readForm();const plan=P.create(draft.start,draft.blocks,draft.reference===''?null:Number(draft.reference));
          if(!plan){message='Check your dates, reference and block lengths.';paint();return}
          if(saved&&!confirm('Replace this cycle? Prior block approvals reset; programme and workout history stay unchanged.'+(P.state(saved,date()).kind==='complete'?' Archive the completed cycle in Cycle history first if you want a snapshot.':' ')))return;
          if(save(plan)){editing=false;selected=0;message='Training cycle saved.';paint()}
        };
      }
      $('review')?.addEventListener('click',()=>{reviewing=!reviewing;paint()});
      $('scope')?.addEventListener('change',e=>{scope=e.target.value===''?null:Number(e.target.value);paint()});
      $('export')?.addEventListener('click',()=>{
        if(P.key()!==account||JSON.stringify(P.read())!==JSON.stringify(saved)){message='Cycle or account changed. Reopen the planner.';paint();return}
        const report=C.review(saved,history(),C.diary(),date(),scope,recover());
        const url=URL.createObjectURL(new Blob([JSON.stringify({generatedOn:date(),plan:saved,report},null,2)],{type:'application/json'}));
        const a=document.createElement('a');a.href=url;a.download='BnB-cycle-review-'+date()+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
      });
      $('edit')?.addEventListener('click',()=>{draft={start:saved.start,reference:saved.reference??'',blocks:saved.blocks.map(b=>({...b}))};editing=true;message='';paint()});
      $('clear')?.addEventListener('click',()=>{if(confirm('Clear the training cycle? Workout history and programme remain unchanged.'+(saved&&P.state(saved,date()).kind==='complete'?' Archive the completed cycle in Cycle history first if you want a snapshot.':''))&&save(null)){editing=true;draft={start:date(),reference:'',blocks:[{goal:'hypertrophy',weeks:3}]};message='Cycle cleared.';paint()}});
      $('approve')?.addEventListener('click',()=>{const next=P.approve(saved,date(),recover());if(!next){message='Review today’s recovery before approving this block.';paint();return}if(confirm('Approve this block’s training emphasis? Your programme remains unchanged.')&&save(next)){message='Current block approved.';paint()}});
      $('week')?.addEventListener('change',e=>{selected=Number(e.target.value);paint()});
      body.querySelectorAll('[data-cy-week]').forEach(b=>b.onclick=()=>{selected=Number(b.dataset.cyWeek);paint()});
    }
    paint();
  }
  window.BNB_CYCLE_UI={open};
})();
