// Controles do vídeo aberto, em uma coluna discreta à direita. Pinça curta passa para o próximo valor;
// pinça mantida e mão para cima ou para o lado ajusta aos poucos.
import { api } from './api.js'
import { face } from './icons.js'
import { loadSubs } from './subs.js'

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const RAD = Math.PI / 180
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2]
const next = (list, v) => list.find((x) => x > v + 0.01) ?? list[0]
const pct = (v) => `${Math.round(v * 100)}%`

/** Teclas de atalho de cada controle. */
export const KEYS = { m: 'volume', v: 'rate', c: 'captions', t: 'haze', g: 'angle', 0: 'reset' }
const keyOf = (name) => Object.keys(KEYS).find((k) => KEYS[k] === name)?.toUpperCase() ?? (name === 'scale' ? '+ −' : '')

export const KNOBS = {
  volume: { name: 'Som', range: [0, 1], tap: (s) => (s.volume > 0 ? ((s.before = s.volume), 0) : s.before || 0.8), text: (v) => (v ? pct(v) : 'Mudo') },
  rate: { name: 'Velocidade', range: [0.5, 2], base: 1, snap: (v) => SPEEDS.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a)), tap: (s) => next(SPEEDS, s.rate), text: (v) => `${String(v).replace('.', ',')}×` },
  captions: { name: 'Legenda' },
  haze: { name: 'Transparência', range: [0, 0.85], base: 0, tap: (s) => next([0, 0.3, 0.6], s.haze), text: pct },
  scale: { name: 'Tamanho', range: [0.5, 2], base: 1, tap: (s) => next([0.75, 1, 1.3, 1.6], s.scale), text: pct },
  angle: { name: 'Ângulo', range: [-75, 75], base: 0, tap: (s) => next([-35, 0, 35], s.angle), text: (v) => `${Math.round(v)}°` },
}
/** Valor depois de levar a mão `dx` (parte da tela) para o lado: um terço da tela percorre tudo. */
export function turned(name, from, dx) {
  const { range: [a, b], snap } = KNOBS[name], v = clamp(from + (dx / 0.3) * (b - a), a, b)
  return snap ? snap(v) : v
}

/** Vídeo em arquivo: tudo é desenhado pelo app, então tudo pode ser ajustado. */
export class FileSource {
  constructor(p) { this.p = p; this.b = p.body; this.knobs = Object.keys(KNOBS); this.track = 0; this.cues = [] ; if (this.b.subs.length && (this.b.opts.captions ? this.b.opts.captions === 'sim' : wantsSubs())) this.caption(1, false) }
  get at() { return this.b.at }
  get paused() { return this.b.paused }
  toggle() { this.b.paused = !this.b.paused }
  get volume() { return this.b.volume }
  set volume(v) { this.b.setVolume(v) }
  get rate() { return this.b.video.playbackRate }
  set rate(v) { this.b.video.playbackRate = v }
  get haze() { return this.b.see }
  set haze(v) { this.b.see = v }
  get scale() { return this.p.s.k.to }
  set scale(v) { this.p.s.k.to = v }
  get angle() { const a = (this.p.s.ry.to / RAD) % 360; return a > 180 ? a - 360 : a < -180 ? a + 360 : a }
  set angle(v) { this.p.s.ry.to = v * RAD }
  /** O jeito original é o escolhido para este arquivo em Ajustes. */
  get own() { const { scale = 1, angle = 0, haze = 0, rate = 1 } = this.b.opts; return { scale, angle, haze, rate } }
  straighten() { for (const k of ['rx', 'rz']) this.p.s[k].to = 0; Object.assign(this, this.own) }
  get bent() { const { rx, rz } = this.p.s, o = this.own; return Math.abs(rx.to) + Math.abs(rz.to) + Math.abs(this.angle - o.angle) * RAD > 0.03 || Math.abs(this.scale - o.scale) > 0.03 || this.haze !== o.haze || this.rate !== o.rate }
  get captionText() { return !this.b.subs.length ? 'Sem arquivo' : this.track ? this.b.subs[this.track - 1].label : 'Desligada' }
  caption(n = (this.track + 1) % (this.b.subs.length + 1), keep = !this.b.opts.captions) {
    if (!this.b.subs.length) return 'Para ter legenda, ponha na pasta um arquivo .srt ou .vtt com o mesmo nome do vídeo'
    this.track = n; this.cues = []
    if (keep) keepSubs(!!n)
    if (n) loadSubs(this.b.subs[n - 1].src).then((c) => { if (this.track === n) this.cues = c }).catch(() => {})
  }
  close() {} // quem fecha a peça devolve a velocidade e a transparência
}
const SUBS = 'maestro.legenda'
const wantsSubs = () => { try { return localStorage.getItem(SUBS) !== 'nao' } catch { return true } }
const keepSubs = (on) => { try { localStorage.setItem(SUBS, on ? '' : 'nao') } catch {} }

/** Vídeo do YouTube: valem os controles que o player dele oferece. As regras do site não permitem mudar a imagem nem cobrir o vídeo. */
export class StreamSource {
  constructor(p, rect) {
    this.p = p; this.base = rect; this.size = 1
    this.kind = 'clip'
    this.knobs = ['volume', 'rate', 'captions', 'scale']
    this.state = { at: 0, duration: 0, paused: false, volume: 1, rate: 1, captions: '' }
    this.body = this // para o avanço com a mão, é uma peça como as outras
    this.asked = 0
  }
  async send(cmd = '', value = 0) {
    const mine = ++this.asked
    try {
      const s = await api.send('read-player', { cmd, value })
      if (mine === this.asked && s.duration) { this.state = { ...this.state, ...s }; if (this.wanted == null) this.shown = performance.now() }
      this.trouble = s.trouble
      this.login = !!s.login
    } catch {}
  }
  get ready() { return this.state.duration > 0 }
  get at() { return this.wanted ?? Math.min(this.state.duration, this.state.at + (this.state.paused ? 0 : ((performance.now() - (this.shown ?? performance.now())) / 1000) * this.state.rate)) }
  get duration() { return this.state.duration || 1 }
  get hop() { return this.duration < 40 ? 5 : this.duration < 600 ? 10 : 30 }
  get paused() { return this.state.paused }
  set(key, value) { this.state = { ...this.state, at: this.at, [key]: value }; this.shown = performance.now() }
  toggle() { const on = this.paused; this.set('paused', !on); this.send(on ? 'play' : 'pause') }
  get volume() { return this.state.volume }
  set volume(v) { this.set('volume', v); this.later('volume', v) }
  get rate() { return this.state.rate }
  set rate(v) { this.set('rate', v); this.later('rate', v) }
  get scale() { return this.size }
  set scale(v) { this.size = clamp(v, 0.5, this.most); this.later('rect', 0) }
  /** O maior tamanho que não cobre os controles, à direita, nem os botões, em cima e embaixo. */
  get most() { return Math.max(1, Math.min((innerHeight - 270) / (this.base.h * innerHeight), (1 - 232 / innerWidth) / this.base.w)) }
  /** Tela cheia: só o player, na janela inteira. Os controles esperam atrás dele. */
  fill(on) { this.full = on; api.send('read-rect', { rect: this.rect }).catch(() => {}) }
  get rect() { if (this.full) return { x: 0, y: 0, w: 1, h: 1 }; const { w, h } = this.base, k = this.size, y = (this.base.y + h) - h * k; return { x: (1 - w * k) / 2, y: Math.max(64 / innerHeight, k > 1 ? y : this.base.y + (h * (1 - k)) / 2), w: w * k, h: h * k } }
  get captionText() { return this.state.captions || 'Desligada' }
  caption() { this.send('captions'); return this.state.captions === 'Não tem' ? 'O YouTube não oferece legenda para este vídeo' : `Legenda: ${this.state.captions === 'Ligada' ? 'desligada' : 'ligada'}` }
  straighten() { this.scale = 1; this.rate = 1 }
  get bent() { return Math.abs(this.size - 1) > 0.03 || this.rate !== 1 }
  seek(s) { this.wanted = clamp(s, 0, this.duration - 0.5); this.later('seek', this.wanted) }
  release() { if (this.wanted == null) return; const to = this.wanted; this.wanted = null; this.set('at', to); this.send('seek', to) }
  /** Com a mão em movimento, no máximo seis pedidos por segundo. */
  later(cmd, value) {
    this.queue = { ...this.queue, [cmd]: value }
    this.timer ??= setTimeout(() => {
      const q = this.queue; this.queue = {}; this.timer = null
      for (const [c, v] of Object.entries(q)) if (c === 'rect') api.send('read-rect', { rect: this.rect }).catch(() => {}); else this.send(c, v)
    }, 160)
  }
  tick(now) { if (!(now - this.polled < 700)) { this.polled = now; if (!this.timer && this.wanted == null) this.send() } }
  close() { clearTimeout(this.timer) }
}

export class Player {
  constructor(root) { this.root = root; this.source = null }
  attach(source) {
    if (this.source === source) return
    this.source?.close()
    this.source = source
    this.held = null
    this.root.hidden = !source
    document.body.classList.toggle('playing', !!source)
    if (!source) return this.root.replaceChildren()
    this.root.replaceChildren(...[...source.knobs, 'eyes', 'reset', ...(source.p.body.entry ? ['vote:1', 'vote:-1'] : [])].map((name) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', className: 'hot hud knob' })
      b.dataset.act = /^(eyes|vote:.*)$/.test(name) ? name : `knob:${name}`
      if (KNOBS[name]?.range) b.dataset.knob = name
      return b
    }))
  }
  /** Pinça curta. Devolve o que dizer no painel de ações. */
  tap(name) {
    const s = this.source
    if (!s) return ''
    if (name === 'reset') { s.straighten(); return 'Vídeo no jeito original' }
    if (name === 'captions') return s.caption() || 'Legenda: ' + s.captionText.toLowerCase()
    s[name] = KNOBS[name].tap(s)
    return `${KNOBS[name].name}: ${KNOBS[name].text(s[name])}`
  }
  /** Pinça mantida em um controle: a mão para o lado ajusta. */
  drag(e) {
    const name = e.target.el.dataset.knob, s = this.source
    if (!s || !name) return ''
    if (e.type === 'grabstart') this.held = { name, from: s[name] }
    if (!this.held) return ''
    if (e.type === 'grabmove') s[name] = turned(this.held.name, this.held.from, Math.abs(e.dx) > Math.abs(e.dy ?? 0) ? e.dx : -(e.dy ?? 0))
    if (/^grab(end|cancel)$/.test(e.type)) { this.held = null; return `${KNOBS[name].name}: ${KNOBS[name].text(s[name])}` }
    return ''
  }
  tick(eyes = false) {
    const s = this.source
    if (!s) return
    for (const b of this.root.children) {
      const name = b.dataset.act.replace('knob:', ''), k = KNOBS[name], key = name === 'eyes' ? 'O' : keyOf(name)
      if (name === 'eyes') { face(b, eyes ? 'eyes' : 'eyesOff', '', `Comandos dos olhos: ${eyes ? 'ligados' : 'desligados'}  ${key}`); b.classList.toggle('lit', eyes); continue }
      if (name.startsWith('vote:')) { const v = Number(name.slice(5)), on = s.p.body.entry?.vote === v; face(b, v > 0 ? 'like' : 'dislike', '', v > 0 ? 'Mais assim' : 'Menos assim'); b.classList.toggle('lit', on); continue }
      if (name === 'reset') { b.disabled = !s.bent; face(b, 'reset', '', `Restaurar  ${key}`); continue }
      if (name === 'captions') { const on = !/^(Desligada|Sem arquivo|Não tem)$/.test(s.captionText); face(b, 'captions', '', `Legenda: ${s.captionText.toLowerCase()}  ${key}`); b.classList.toggle('lit', on); continue }
      face(b, name === 'volume' && s.volume < 0.005 ? 'mute' : name, name === 'volume' ? Math.round(s.volume * 100) : k.text(s[name]).replace('%', ''), `${k.name}  ${key}`)
      b.classList.toggle('held', this.held?.name === name)
      b.style.setProperty('--at', clamp((s[name] - k.range[0]) / (k.range[1] - k.range[0]), 0, 1))
    }
  }
}
