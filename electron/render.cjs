// Transforma apresentações em PDF, sem abrir nenhum outro programa na frente da pessoa.
const { BrowserWindow, session } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL, fileURLToPath } = require('node:url')
const { inside } = require('./files.cjs')

const W = 1600, H = 900, MOST = 200
const wait = (ms) => new Promise((go) => setTimeout(go, ms))

async function withWindow(prefs, work, ms = 150000) {
  const w = new BrowserWindow({ show: false, width: W, height: H, useContentSize: true, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, ...prefs } })
  w.webContents.setAudioMuted(true)
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  let timer
  try { return await Promise.race([work(w, w.webContents), new Promise((_, no) => { timer = setTimeout(() => no(new Error('demorou demais para abrir')), ms) })]) } finally { clearTimeout(timer); if (!w.isDestroyed()) w.destroy() }
}
const pdfOf = (wc, width, height) => wc.printToPDF({ printBackground: true, margins: { top: 0, bottom: 0, left: 0, right: 0 }, pageSize: { width, height } })

/** PowerPoint desenhado pelo próprio app. n: número do arquivo que a página pode pedir. moving: só se tiver animação de clique; senão, null. */
const pptx = (n, moving = false) => withWindow({}, async (w, wc) => {
  await wc.loadURL('app://local/slides.html')
  const { pages, width, height } = await wc.executeJavaScript(`draw(${Number(n)}, ${!!moving})`)
  if (moving && !pages) return null
  if (!pages) throw new Error('não tem slides')
  return pdfOf(wc, width / 96, height / 96)
})

// Funções que rodam dentro da página em HTML.
const CALM = '*,*::before,*::after{transition-duration:0s!important;transition-delay:0s!important;animation-duration:.001s!important;animation-delay:0s!important;scroll-behavior:auto!important}::-webkit-scrollbar{display:none}'
/** O que está à vista agora: muda quando o slide muda. */
const LOOK = () => {
  const seen = []
  for (let y = 1; y < 8; y++) for (let x = 1; x < 8; x++) { const e = document.elementFromPoint((innerWidth * x) / 8, (innerHeight * y) / 8); seen.push(e ? `${e.tagName}${e.className?.baseVal ?? e.className}${(e.textContent ?? '').slice(0, 60)}` : '') }
  return [location.hash, Math.round(scrollX), Math.round(scrollY), document.body.innerText.length, ...seen].join('|')
}
const KEY = () => { const e = new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', bubbles: true, cancelable: true }); for (const k of ['keyCode', 'which']) Object.defineProperty(e, k, { get: () => 39 }); (document.activeElement ?? document.body).dispatchEvent(e) }
/** Pontos de parada de uma página que rola: cada bloco do tamanho da tela, ou uma tela por vez. */
const STOPS = () => {
  const end = Math.max(0, document.documentElement.scrollHeight - innerHeight)
  const tall = [...document.querySelectorAll('section,article,.slide,[data-slide],.page')].map((e) => e.getBoundingClientRect()).filter((r) => r.width > innerWidth * 0.6 && r.height > innerHeight * 0.7 && r.height < innerHeight * 1.4).map((r) => Math.min(end, Math.round(r.top + scrollY)))
  const tops = [...new Set(tall)].sort((a, b) => a - b).filter((v, i, l) => !i || v - l[i - 1] > innerHeight * 0.5)
  if (tops.length > 2 || (tops.length === 2 && end < innerHeight * 1.5)) return tops
  const out = []
  for (let y = 0; y < end + 1; y += Math.round(innerHeight * 0.96)) out.push(Math.min(y, end))
  if (out.at(-1) < end) out.push(end)
  return out
}
const REVEAL = () => (window.Reveal?.getSlides ? window.Reveal.getSlides().length : 0)

/** Apresentação em HTML: um retrato de cada slide, passado pelo Reveal, pela seta do teclado ou rolando a página. */
function html(file, tmp) {
  const s = session.fromPartition('apresentacoes'), root = path.dirname(file)
  s.setPermissionRequestHandler((_wc, _p, done) => done(false)); s.setPermissionCheckHandler(() => false)
  s.removeAllListeners('will-download'); s.on('will-download', (e) => e.preventDefault())
  // A página lê só a própria pasta e o que buscaria na internet ao abrir em um navegador.
  s.webRequest.onBeforeRequest((d, done) => { const u = d.url; let ok = /^(https|data|blob|devtools):/.test(u); if (u.startsWith('file:')) try { const f = fileURLToPath(u.split(/[?#]/)[0]); ok = f === file || inside(f, root) || inside(f, tmp) } catch {} done({ cancel: !ok }) })
  return withWindow({ session: s, offscreen: { deviceScaleFactor: 1.5 } }, async (w, wc) => {
    const js = (f) => wc.executeJavaScript(`(${f})()`, true)
    wc.on('will-navigate', (e) => { if (e.url.split('#')[0] !== wc.getURL().split('#')[0]) e.preventDefault() })
    // Uma fonte ou imagem da internet que não responde não prende a apresentação.
    await Promise.race([wc.loadURL(pathToFileURL(file).href), wait(15000)])
    await wc.insertCSS(CALM)
    await Promise.race([js(() => document.fonts.ready.then(() => 0)), wait(5000)])
    await wait(900)
    const shots = []
    const take = async () => {
      const image = await wc.capturePage(), name = `${shots.length}.jpg`
      if (image.isEmpty()) throw new Error('não desenhou nada')
      fs.writeFileSync(path.join(tmp, name), image.toJPEG(90))
      shots.push({ name, text: await js(() => { const e = document.querySelector('.reveal .present:not(.stack)'); return (e ?? document.body).innerText.slice(0, 4000) }).catch(() => '') })
    }
    const slides = await js(REVEAL)
    if (slides > 1) for (let i = 0; i < Math.min(slides, MOST); i++) {
      // Cada parte que aparece aos poucos no slide vira um passo próprio.
      const parts = await wc.executeJavaScript(`new Set([...Reveal.getSlides()[${i}].querySelectorAll('.fragment')].map((e, n) => e.dataset.fragmentIndex ?? n)).size`)
      for (let f = -1; f < parts && shots.length < MOST; f++) {
        await wc.executeJavaScript(`{ const { h, v } = Reveal.getIndices(Reveal.getSlides()[${i}]); Reveal.slide(h, v ?? 0, ${f}) } 0`)
        await wait(350); await take()
      }
    } else {
      await take()
      let before = await js(LOOK), y = await js(() => scrollY)
      await js(KEY); await wait(500)
      let now = await js(LOOK)
      const moved = (await js(() => scrollY)) !== y
      if (now !== before && !moved) {
        const first = before
        // Para no último slide, ou quando a apresentação recomeça.
        while (now !== before && now !== first && shots.length < MOST) { await take(); before = now; await js(KEY); await wait(500); now = await js(LOOK) }
      } else {
        const stops = await js(STOPS)
        shots.length = 0
        for (const top of stops.slice(0, 40)) { await wc.executeJavaScript(`scrollTo(0, ${top})`); await wait(300); await take() }
      }
    }
    const safe = (t) => t.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`)
    // O texto vai atrás da imagem: dele sai o tempo de leitura de cada slide.
    fs.writeFileSync(path.join(tmp, 'folhas.html'), `<!doctype html><meta charset="utf-8"><style>body{margin:0}div{position:relative;width:${W}px;height:${H}px;overflow:hidden;break-after:page}div:last-child{break-after:auto}p{margin:0;font-size:6px}img{position:absolute;inset:0;width:100%;height:100%}</style>${shots.map((q) => `<div><p>${safe(q.text)}</p><img src="${q.name}"></div>`).join('')}`)
    return withWindow({ session: s }, async (_w, page) => { await page.loadFile(path.join(tmp, 'folhas.html')); return pdfOf(page, W / 96, H / 96) })
  })
}
module.exports = { pptx, html }
