// O app em português ou inglês. O código escreve em português; em inglês, cada texto é trocado ao chegar à tela.
// Nomes de arquivos, títulos de notícias e resumos levam translate="no" e ficam como estão.
import { EN } from './en.js'
import { mainLang } from './translate.js'

const HOLE = /\{(n|=|)\}/g
const NAMES = new Set(['campus de stanford', 'turbina', 'globo', 'núcleo', 'relógio', 'leitura da câmera', 'suas mãos', 'máquina', 'gestos da sessão']) // peças do próprio app
const NUMBER = '[+-]?\\d[\\d.,:]*'
const exact = new Map(), shapes = []
for (const [pt, en] of Object.entries(EN)) {
  if (!/\{(n|=|)\}/.test(pt)) { exact.set(pt.toLowerCase(), en); continue }
  const kinds = [...pt.matchAll(HOLE)].map((m) => m[1])
  const source = pt.split(/\{(?:n|=|)\}/).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).reduce((a, s, i) => `${a}(${kinds[i - 1] === 'n' ? NUMBER : '.+?'})${s}`)
  shapes.push({ re: new RegExp(`^${source}$`, 'is'), en, kinds, size: pt.replace(HOLE, '').length })
}
// O texto mais específico vale antes.
shapes.sort((a, b) => b.size - a.size)
const like = (from, to) => (/^\p{Lu}/u.test(from) ? to[0].toUpperCase() + to.slice(1) : /^\p{Ll}/u.test(from) && !/^(I |[A-Z]{2}|English|Portuguese|YouTube)/.test(to) ? to[0].toLowerCase() + to.slice(1) : to)
const dotted = (s) => s.replace(/(\d),(\d)/g, '$1.$2')

/** Texto em inglês, ou null quando não é um texto do app. */
export function english(text) {
  const s = text.replace(/\s+/g, ' ').trim()
  if (!s || s.length > 400) return null
  const hit = exact.get(s.toLowerCase())
  if (hit) return like(s, hit)
  if (/^[\d.,:%×°+ −-]+(s|×|km|min|m)?$/.test(s)) return /\d,\d/.test(s) ? dotted(s) : null
  // Várias frases, ou uma lista: cada parte se traduz sozinha, se todas forem conhecidas.
  const whole = split(s, 1)
  if (whole) return whole
  for (const { re, en, kinds } of shapes) {
    const m = re.exec(s)
    if (!m) continue
    let i = 0
    return like(s, en.replace(/\{\}/g, () => { const v = m[++i], kind = kinds[i - 1]; return kind === 'n' ? dotted(v) : kind === '=' ? (NAMES.has(v.toLowerCase()) ? exact.get(v.toLowerCase()) ?? v : v) : english(v) ?? v }))
  }
  // Um número e o que ele conta.
  const n = /^(\d+) (.+)$/.exec(s), unit = n && exact.get(n[2].toLowerCase())
  if (unit) return `${n[1]} ${like(n[2], unit)}`
  // Vírgulas também separam conteúdo da pessoa: com elas, só vale quando tudo é conhecido.
  return split(s, 0)
}
const CUTS = [/( )(?=\S$)/, /( {1,2}· {1,2})/, /(?<=[.!?])( )/, /(; )/, /(, )/]
function split(s, all) {
  for (const cut of CUTS) {
    const parts = s.split(cut)
    if (parts.length < 3) continue
    let known = 0
    const out = parts.map((p, k) => {
      if (k % 2) return p
      if (/^[\d.,:%]+$/.test(p)) { known++; return p }
      const bare = /\.$/.test(p) && !exact.has(p.toLowerCase()) ? english(p.slice(0, -1)) : null, v = bare !== null ? `${bare}.` : english(p)
      if (v !== null) known++
      return v ?? p
    })
    if (known === (parts.length + 1) / 2 || (!all && known && cut !== CUTS[4])) return out.join('')
  }
  return null
}
// O que se desenha a cada quadro não pode procurar a tradução de novo.
const drawn = new Map()
export function tr(text) {
  if (mainLang() !== 'en' || typeof text !== 'string') return text
  if (!drawn.has(text)) { if (drawn.size > 400) drawn.clear(); drawn.set(text, english(text) ?? text) }
  return drawn.get(text)
}
export const locale = () => (mainLang() === 'en' ? 'en-US' : 'pt-BR')
/** Escreve só quando muda: a cada quadro, o texto na tela pode estar em outro idioma. */
export function put(el, text) { if (el.said !== text) { el.said = text; el.textContent = text } }

const ATTRS = ['aria-label', 'title', 'placeholder']
const kept = new WeakMap() // o que está na tela e o português de onde veio
const spaced = (from, to) => from.match(/^\s*/)[0] + to + from.match(/\s*$/)[0]
function swap(owner, key, now, write) {
  const mine = kept.get(owner) ?? kept.set(owner, {}).get(owner), was = mine[key]
  if (now === null || now === '') return
  const source = was && was.out === now ? was.source : now, found = mainLang() === 'en' ? english(source) : null
  const out = found === null ? source : spaced(source, found)
  mine[key] = { source, out }
  if (out !== now) write(out)
}
const raw = (n) => !!(n.nodeType === 1 ? n : n.parentElement)?.closest('[translate="no"], script, style')
const text = (n) => { if (!raw(n)) swap(n, 'text', n.data, (v) => (n.data = v)) }
const attrs = (n) => { for (const a of ATTRS) if (n.hasAttribute(a)) swap(n, a, n.getAttribute(a), (v) => n.setAttribute(a, v)) }
function sweep(root) {
  if (root.nodeType === 3) return text(root)
  if (root.nodeType !== 1) return
  attrs(root)
  const walk = document.createTreeWalker(root, 5)
  for (let n; (n = walk.nextNode()); ) if (n.nodeType === 3) text(n); else attrs(n)
}
/** Acompanha a tela inteira. Chamar de novo depois de trocar o idioma. */
let seen = null
export function relabel() {
  document.documentElement.lang = locale()
  sweep(document.body)
  if (seen) return
  seen = new MutationObserver((list) => {
    if (mainLang() !== 'en') return
    for (const m of list) if (m.type === 'childList') m.addedNodes.forEach(sweep); else if (m.type === 'characterData') text(m.target); else attrs(m.target)
  })
  seen.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS })
}
