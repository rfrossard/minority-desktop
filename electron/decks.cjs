// PowerPoint e HTML viram PDF uma vez e ficam guardados. O arquivo da pessoa nunca é alterado.
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { createHash } = require('node:crypto')
const { execFile } = require('node:child_process')

const HTML = /\.html?$/i, POWER = /\.(pptx|ppsx|potx)$/i, OFFICE = /\.(pptx?|ppsx?|potx|odp|key)$/i
const OFFICES = ['/Applications/LibreOffice.app/Contents/MacOS/soffice']
const isDeck = (f) => HTML.test(f) || OFFICE.test(f)
const kindOf = (f) => (HTML.test(f) ? 'HTML' : /\.key$/i.test(f) ? 'Keynote' : /\.odp$/i.test(f) ? 'ODP' : 'PowerPoint')

/** Muda quando o arquivo muda; em uma pasta com index.html, quando qualquer parte dela muda. */
async function stamp(file) {
  const { size, mtimeMs } = await fs.promises.stat(file)
  let sum = size, last = mtimeMs, left = 2000
  const walk = async (dir, depth) => { for (const e of await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => [])) { if (e.name.startsWith('.') || left-- < 0) continue; const f = path.join(dir, e.name); if (e.isDirectory()) { if (depth < 4) await walk(f, depth + 1) } else { const s = await fs.promises.stat(f).catch(() => null); if (s) { sum += s.size; last = Math.max(last, s.mtimeMs) } } } }
  if (/^index\.html?$/i.test(path.basename(file))) await walk(path.dirname(file), 0)
  return `${sum}-${Math.round(last)}`
}

function createDecks({ cache, render, changed = () => {}, offices = OFFICES, settle = 1200 }) {
  const done = new Map() // arquivo: { key, pdf } ou { key, why }
  const waiting = [], sources = []
  let busy = null
  const office = () => offices.find((f) => fs.existsSync(f))
  const target = (file, key) => path.join(cache, `${createHash('sha1').update(`3|${file}|${key}`).digest('hex')}.pdf`)

  async function convert(file, tmp) {
    if (HTML.test(file)) return render.html(file, tmp)
    const exe = office()
    if (exe) {
      // O LibreOffice junta as animações em uma página só: com cliques, o próprio app desenha os passos.
      const steps = POWER.test(file) && (await render.pptx(sources.push(file) - 1, true).catch(() => null))
      if (steps) return steps
      const failed = await new Promise((ok) => execFile(exe, ['--headless', `-env:UserInstallation=file://${tmp}/perfil`, '--convert-to', 'pdf', '--outdir', tmp, file], { timeout: 120000 }, ok))
      const out = path.join(tmp, `${path.basename(file, path.extname(file))}.pdf`)
      if (!failed && fs.existsSync(out)) return fs.promises.readFile(out)
    }
    if (POWER.test(file)) return render.pptx(sources.push(file) - 1)
    throw new Error('exporte em PDF ou PPTX')
  }
  async function run() {
    if (busy || !waiting.length) return
    const file = (busy = waiting.shift())
    let tmp, key
    try {
      // Ainda sendo copiado: espera o arquivo parar de crescer.
      for (let n = 0; ; n++) { key = await stamp(file); await new Promise((go) => setTimeout(go, settle)); if (key === await stamp(file) || n > 200) break }
      const to = target(file, key)
      if (!fs.existsSync(to)) {
        tmp = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'minority-'))
        const pdf = await convert(file, tmp)
        await fs.promises.mkdir(cache, { recursive: true })
        await fs.promises.writeFile(`${to}.parte`, pdf); await fs.promises.rename(`${to}.parte`, to)
      }
      done.set(file, { key, pdf: to })
    } catch (e) { if (key) done.set(file, { key, why: e.code === 'ENOENT' ? 'não encontrado' : /password|encrypt/i.test(e.message) ? 'tem senha' : e.message.length < 60 ? e.message.replace(/^Error: /, '') : 'não consegui abrir' }) } finally {
      if (tmp) await fs.promises.rm(tmp, { recursive: true, force: true }).catch(() => {})
      busy = null; changed(); run()
    }
  }
  return {
    source: (n) => sources[n],
    get busy() { return [busy, ...waiting].filter(Boolean) },
    /** { pdf } pronto, { why } quando não abre, ou { busy } enquanto prepara. */
    async state(file) {
      const key = await stamp(file).catch(() => null)
      if (!key) return {}
      const d = done.get(file)
      if (d?.key === key && (d.why || fs.existsSync(d.pdf))) return d
      const pdf = target(file, key)
      if (fs.existsSync(pdf)) { done.set(file, { key, pdf }); return { pdf } }
      if (busy !== file && !waiting.includes(file)) { waiting.push(file); run() }
      return { busy: true }
    },
    /** Joga fora os PDFs de arquivos que não existem mais. */
    async sweep(keep) { for (const f of await fs.promises.readdir(cache).catch(() => [])) if (!keep.includes(path.join(cache, f))) await fs.promises.rm(path.join(cache, f), { force: true }) },
  }
}
module.exports = { createDecks, isDeck, kindOf, HTML, OFFICE }
