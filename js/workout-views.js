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
  let mode='phase',key='',anchor='',groups=[],index=0,items=[];
  const hide=(el,flag)=>el.classList.toggle('wv-hidden',flag);
  function collect(){
    const list=[];
    for(const panel of all(prep,'.pp-panel')){
      const stage=panel.dataset.ppStage,phase=window.BNB_RAMP.names[stage]||'Preparation';
      const drills=all(panel,'.pp-item');
      (drills.length?drills:[panel]).forEach((node,i)=>list.push({node,phase,id:stage+i,title:panel.querySelector('.pp-head b').textContent+' · '+(node.querySelector('[data-pp-name]')?.dataset.ppName||i+1)}));
    }
    for(const [i,node] of all(log,'.ls-exercise').entries()){
      const name=node.dataset.group||node.closest('.ls-block').querySelector('.ls-block-head')?.firstChild?.textContent||'Workout';
      list.push({node,id:'lift'+i,phase:phaseOf(name),title:name+' · Exercise '+(i+1)});
    }
    const hold=log.querySelector('.pp-hold');
    if(hold)list.push({node:hold,id:'hold',phase:'Recovery',title:'Signature hold'});
    list.push({node:$('wv-recovery'),phase:'Recovery',id:'review',title:'Cool down & review'});
    return list;
  }
  function paint(){
    groups=stepsFor(items,mode);
    index=Math.max(0,groups.findIndex(g=>g.some(x=>x.id===anchor)));
    const visible=new Set(groups[index].map(i=>i.node)),full=mode==='full';
    root.dataset.workoutView=mode;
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
    all(root,'[data-ls-tools]').forEach(n=>hide(n,!lifting));
    all(bar,'[data-wv]').forEach(b=>b.setAttribute('aria-pressed',String(mode===b.dataset.wv)));
    picker.replaceChildren(...groups.map((g,i)=>new Option((i+1)+' · '+(mode==='phase'?g[0].phase:g[0].title),i)));
    picker.selectedIndex=index;
    controls.hidden=full;
    $('wv-bottom').hidden=full;
    all(root,'[data-wv-prev]').forEach(b=>b.disabled=index===0);
    all(root,'[data-wv-next]').forEach(b=>b.textContent=index===groups.length-1?'Session notes ↓':'Next →');
    $('wv-hint').hidden=mode!=='guided'||!groups[index][0].node.closest('.pp-panel');
    $('wv-status').textContent=full?'Complete session':(mode==='phase'?'Phase ':'Step ')+(index+1)+' of '+groups.length;
    $('pe-focus').hidden=!full;
    if(!full&&$('pe-focus').getAttribute('aria-pressed')==='true')$('pe-focus').click();
  }
  function refresh(force=false){
    const current=tc.mlsDay+tc.getMlsMode(tc.mlsDay);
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
    if(to>=groups.length){$('mls-notes').focus();return}
    if(to<0)return;
    anchor=groups[to][0].id;paint();scroll();
  }
  function reveal(node){
    const match=items.find(i=>i.node.contains(node));
    if(!match)return;
    anchor=match.id;
    if(mode!=='full')paint();
  }
  for(const b of all(bar,'[data-wv]'))b.onclick=()=>{mode=b.dataset.wv;paint();scroll()};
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
  window.bnbViews={reveal,refresh,scroll};
  document.addEventListener('bnb-auth-changed',()=>{mode='phase';refresh(true)});
  refresh();
})();
