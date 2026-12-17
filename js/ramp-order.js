/* Keep stable storage keys when a coach changes the order of a day. */
(()=>{
  const defaults=['pulse','activate','mobilize','core','potentiate'];
  const legacy=['pulse','mobilize','core','activate','potentiate'];
  const names={pulse:'Raise',activate:'Activate',mobilize:'Mobilise',core:'Core',potentiate:'Potentiate'};
  function normalize(order,available=defaults){
    const requested=Array.isArray(order)?order:[];
    return [...new Set([...requested,...defaults])].filter(k=>defaults.includes(k)&&available.includes(k));
  }
  function builderPlan(day){
    const stage=(...names)=>({presc:'',groups:[{region:'',drills:names.map(name=>({name}))}]});
    return {pulse:stage('March in place'),activate:stage('Glute Bridge','Bird Dog'),
      mobilize:stage('Cat-Cow','Thread the Needle'),core:stage('Dead Bug'),
      potentiate:stage('Rehearse the first movement without added weight'),...window.BNB_PREP_DATA?.days?.[day]};
  }
  function builderStages(program,day){return normalize(program?.prepOrder?.[day])}
  function forDay(program,day){
    const plan=window.BNB_PREP_DATA?.days?.[day]||{};
    return normalize(program?.prepOrder?.[day],defaults.filter(k=>plan[k]));
  }
  function history(prep){
    if(!Array.isArray(prep?.order))return legacy.slice();
    return normalize(prep.order,defaults.filter(k=>prep.order.includes(k)||prep[k]));
  }
  function editor(box,program,day,commit){
    if(!box)return;
    box.replaceChildren();
    const order=forDay(program,day);
    const title=document.createElement('h3');
    title.textContent='Movement preparation · '+day.toUpperCase();
    box.append(title);
    if(!order.length){box.append('No preparation drills scheduled for this day.');return}
    const list=document.createElement('ol'),status=document.createElement('p');
    status.setAttribute('role','status');
    box.append(list);
    const reset=document.createElement('button');
    reset.type='button';reset.className='btn2';reset.textContent='Reset this day to Extended RAMP';
    box.append(reset,status);
    function update(next){
      if(!commit(next)){status.textContent='Wait for the programme to load.';return false}
      order.splice(0,order.length,...next);
      draw();status.textContent=order.map(k=>names[k]).join(' → ');return true;
    }
    reset.onclick=()=>update(normalize([],order));
    function draw(){
      list.replaceChildren();
      order.forEach((key,i)=>{
        const row=document.createElement('li'),name=document.createElement('span');
        name.textContent=(i+1)+'. '+names[key];row.append(name);
        for(const delta of [-1,1]){
          const button=document.createElement('button');
          button.type='button';button.className='btn2';
          button.textContent=delta<0?'↑':'↓';
          button.setAttribute('aria-label','Move '+names[key]+(delta<0?' up':' down'));
          const to=i+delta;
          button.disabled=to<0||to>=order.length;
          button.onclick=()=>{
            const next=order.slice();
            [next[i],next[to]]=[next[to],next[i]];
            if(update(next)){
              const buttons=list.children[to].querySelectorAll('button');
              const b=buttons[delta<0?0:1];(b.disabled?buttons[delta<0?1:0]:b).focus();
            }
          };
          row.append(button);
        }
        list.append(row);
      });
      reset.disabled=order.join()===normalize([],order).join();
    }
    draw();
  }
  window.BNB_RAMP={builderPlan,builderStages,normalize,forDay,history,editor,names};
})();
