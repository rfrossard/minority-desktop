// A notícia como uma folha: a frente é a página do site, o verso é o resumo.
// Ela gira com a mão e, ao soltar, se alinha sozinha para dar para ler.
import { api } from './api.js'
import { digestIn, langOf, LANGS, mainLang, otherLangs } from './translate.js'
import { digest, fromModel, message } from './digest.js'

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n }
const svg = (tag, attrs = {}, text) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); if (text) n.textContent = text; return n }
const button = (label, act, cls = 'hot') => { const b = el('button', { type: 'button', className: cls, textContent: label }); b.dataset.act = act; return b }

/** Face em que a folha para: passa de lado com um terço do giro, para qualquer direção. */
export function settle(from, angle) {
  const d = angle - from
  return from + (Math.abs(d) > 38 ? Math.sign(d) * 180 * Math.max(1, Math.round(Math.abs(d) / 180)) : 0)
}
/** Quebra um nome em até duas linhas. */
export function lines(text, max = 17) {
  const out = ['']
  for (const w of text.split(' ')) { const l = out.at(-1); if (l && l.length + w.length + 1 > max && out.length < 2) out.push(w); else out[out.length - 1] = l ? `${l} ${w}` : w }
  return out.map((l) => (l.length > max + 3 ? `${l.slice(0, max + 2)}…` : l))
}

/** Diagrama: as partes em roda, com o traço mais forte onde o texto mais as liga. Setas quando há ação. */
export function diagram({ nodes, links }) {
  const W = 440, H = 330, n = nodes.length
  const g = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', translate: 'no', 'aria-label': `Diagrama: ${nodes.join(', ')}` })
  // A parte principal fica no meio; as outras, em uma linha acima e outra abaixo.
  const top = Math.ceil((n - 1) / 2), low = n - 1 - top, hw = 66, hh = 24
  const spots = nodes.map((_, i) => (!i ? [W / 2, H / 2] : i <= top ? [(W / top) * (i - 0.5), hh + 8] : [(W / low) * (i - top - 0.5), H - hh - 8]))
  g.append(svg('defs'))
  g.firstChild.append(svg('marker', { id: 'seta', viewBox: '0 0 8 8', refX: 7, refY: 4, markerWidth: 7, markerHeight: 7, orient: 'auto' }))
  g.firstChild.firstChild.append(svg('path', { d: 'M0 0L8 4L0 8z', fill: '#ffc478' }))
  // O traço vai de borda a borda da caixa.
  const edge = ([x, y], [tx, ty], gap) => { const dx = tx - x, dy = ty - y, k = Math.min(1, Math.min((hw + gap) / (Math.abs(dx) || 1e-6), (hh + gap) / (Math.abs(dy) || 1e-6))); return [x + dx * k, y + dy * k] }
  const notes = []
  for (const l of links) {
    const a = edge(spots[l.from], spots[l.to], 2), b = edge(spots[l.to], spots[l.from], 5)
    g.append(svg('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: l.text ? '#ffc478' : '#9fd8ee', 'stroke-width': l.text ? 1.5 : Math.min(4.5, 1 + (l.n ?? 1) * 0.7), 'stroke-opacity': 0.75, ...(l.text ? { 'marker-end': 'url(#seta)' } : {}) }))
    if (l.text) notes.push(svg('text', { ...(l.from && l.to ? (a[1] === b[1] ? { x: (a[0] + b[0]) / 2, y: a[1] < H / 2 ? 74 : H - 66 } : { x: a[0] * 0.8 + b[0] * 0.2, y: a[1] * 0.8 + b[1] * 0.2 + 4 }) : { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 + 4 }), class: 'acao' }, l.text))
  }
  nodes.forEach((name, i) => {
    const [x, y] = spots[i], t = lines(name)
    g.append(svg('rect', { x: x - hw, y: y - hh, width: hw * 2, height: hh * 2, rx: 5, class: i ? '' : 'main' }))
    t.forEach((l, k) => g.append(svg('text', { x, y: y + 4.5 + (k - (t.length - 1) / 2) * 15 }, l)))
  })
  g.append(...notes)
  return g
}

const WORDS = {
  pt: { themes: 'Temas mais relevantes', acts: 'O que age sobre o quê', near: 'Temas ligados aparecem no mesmo parágrafo' },
  en: { themes: 'Key topics', acts: 'What acts on what', near: 'Linked topics appear in the same paragraph' },
  es: { themes: 'Temas más relevantes', acts: 'Qué actúa sobre qué', near: 'Los temas unidos aparecen en el mismo párrafo' },
  fr: { themes: 'Thèmes principaux', acts: 'Ce qui agit sur quoi', near: 'Les thèmes reliés apparaissent dans le même paragraphe' },
}

export class Page {
  constructor(root) { this.root = root; this.open = false }
  get back() { return this.open && Math.abs(Math.round(this.goal / 180)) % 2 === 1 }
  get turning() { return this.open && (this.held || Math.abs(this.goal - this.angle) > 0.3) }

  start(entry, rect) {
    Object.assign(this, { entry, open: true, angle: 0, goal: 0, held: false, shown: false, lifting: false, digest: null, article: null, asked: false, title: undefined, first: null, shownIn: null, made: {}, lang: mainLang(), note: '', key: Symbol('folha') })
    this.front = el('div', { className: 'front' })
    this.verso = el('article', { className: 'verso' })
    this.leaf = el('div', { className: 'leaf' }, this.front, this.verso)
    this.root.replaceChildren(this.leaf)
    Object.assign(this.root.style, { left: `${rect.x * 100}%`, top: `${rect.y * 100}%`, width: `${rect.w * 100}%`, height: `${rect.h * 100}%` })
    this.root.hidden = true
    api.whats().then((r) => { this.to = r.whats?.name ?? ''; if (this.open) this.#write() }).catch(() => {})
    this.#write()
  }
  stop() { this.open = false; this.key = null; this.root.hidden = true; this.root.replaceChildren() }

  /** A folha entra no lugar da página do site, com a mesma imagem que estava na tela. */
  async #lift() {
    if (this.shown || this.lifting) return
    this.lifting = true
    const key = this.key
    this.#read()
    const { shot } = await api.send('read-shot').catch(() => ({}))
    if (key !== this.key) return
    if (shot) { const i = new Image(); i.src = `api/shot?n=${shot}`; await i.decode().catch(() => {}); if (key !== this.key) return; this.front.replaceChildren(i) } else api.cover?.(this.front)
    this.root.hidden = false
    this.shown = true
    this.lifting = false
    api.send('read-show', { on: false }).catch(() => {})
  }
  grab() { this.held = true; this.from = this.goal; this.angle = this.goal; this.#lift() }
  /** Um terço da tela vira a folha inteira. */
  move(dx) { if (this.held) this.goal = this.angle = this.from + dx * 520 }
  release() { if (!this.held) return; this.held = false; this.goal = settle(this.from, this.angle) }
  flip(dir = 1) { this.held = false; this.#lift(); this.goal = Math.round(this.goal / 180) * 180 + dir * 180 }

  /** De frente e parada, como chegou. */
  reset() { if (this.back) this.flip(-1) }

  tick(dt) {
    if (!this.open || !this.shown) return
    if (!this.held) this.angle += (this.goal - this.angle) * Math.min(1, dt * 9)
    const still = !this.held && Math.abs(this.goal - this.angle) < 0.3
    if (still) this.angle = this.goal
    const lift = Math.abs(Math.sin((this.angle * Math.PI) / 180))
    this.leaf.style.transform = still ? `rotateY(${this.back ? 180 : 0}deg)` : `translateZ(${-140 * lift}px) rotateY(${this.angle}deg)`
    // Os botões do verso já valem no fim do giro, sem esperar a folha parar de todo.
    this.root.classList.toggle('back', !this.held && this.back && Math.abs(this.goal - this.angle) < 4)
    // De frente e parada, a página de verdade volta para o lugar da imagem.
    if (still && !this.back) { this.shown = false; const key = this.key; api.send('read-show', { on: true }).then(() => setTimeout(() => { if (key === this.key && !this.shown && !this.lifting) this.root.hidden = true }, 120)).catch(() => {}) }
  }

  async #read() {
    if (this.asked) return
    this.asked = true
    // De um perfil nada é lido: o verso só leva ao navegador ou ao WhatsApp.
    if (this.entry.profile) return this.#write()
    const key = this.key, e = this.entry
    let a = await api.send('read-text').catch(() => null)
    if (key !== this.key) return
    this.partial = !a?.text || a.text.length < 600
    a = { title: a?.title || e.title, url: a?.url || e.url, text: a?.text || e.summary || '' }
    this.article = a
    this.guide = await api.taste()
    if (key !== this.key) return
    await this.#compose()
  }
  #excerpts() {
    const a = this.article
    this.#base(langOf(a.text || a.title), { title: a.title, digest: digest({ ...a, summary: this.entry.summary }, this.guide) })
    this.by = 'Trechos escolhidos do próprio texto, sem IA'
  }
  /** Escreve o resumo: primeiro os trechos, que saem na hora; depois, se houver, o do modelo local. */
  async #compose() {
    const key = this.key, job = (this.job = Symbol('resumo')), a = this.article, old = () => key !== this.key || job !== this.job // outro pedido passou na frente
    this.praised = false
    // O resumo nasce no idioma da notícia e é passado para o idioma principal.
    this.#excerpts()
    await this.speak(this.lang)
    if (old() || this.partial) return
    const { models = [] } = await api.send('ai').catch(() => ({}))
    if (old()) return
    this.models = models
    if (!models.length) { this.by += '. Com o Ollama aberto, o resumo passa a ser escrito por um modelo no seu Mac'; return this.#write() }
    this.by = `Por enquanto, trechos do texto. O modelo ${models[0]} está escrevendo o resumo`
    this.#write()
    const lang = mainLang(), made = await api.send('ai-digest', { model: models[0], title: a.title, text: a.text, lang }).then((r) => fromModel(r.answer)).catch(() => null)
    if (old()) return
    if (made) { const was = this.made[lang]?.digest ?? this.digest; this.#base(lang, { title: made.title || this.made[lang]?.title || a.title, digest: { ...made, themes: made.themes.length ? made.themes : was.themes, ...(made.nodes.length < 2 && { nodes: was.nodes, links: was.links }) } }); this.by = `Resumo escrito no seu Mac por ${models[0]}. Confira na notícia antes de usar` } else this.by = `Trechos escolhidos do próprio texto. O modelo ${models[0]} não conseguiu resumir`
    await this.speak(this.lang)
  }
  #base(lang, v) { this.first = lang; this.made = { [lang]: v } }
  /** Mostra o resumo em outro idioma, traduzido aqui mesmo na primeira vez. */
  async speak(lang) {
    this.lang = lang
    const key = this.key, base = this.made[this.first]
    if (!base) return this.#write()
    this.note = ''
    if (!this.made[lang]) {
      this.note = `Traduzindo para ${LANGS[lang].toLowerCase()}`
      this.#write()
      const v = await digestIn(base.digest, base.title, this.first, lang).catch((e) => { console.error('Tradução:', e.message); return null })
      if (key !== this.key) return
      if (base !== this.made[this.first]) return // chegou um resumo novo no meio do caminho
      if (v) this.made[lang] = v
      if (this.lang !== lang) return
      this.note = v ? '' : `Não consegui traduzir para ${LANGS[lang].toLowerCase()}`
    }
    const v = this.made[lang] ?? base
    this.digest = v.digest; this.title = v.title; this.shownIn = this.made[lang] ? lang : this.first
    this.#write()
  }

  /** O que a pessoa achou do resumo: este é refeito na hora e os próximos seguem o mesmo jeito. */
  async rate(kind) {
    const d = this.digest, a = this.article
    if (!d || !a) return ''
    if (kind === 'erro') { this.job = null; this.#excerpts(); this.speak(this.lang); return 'De volta aos trechos do próprio texto' }
    this.guide = await api.send('digest-vote', { kind, text: d.tldr.join(' ') })
    if (kind === 'bom') { this.praised = true; this.#write(); return 'Os próximos resumos vão seguir este jeito' }
    const { size } = this.guide
    this.#compose()
    return { curto: size <= -2 ? 'Já é o resumo mais curto' : 'Resumos mais curtos', longo: size >= 2 ? 'Já é o resumo mais completo' : 'Resumos mais completos', simples: 'Resumos em linguagem mais simples', tecnico: 'Resumos mais técnicos' }[kind]
  }
  /** Botões discretos embaixo do resumo. Linguagem só muda com um modelo escrevendo. */
  #opinions() {
    const written = /^Resumo escrito/.test(this.by ?? ''), size = this.guide?.size ?? 0
    const list = [['bom', this.praised ? 'Anotado' : 'Bom resumo', this.praised], ...(size > -2 ? [['curto', 'Mais curto']] : []), ...(size < 2 ? [['longo', 'Mais completo']] : []), ...(written ? [['simples', 'Mais simples'], ['tecnico', 'Mais técnico'], ['erro', 'Tem erro']] : [])]
    return el('div', { className: 'opinions' }, el('span', { textContent: 'Este resumo' }), ...list.map(([k, n, on]) => button(n, `digest:${k}`, `hot${on ? ' on' : ''}`)))
  }
  #write() {
    const d = this.digest, e = this.entry, w = WORDS[this.shownIn] ?? WORDS.pt
    const langs = [...new Set([mainLang(), ...otherLangs()])], tongue = (l) => { const b = button(LANGS[l], `lang:${l}`, `hot${l === this.lang ? ' on' : ''}`); b.setAttribute('aria-pressed', l === this.lang); return b }
    if (e.profile) return this.verso.replaceChildren(
      el('header', {}, el('div', {}, el('small', { textContent: e.source, translate: false }), el('h1', { textContent: e.title, translate: false }))),
      el('section', { className: 'about' }, el('div', { className: 'box' }, el('h2', { textContent: 'Perfil na página oficial' }), el('p', { textContent: 'O app mostra a página da rede e não lê nem guarda o que aparece nela. Se ela pedir login, você entra nela mesma, com o teclado. Para entrar com a conta do Google ou da Apple, abra no navegador.' }))),
      el('footer', {}, ...(e.embed ? [button('Perfil completo', 'profile-page')] : []), button('Abrir no navegador', 'profile-browser'), button(this.to ? `WhatsApp para ${this.to}` : 'Compartilhar no WhatsApp', 'share')))
    this.verso.replaceChildren(
      el('header', {}, el('div', {}, el('small', { textContent: e.source, translate: false }), el('h1', { textContent: this.title ?? e.title, translate: false })), ...(d && langs.length > 1 ? [el('nav', {}, ...langs.map(tongue))] : [])),
      ...(!d ? [el('p', { className: 'wait', textContent: 'Lendo a notícia' })] : [
        el('section', {},
          el('div', { className: 'box tldr' }, el('h2', { textContent: 'TL;DR' }), d.tldr.length ? el('ul', { translate: false }, ...d.tldr.map((t) => el('li', { textContent: t }))) : el('p', { textContent: 'O site não deixou ler o texto desta notícia.' }), ...(d.tldr.length ? [this.#opinions()] : [])),
          ...(d.themes.length ? [el('div', { className: 'box' }, el('h2', { textContent: w.themes }), el('div', { className: 'themes', translate: false }, ...d.themes.map((t) => el('span', { textContent: t }))))] : [])),
        el('figure', { className: 'box' }, el('h2', { textContent: 'Diagrama' }), ...(d.nodes.length > 1 ? [diagram(d), el('figcaption', { textContent: d.links.some((l) => l.text) ? w.acts : w.near })] : [el('figcaption', { textContent: 'Texto curto demais para um diagrama' })])),
      ]),
      el('footer', {}, el('small', { textContent: [this.note, this.partial ? 'Só consegui ler parte da notícia' : '', this.by, d && this.shownIn !== this.first ? 'Traduzido no seu Mac' : ''].filter(Boolean).join('. ') }), button(this.to ? `WhatsApp para ${this.to}` : 'Compartilhar no WhatsApp', 'share', 'hot main')))
  }
  /** Abre o WhatsApp Web com a mensagem escrita. Nada é enviado daqui. */
  async share() {
    const a = this.article ?? this.entry
    const { where, to } = await api.send('whatsapp', { text: message({ title: this.title ?? a.title, url: a.url, tldr: this.digest?.tldr ?? [] }) })
    if (to) return `Mensagem pronta na conversa com ${to}: confira e envie`
    return where === 'aba' ? 'Mensagem pronta na sua aba do WhatsApp: escolha o contato e envie' : 'WhatsApp Web aberto no navegador: escolha o contato e envie'
  }
}
