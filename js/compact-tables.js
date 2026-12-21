// Keep a single set of rows, controls and event handlers at all widths.
(()=>{
  const threshold=columns=>columns>=6?900:columns>=4?680:columns===3?540:390;
  const root=document.getElementById('site-gym');
  if(!root)return;
  const groups=new Map();
  function resize(parent,width){
    if(!width)return;
    for(const table of groups.get(parent)||[]){
      table.classList.toggle('compact-rows',width<threshold(table.rows[0].cells.length));
    }
  }
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(changes=>{
    for(const item of changes)resize(item.target,item.contentRect.width);
  }):null;
  function register(table){
    const header=table.rows[0];
    if(!header||header.cells.length>8||![...header.cells].every(cell=>cell.tagName==='TH'))return;
    const parent=table.parentElement;
    if(!groups.has(parent)){groups.set(parent,new Set());observer?.observe(parent)}
    groups.get(parent).add(table);
    header.classList.add('compact-heading');
    table.setAttribute('role','table');
    [...header.cells].forEach((cell,i)=>{
      cell.scope='col';
      table.style.setProperty('--field-'+(i+1),JSON.stringify(cell.textContent.trim()||'Actions'));
    });
    if(!observer)table.classList.toggle('compact-rows',innerWidth<threshold(header.cells.length)+64);
  }
  root.querySelectorAll('table.weight-history-table,table.ref-table').forEach(register);
  const records=document.getElementById('mls-pr-board');
  if(records)new MutationObserver(()=>{
    groups.get(records)?.clear();
    records.querySelectorAll('table.pr-table').forEach(register);
    resize(records,records.clientWidth);
  }).observe(records,{childList:true});
  if(!observer)window.addEventListener('resize',()=>{
    for(const parent of groups.keys())resize(parent,parent.clientWidth||innerWidth-64);
  });
})();
