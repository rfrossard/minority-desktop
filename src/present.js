// Modo apresentação: só o slide ou o vídeo, em tela cheia. A parede, os painéis e o raio-x saem.
// Valem cinco coisas: só o polegar, indicador para um lado, pinça curta, pinça mantida e punho girado. O resto do que a mão faz é conversa.
import { put } from './i18n.js'
import { mime } from './mime.js'
import { face } from './icons.js'
import { drive } from './jog.js'

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n }
const button = (label, act, props = {}) => { const b = el('button', { className: 'hot', type: 'button', textContent: label, ...props }); b.dataset.act = act; return b }
const SOUND = ['scroll', 'Mão do som: pinça para cima ou para baixo', ['', 'ajustar o som']]
const HELP = [['thumb', 'Só o polegar, costas da mão para a tela', ['mão direita avança, esquerda volta', '']], ['point', 'Indicador apontado para um lado', ['avançar ou voltar', 'voltar ou avançar']], ['tap', 'Pinça curta', ['próximo slide', 'pausar ou tocar']], ['jog', 'Pinça mantida e mão para o lado', ['voltar ou avançar', 'voltar ou avançar']], ['turn', 'Punho fechado e girado', ['sair', 'sair']]]
export const SLIDE = { id: 'slide', draggable: true, jog: true }

export class Present {
  constructor(root, { onExit }) { this.root = root; this.onExit = onExit; this.mode = null }
  get active() { return this.mode !== null }
  get showing() { return this.mode === 'show' }

  /** Escolha do que apresentar: uma pinça no nome já começa. */
  choose(items) {
    this.items = items
    this.mode = 'pick'
    this.root.hidden = false
    this.root.className = 'pick'
    const list = (kind, title) => { const some = items.filter((p) => p.kind === kind); return some.length ? [el('h2', { textContent: title }), el('div', { className: 'names' }, ...some.map((p) => { const b = button('', `present:${items.indexOf(p)}`); b.append(el('b', { textContent: p.name, translate: false }), el('span', { textContent: kind === 'deck' ? `${p.body.slides.length || '...'} slides` : 'vídeo' })); return b }))] : [] }
    this.root.replaceChildren(
      el('header', {}, el('h1', { textContent: 'O que você vai apresentar?' }), button('Cancelar', 'present-exit')),
      ...list('deck', 'Apresentações'), ...list('clip', 'Vídeos'),
      ...(items.length ? [] : [el('p', { textContent: 'Ainda não há apresentações nem vídeos. Inclua um PDF ou um vídeo em Conteúdos.' })]))
  }

  start(p, now) {
    this.p = p
    this.mode = 'show'
    this.shown = null
    this.jog = null
    this.still = !p.body.opts.show // uma apresentação só passa sozinha se for ajustada assim, ou se a pessoa pedir
    this.root.hidden = false
    this.root.className = 'show awake'
    this.video = p.kind === 'clip'
    this.stage = this.video ? p.body.video : el('canvas')
    this.count = el('b')
    this.big = el('div', { id: 'pace' })
    this.help = el('div', { id: 'help' }, ...(this.video ? [HELP[2], HELP[3], SOUND, HELP[4]] : HELP).map(([name, how, what], i, all) => el('div', {}, mime(name, 40, 32, all.map((x) => x[0]), i), el('b', { textContent: what[this.video ? 1 : 0] }), el('span', { textContent: how }))))
    this.root.replaceChildren(this.stage, this.big, this.help,
      (this.foot = el('footer', {}, ...[['step:-1'], ['step:1'], ...(this.video ? [['toggle']] : []), ['present-exit']].map(([act]) => button('', act, { className: 'hot hud' })))))
    this.foot.children[0].after(this.count)
    p.body.paused = !this.video
    p.body.release()
    if (this.video) Object.assign(p.body.video, { muted: false, volume: p.body.volume })
    this.began = now
    this.stir(now, 7000)
  }
  close() {
    const { p, video } = this
    this.mode = null
    this.jog = null
    this.root.hidden = true
    this.root.replaceChildren()
    if (p && video) { p.body.release(); p.body.paused = true }
    this.p = null
    this.onExit(p)
  }
  /** Os botões aparecem quando a mão sobe ou o mouse anda, e somem sozinhos. */
  stir(now, ms = 1800) { this.until = Math.max(this.until ?? 0, now + ms) }

  step(dir, now) {
    if (!this.showing) return
    const b = this.p.body
    if (this.video) { b.seek(b.at + dir * b.hop); this.settle = true } else { b.go(b.slide + dir); b.release() }
    this.began = 0
    this.stir(now, 900)
  }
  event(e, now) {
    if (e.type === 'close') return this.close()
    if (!this.showing) return
    if (e.type === 'point') return this.step(e.dir, now)
    if (e.type === 'tap') return this.video ? this.toggle(now) : this.step(1, now)
    if (e.type === 'scrubstart') { this.began = 0; this.settle = false; this.jog = { p: this.p, offset: 0, dir: 0, next: 0 } }
    if (e.type === 'scrubmove' && this.jog) this.jog.offset = e.offset
    if (e.type === 'scrubend') { this.p.body.release(); this.jog = null }
  }
  toggle(now) { if (this.video) this.p.body.paused = !this.p.body.paused; else this.still = !this.still; this.began = 0; this.stir(now) }

  tick(now, dt) {
    if (!this.showing) return
    const { p, video } = this, b = p.body
    if (this.jog) { drive(this.jog, now, dt); this.stir(now, 300) }
    if (video) {
      b.run({ awake: true })
      if (this.settle && b.settled) { b.release(); this.settle = false }
    } else {
      // Passando sozinha, para no último slide.
      if (!this.still && !this.jog && b.slide < b.slides.length - 1) b.time += dt
      if (this.shown !== b.slide) this.#slide(b.slide)
    }
    const text = b.clock
    put(this.count, text)
    const [back, , on, ...rest] = this.foot.children, exit = rest.at(-1)
    if (video) { face(back, 'back', b.hop, `Voltar ${b.hop} s`); face(on, 'forward', b.hop, `Avançar ${b.hop} s`); face(rest[0], b.paused ? 'play' : 'pause', '', b.paused ? 'Tocar' : 'Pausar') } else { const n = b.slide + 1; face(back, 'previous', n > 1 ? n - 1 : '', 'Anterior'); face(on, 'next', n < b.slides.length ? n + 1 : '', 'Próximo') }
    face(exit, 'small', '', video ? 'Tamanho normal' : 'Sair')
    const pace = this.jog?.dir ? `${this.jog.dir < 0 ? '‹‹' : '››'} ${text}` : video && b.paused ? 'Pausa' : ''
    put(this.big, pace)
    this.root.classList.toggle('awake', now < this.until)
    this.root.classList.toggle('helping', now - this.began < 6000)
  }
  #slide(i) {
    this.shown = i
    const { slides } = this.p.body, n = this.p
    const width = Math.min(3200, Math.round(innerWidth * Math.min(2, devicePixelRatio)))
    const load = (k) => slides[k]?.load(width)
    load(i)?.then((image) => {
      // Quem passa depressa pode receber um slide atrasado: só vale o da vez.
      if (this.p !== n || this.shown !== i) return
      const c = this.stage, w = image.width, h = image.height
      c.width = w; c.height = h
      c.getContext('2d').drawImage(image, 0, 0)
    }).catch(() => {})
  }
}
