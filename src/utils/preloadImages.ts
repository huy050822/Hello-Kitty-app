const loadedImages = new Map<string, HTMLImageElement>()

export function preloadImagesOnce(urls: string[]): void {
  for (const url of urls) {
    if (loadedImages.has(url)) continue

    const img = new Image()
    img.decoding = 'async'
    img.src = url
    loadedImages.set(url, img)

    if (typeof img.decode === 'function') {
      img.decode().catch((error: unknown) => {
        console.error(`Không thể giải mã ảnh đã preload: ${url}`, error)
      })
    }
  }
}
