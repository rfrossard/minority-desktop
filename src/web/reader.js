// O leitor do site: o YouTube no player oficial, em um quadro; a notícia, em uma folha com título, imagem e resumo, e o
// endereço para abrir o original. Páginas de outros sites não abrem dentro desta: quase todos proíbem.
import { mainLang } from '../translate.js'
import { ago } from '../clips.js'

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n }
const TUBE = 'https://www.youtube-nocookie.com', GRAM = /^https:\/\/www\.instagram\.com\/[\w.]+\/embed\/?/
const SKIP = 'nav,aside,footer,header,figure,form,script,style,[role=dialog],[aria-hidden=true]'

/** O texto principal de uma página: o bloco com mais parágrafos. Nada dela é executado. */
export function article(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html'), meta = (n) => doc.querySelector(`meta[property="${n}"],meta[name="${n}"]`)?.content?.trim() || ''
  const lines = (box) => [...new Set([...box.querySelectorAll('p,blockquote.abstract,li')].filter((p) => { const o = p.closest(SKIP); return (!o || !box.contains(o)) && (p.tagName !== 'LI' || !p.querySelector('a')) }).map((p) => p.textContent.replace(/\s+/g, ' ').replace(/^ ?Abstract:\s*/, '').trim()).filter((t) => t.length > 40))].join('\n')
  const boxes = [...doc.querySelectorAll('article,main,[role=main]')]
  return { title: meta('og:title') || doc.title, text: ((boxes.length ? boxes : [doc.body]).map(lines).reduce((a, b) => (b.length > a.length ? b : a), '') || lines(doc.body)).slice(0, 16000) }
}

/** Abre um endereço em outra aba. Um gesto não conta como clique para o navegador: aí aparece um botão para o mouse. */
export function visit(url) {
  if (!/^https?:\/\//.test(url)) return
  const w = navigator.userActivation?.isActive ? window.open(url, '_blank') : null
  if (w) { w.opener = null; return }
  document.querySelector('#visit')?.remove()
  const a = el('a', { className: 'hot go', href: url, target: '_blank', rel: 'noopener', textContent: 'Abrir a outra aba' }), box = el('div', { id: 'visit', role: 'alertdialog', ariaLabel: 'Abrir em outra aba' }, el('p', { textContent: 'O navegador só abre outra aba com um clique do mouse.' }), el('small', { textContent: new URL(url).host, translate: false }), el('div', {}, a, el('button', { className: 'hot', type: 'button', textContent: 'Agora não', onclick: () => box.remove() })))
  a.onclick = () => setTimeout(() => box.remove(), 50)
  document.body.append(box)
  setTimeout(() => box.remove(), 20000)
}

export function createReader({ page, image }) {
  let view = null, item = null, state = null, size = 1, trouble = '', frozen = false
  const say = (func, ...args) => view?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args, id: 1 }), TUBE)
  addEventListener('message', (e) => {
    if (e.origin !== TUBE || !view || e.source !== view.contentWindow) return
    let m
    try { m = JSON.parse(e.data) } catch { return }
    if (m.event === 'onError') { trouble = [101, 150, 152, 153].includes(m.info) ? 'Este canal só toca na página do YouTube. Use o botão do próprio vídeo para abrir lá' : 'O YouTube não abriu este vídeo'; return }
    const i = m.info
    if (!i || typeof i !== 'object') return
    state ??= { at: 0, duration: 0, paused: true, volume: 1, rate: 1, captions: 'Desligada' }
    if (Number.isFinite(i.currentTime)) state.at = i.currentTime
    if (i.duration > 0) state.duration = i.duration
    if ('playerState' in i) state.paused = ![1, 3].includes(i.playerState)
    if ('volume' in i) state.loud = i.volume / 100
    if ('muted' in i) state.muted = i.muted
    state.volume = state.muted ? 0 : state.loud ?? 1
    if (i.playbackRate) state.rate = i.playbackRate
  })
  const box = (r) => view && Object.assign(view.style, Object.fromEntries([['left', 'x'], ['top', 'y'], ['width', 'w'], ['height', 'h']].map(([k, v]) => [k, `${Math.min(1, Math.max(0, Number(r?.[v]) || 0)) * 100}%`])))
  /** A frente da folha: o que a fonte publicou, sem copiar a página. */
  function sheet(e) {
    const a = el('a', { className: 'hot go', href: e.url, target: '_blank', rel: 'noopener', textContent: e.profile ? 'Abrir o perfil em outra aba' : 'Ler no site original' })
    const body = el('div', {}, el('small', { translate: false, textContent: e.source }), el('h1', { translate: false, textContent: e.title }), ...(e.profile ? [el('p', { textContent: 'Esta rede só mostra as publicações na página dela.' })] : [el('time', { textContent: ago(e.date) }), el('p', { className: 'lead', translate: false, textContent: e.summary || '' })]), a)
    const s = el('article', { className: 'sheet' }, body)
    if (e.image) image(e.id).then((src) => s.prepend(el('img', { src, alt: '' }))).catch(() => {})
    return s
  }
  const reader = {
    open(e, rect) {
      this.close()
      item = e; size = 1; state = null; trouble = ''; frozen = false
      if (e.kind === 'video' || GRAM.test(e.embed ?? '')) {
        const src = e.kind === 'video' ? `${TUBE}/embed/${encodeURIComponent(e.id)}?${new URLSearchParams({ autoplay: 1, rel: 0, enablejsapi: 1, playsinline: 1, origin: location.origin, hl: mainLang() === 'en' ? 'en' : 'pt-BR' })}` : e.embed
        view = el('iframe', { src, title: e.title, allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', referrerPolicy: 'strict-origin-when-cross-origin' })
        // O player responde depois de ser chamado; até lá, repete.
        if (e.kind === 'video') { const mine = view; let n = 0; const call = setInterval(() => { if (view !== mine || state || n++ > 40) return clearInterval(call); view.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1 }), TUBE) }, 250) }
      } else view = sheet(e)
      view.id = 'reader'
      document.body.append(view)
      box(rect)
    },
    close() { view?.remove(); view = item = null },
    login: async () => '',
    browser() { if (item) visit(item.url) },
    leave: async () => {}, logout: async () => {},
    shot: async () => null,
    /** A mesma frente, para a folha girar com ela. */
    cover(into) { if (item && !(view instanceof HTMLIFrameElement)) into.replaceChildren(sheet(item)) },
    show(on) { if (view) view.style.visibility = on ? '' : 'hidden' },
    async text() { if (!item || item.profile || item.kind === 'video') return {}; const html = await page(item.url).catch(() => ''); return html ? { ...article(html), url: item.url } : {} },
    rect: box,
    async player(cmd, value) {
      if (trouble) return { trouble }
      if (!state) return {}
      if (cmd === 'play') say('playVideo')
      if (cmd === 'pause') say('pauseVideo')
      if (cmd === 'seek') say('seekTo', value, true)
      if (cmd === 'volume') { if (value > 0) say('unMute'); say('setVolume', Math.round(value * 100)); if (!value) say('mute') }
      if (cmd === 'rate') say('setPlaybackRate', value)
      if (cmd === 'captions') { const on = state.captions !== 'Ligada'; state.captions = on ? 'Ligada' : 'Desligada'; if (on) { say('loadModule', 'captions'); say('setOption', 'captions', 'track', { languageCode: mainLang() }) } else say('unloadModule', 'captions') }
      // O player conta o que mudou em outra mensagem: espera por ela, para não devolver o estado de antes.
      if (cmd) await new Promise((go) => setTimeout(go, 150))
      const { loud, muted, ...s } = state ?? {}
      return s
    },
    pause(on) { if (on) { frozen = !!state && !state.paused; say('pauseVideo') } else if (frozen) { frozen = false; say('playVideo') } },
    zoom(scale, done) { const s = Math.min(2.4, Math.max(0.7, size * scale)); if (view?.matches('.sheet')) view.style.fontSize = `${s * 100}%`; if (done) size = s },
    scroll(dy) { if (view?.matches('.sheet')) view.scrollTop += dy },
  }
  return reader
}
