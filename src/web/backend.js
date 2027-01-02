// O lado do site que, no Mac, é o Electron: o mesmo código de electron/api.cjs, dentro do navegador.
// Arquivos e ajustes ficam na conta da pessoa. A imagem da câmera não passa por aqui nem sai do computador.
import { createApi } from '../../electron/api.cjs'
import { connect } from '../api.js'
import { hooks, nodeAt, place, take, writeFileSync } from './fs.js'
import { createReader, visit } from './reader.js'
import { ask, upload } from './server.js'

export const BOX = '/Meus arquivos', DIR = '/dados'
const PDF = /\.pdf$/i, KEPT = ['ia.json']
const shelf = (name) => `${BOX}/${PDF.test(name) ? 'Apresentações' : 'Vídeos'}/${name}`
const link = (id) => `/api/arquivo?id=${encodeURIComponent(id)}`
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n }

/** Imagens do YouTube vêm direto dele; o resto passa pelo servidor do site, que só lê o que é público. */
async function pull(url, { signal, headers } = {}) {
  const u = new URL(url), pic = /^image/.test(headers?.accept ?? '')
  if (u.hostname === '127.0.0.1') throw new Error('sem modelo local')
  if (pic && u.hostname === 'i.ytimg.com') return fetch(url, { signal, credentials: 'omit' })
  u.protocol = 'https:'
  const r = await fetch(`/api/buscar?${new URLSearchParams({ u: u.href, ...(pic && { como: 'imagem' }) })}`, { signal })
  if (r.status === 403) throw new Error((await r.json().catch(() => ({}))).error ?? 'O site respondeu 403.')
  return r
}

/** Uma linha discreta com o andamento do envio. */
function progress(name) {
  const bar = el('i'), box = el('div', { className: 'sending', role: 'status' }, el('span', { textContent: 'Enviando' }), el('b', { textContent: name, translate: false }), bar)
  document.body.append(box)
  return { set: (v) => bar.style.setProperty('--v', v), end: () => box.remove() }
}
/** Escolher arquivos precisa de um clique de verdade: com a mão, aparece um botão para o mouse. */
function pick() {
  return new Promise((done) => {
    const input = el('input', { type: 'file', multiple: true, accept: '.mp4,.m4v,.mov,.webm,.pdf,.srt,.vtt' })
    let box = null
    const end = () => { box?.remove(); done([...input.files].map(enter)) }
    input.onchange = end; input.oncancel = end
    if (navigator.userActivation?.isActive) return input.click()
    document.querySelector('#visit')?.remove()
    box = el('div', { id: 'visit', role: 'alertdialog', ariaLabel: 'Escolher arquivos' }, el('p', { textContent: 'Para escolher arquivos, o navegador pede um clique do mouse. Arrastar para a janela também funciona.' }), el('div', {}, el('button', { className: 'hot go', type: 'button', textContent: 'Escolher arquivos', onclick: () => input.click() }), el('button', { className: 'hot', type: 'button', textContent: 'Agora não', onclick: end })))
    document.body.append(box)
  })
}
let turn = 0
function enter(file) { const p = `/entrada/${++turn}/${file.name.replace(/\//g, ' ')}`; place(p, { file, size: file.size, time: file.lastModified }); return p }

export function start({ conta, arquivos = [], ajustes = null }) {
  const active = conta?.estado === 'ativa', own = active ? conta.id : 'visita'
  const names = new Set(), seen = {}
  for (const f of arquivos) {
    const dot = f.nome.lastIndexOf('.')
    let name = f.nome
    for (let n = 2; names.has(name); n++) name = `${f.nome.slice(0, dot)} ${n}${f.nome.slice(dot)}`
    names.add(name); seen[shelf(name)] = f.em
    place(shelf(name), { id: f.id, size: f.tamanho, time: f.data, link: link(f.id) })
  }
  // Ajustes: da conta; sem conta, deste navegador.
  const spot = (f) => `web.${own}.${f}`, local = (f) => { try { return JSON.parse(localStorage.getItem(spot(f))) } catch { return null } }
  const mine = active ? ajustes ?? {} : { fontes: local('fontes.json'), gosto: local('gosto.json') }
  for (const [k, v] of Object.entries(mine)) if (v) writeFileSync(`${DIR}/${k}.json`, JSON.stringify(v))
  for (const f of KEPT) { const v = local(f); if (v) writeFileSync(`${DIR}/${f}`, JSON.stringify(v)) }
  writeFileSync(`${DIR}/vistos.json`, JSON.stringify(seen))

  const now = { ...mine }
  let timer = null
  const flush = () => {
    if (!timer) return
    clearTimeout(timer); timer = null
    fetch('/api/ajustes', { method: 'POST', keepalive: JSON.stringify(now).length < 60000, headers: { 'content-type': 'application/json' }, body: JSON.stringify(now) }).catch(() => {})
  }
  hooks.save = (file, text) => {
    const name = file.slice(DIR.length + 1), key = name.slice(0, -5)
    if (name === 'vistos.json') return
    if (active && !KEPT.includes(name)) { const v = JSON.parse(text); if (JSON.stringify(v) === JSON.stringify(now[key])) return; now[key] = v; clearTimeout(timer); timer = setTimeout(flush, 8000); return }
    try { localStorage.setItem(spot(name), text) } catch {}
  }
  addEventListener('pagehide', flush)
  addEventListener('visibilitychange', () => document.hidden && flush())
  hooks.upload = async (file, name) => {
    if (!active) throw new Error(conta ? 'Sua conta ainda espera aprovação.' : 'Entre na sua conta para guardar arquivos.')
    const line = progress(name)
    try { const f = await upload(file, name, line.set); conta.usado += f.tamanho; return { id: f.id, size: f.tamanho, time: f.data, link: link(f.id) } } finally { line.end() }
  }

  const pictures = new Map()
  const image = async (id) => {
    if (!pictures.has(id)) pictures.set(id, handle(new Request(`${location.origin}/api/image?id=${encodeURIComponent(id)}`)).then(async (r) => { if (!r.ok) throw new Error('sem imagem'); return URL.createObjectURL(await r.blob()) }))
    return pictures.get(id).catch((e) => { pictures.delete(id); throw e })
  }
  const reader = createReader({ page: async (u) => { const r = await pull(u); return r.ok ? r.text() : '' }, image })
  let awake = null
  const handle = createApi({
    dir: DIR, box: BOX, pack: '/sem-acervo', reader, fetch: pull, render: {}, offices: [],
    link: (_n, file) => nodeAt(file)?.link,
    voice: { state: () => ({ ready: false, total: 0, got: 0 }), stop: () => ({}) },
    open: visit, pickFiles: async () => { if (!active) throw new Error(conta ? 'Sua conta ainda espera aprovação.' : 'Entre na sua conta para guardar arquivos.'); return pick() },
    share: async (text, phone) => { visit(`https://wa.me/${phone ?? ''}?text=${encodeURIComponent(text.slice(0, 1500))}`); return 'nova' },
    trash: async (file) => { const n = nodeAt(file), r = await ask('apagar', { id: n.id }); conta.usado = r.usado; take(file) },
    async fullscreen(on) {
      if (on) { document.documentElement.requestFullscreen?.().catch(() => {}); awake ??= await navigator.wakeLock?.request('screen').catch(() => null) } else { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); awake?.release(); awake = null }
    },
  })
  // O app pergunta por endereços como no Mac; aqui a resposta vem de dentro da própria página.
  connect((address, init) => handle(new Request(new URL(`/${address}`, location.origin), init)), { image, cover: (into) => reader.cover(into) })
  window.maestro = { pathOf: enter }
  return { flush }
}
