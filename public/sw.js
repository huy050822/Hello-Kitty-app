const CACHE_NAME = 'hellokitty-assets-v3'
const ASSET_IMAGES = [
  '/assets/idle.webp',
  '/assets/kitty-angry.webp',
  '/assets/kitty-eat.webp',
  '/assets/kitty-fun.webp',
  '/assets/kitty-home.webp',
  '/assets/kitty-icon.webp',
  '/assets/kitty-icon.png',
  '/assets/kitty-normal.webp',
  '/assets/kitty-sad.webp',
  '/assets/kitty-sleep.webp',
  '/assets/kitty-tired.webp',
  '/assets/kitty-wait.webp',
  '/assets/kitty-warmth.webp',
  '/assets/kitty-water.webp',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSET_IMAGES))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  if (event.request.mode === 'navigate') return

  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)

  if (url.hostname.includes('supabase.co')) return

  if (
    url.origin === self.location.origin &&
    url.pathname.startsWith('/assets/')
  ) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME)
        const cached = await cache.match(request)
        if (cached) return cached

        const response = await fetch(request)
        if (response.ok && !response.redirected) {
          try {
            await cache.put(request, response.clone())
          } catch (error) {
            console.error('Không lưu được asset vào cache:', error)
          }
        }
        return response
      })(),
    )
    return
  }
})
