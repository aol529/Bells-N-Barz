/* ---------------- SERVICE WORKER — offline + notifications ----------------
   Offline (2026-12): so the site, the staff portal and the front door kiosk
   can reopen after a successful warm-up. Live operations require a connection.
   - The site's own files (pages, css, js): network first, so a new release
     is picked up straight away; the saved copy is only used when offline.
   - Libraries and fonts from CDNs (versioned, never change): saved copy first.
   - Selected catalogue reads (Supabase REST GETs): network first; offline, the last
     answer for that same request and the same signed-in person is used.
     Saved per person (the id inside the sign-in token), and cleared when
     anyone signs out on this device (js/bells-n-barz-offline.js).
     Writes (POST/PATCH/DELETE, RPCs) are never saved or replayed here.
   Notifications:
   - Local alerts. iOS Safari's Notifications API is only reachable
     through a ServiceWorkerRegistration (reg.showNotification(...)), even
     for a plain local alert with no push server behind it; the bare
     `new Notification()` constructor silently doesn't work there. This is
     what makes the Fasting timer's "Enable Browser Alerts" fire on an
     iPhone (added to the Home Screen — see isIOS()/isStandalone() in
     js/bells-n-barz-fasting.js).
   - Web Push (the push handler below): server notifications while the
     app is closed. Clicking one opens the screen it's about. */

const SITE_CACHE = 'bnb-site-v2', LIB_CACHE = 'bnb-lib-v1', DATA_CACHE = 'bnb-data-v2';
const MEDIA_CACHE = 'bnb-lessons-v1';
let generation=0;
const DATA_HOST = 'orurnegmjqytuxbtoqkn.supabase.co';
const LIB_HOSTS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];
const DATA_MAX = 600;   // saved database answers kept; oldest dropped first

/* The signed-in person's id from the request's token ('' when signed out). */
function userOf(req){
  const auth = req.headers.get('authorization') || '';
  const part = auth.replace(/^Bearer\s+/i, '').split('.')[1];
  if (!part) return '';
  try {
    const json = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')));
    return json.role === 'authenticated' ? (json.sub || '') : '';
  } catch (e) { return ''; }
}

async function trim(cache){
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - DATA_MAX; i++) await cache.delete(keys[i]);
}

async function networkFirst(req, cacheName, key){
  const stamp=generation;
  const cache = await caches.open(cacheName).catch(()=>null);
  try {
    const res = await fetch(req);
    if (cache && res.ok && (cacheName!==DATA_CACHE || stamp===generation)){

      await cache.put(key || req, res.clone()).catch(() => {});
      if (cacheName === DATA_CACHE) trim(cache);
    }
    return res;
  } catch (e) {
    if(!cache || (cacheName===DATA_CACHE && stamp!==generation))throw e;
    const saved = await cache.match(key || req);
    if (saved) return saved;
    throw e;
  }
}

async function cacheFirst(req){
  const cache = await caches.open(LIB_CACHE).catch(()=>null);
  if(!cache)return fetch(req);
  const saved = await cache.match(req);
  // A script loaded with an integrity check (cors) can't use an opaque copy
  // saved by an older offline warm-up: fetch a readable one instead.
  if (saved && !(saved.type === 'opaque' && req.mode === 'cors')) return saved;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') await cache.put(req, res.clone()).catch(() => {});
  return res;
}

// A saved illustrated lesson can satisfy the browser's video seek requests.
async function lesson(req){
  const full=await caches.open(MEDIA_CACHE).then(c=>c.match(req.url)).catch(()=>null);
  if(!full)return fetch(req);
  const range=req.headers.get('Range');
  if(!range)return full;
  const match=/^bytes=(\d*)-(\d*)$/.exec(range);
  if(!match||(!match[1]&&!match[2]))return fetch(req);
  const blob=await full.blob(),size=blob.size;
  const start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
  const end=match[1]&&match[2]?Math.min(size-1,Number(match[2])):size-1;
  if(start>end||start>=size)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
  return new Response(blob.slice(start,end+1),{status:206,headers:{
    'Accept-Ranges':'bytes','Content-Type':blob.type||'video/mp4','Content-Length':String(end-start+1),
    'Content-Range':'bytes '+start+'-'+end+'/'+size
  }});
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if(url.origin===self.location.origin && /\/img\/(lessons|exercises)\//.test(url.pathname)){
    if(req.cache!=='reload')event.respondWith(lesson(req));
    return;
  }
  if (req.headers.has('Range')) return;
  if (url.origin === self.location.origin) {
    // A page or file of the site, saved under its plain address (no ?v=
    // stamp or ?checkin= link) so only the newest copy is kept.
    event.respondWith(networkFirst(req, SITE_CACHE, url.origin + url.pathname));
  } else if (LIB_HOSTS.includes(url.hostname)) {
    event.respondWith(cacheFirst(req));
  } else if (url.hostname === DATA_HOST && url.pathname.startsWith('/rest/v1/')) {
    // Keep sensitive rosters, messages, billing, health records and RPC results
    // out of Cache Storage (provider_directory included). mls_history (your own
    // workout history, keyed to you, cleared on sign-out) stays so the logger
    // still shows past sessions offline: this site has no separate history store.
    if(!['classes','class_sessions','exercise_guides','membership_plans','mls_history'].includes(url.pathname.slice('/rest/v1/'.length)))return;
    const user = userOf(req);
    if (!user) return;   // signed-out reads aren't worth keeping
    const key = req.url + (url.search ? '&' : '?') + '__bnb_user=' + user;
    event.respondWith(networkFirst(req, DATA_CACHE, key));
  }
});

self.addEventListener('message', (event) => {
  // Someone signed out on this device: forget everyone's saved data.
  if (event.data === 'bnb-clear-data'){generation++;event.waitUntil(caches.delete(DATA_CACHE))}
});

self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (event) => {
  // Drop caches from older versions of this file.
  const keep = [SITE_CACHE, LIB_CACHE, DATA_CACHE, MEDIA_CACHE];
  event.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((n) => n.startsWith('bnb-') && !keep.includes(n)).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

/* Push (sql/86 + supabase/functions/send-push): a notification from the
   server while the app may be closed. If the app is open and on screen,
   its own pop-up and chime already cover it, so nothing is shown here. */
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = { body: event.data && event.data.text() }; }
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      if (clientList.some((c) => c.visibilityState === 'visible')) return;
      return self.registration.showNotification(data.title || "Belle's n' Barz", {
        body: data.body || '',
        icon: 'icon-192.png',
        badge: 'icon-192.png',
        tag: data.tag || 'bnb',
        data: { url: data.url || './' }
      });
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || './';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          // Open the screen the notification is about (a push carries its
          // link, e.g. ./#messages); a local alert just focuses the app.
          if (url !== './' && 'navigate' in client) client.navigate(url).catch(() => {});
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
    })
  );
});
