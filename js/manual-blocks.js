(()=>{
  const key='bnb.manual.density';
  let detailed=false, pending=false;
  try{detailed=localStorage.getItem(key)==='detailed'}catch{}
  const views=new Map();
  function button(label,action){
    const b=document.createElement('button');
    b.type='button';
    b.textContent=label;
    b.onclick=action;
    return b;
  }
  function density(value,save){
    detailed=value;
    if(save)try{localStorage.setItem(key,value?'detailed':'compact')}catch{}
    for(const view of views.values()){
      view.root.classList.toggle('manual-compact',!value);
      view.compact.setAttribute('aria-pressed',String(!value));
      view.details.setAttribute('aria-pressed',String(value));
    }
  }
  function mount(root){
    const old=views.get(root);
    const tables=[...root.querySelectorAll('table.block')];
    if(old && old.controls.parentElement===root)return;
    views.delete(root);
    if(tables.length){
      const controls=document.createElement('div');
      controls.className='manual-row block-controls';
      controls.setAttribute('role','group');
      controls.setAttribute('aria-label','Exercise display');
      const compact=button('Compact',()=>density(false,true));
      const details=button('Detailed',()=>density(true,true));
      const blocks=[];
      const all=button('Expand all',()=>{
        const expand=blocks.some(b=>!b.open);
        blocks.forEach(b=>b.setOpen(expand));
      });
      controls.append(compact,details);
      if(tables.length>1)controls.append(all);
      root.insertBefore(controls,tables[0]);
      views.set(root,{root,controls,compact,details,blocks});
      tables.forEach((table,i)=>{
        const title=table.caption.textContent||'Block '+(i+1);
        const heading=button(title,()=>block.setOpen(!block.open));
        heading.className='manual-block-heading';
        table.id='manual-'+root.dataset.day+'-'+i;
        heading.setAttribute('aria-controls',table.id);
        const count=document.createElement('span');
        count.textContent=table.rows.length+(table.rows.length===1?' exercise':' exercises');
        heading.append(count);
        root.insertBefore(heading,table);
        const block={title,table,setOpen(open){
          this.open=open;
          heading.setAttribute('aria-expanded',String(open));
          table.classList.toggle('manual-folded',!open);
          all.textContent=blocks.every(b=>b.open)?'Collapse all':'Expand all';
        }};
        blocks.push(block);
        const prior=old?.blocks[i];
        block.setOpen(prior?.title===title?prior.open:i===0);
      });
      density(detailed,false);
    }
    // Programme updates can replace all seven days in one pass.
    if(!pending){
      pending=true;
      queueMicrotask(()=>{
        pending=false;
        if(typeof buildSearchIndex==='function')buildSearchIndex(true);
      });
    }
  }
  function reveal(el){
    const root=el.closest('.perform-render');
    const block=views.get(root)?.blocks.find(b=>b.table.contains(el));
    if(!block)return;
    block.setOpen(true);
    if(el.closest('td')?.querySelector('.manual-extra'))density(true,false);
  }
  window.bnbBlocks={mount,reveal};
  document.querySelectorAll('#site-gym .perform-render').forEach(mount);
})();
