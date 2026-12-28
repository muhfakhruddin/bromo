const cacheName = 'bromo-status-v1';
const resources = [
  '404.html', 'assets/css/status.css', 'assets/images/bromo-landscape-small.webp',
  'assets/fonts/ibm-plex-sans.woff2', 'assets/fonts/newsreader.woff2'
].map(file => new URL(file, self.registration.scope).href);
const messages = {
  403: ['Access denied', 'You don’t have permission to access this page.'],
  408: ['Request timeout', 'The request took too long. Please try again.'],
  429: ['Too many requests', 'Please wait a moment before trying again.'],
  500: ['Internal server error', 'Something went wrong on the server. Please try again later.'],
  502: ['Bad gateway', 'The server received an invalid response. Please try again later.'],
  503: ['Service unavailable', 'The service is temporarily unavailable. Please try again later.'],
  504: ['Gateway timeout', 'The server took too long to respond. Please try again later.'],
  Offline: ['You’re offline', 'Check your internet connection and try again.'],
  Network: ['Unable to connect', 'Check your connection and try again.']
};

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(resources)));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const preload = self.registration.navigationPreload;
    if (preload) await preload.enable().catch(() => {});
    await self.clients.claim();
  })());
});

async function fallback(code, original) {
  const cache = await caches.open(cacheName);
  const template = await cache.match(resources[0]);
  if (!template) return original || Response.error();
  const [title, message] = messages[code];
  const html = (await template.text())
    .replaceAll('Page not found', title)
    .replace('>404<', '>' + code + '<')
    .replace('The page you’re looking for may have moved or no longer exists.', message)
    .replace('<a href="/bromo/">Back to home</a>', '<a href="">Try again</a>')
    .replace('<a href="/bromo/products.html">Research Products</a>', '<a href="/bromo/">Back to home</a>');
  const headers = new Headers({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  const retry = original?.headers.get('Retry-After');
  if (retry) headers.set('Retry-After', retry);
  return new Response(html, { status: original?.status || 503, headers });
}

async function navigate(event) {
  let response;
  try {
    response = await event.preloadResponse || await fetch(event.request);
  } catch {
    return fallback(self.navigator.onLine ? 'Network' : 'Offline');
  }
  if (!messages[response.status]) return response;
  return fallback(response.status, response).catch(() => response);
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  const path = new URL(request.url).pathname;
  if (request.mode === 'navigate' && /(?:\/|\.html)$/.test(path)) {
    event.respondWith(navigate(event));
  } else if (resources.includes(request.url) && request.mode !== 'navigate') {
    event.respondWith((async () => {
      const live = await fetch(request).catch(() => null);
      if (live?.ok) return live;
      return (await caches.match(request, { cacheName })) || live || Response.error();
    })());
  }
});
