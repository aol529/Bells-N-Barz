/* =========================================================================
   BELLE'S N' BARZ — OFFLINE (the site, staff.html, kiosk.html)
   Works with sw.js, which keeps copies of the site's files and of database
   reads so the pages still open without internet (see the top of sw.js).
   This file:
   - registers sw.js on every page (it used to be registered only for alerts);
   - shows a bar while offline: what's on screen is the last saved copy and
     changes won't save (the kiosk has its own message, so not there);
   - forgets the saved database reads when someone signs out on this device;
   - once per release, quietly fetches the three pages, the files they load
     and every lazy-loaded module (BNB_MODULES in bells-n-barz-boot.js, read from that file), so
     pages and screens not opened yet also work offline.
     Skipped when the browser asks to save data.
   Loaded right after bells-n-barz-boot.js (kiosk.html: after its own
   Supabase connection; timer.html: on its own, no sign-in).
   ========================================================================= */
(function(){
  // This release's stamp, from this script's own ?v= link (kiosk.html has no BNB_BUILD).
  const BUILD = (document.currentScript && new URL(document.currentScript.src).searchParams.get('v')) || 'dev';
  const hasSW = 'serviceWorker' in navigator;
  if (hasSW) navigator.serviceWorker.register('sw.js').catch(() => {});

  /* ---------------- OFFLINE BAR ---------------- */
  // No bar on the kiosk (it has its own message) or the TV timer (it needs no internet).
  const isKiosk = document.body && (document.body.classList.contains('kiosk') || document.body.classList.contains('gt'));
  let bar = null;
  function showBar(){
    if (isKiosk) return;
    if (!bar){
      bar = document.createElement('div');
      bar.className = 'bnb-offline-bar';
      bar.setAttribute('role', 'status');
      bar.textContent = document.getElementById('tab-session')?'Offline · Check workout sync for pending edits.':'Offline · Showing previously loaded data.';
      document.body.appendChild(bar);
    }
    bar.hidden = navigator.onLine;
    document.body.classList.toggle('bnb-is-offline', !navigator.onLine);
  }
  function ready(fn){ if (document.body) fn(); else document.addEventListener('DOMContentLoaded', fn); }
  ready(() => {
    if (!navigator.onLine) showBar();
    window.addEventListener('offline', showBar);
    window.addEventListener('online', showBar);
  });

  /* ---------------- FORGET ON SIGN-OUT ---------------- */
  function clearData(){
    // Door-code secrets (sql/125) belong to whoever signed in here.
    try { Object.keys(localStorage).filter(k => k.startsWith('bnb-door-secret-')).forEach(k => localStorage.removeItem(k)); } catch(e){}
    if (!hasSW) return;
    navigator.serviceWorker.ready.then(reg => { if (reg.active) reg.active.postMessage('bnb-clear-data'); }).catch(() => {});
  }
  window.bnbClearOfflineData = clearData;
  if (typeof bnbClient !== 'undefined' && bnbClient.auth && bnbClient.auth.onAuthStateChange){
    bnbClient.auth.onAuthStateChange(event => { if (event === 'SIGNED_OUT') clearData(); });
  }

  /* ---------------- WARM THE CACHE ---------------- */
  const PAGES=['./','index.html','staff.html','kiosk.html','timer.html','privacy.html','shop-terms.html'];
  const marker='bnb-offline-warm';
  let pending;
  function prepare(){
    if(!hasSW||!window.caches||!navigator.onLine)return Promise.resolve(false);
    if(!pending)pending=warm().catch(()=>false).finally(()=>pending=null);
    return pending;
  }
  async function warm(){
    await navigator.serviceWorker.ready;
    if(!navigator.serviceWorker.controller)await new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
    const site=await caches.open('bnb-site-v2'),lib=await caches.open('bnb-lib-v1');
    const absolute=f=>new URL(f,location.href).href;
    const files=new Set(['img/performance.jpg','img/logo-header.png','img/backdrops/plates-wide.jpg','icon-192.png','icon-512.png'].map(absolute));
    async function checked(f){
      const url=new URL(f,location.href),local=url.origin===location.origin;
      const res=await fetch(url.href,local?{cache:'no-cache'}:{mode:'cors',credentials:'omit'});
      if(!res.ok)throw Error('Asset unavailable');
      const saved=await (local?site:lib).match(local?url.origin+url.pathname:url.href);
      if(!saved?.ok)throw Error('Storage unavailable');
      return res;
    }
    for(const page of PAGES){
      const html=await (await checked(page)).text();
      const doc=new DOMParser().parseFromString(html,'text/html');
      doc.querySelectorAll('script[src],link[rel="stylesheet"][href],link[rel="icon"][href],link[rel="manifest"][href]').forEach(el=>{
        const url=new URL(el.getAttribute('src')||el.getAttribute('href'),absolute(page));
        if(url.origin===location.origin||url.hostname==='cdn.jsdelivr.net')files.add(url.href);
      });
    }
    const boot=await (await checked('js/bells-n-barz-boot.js?v='+BUILD)).text();
    for(const m of boot.matchAll(/file:\s*'(js\/[^']+\.js)'/g))files.add(absolute(m[1]+'?v='+BUILD));
    // Font faces are referenced by the CSS, not by HTML link elements.
    const styles=await (await checked('css/member.css?v='+BUILD)).text();
    for(const font of styles.matchAll(/url\((fonts\/[\w-]+\.woff2)\)/g))files.add(absolute('css/'+font[1]));
    const queue=[...files].filter(url=>!url.startsWith(absolute('css/member.css?')));
    await Promise.all(Array.from({length:4},async()=>{while(queue.length)await checked(queue.shift())}));
    try{localStorage.setItem(marker,BUILD)}catch{}
    return true;
  }
  window.bnbPrepareOffline=prepare;
  async function automatic(){
    if(navigator.connection?.saveData||!hasSW||!navigator.onLine)return;
    try{if(localStorage.getItem(marker)===BUILD&&await caches.match(new URL('index.html',location.href).href))return}catch{}
    await prepare();
  }
  window.addEventListener('online',automatic);
  window.addEventListener('load',()=>setTimeout(automatic,8000));
})();
