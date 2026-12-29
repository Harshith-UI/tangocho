// sw.js — service worker. Lets the app open and work with no connection after
// the first visit. Same-origin files are fetched network-first (so a new deploy
// shows up right away) and served from the cache when offline. Fonts and the
// Supabase library are cached as they are used. API calls are never cached.

const CACHE = 'tangocho-v6';

const SHELL = [
  './',
  './index.html',
  './styles.css',
  './config.js',
  './manifest.webmanifest',
  './js/app.js',
  './js/deck.js',
  './js/store.js',
  './js/cloud.js',
  './js/sync.js',
  './js/render.js',
  './data/index.json',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

const CACHEABLE_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => precache(cache))
      .then(() => self.skipWaiting()),
  );
});

// The shell, plus every vocabulary file that data/index.json lists (the single
// original file, or several parts on a hosted copy).
async function precache(cache) {
  await Promise.allSettled(SHELL.map((url) => cache.add(url).catch(() => null)));
  try {
    const index = await (await fetch('./data/index.json')).json();
    const files = Array.isArray(index.files) && index.files.length ? index.files : ['mnn_vocab_L1-25.json'];
    await Promise.allSettled(files.map((name) => cache.add(`./data/${name}`).catch(() => null)));
  } catch {
    // Installed while offline: the vocabulary is cached on the next online visit.
  }
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const sameOrigin = url.origin === self.location.origin;

  if (sameOrigin) {
    event.respondWith(networkFirst(request));
    return;
  }
  if (CACHEABLE_HOSTS.includes(url.hostname)) {
    event.respondWith(staleWhileRevalidate(request));
  }
  // Everything else (the Supabase API) goes straight to the network.
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request, { cache: 'no-cache' });
    if (response && response.ok) cache.put(request, response.clone());
    return response;
  } catch (err) {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    if (request.mode === 'navigate') {
      const shell = await cache.match('./index.html');
      if (shell) return shell;
    }
    throw err;
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  const refresh = fetch(request)
    .then((response) => {
      if (response && (response.ok || response.type === 'opaque')) cache.put(request, response.clone());
      return response;
    })
    .catch(() => null);
  if (cached) {
    refresh.catch(() => null);
    return cached;
  }
  const fresh = await refresh;
  if (fresh) return fresh;
  return new Response('', { status: 504, statusText: 'Offline' });
}
