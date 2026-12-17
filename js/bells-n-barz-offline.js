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
      bar.textContent = 'Offline — showing what was last loaded on this device. Changes won’t save until the internet is back.';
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
  // The three pages, every script and stylesheet they load, and every lazy
  // module. Fetched through sw.js, which keeps a copy of each.
  const PAGES = ['./', 'staff.html', 'kiosk.html', 'timer.html'];
  function controlled(){
    if (navigator.serviceWorker.controller) return Promise.resolve();
    return new Promise(r => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
  }
  async function warm(){
    if (!hasSW || !navigator.onLine) return;
    if (navigator.connection && navigator.connection.saveData) return;
    const build = BUILD;
    let done = '';
    try { done = localStorage.getItem('bnb-offline-warm') || ''; } catch(e){}
    if (done === build) return;
    try {
      await navigator.serviceWorker.ready;
      await controlled();
      const files = new Set(['img/performance.jpg','img/logo-header.png','img/backdrops/plates-wide.jpg'].map(f=>new URL(f,location.href).href));
      for (const p of PAGES){
        const html = await (await fetch(p, { cache: 'no-cache' })).text();
        const doc = new DOMParser().parseFromString(html, 'text/html');
        doc.querySelectorAll('script[src], link[rel="stylesheet"][href], link[rel="icon"][href], link[rel="manifest"][href]').forEach(el => {
          const u = el.getAttribute('src') || el.getAttribute('href');
          files.add(new URL(u.replace('__BUILD__', build), new URL(p, location.href)).href);
        });
      }
      // The lazy modules, listed in bells-n-barz-boot.js (read from the file
      // itself, since kiosk.html doesn't load it).
      const boot = await (await fetch('js/bells-n-barz-boot.js?v=' + build)).text();
      for (const m of boot.matchAll(/file:\s*'(js\/[^']+\.js)'/g)) files.add(new URL(m[1] + '?v=' + build, location.href).href);
      for (const f of files){
        const cross = new URL(f).origin !== location.origin;
        // Libraries are saved readable (cors), so scripts with integrity checks can use them offline.
        await fetch(f, cross ? { mode: 'cors', credentials: 'omit' } : {}).catch(() => cross ? fetch(f, { mode: 'no-cors' }).catch(() => {}) : null);
      }
      localStorage.setItem('bnb-offline-warm', build);
    } catch(e){ /* try again on the next visit */ }
  }
  window.addEventListener('load', () => setTimeout(warm, 8000));
})();
