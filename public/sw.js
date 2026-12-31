const CACHE_NAME = 'commons-fieldkit-shell-v2'
const APP_ROOT = '/'

async function findCachedAsset(cache, requestUrl) {
  const exact = await cache.match(requestUrl)
  if (exact) return exact

  const requestedPath = new URL(requestUrl, self.location.origin).pathname
  const keys = await cache.keys()
  const matchingKey = keys.find((key) => new URL(key.url).pathname === requestedPath)
  return matchingKey ? cache.match(matchingKey) : undefined
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME)
    const response = await fetch(APP_ROOT, { cache: 'reload' })
    if (!response.ok) throw new Error('Could not cache the FieldKit app shell.')

    await cache.put(APP_ROOT, response.clone())
    const html = await response.text()
    const assetPaths = [...html.matchAll(/(?:src|href)="([^"]+\\.(?:js|css)(?:\\?[^"]*)?)"/g)]
      .map((match) => new URL(match[1], self.location.origin).href)
    const essentialFiles = ['/manifest.webmanifest', '/icon.svg']

    await Promise.all([...assetPaths, ...essentialFiles].map(async (url) => {
      try {
        const assetResponse = await fetch(url, { cache: 'reload' })
        if (assetResponse.ok) await cache.put(url, assetResponse)
      } catch (error) {
        console.warn('FieldKit could not cache an offline asset:', url, error)
      }
    }))

    await self.skipWaiting()
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(
      keys
        .filter((key) => key.startsWith('commons-fieldkit-shell-') && key !== CACHE_NAME)
        .map((key) => caches.delete(key)),
    )
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request)
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME)
          await cache.put(APP_ROOT, response.clone())
        }
        return response
      } catch {
        const cache = await caches.open(CACHE_NAME)
        return (await findCachedAsset(cache, request.url)) || (await cache.match(APP_ROOT))
      }
    })())
    return
  }

  if (url.pathname.startsWith('/assets/') || url.pathname === '/manifest.webmanifest' || url.pathname === '/icon.svg') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME)
      const cached = await findCachedAsset(cache, request.url)
      if (cached) return cached

      try {
        const response = await fetch(request)
        if (response.ok) await cache.put(request, response.clone())
        return response
      } catch {
        return new Response('This FieldKit asset is not available offline. Reconnect and reload the app once to cache it.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        })
      }
    })())
  }
})
