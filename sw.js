/* ---------------- SERVICE WORKER — offline + notifications ----------------
   Offline (2026-12): so the site, the staff portal and the front door kiosk
   still open without internet and show what was last loaded.
   - The site's own files (pages, css, js): network first, so a new release
     is picked up straight away; the saved copy is only used when offline.
   - Libraries and fonts from CDNs (versioned, never change): saved copy first.
   - Database reads (Supabase REST GETs): network first; offline, the last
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

const SITE_CACHE = 'bnb-site-v2', LIB_CACHE = 'bnb-lib-v1', DATA_CACHE = 'bnb-data-v1';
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
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(req);
    if (res.ok) {
      await cache.put(key || req, res.clone()).catch(() => {});
      if (cacheName === DATA_CACHE) trim(cache);
    }
    return res;
  } catch (e) {
    const saved = await cache.match(key || req);
    if (saved) return saved;
    throw e;
  }
}

async function cacheFirst(req){
  const cache = await caches.open(LIB_CACHE);
  const saved = await cache.match(req);
  // A script loaded with an integrity check (cors) can't use an opaque copy
  // saved by an older offline warm-up: fetch a readable one instead.
  if (saved && !(saved.type === 'opaque' && req.mode === 'cors')) return saved;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') await cache.put(req, res.clone()).catch(() => {});
  return res;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (req.headers.has('Range')) return;   // video seeking (img/lessons/*.mp4)
  if (req.url.includes('/provider_directory')) return;   // never cache withdrawn contact details
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    // A page or file of the site, saved under its plain address (no ?v=
    // stamp or ?checkin= link) so only the newest copy is kept.
    event.respondWith(networkFirst(req, SITE_CACHE, url.origin + url.pathname));
  } else if (LIB_HOSTS.includes(url.hostname)) {
    event.respondWith(cacheFirst(req));
  } else if (url.hostname === DATA_HOST && url.pathname.startsWith('/rest/v1/')) {
    const user = userOf(req);
    if (!user) return;   // signed-out reads aren't worth keeping
    const key = req.url + (url.search ? '&' : '?') + '__bnb_user=' + user;
    event.respondWith(networkFirst(req, DATA_CACHE, key));
  }
});

self.addEventListener('message', (event) => {
  // Someone signed out on this device: forget everyone's saved data.
  if (event.data === 'bnb-clear-data') event.waitUntil(caches.delete(DATA_CACHE));
});

self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (event) => {
  // Drop caches from older versions of this file.
  const keep = [SITE_CACHE, LIB_CACHE, DATA_CACHE];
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
