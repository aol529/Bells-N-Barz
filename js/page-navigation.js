(()=>{
 function stack(){
   let pages=[],i=-1;
   return {
     add(page){if(!page||page===pages[i])return;pages.splice(i+1);pages.push(page);if(pages.length>80)pages.shift();i=pages.length-1},
     can(delta){return !!pages[i+delta]},
     move(delta){if(!this.can(delta))return null;i+=delta;return pages[i]},
     clear(){pages=[];i=-1}
   };
 }
 const history=stack(),bar=document.querySelector('.outer-header-inner');
 window.BnbPages={stack};
 if(!bar)return;
 const nav=document.createElement('nav');nav.id='page-arrows';nav.setAttribute('aria-label','Page history');
 nav.innerHTML='<button disabled aria-label="Back" title="Back (Alt + Left)" aria-keyshortcuts="Alt+ArrowLeft">←</button><button disabled aria-label="Forward" title="Forward (Alt + Right)" aria-keyshortcuts="Alt+ArrowRight">→</button>';
 bar.querySelector('.outer-brand').after(nav);
 const [back,forward]=nav.children;
 let queued=false,restoring=false,tab='',viewer;
 function paint(){back.disabled=!history.can(-1);forward.disabled=!history.can(1)}
 function capture(){
   queued=false;
   const site=document.querySelector('.site-page.active')?.id.slice(5);
   if(!site)return;
   const mode=document.querySelector('#usr-mode-switch .active')?.dataset.mode;
   const sub=site==='gym'?(tab||document.querySelector('#site-gym .tab-panel.active')?.id.slice(4)):site==='users'?mode:'';
   if(site==='users'&&!['login','signup','profile'].includes(mode))return;
   history.add(site+'/'+(sub||''));paint();
 }
 function track(key){
   if(typeof key==='string')tab=key;
   if(queued||restoring)return;
   queued=true;queueMicrotask(capture);
 }
 function move(delta){
   const page=history.move(delta);if(!page)return;
   const [site,sub]=page.split('/');
   restoring=true;
   try{
     window.switchSite(site);
     if(site==='gym'&&sub){
       const [main,section]=sub.split(':');
       if(main==='session'&&section==='review')document.querySelector('#site-home [data-pe="review"]')?.click();
       else window.switchTab(main);
       if(section&&main==='tools')document.querySelector('[data-tools-page="'+section+'"]')?.click();
       if(section&&['me','coach'].includes(main)){
         const buttons=document.querySelectorAll('#'+main+'-section-switch button');
         Array.from(buttons).find(b=>b.getAttribute('data-'+main+'-section')===section)?.click();
       }
     }else if(site==='users'&&sub)document.querySelector('#usr-mode-switch [data-mode="'+sub+'"]')?.click();
     if(site!=='gym')window.history.replaceState(null,'',location.pathname+location.search);
   }finally{restoring=false;paint()}
 }
 back.onclick=()=>move(-1);forward.onclick=()=>move(1);
 document.addEventListener('keydown',e=>{
   if(!e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.defaultPrevented||e.target.isContentEditable||e.target.closest?.('input,textarea,select,[role="textbox"]')||document.querySelector('dialog[open]'))return;
   const d=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0;
   if(d&&history.can(d)){e.preventDefault();move(d)}
 });
 document.addEventListener('bnb-auth-changed',()=>{
   const next=window.BNB_USERS?.getSelf()?.id||null;
   if(next!==viewer){viewer=next;history.clear();tab='';paint();track()}
 });
 window.BnbPages.track=track;track();
})();
