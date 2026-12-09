const CACHE_NAME = 'hellokitty-assets-v5'
const IMAGE_CACHE = 'kitty-images-v1'
const ASSET_IMAGES = [
  '/assets/idle.webp',
  '/assets/kitty-angry.webp',
  '/assets/kitty-eat.webp',
  '/assets/kitty-egg.webp',
  '/assets/kitty-egg-2.webp',
  '/assets/kitty-egg-3.webp',
  '/assets/kitty-egg-4.webp',
  '/assets/kitty-egg-5.webp',
  '/assets/kitty-egg-6.webp',
  '/assets/kitty-egg-7.webp',
  '/assets/kitty-egg-8.webp',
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
            .filter((key) => key !== CACHE_NAME && key !== IMAGE_CACHE)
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
    /\.(webp|png|jpe?g|svg)$/i.test(url.pathname)
  ) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(IMAGE_CACHE)
        const cachedImage = await cache.match(request)
        if (cachedImage) return cachedImage

        const cachedAsset = await caches.match(request)
        if (cachedAsset) {
          try {
            await cache.put(request, cachedAsset.clone())
          } catch (error) {
            console.error('Không lưu được ảnh vào cache:', error)
          }
          return cachedAsset
        }

        const response = await fetch(request)
        if (response.ok) {
          try {
            await cache.put(request, response.clone())
          } catch (error) {
            console.error('Không lưu được ảnh vào cache:', error)
          }
        }
        return response
      })(),
    )
  }
})

self.addEventListener('push', (event) => {
  let payload = {
    title: 'Bạn có một bức thư mới',
    body: 'Mở app Hello Kitty để đọc thư nhé!',
    url: '/',
  }

  if (event.data) {
    try {
      payload = { ...payload, ...event.data.json() }
    } catch {
      payload.body = event.data.text()
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/assets/kitty-icon.png',
      badge: '/assets/kitty-icon.png',
      data: { url: payload.url || '/' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const targetUrl = event.notification.data?.url || '/'

  event.waitUntil(
    clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if ('focus' in client) return client.focus()
        }
        return clients.openWindow(targetUrl)
      }),
  )
})
