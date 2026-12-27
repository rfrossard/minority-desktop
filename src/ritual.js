// Ritual do começo da sessão: mede as mãos de quem usa e ensina o gesto de abrir.
// Lógica pura: recebe as mãos de cada quadro e diz em que passo está.
const median = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

export const STEPS = ['palms', 'pinch', 'join', 'part']
export const TIMES = { palms: 1000, alone: 3500, pinch: 450, stuck: 12000 }

/** Limites do motor a partir do que foi medido. Valores estranhos caem nos limites seguros. */
export function profileFrom({ rest, shut, flex, near, hands = {} }) {
  const p = {}
  if (rest.length) p.armThumb = clamp(median(rest) * 0.62, 0.34, 0.5)
  if (flex.length) p.extendedMax = clamp(median(flex) + 45, 105, 132)
  if (rest.length && shut.length) Object.assign(p, pinchFrom(median(rest), median(shut)))
  // Cada mão tem a sua medida: a câmera vê a esquerda e a direita de jeitos diferentes.
  for (const [side, d] of Object.entries(hands)) {
    if (!d.rest.length || !d.pinch.length) continue
    const q = pinchFrom(median(d.rest), d.shut.length ? median(d.shut) : low(d.pinch))
    if (q) (p.hands ??= {})[side] = q
  }
  // Quem não chega as mãos tão perto também consegue abrir: o limite acompanha a distância dela.
  if (near) p.pairNear = clamp(near + 0.45, 2.4, 3.1)
  return p
}
/** Medidas guardadas antes da regra mais firme: aproxima o limite do contato. */
export function firmer(p) {
  if (p.firm) return p
  const fix = (q) => (q?.pinchClose && q.pinchOpen ? { ...q, pinchClose: Math.max(0.28, q.pinchClose - 0.12 * clamp((q.pinchOpen - q.pinchClose) / 0.22, 0, 1.2)) } : q)
  return { ...fix(p), ...(p.hands && { hands: Object.fromEntries(Object.entries(p.hands).map(([k, q]) => [k, fix(q)])) }) }
}
/** O ponto mais fechado que se repetiu: um quadro solto não conta. */
const low = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length * 0.1)]
function pinchFrom(rest, a) {
  const gap = rest - a
  if (gap <= 0.22) return null
  return { pinchClose: clamp(a + gap * 0.22, 0.33, 0.58), pinchOpen: clamp(a + gap * 0.5, 0.44, 0.85), pinchDrop: clamp(gap * 0.2, 0.1, 0.18), pinchTight: clamp(a + gap * 0.1, 0.16, 0.45) }
}

export class Ritual {
  constructor() {
    this.step = 'palms'
    this.single = false
    this.data = { rest: [], shut: [], flex: [], hands: {} }
    this.since = null
    this.k = 0
    this.lit = [0, 0] // 0 apagada, 1 acesa; esquerda e direita da tela
    this.hold = [null, null]
    this.t0 = null
    this.start = null
  }
  get done() { return this.step === 'done' }

  tick(t, all) {
    this.start ??= t
    this.t0 ??= t
    const hands = all.filter((h) => h.seen).sort((a, b) => a.cx - b.cx)
    this.hint = this.#hint(t, hands)
    if (this[this.step]) this[this.step](t, hands)
    return this
  }
  #to(step) { this.step = step; this.t0 = null; this.since = null; this.k = 0; this.hold = [null, null] }
  #hint(t, hands) {
    if (!hands.length) return t - this.t0 > 2500 ? 'Não vejo suas mãos. Levante-as até a altura do peito.' : ''
    if (hands.some((h) => h.size > 0.42)) return 'Afaste-se um pouco da câmera.'
    if (hands.every((h) => h.size < 0.07)) return 'Aproxime-se um pouco da câmera.'
    return ''
  }
  #slot(h, hands) { return hands.length > 1 ? hands.indexOf(h) : h.sideHint ?? (h.x < 0.5 ? 0 : 1) }

  #of(h) { return (this.data.hands[h.side ?? 'Left'] ??= { rest: [], shut: [], pinch: [] }) }

  palms(t, hands) {
    const good = hands.filter((h) => h.flex.filter((f) => f < 135).length >= 3 && h.facing && h.upright && h.speed < 1.5 && h.size > 0.07 && h.size < 0.42)
    if (!good.length) { this.since = null; this.k = 0; this.count = 0; return }
    if (good.length !== this.count) { this.count = good.length; this.since = t }
    const need = good.length > 1 ? TIMES.palms : TIMES.alone
    this.k = clamp((t - this.since) / need, 0, 1)
    if (t - this.since > 250) for (const h of good) { this.data.rest.push(h.pinchRatio); this.#of(h).rest.push(h.pinchRatio); this.data.flex.push(median(h.flex)) }
    if (this.k < 1) return
    this.single = good.length < 2
    this.#to('pinch')
  }
  pinch(t, hands) {
    for (const h of hands) {
      const own = this.#of(h), rest = median(own.rest.length ? own.rest : this.data.rest)
      own.pinch.push(h.pinchRatio)
      const i = this.single ? 0 : this.#slot(h, hands)
      if (this.lit[i] >= 1) continue
      const shut = h.pinchRatio < Math.min(0.62, rest * 0.6) && !h.fisted
      this.hold[i] = shut ? this.hold[i] ?? { t, v: [] } : null
      if (shut) this.hold[i].v.push(h.pinchRatio)
      this.lit[i] = shut ? clamp((t - this.hold[i].t) / TIMES.pinch, 0, 1) : 0
      if (this.lit[i] >= 1) { this.data.shut.push(...this.hold[i].v); own.shut.push(...this.hold[i].v) }
    }
    this.k = this.single ? this.lit[0] : (this.lit[0] + this.lit[1]) / 2
    if (this.k >= 1 || t - this.t0 > TIMES.stuck) { this.lit = [1, 1]; this.#to('join') }
  }
  join(t, hands) {
    if (this.single) {
      // Uma mão só: fecha o punho e abre.
      if (hands[0]?.flex.every((f) => f > 140)) this.#to('part')
      return
    }
    if (hands.length === 2) {
      const d = this.#gap(hands)
      this.near = d
      this.k = clamp((6 - d) / 3, 0, 1)
      if (d < 3 && hands.every((h) => h.pinchRatio > 0.3)) { this.dmin = d; this.#to('part') }
    } else if (hands.length === 1 && this.near < 3.8) { this.dmin = 1.5; this.#to('part') } // uma cobriu a outra
  }
  part(t, hands) {
    if (this.single) this.k = hands[0] ? clamp((200 - median(hands[0].flex)) / 130, this.k, 1) : this.k
    else if (hands.length === 2) {
      const d = this.#gap(hands)
      this.dmin = Math.min(this.dmin, d)
      this.k = clamp((d - this.dmin) / 2.4, 0, 1)
    }
    if (this.k < 0.98) return
    if (!this.single) this.data.near = this.dmin
    this.#to('done')
  }
  #gap([a, b]) { return Math.hypot(a.cx - b.cx, a.cy - b.cy) / ((a.size + b.size) / 2) }
  profile() { return profileFrom(this.data) }
}
