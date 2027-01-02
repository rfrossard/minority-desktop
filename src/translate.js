import { WEB } from './where.js'

// Tradutor dentro do app: roda no computador, com os modelos que vêm no pacote. Nenhum texto sai daqui.
export const LANGS = { pt: 'Português', en: 'Inglês' }

// Um idioma só para o app inteiro: telas, títulos e resumos. O outro aparece como botão em cada resumo.
const MAIN = 'maestro.idioma'
const read = (k, base) => { try { return localStorage.getItem(k) ?? base } catch { return base } }
let main = LANGS[read(MAIN, 'pt')] ? read(MAIN, 'pt') : 'pt'
export const mainLang = () => main
export const otherLangs = () => Object.keys(LANGS).filter((l) => l !== main)
export function setMain(l) { if (!LANGS[l]) return; main = l; try { localStorage.setItem(MAIN, l) } catch {} }

const COMMON = {
  pt: 'não uma um que com para mais como dos das foi são pela pelo sobre também ao seu sua já nas nos ou isso está você entre até novo nova diz vai em do da os',
  en: 'the and of to in is that for with on are this from by it as was be an at has have will its new how why what your can not says a',
  es: 'el los las una del con para más como fue son por sobre también al su ya está entre hasta nuevo nueva dice y en es lo se no un pero qué',
  fr: 'le les des une du et pour plus dans que est sur avec par sont aux son ses pas nouveau nouvelle cette ce il elle au en un ou comment',
}
const SETS = Object.entries(COMMON).map(([l, w]) => [l, new Set(w.split(' '))])
/** Idioma de um texto, pelas palavras pequenas que ele usa. Sem sinais, vale o palpite. */
export function langOf(text, guess = 'en') {
  const words = text.toLowerCase().slice(0, 6000).match(/\p{L}+/gu) ?? []
  const score = SETS.map(([l, set]) => [l, words.reduce((n, w) => n + set.has(w), 0)])
  const s = text.toLowerCase()
  for (const x of score) { if (x[0] === 'pt') x[1] += (s.match(/ão|ções|nh|lh|[õã]/g) ?? []).length; if (x[0] === 'es') x[1] += (s.match(/ñ|ción|[¿¡]/g) ?? []).length * 2 }
  score.sort((a, b) => b[1] - a[1])
  return score[0][1] && score[0][1] > score[1][1] ? score[0][0] : guess
}

let worker = null, ready = null, serial = 0, queue = Promise.resolve()
const pending = new Map()
function call(name, ...args) {
  if (!worker) {
    worker = new Worker('traducao/motor/translator-worker.js')
    worker.onmessage = ({ data: { id, result, error } }) => { const p = pending.get(id); pending.delete(id); if (error) p?.no(new Error(error.message)); else p?.ok(result) }
    const fail = () => { for (const p of pending.values()) p.no(new Error('tradutor parou')); pending.clear(); worker?.terminate(); worker = null; loaded.clear() }
    worker.onerror = fail
    ready = call('initialize', {})
    ready.catch(fail)
  }
  return new Promise((ok, no) => { const id = ++serial; pending.set(id, { ok, no }); worker.postMessage({ id, name, args }) })
}
const loaded = new Map()
function load(from, to) {
  const key = from + to
  if (!loaded.has(key)) loaded.set(key, (async () => {
    const [model, shortlist, vocab] = await Promise.all(['model', 'lex', 'vocab'].map(async (f) => { const r = await fetch(`traducao/${key}/${f}`); if (!r.ok) throw new Error('sem o modelo de tradução'); return r.arrayBuffer() }))
    if (!worker) call('hasTranslationModel', {}).catch(() => {}) // acorda o tradutor
    await ready
    await call('loadTranslationModel', { from, to }, { model, shortlist, vocabs: [vocab] })
  })().catch((e) => { loaded.delete(key); throw e }))
  return loaded.get(key)
}

/** No site, o tradutor que já vem no Chrome, quando há: ele também roda no computador. Sem ele, fica o texto original. */
async function byBrowser(list, sourceLanguage, targetLanguage) {
  const T = globalThis.Translator, can = await T?.availability({ sourceLanguage, targetLanguage })
  // Baixar os idiomas pede um clique; sem ele, fica para a próxima vez.
  if (!can || can === 'unavailable' || (can !== 'available' && !navigator.userActivation?.isActive)) throw new Error('sem tradutor neste navegador')
  const t = await T.create({ sourceLanguage, targetLanguage }), out = []
  for (const text of list) out.push({ target: { text: await t.translate(text) } })
  return out
}

// Traduções já feitas valem para a próxima abertura.
const KEPT = 'maestro.traducoes'
const kept = new Map((() => { try { return JSON.parse(localStorage.getItem(KEPT)) ?? [] } catch { return [] } })())
/** Traduz uma lista de textos. Entre dois idiomas que não são o inglês, passa por ele. */
export function translate(list, from, to) {
  if (from === to) return Promise.resolve(list)
  const key = (t) => `${from}${to}|${t}`
  const job = queue.then(async () => {
    const miss = [...new Set(list.filter((t) => t.trim() && !kept.has(key(t))))]
    if (miss.length) {
      const path = from === 'en' || to === 'en' ? [[from, to]] : [[from, 'en'], ['en', to]]
      for (const [a, b] of path) if (!WEB) await load(a, b)
      const out = WEB ? await byBrowser(miss, from, to) : await call('translate', { models: path.map(([a, b]) => ({ from: a, to: b })), texts: miss.map((text) => ({ text, html: false, qualityScores: false })) })
      miss.forEach((t, i) => kept.set(key(t), out[i].target.text.trim()))
      while (kept.size > 500) kept.delete(kept.keys().next().value)
      try { localStorage.setItem(KEPT, JSON.stringify([...kept])) } catch {}
    }
    return list.map((t) => kept.get(key(t)) ?? t)
  })
  queue = job.catch(() => {})
  return job
}

/** Nomes próprios ficam como são: só se traduz o que tem alguma palavra comum. */
export const isName = (t) => !t.split(/\s+/).some((w) => /^\p{Ll}/u.test(w))
/** O resumo inteiro em outro idioma, com o mesmo diagrama. */
export async function digestIn(d, title, from, to) {
  const words = [...new Set([...d.themes, ...d.nodes, ...d.links.map((l) => l.text ?? '')])].filter((t) => t && !isName(t))
  const [head, ...rest] = await translate([title, ...d.tldr, ...words], from, to)
  const tldr = rest.slice(0, d.tldr.length), map = new Map(words.map((w, i) => [w, rest[d.tldr.length + i].replace(/[.]$/, '')]))
  const t = (w) => map.get(w) ?? w
  return { title: head, digest: { ...d, tldr, themes: d.themes.map(t), nodes: d.nodes.map(t), links: d.links.map((l) => (l.text ? { ...l, text: t(l.text) } : l)) } }
}
/** Títulos e chamadas das novidades no idioma principal; o original fica guardado. */
export async function newsIn(items, to) {
  const out = items.map((e) => ({ ...e })), by = {}
  for (const e of out) { const l = langOf(`${e.title} ${e.summary ?? ''}`, 'en'); if (l !== to && e.id !== 'vazio' && !e.profile) (by[l] ??= []).push(e) }
  for (const [l, list] of Object.entries(by)) {
    const done = await translate(list.flatMap((e) => [e.title, e.summary ?? '']), l, to)
    list.forEach((e, i) => { e.original = e.title; e.title = done[2 * i]; e.summary = done[2 * i + 1] })
  }
  return out
}
