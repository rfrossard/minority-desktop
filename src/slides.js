// Página escondida que desenha um PowerPoint, um slide por página, para virar PDF. Nada sai do computador.
import { PptxViewer, RECOMMENDED_ZIP_LIMITS } from '@aiden0z/pptx-renderer'
import JSZip from 'jszip'
import { builds } from './builds.js'

const MOST = 200

window.draw = async (n, moving) => {
  const file = await (await fetch(`api/deck-source?n=${n}`)).arrayBuffer()
  const stage = Object.assign(document.createElement('div'), { hidden: true })
  document.body.append(stage)
  const viewer = new PptxViewer(stage, { zipLimits: RECOMMENDED_ZIP_LIMITS, pdfjs: false, externalMedia: 'block' })
  await viewer.open(file, { renderMode: 'slide', lazySlides: true })
  const { slideCount, slideWidth, slideHeight, presentationData } = viewer
  const zip = await JSZip.loadAsync(file), xmls = await Promise.all(presentationData.slides.map((s) => zip.file(s.slidePath)?.async('string') ?? ''))
  if (moving && !presentationData.slides.some((s, i) => !s.hidden && builds(xmls[i]).length > 1)) return { pages: 0 }
  let pages = 0
  for (let i = 0; i < slideCount && pages < MOST; i++) {
    // Slides ocultos no PowerPoint continuam ocultos aqui.
    if (presentationData.slides[i]?.hidden) continue
    const slide = presentationData.slides[i], xml = xmls[i]
    for (const step of builds(xml)) {
      if (pages >= MOST) break
      // Cada clique da animação é uma página: o slide é lido de novo com o que já apareceu.
      if (step !== xml) Object.assign(slide, { sourceXml: step, nodes: [], nodesMaterialized: false, placeholderInheritanceResolved: false })
      const page = Object.assign(document.createElement('div'), { className: 'page' })
      page.style.width = `${slideWidth}px`; page.style.height = `${slideHeight}px`
      document.body.append(page)
      await viewer.renderSlideToContainer(i, page, 1)?.ready
      pages++
    }
  }
  stage.remove()
  await document.fonts.ready
  await Promise.all([...document.images].map((i) => i.decode().catch(() => {})))
  await new Promise((go) => setTimeout(go, 700))
  return { pages, width: slideWidth, height: slideHeight }
}
