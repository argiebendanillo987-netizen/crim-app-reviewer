/* Service worker: keeps the app itself available offline.
   - Your own files (html, js, css): network first, so edits and new config show up right away;
     if the network is missing or slow (3 s) the saved copy is used.
   - Fonts and the Supabase library: saved copy first.
   Your books, text and questions live in IndexedDB (js/store.js), not here. */
const VER = 'crimrev-v2';
const SHELL = [
  './', 'index.html', 'css/app.css',
  'js/config.js', 'js/store.js', 'js/scanner.js', 'js/quiz.js', 'js/epub.js', 'js/app.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'
];
const CDN = ['https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(VER);
    await c.addAll(SHELL);
    await Promise.all(CDN.map((u) =>
      fetch(u, { mode: 'no-cors' }).then((r) => c.put(u, r)).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== VER).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

async function networkFirst(req, c) {
  const fallback = async () => (await c.match(req, { ignoreSearch: true })) ||
    (req.mode === 'navigate' ? await c.match('index.html') : null);
  return new Promise((resolve) => {
    let done = false;
    const finish = (r) => { if (!done) { done = true; clearTimeout(timer); resolve(r); } };
    const timer = setTimeout(async () => { const hit = await fallback(); if (hit) finish(hit); }, 3000);
    fetch(req).then((r) => {
      if (r && r.ok) c.put(req, r.clone());
      finish(r);
    }).catch(async () => { finish((await fallback()) || Response.error()); });
  });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // never touch the Supabase API or storage, and leave the big text-reader files alone
  if (/\.supabase\.(co|in)$/.test(url.hostname)) return;
  if (/tesseract/i.test(url.pathname)) return;

  const sameOrigin = url.origin === self.location.origin;
  const cdn = /^cdn\.jsdelivr\.net$|^fonts\.googleapis\.com$|^fonts\.gstatic\.com$/.test(url.hostname);
  if (!sameOrigin && !cdn) return;

  e.respondWith((async () => {
    const c = await caches.open(VER);
    if (sameOrigin) return networkFirst(req, c);

    const hit = await c.match(req);
    const net = fetch(req).then((r) => {
      if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone());
      return r;
    }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    return (await net) || Response.error();
  })());
});
