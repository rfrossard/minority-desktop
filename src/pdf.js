// PDF de uma pasta escolhida vira apresentação: cada página é um slide.
export async function openPdf(src) {
  const pdf = await import('pdfjs-dist')
  pdf.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href
  const doc = await pdf.getDocument({ url: src, disableAutoFetch: true }).promise
  // Uma apresentação pode trazer o próprio ritmo; sem ele, vale o tempo de leitura.
  const pace = /^ritmo-ms ([\d,]+)$/.exec((await doc.getMetadata().catch(() => null))?.info?.Keywords ?? '')?.[1].split(',').map(Number) ?? []
  const count = Math.min(doc.numPages, 80), slides = []
  for (let n = 1; n <= count; n++) {
    const page = await doc.getPage(n)
    const words = (await page.getTextContent()).items.reduce((s, i) => s + (i.str?.trim() ? i.str.trim().split(/\s+/).length : 0), 0)
    slides.push({ ms: pace[n - 1] || readingTime(words), load: (width) => draw(page, width) })
  }
  return slides
}
/** De 4 a 9 segundos por slide, conforme a quantidade de texto. */
export const readingTime = (words) => Math.min(9000, Math.max(4000, 2500 + words * 90))

async function draw(page, width = 1280) {
  const height = Math.round((width * 9) / 16)
  const base = page.getViewport({ scale: 1 }), k = Math.min(width / base.width, height / base.height)
  const viewport = page.getViewport({ scale: k })
  const c = Object.assign(document.createElement('canvas'), { width, height }), g = c.getContext('2d')
  g.fillStyle = '#fff'; g.fillRect(0, 0, width, height)
  const x = (width - viewport.width) / 2, y = (height - viewport.height) / 2
  await page.render({ canvas: c, canvasContext: g, viewport, transform: [1, 0, 0, 1, x, y] }).promise
  return c
}
