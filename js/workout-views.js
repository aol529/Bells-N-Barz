/* A single logger, with three ways to navigate its existing controls. */
(()=>{
  const phaseOf=(name='')=>{
    if(/core|abdominal|trunk/i.test(name))return 'Core';
    if(/recover|stretch|cool|breath|flexib|yoga/i.test(name))return 'Recovery';
    if(/warm|ramp|prep|movement practice|mobil|activation|potentiat/i.test(name))return 'Preparation';
    if(/cardio|interval|finisher|condition|emom|amrap|metcon|circuit|hiit|tabata|engine/i.test(name))return 'Conditioning';
    return 'Resistance';
  };
  function stepsFor(items,mode){
    if(mode==='full')return [items];
    if(mode==='guided')return items.map(i=>[i]);
    const steps=[];
    for(const i of items){
      const last=steps.at(-1);
      if(last&&last[0].phase===i.phase)last.push(i);
      else steps.push([i]);
    }
    return steps;
  }
  window.bnbWorkoutSteps={phaseOf,stepsFor};
  const $=id=>document.getElementById(id),all=(node,sel)=>Array.from(node.querySelectorAll(sel));
  const bar=$('wv-bar'),log=$('mls-blocks'),prep=$('mls-prep'),tc=window.BNB_TC;
  if(!bar||!tc)return;
  const root=bar.parentElement,controls=$('wv-controls'),picker=$('wv-picker');
  const initialMode=()=>window.matchMedia?.('(max-width: 700px)')?.matches?'guided':'phase';
  const preferences=()=>window.bnbManualPrefs?.get()?.workout||{};
  function viewChoice(){
    const view=preferences().view;
    return ['guided','phase','full'].includes(view)?view:initialMode();
  }
  function remember(patch){
    window.bnbManualPrefs?.save({workout:{...preferences(),...patch}});
  }
  let mode=viewChoice(),key='',anchor='',groups=[],index=0,items=[];
  const hide=(el,flag)=>el.classList.toggle('wv-hidden',flag);
  const exerciseName=node=>node.querySelector('.cs-freeform-name')?.value.trim()||
    node.querySelector('.ls-ex-name')?.firstChild?.textContent.trim()||'Freeform exercise';
  const rows=node=>all(node,'.ls-set');
  const box=row=>row.querySelector('input[type=checkbox]');
  const pending=node=>rows(node).find(row=>!box(row).checked);
  let last=null;
  function confirmSet(row,checked){
    const exercise=row.closest('.ls-exercise');
    const number=rows(exercise).indexOf(row)+1;
    const status=$('wv-confirm');
    const completed=rows(log).filter(r=>box(r).checked).length;
    status.textContent=checked&&completed===rows(log).length?
      'All sets logged. Review your session before finishing.':
      (checked?'Logged':'Reopened')+' · '+exerciseName(exercise)+' · Set '+number;
    status.dataset.state=checked?'done':'reopened';
  }
  function stepValue(raw,hint,delta){
    const value=raw.trim()||(/^\d+([.,]\d+)?$/.test(hint)?hint:'0');
    if(!/^\d+([.,]\d+)?$/.test(value))return null;
    const next=Number(value.replace(',','.'))+delta;
    return Number.isFinite(next)?String(Math.max(0,Math.round(next*100)/100)):null;
  }
  function copyFields(row){
    const sets=rows(row.closest('.ls-exercise'));
    const previous=sets.slice(0,sets.indexOf(row)).reverse().find(r=>box(r).checked);
    if(!previous)return [];
    const inputs=r=>all(r,'input[type=text]').slice(0,2);
    const source=inputs(previous);
    return inputs(row).map((input,i)=>({input,value:source[i]?.value.trim()}))
      .filter(({input,value})=>value&&!input.value.trim()&&!input.disabled&&!input.readOnly);
  }
  function refreshCopy(row){
    const button=row?.querySelector('.focus-copy');
    if(!button)return;
    const fields=copyFields(row);
    button.hidden=!fields.length;
    button.title='Fill empty fields from the last completed set of this exercise';
    button.setAttribute('aria-label',button.title);
  }
  function copyPrevious(row){
    const fields=copyFields(row);
    for(const {input,value} of fields){
      input.value=value;
      input.dispatchEvent(new Event('input',{bubbles:true}));
    }
    if(fields.length){
      $('wv-confirm').textContent='Copied '+fields.map(f=>f.value).join(' × ')+' · Review before completing';
      row.querySelector('.focus-complete').focus({preventScroll:true});
    }
  }
  function addControls(node){
    const unit=window.BNB_MORE?.unit()||'kg',step=unit==='lb'?5:2.5;
    rows(node).forEach((row,i)=>{
      if(row.querySelector('.focus-adjust'))return;
      const group=document.createElement('div');
      group.className='focus-adjust';
      const [load,reps]=all(row,'input[type=text]');
      if(!load||!reps)return;
      const prefix='Set '+(i+1)+' ';
      load.setAttribute('aria-label',prefix+'load in '+unit);
      reps.setAttribute('aria-label',prefix+'reps');
      box(row).setAttribute('aria-label',prefix+'complete');
      for(const [input,delta,label] of [[load,-step,unit],[load,step,unit],[reps,-1,'rep'],[reps,1,'rep']]){
        const b=document.createElement('button');
        b.type='button';
        b.textContent=(delta>0?'+':'−')+Math.abs(delta)+' '+label;
        b.setAttribute('aria-label',prefix+(delta>0?'add ':'subtract ')+Math.abs(delta)+' '+label);
        b.onclick=()=>{
          // An empty box starts from the set above, or for reps from the plan (4 × 8–10 → 8), instead of from 0.
          if(!input.value.trim()){
            const k=input===load?0:1, prev=rows(row.closest('.ls-exercise')).slice(0,i).reverse()
              .map(r=>all(r,'input[type=text]')[k]?.value.trim()).find(Boolean);
            const plan=k&&(row.closest('.ls-exercise').querySelector('.ls-ex-presc')?.textContent.match(/[×x]\s*(\d+)/)||[])[1];
            const start=prev||plan;
            if(start){input.value=start;input.dispatchEvent(new Event('input',{bubbles:true}));return}
          }
          const value=stepValue(input.value,input.placeholder,delta);
          if(value===null){input.focus();return}
          if(input.value===value)return;
          input.value=value;
          if(window.BnbFeedback.motion()&&input.animate){
            input.animate([{backgroundColor:'var(--surface-2)'},{backgroundColor:'var(--surface)'}],{duration:230});
          }
          input.dispatchEvent(new Event('input',{bubbles:true}));
        };
        group.append(b);
      }
      const complete=document.createElement('button');
      complete.type='button';
      complete.className='focus-complete';
      complete.textContent='Complete set '+(i+1);
      complete.onclick=()=>{if(!box(row).checked)box(row).click()};
      const actions=document.createElement('div');
      actions.className='set-actions';
      const copy=document.createElement('button');
      copy.type='button';
      copy.className='focus-copy';
      copy.textContent='Copy last';
      copy.hidden=true;
      copy.onclick=()=>copyPrevious(row);
      actions.append(copy,complete);
      group.append(actions);
      row.append(group);
    });
  }
  function restoreControls(){
    const pref=preferences();
    $('wv-all').checked=pref.all??(initialMode()!=='guided');
    $('wv-auto').checked=pref.auto??true;
  }
  restoreControls();
  $('wv-auto').onchange=()=>remember({auto:$('wv-auto').checked});
  $('wv-all').onchange=()=>{
    root.classList.toggle('single-set',!$('wv-all').checked);
    remember({all:$('wv-all').checked});
  };
  function updateSummary(){
    const lifts=all(log,'.ls-exercise');
    const total=rows(log),done=total.filter(r=>box(r).checked);
    const finished=lifts.filter(n=>rows(n).length&&!pending(n)).length;
    const jump=$('wv-jump');
    jump.hidden=done.length===total.length||!log.classList.contains('wv-hidden')||
      !groups[index]?.some(item=>item.node.closest('.pp-panel'));
    if(!jump.hidden)jump.textContent=done.length?'Resume sets →':'First set →';
    $('wv-totals').textContent=done.length+' / '+total.length+' sets logged · '+finished+' / '+lifts.length+' exercises complete';
    const meter=$('finish-meter');
    meter.max=total.length||1;
    meter.value=done.length;
    meter.hidden=!total.length;
    const back=$('finish-return');
    back.hidden=total.length===done.length;
    back.textContent='Return to sets · '+(total.length-done.length)+' left';
    if(!$('wv-recovery').classList.contains('wv-hidden')){
      $('wv-breakdown').replaceChildren(...lifts.map(node=>{
        const line=document.createElement('p'),label=document.createElement('b');
        label.textContent=exerciseName(node);
        const logged=rows(node).filter(r=>box(r).checked).map(row=>{
          const [load,reps]=all(row,'input[type=text]').map(x=>x.value.trim());
          const weight=load&&/^\d+([.,]\d+)?$/.test(load)?load+' '+(window.BNB_MORE?.unit()||'kg'):load;
          return [weight,reps&&reps+' reps'].filter(Boolean).join(' × ')||'Logged';
        });
        line.append(label,document.createTextNode(logged.join(' · ')||'No sets logged'));
        return line;
      }));
    }
    if(last&&(!log.contains(last)||!box(last).checked))last=null;
    $('wv-undo').hidden=!last;
    if(last){
      $('wv-undo').textContent='Undo';
      $('wv-undo').setAttribute('aria-label','Undo set '+(rows(last.closest('.ls-exercise')).indexOf(last)+1)+' of '+exerciseName(last.closest('.ls-exercise')));
    }
    const current=groups[index]?.[0]?.node;
    const focus=mode==='guided'&&current?.matches('.ls-exercise');
    $('wv-auto-label').hidden=mode!=='guided';
    $('wv-all-label').hidden=!focus||rows(current).length<2;
    root.classList.toggle('single-set',focus&&!$('wv-all').checked);
    if(!focus)return;
    addControls(current);
    const next=pending(current);
    rows(current).forEach(r=>r.classList.toggle('focus-next',r===next));
    refreshCopy(next);
    const upcoming=groups[index+1]?.[0];
    $('wv-status').textContent=(next?'Set '+(rows(current).indexOf(next)+1)+' of '+rows(current).length:'Exercise complete')+
      (upcoming?' · Next: '+upcoming.title:'');
  }
  function advanceFrom(node){
    if(node!==groups[index]?.[0]?.node)return; // Existing superset navigation already moved.
    const lifts=items.filter(x=>x.id.startsWith('lift'));
    const pos=lifts.findIndex(x=>x.node===node);
    if(pos<0)return;
    const linked=node.classList.contains('wm-in-superset')||node.closest('.wm-superset');
    if(linked){
      let first=pos;
      while(first>0&&lifts[first-1].node.closest('.ls-block')===node.closest('.ls-block')&&
        lifts[first-1].node.dataset.group===node.dataset.group)first--;
      const earlier=lifts.slice(first,pos).find(x=>pending(x.node));
      if(earlier){reveal(earlier.node);scroll();return}
    }
    const next=pending(node);
    if(next){next.scrollIntoView({block:'center'});return}
    const target=lifts.slice(pos+1).find(x=>pending(x.node))||lifts.find(x=>pending(x.node));
    if(target){reveal(target.node);scroll()}
    else {
      const recovery=groups.findIndex(g=>g[0].id==='hold'||g[0].id==='review');
      move(recovery);
    }
  }
  log.addEventListener('input',event=>{
    if(event.target.matches('input[type=text]'))refreshCopy(event.target.closest('.focus-next'));
    if(event.target.matches('input[type=text],textarea')&&!$('wv-recovery').classList.contains('wv-hidden'))updateSummary();
  });
  log.addEventListener('change',event=>{
    const input=event.target;
    if(!input.matches('.ls-set input[type=checkbox]'))return;
    const row=input.closest('.ls-set'),node=row.closest('.ls-exercise');
    confirmSet(row,input.checked);
    if(input.checked)last=row;
    else if(last===row){last=null;window.BNB_REST?.stop()}
    updateSummary();
    if(mode==='guided'&&input.checked&&$('wv-auto').checked)advanceFrom(node);
  });
  $('wv-undo').onclick=()=>{
    if(!last||!log.contains(last))return;
    const row=last;
    reveal(row);
    if(box(row).checked)box(row).click();
    row.scrollIntoView({block:'center'});
    box(row).focus({preventScroll:true});
  };
  function resume(){
    refresh(true);
    const lift=items.find(x=>x.id.startsWith('lift')&&pending(x.node));
    anchor=lift?.id||'review';
    mode='guided';paint();scroll();
  }
  function collect(){
    const list=[];
    for(const panel of all(prep,'.pp-panel')){
      const stage=panel.dataset.ppStage,phase=window.BNB_RAMP.names[stage]||'Preparation';
      const drills=all(panel,'.pp-item');
      (drills.length?drills:[panel]).forEach((node,i)=>list.push({node,phase,id:stage+i,title:panel.querySelector('.pp-head b').textContent+' · '+(node.querySelector('[data-pp-name]')?.dataset.ppName||i+1)}));
    }
    for(const [i,node] of all(log,'.ls-exercise').entries()){
      const name=node.dataset.group||node.closest('.ls-block').querySelector('.ls-block-head')?.firstChild?.textContent||'Workout';
      list.push({node,id:'lift'+i,phase:phaseOf(name),title:name+' · '+exerciseName(node)});
    }
    const hold=log.querySelector('.pp-hold');
    if(hold)list.push({node:hold,id:'hold',phase:'Recovery',title:'Signature hold'});
    list.push({node:$('wv-recovery'),phase:'Recovery',id:'review',title:'Session summary'});
    return list;
  }
  function paint(){
    groups=stepsFor(items,mode);
    index=Math.max(0,groups.findIndex(g=>g.some(x=>x.id===anchor)));
    const visible=new Set(groups[index].map(i=>i.node)),full=mode==='full';
    root.dataset.workoutView=mode;
    for(const type of ['program','freeform']){
      $('mls-mode-'+type).setAttribute('aria-pressed',String(tc.getMlsMode(tc.mlsDay)===type));
    }
    for(const x of items)hide(x.node,!visible.has(x.node));
    for(const panel of all(prep,'.pp-panel')){
      const drills=all(panel,'.pp-item');
      if(drills.length)hide(panel,!drills.some(node=>visible.has(node)));
      for(const group of all(panel,'.pp-group'))hide(group,!group.querySelector('.pp-item:not(.wv-hidden)'));
      for(const field of all(panel,'.pp-fields'))hide(field,!visible.has(field.previousElementSibling));
    }
    hide(prep,!prep.querySelector('.pp-panel:not(.wv-hidden)'));
    for(const block of all(log,'.ls-block')){
      hide(block,!block.querySelector('.ls-exercise:not(.wv-hidden)'));
      for(const head of all(block,'.ff-group-head')){
        let el=head.nextElementSibling,show=false;
        while(el&&!el.matches('.ff-group-head')){if(visible.has(el))show=true;el=el.nextElementSibling}
        hide(head,!show);
      }
    }
    const lifting=!!log.querySelector('.ls-exercise:not(.wv-hidden)');
    hide(log,!lifting&&!log.querySelector('.pp-hold:not(.wv-hidden)'));
    hide($('pe-floor'),!lifting);
    all(log,'.day-stats-line,.cs-freeform-add-ex').forEach(n=>hide(n,!lifting));
    all(bar,'[data-wv]').forEach(b=>b.setAttribute('aria-pressed',String(mode===b.dataset.wv)));
    picker.replaceChildren(...groups.map((g,i)=>new Option((i+1)+' · '+(mode==='phase'?g[0].phase:g[0].title),i)));
    picker.selectedIndex=index;
    controls.hidden=full;
    $('wv-bottom').hidden=full;
    all(root,'[data-wv-prev]').forEach(b=>b.disabled=index===0);
    all(root,'[data-wv-next]').forEach(b=>b.textContent=index===groups.length-1?'Check-in ↓':'Next →');
    $('wv-hint').hidden=mode!=='guided'||!groups[index][0].node.closest('.pp-panel');
    $('wv-status').textContent=full?'Complete session':(mode==='phase'?'Phase ':'Step ')+(index+1)+' of '+groups.length;
    $('pe-focus').hidden=!full;
    updateSummary();
    if(!full&&$('pe-focus').getAttribute('aria-pressed')==='true')$('pe-focus').click();
  }
  function refresh(force=false){
    const current=tc.mlsDay+tc.getMlsMode(tc.mlsDay);
    if(force||key!==current||(last&&!log.contains(last))){
      $('wv-confirm').textContent='';
      last=null;
    }
    items=collect();
    if(force||key!==current){
      key=current;
      const lift=items.find(x=>x.id.startsWith('lift'));
      const stage=prep.querySelector('.pp')?.dataset.tab;
      const start=items.find(i=>i.node.closest('.pp-panel')?.dataset.ppStage===stage && !i.node.querySelector('input:checked'));
      anchor=(tc.getMlsMode(tc.mlsDay)==='freeform'||stage==='perform')&&lift?lift.id:(start||items[0]).id;
    }
    if(!items.some(x=>x.id===anchor))anchor=items[Math.min(index,items.length-1)].id;
    paint();
  }
  function scroll(){bar.scrollIntoView({block:'start',behavior:'instant'})}
  function move(to){
    if(to>=groups.length){$('finish-check').open=true;$('finish-rpe').focus();return}
    if(to<0)return;
    anchor=groups[to][0].id;paint();scroll();
  }
  function reveal(node){
    const match=items.find(i=>i.node.contains(node));
    if(!match)return;
    anchor=match.id;
    if(mode!=='full')paint();
  }
  for(const b of all(bar,'[data-wv]'))b.onclick=()=>{mode=b.dataset.wv;remember({view:mode});paint();scroll()};
  log.addEventListener('change',event=>{
    if(event.target.matches('.cs-freeform-name'))refresh();
  });
  $('finish-return').onclick=()=>$('pe-next').click();
  $('wv-jump').onclick=()=>$('pe-next').click();
  $('wv-summary').onclick=()=>{
    mode='guided';anchor='review';paint();
    $('finish-check').open=true;
    $('wv-recovery').scrollIntoView({block:'start'});
  };
  picker.onchange=()=>move(+picker.value);
  all(root,'[data-wv-next]').forEach(b=>b.onclick=()=>move(index+1));
  all(root,'[data-wv-prev]').forEach(b=>b.onclick=()=>move(index-1));
  root.addEventListener('focusin',e=>{
    const match=items.find(i=>i.node.contains(e.target));
    if(match)anchor=match.id;
  });
  root.addEventListener('click',e=>{
    if(e.target.closest('.cs-freeform-add-ex')){refresh();const last=all(log,'.ls-exercise').at(-1);if(last){reveal(last);last.querySelector('.cs-freeform-name')?.focus()}}
  });
  const observer=new MutationObserver(()=>refresh());
  observer.observe(prep,{childList:true});observer.observe(log,{childList:true});
  function restTarget(){
    if(mode!=='guided'||!last||!log.contains(last)||!box(last).checked||
      !$('tab-session').classList.contains('active')||$('tab-session').dataset.section!=='log'||
      !$('site-gym').classList.contains('active')||!$('tab-member').classList.contains('active'))return null;
    const current=groups[index]?.[0]?.node;
    const exercises=all(log,'.ls-exercise');
    const node=current?.matches('.ls-exercise')&&pending(current)?current:exercises.find(pending);
    if(!node)return {label:'Session summary',jump:()=>$('wv-summary').click()};
    const row=pending(node);
    return {
      label:'Set '+(rows(node).indexOf(row)+1)+' · '+exerciseName(node),
      jump(){
        reveal(node);
        row.scrollIntoView({block:'center'});
        row.querySelector('.focus-complete')?.focus({preventScroll:true});
      }
    };
  }
  window.bnbViews={restTarget,reveal,refresh,scroll,resume,manualFocus:()=>mode==='guided'&&!$('wv-auto').checked};
  document.addEventListener('bnb-auth-changed',()=>{restoreControls();mode=viewChoice();refresh(true)});
  refresh();
})();
