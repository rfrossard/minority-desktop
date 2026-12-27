// Aparência do ritual: contornos de luz pedem as mãos, os dedos acendem e a parede se abre entre elas.
import { INTRO, intro, logo } from './logo.js'
import { handsOf, lasts } from './mime.js'
import { firmer, Ritual } from './ritual.js'
import { slit } from './gate.js'
import { ring } from './ring.js'
import { fromScreen, toScreen } from './lens.js'

const KEY = 'maestro.maos.3' // a medida da pinça mudou: os limites antigos não valem
const SAY = {
  palms: ['Mostre as mãos', 'Abra as duas, com as palmas para a câmera.'],
  pinch: ['Acenda os dedos', 'Encoste o polegar no indicador, nas duas mãos.'],
  join: ['Aproxime as mãos', 'Abertas, lado a lado, sem encostar.'],
  part: ['Agora abra', 'Separe as mãos para abrir a parede.'],
}
const ONE = {
  pinch: ['Acenda os dedos', 'Encoste o polegar no indicador.'],
  join: ['Feche a mão', 'Um punho, de frente para a câmera.'],
  part: ['Agora abra', 'Abra a mão para abrir a parede.'],
}
const MIME = { palms: 'palms', pinch: 'pinches', join: 'close', part: 'open' }, MIME_ONE = { pinch: 'tap', join: 'fist', part: 'release' }
export const saved = () => { try { return firmer(JSON.parse(localStorage.getItem(KEY)) ?? {}) } catch { return {} } }

export class RitualUI {
  constructor(root, onEnd) { this.root = root; this.onEnd = onEnd; this.state = null; this.splash = document.querySelector('#intro'); document.querySelector('#brand').innerHTML = `${logo()}<span>Minority Desktop</span>` }
  get active() { return !!this.state }
  /** opening: na abertura do app o logo vem antes, e a medida das mãos vai até o fim; ao recalibrar, Esc desiste. */
  start(opening = false) {
    this.from = opening ? performance.now() + INTRO : 0
    if (opening) intro(this.splash)
    this.root.classList.toggle('later', opening)
    this.state = new Ritual()
    this.root.hidden = false
    this.shown = ''
    this.first = opening
  }
  stop(finished) {
    if (!this.state) return
    const profile = finished ? this.state.profile() : saved()
    if (finished) try { localStorage.setItem(KEY, JSON.stringify({ ...profile, firm: true })) } catch {}
    this.state = null
    this.root.hidden = this.splash.hidden = true
    this.onEnd(profile, finished)
  }
  waiting(t) { return this.active && t < this.from }
  /** Devolve quanto da parede já apareceu, de 0 a 1. */
  tick(t, view, problem, dark, stuck = false) {
    if (this.waiting(t)) return 0
    if (this.from) { this.from = 0; this.splash.hidden = true; this.root.classList.remove('later') }
    const r = this.state, way = this.root.querySelector('.stuck')
    // Sem câmera não há o que medir: a pessoa tenta de novo ou segue com o mouse.
    if (way.hidden === stuck) way.hidden = !stuck
    if (!problem) r.tick(t, view.hands)
    if (r.done) { this.stop(true); return 1 }
    const [title, line] = (r.single && ONE[r.step]) || SAY[r.step]
    const hint = problem || r.hint || (dark ? 'A imagem está escura. Acenda uma luz à sua frente.' : '')
    const key = title + hint
    if (key !== this.shown) {
      this.shown = key
      this.root.querySelector('h1').textContent = title
      this.root.querySelector('p').textContent = hint || line
      this.root.classList.toggle('hint', !!hint)
    }
    return r.step === 'part' ? r.k * 0.75 : 0
  }
  /** As mãos que mostram o gesto, no mesmo raio-x das mãos de quem usa. */
  guides(t, view, zone, w, h) {
    const r = this.state
    if (!r || this.waiting(t)) return []
    const name = (r.single && MIME_ONE[r.step]) || MIME[r.step], big = r.step === 'palms'
    // Primeiro grandes, no lugar onde as mãos devem ficar; depois pequenas, sob o título.
    const H = big ? Math.min(w, h) * 0.62 : Math.max(140, h * 0.21), box = big ? { x: w * 0.06, y: h * 0.6 - H / 2, w: w * 0.88, h: H } : { x: w / 2 - H * 0.8, y: h * 0.21, w: H * 1.6, h: H }
    if (this.showing !== name) { this.showing = name; this.t0 = t }
    const ms = lasts(name) * 1.2, k = Math.min(1, ((t - this.t0) % (ms + 500)) / ms)
    const seen = view.hands.filter((q) => q.seen)
    return handsOf(name, k, box).map((q, i) => {
      const here = big && seen.some((o) => (o.x < 0.5) === (q.points[9][0] < w / 2))
      const born = Math.min(1, (t - this.t0) / 700)
      return { id: `guia-${name}-${i}`, guide: true, active: true, arming: 0, pinching: q.pinching, x: q.points[9][0] / w, y: q.points[9][1] / h, size: (q.size / h) * (zone.y1 - zone.y0), glow: born * (here ? 0.35 : 0.9), power: born * (here ? 0.9 : big ? 2.6 + 0.4 * Math.sin(t / 600) : 2.4), landmarks: q.points.map((p) => ({ ...fromScreen(p, zone, w, h), z: 0 })) }
    })
  }
  draw(g, w, h, t, view, zone) {
    const r = this.state
    if (!r || this.waiting(t)) return
    const unit = Math.min(w, h)
    const seen = view.hands.filter((x) => x.seen)
    g.save()
    g.globalCompositeOperation = 'lighter'
    for (const q of seen) {
      const c = toScreen({ x: 1 - q.cx / view.aspect, y: q.cy }, zone, w, h)
      const k = r.step === 'pinch' ? r.lit[r.single ? 0 : q.x < 0.5 ? 0 : 1] : r.k
      ring(g, c[0], c[1], unit * 0.24, { k, spin: t / 9000 })
    }
    if (r.step === 'join' || r.step === 'part') {
      // A fresta de luz por onde a parede vai entrar.
      const gap = r.step === 'part' ? r.k * w * 0.5 : 0, glow = r.step === 'join' ? r.k : 1
      slit(g, w / 2, gap, 0, h, glow * (1 - gap / w))
    }
    g.restore()
  }
}
