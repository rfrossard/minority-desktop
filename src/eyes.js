// Piscadas que controlam o vídeo. Recebe a abertura dos olhos em cada quadro e emite comandos.
// Não conhece câmera nem tela. Na dúvida, não faz nada: piscar sem querer é o normal.
//   piscadela de um olho          → 'blink'   (o direito pausa ou toca)
//   um olho que continua fechado  → 'hold', e 'holdend' quando ele abre (direito avança, esquerdo volta)
//   os dois olhos, duas vezes seguidas → 'double' (tela cheia ou normal)
// Uma piscada só dos dois olhos nunca é comando: é a piscada comum. Fechados por mais tempo, é descanso.
export const EYES = {
  winkMs: 80, // uma piscada comum fecha os dois olhos; a de um olho só precisa durar um pouco
  holdMs: 600, // a partir daqui o olho está fechado, não piscando
  slipMs: 300, // com um olho fechado, o outro pode piscar sem soltar
  maxMs: 20000, // ninguém segura tanto: é a leitura que travou
  bothMs: [45, 420], // cada piscada dos dois olhos: mais curta é falha de leitura, mais longa é descanso
  gapMs: 450, // entre a primeira e a segunda
  calmMs: 600, // antes da primeira os olhos estavam quietos: quem pisca sem parar não está mandando
  sureMs: 280, // depois da segunda: uma terceira desfaz
  openMs: 45, // uma abertura mais curta que isto é falha de leitura
  shutAt: 0.45, // parte do fechamento completo em que o olho conta como fechado
  openAt: 0.3, // e em que volta a contar como aberto
  yaw: 40, // graus: com o rosto virado, um dos olhos some
  learnMs: 350, // no mapeamento, o olho fica fechado de propósito
  stepMs: 9000,
  hint: 0.08, // no mapeamento, o menor fechamento que conta: há rostos e luzes em que ele aparece pouco
}
// O que se sabe dos olhos da pessoa, [direito, esquerdo] ou por olho. As piscadas comuns corrigem 'full' o tempo todo, sem pedir nada;
// medir de propósito acerta também quanto o outro olho acompanha.
export const NORMAL = {
  full: [0.42, 0.42], // quanto o olho aparenta fechar quando fecha de todo
  leak: { right: 0.4, left: 0.4 }, // quanto o outro olho se fecha junto numa piscadela
  able: { right: true, left: true },
}
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1]

export class Eyes {
  constructor(emit, known = {}) {
    this.emit = emit
    Object.assign(this, structuredClone({ ...NORMAL, ...known }))
    this.wide = [0, 0]
    this.base = null // o que se lê com os olhos abertos: há quem os tenha mais fechados
    this.blinks = known.full ? 6 : 0
    this.closed = [0, 0] // de 0, aberto, a 1, fechado
    this.reset()
  }
  /** Esquece o que estava em curso: mudou de tela, ou a mão está comandando. */
  reset() { this.#drop(this.last ?? 0); this.pair = null; this.state = 'open' }
  /** O que se sabe desta pessoa, para guardar. */
  get known() { const { full, leak, able } = this; return { full, leak, able } }
  /** O que estava fechado deixa de contar. */
  #drop(t) { const h = this.shut?.hold; this.shut = null; if (h) this.emit({ type: 'holdend', side: h, t }) }

  /** face: { blink: [direito, esquerdo], gap: [direito, esquerdo], yaw } ou null, sem rosto na imagem. */
  update(t, face) {
    this.seen = !!face && Math.abs(face.yaw) < EYES.yaw
    if (!this.seen) { this.#drop(t); this.state = 'open'; this.closed = [0, 0]; this.pair = null; return }
    const dt = clamp((t - (this.last ?? t)) / 1000, 0, 0.2)
    this.last = t
    const raw = [0, 1].map((i) => {
      // A abertura normal de cada olho é aprendida o tempo todo: muda com a luz, a distância e a pessoa.
      const g = face.gap[i], w = this.wide[i]
      this.wide[i] = !w ? g : g > w ? w + (g - w) * Math.min(1, dt * 6) : face.blink[i] < 0.3 && !(this.closed[i] > EYES.openAt) ? w + (g - w) * Math.min(1, dt * 0.5) : w
      return 0.5 * clamp(face.blink[i]) + 0.5 * clamp((1 - g / (this.wide[i] || 1)) / 0.7)
    })
    this.base ??= raw.map((c) => Math.min(c, 0.35))
    this.base = this.base.map((b, i) => (raw[i] < b ? b + (raw[i] - b) * Math.min(1, dt * 4) : Math.max(...this.closed) < EYES.openAt ? b + (raw[i] - b) * dt * 0.2 : b))
    this.shift = raw.map((c, i) => Math.max(0, c - this.base[i]))
    this.closed = this.shift.map((d, i) => d / this.full[i])
    if (this.map) return this.#learn(t)
    this.#watch(t)
    if (t < this.deaf) return
    const state = this.#read(this.closed)
    if (state !== 'open') {
      const s = (this.shut ??= { t0: t, last: t, time: { right: 0, left: 0, both: 0 } })
      s.time[state] += Math.max(1, t - s.last)
      s.last = t
      s.open = null
      if (s.hold) {
        // Fechou o outro também, ou trocou de olho: solta, e o resto deste fechamento não vale mais nada.
        if (state === s.hold) s.slip = null; else s.slip ??= t
        if ((s.slip != null && t - s.slip > EYES.slipMs) || t - s.t0 > EYES.maxMs) { const side = s.hold; s.hold = null; s.spent = true; this.emit({ type: 'holdend', side, t }) }
      } else if (!s.spent && state !== 'both' && t - s.t0 >= EYES.holdMs && s.time[state] >= 0.75 * (s.time.right + s.time.left + s.time.both)) {
        this.pair = null
        s.hold = state
        this.emit({ type: 'hold', side: state, t })
      }
    } else if (this.shut) {
      this.shut.open ??= t
      if (t - this.shut.open >= EYES.openMs || t - this.shut.last > 90) { const s = this.shut; if (s.hold) this.#drop(t); else { this.shut = null; this.#end(s, t) } this.quiet = t }
    }
    this.state = state
    this.#wait(t)
  }

  /** Uma piscada comum fecha os dois olhos de todo: mostra até onde cada um vai nesta pessoa, nesta luz e a esta distância. */
  #watch(t) {
    const d = this.shift, p = this.pulse
    if (Math.min(...d) > 0.07) { this.pulse ??= { t, top: [0, 0] }; this.pulse.top = this.pulse.top.map((v, i) => Math.max(v, d[i])); return }
    if (!p) return
    this.pulse = null
    if (t - p.t > 450 || Math.min(...p.top) < 0.6 * Math.max(...p.top)) return
    // A câmera pode perder o ponto mais fechado: depois das primeiras, uma piscada fraca pesa pouco.
    const down = Math.max(0.1, 0.6 / ++this.blinks)
    this.full = this.full.map((f, i) => { const v = clamp(p.top[i], 0.13, 0.9); return f + (v - f) * (v > f ? 0.5 : down) })
  }
  /** Qual olho está fechado. O que decide é a diferença entre os dois, não o quanto cada um fecha. */
  #read([r, l]) {
    const side = r >= l ? 'right' : 'left', top = Math.max(r, l)
    if (top < (this.state === 'open' ? EYES.shutAt : EYES.openAt)) return 'open'
    // Antes de ver duas piscadas comuns, só vale uma diferença bem clara.
    const far = this.blinks < 2 ? Math.min(0.6, (1 + this.leak[side]) / 2) : (1 + this.leak[side]) / 2
    return this.able[side] && Math.min(r, l) / top < far + (this.state === side ? 0.06 : 0) ? side : 'both'
  }
  #end({ t0, open, time, spent }, t) {
    const all = time.right + time.left + time.both, side = time.right > time.left ? 'right' : 'left', ms = open - t0, p = this.pair
    if (!spent && time[side] >= all * 0.6) { this.pair = null; if (ms >= EYES.winkMs && ms < EYES.holdMs) this.emit({ type: 'blink', side, t }); return }
    const [least, most] = EYES.bothMs
    if (spent || ms < least || ms > most) this.pair = null
    else if (p && t0 - p.end <= EYES.gapMs) this.pair = { n: p.n + 1, end: open }
    // Uma piscada no meio de outras abre uma conta que já nasce perdida.
    else this.pair = { n: t0 - (this.quiet ?? -Infinity) >= EYES.calmMs ? 1 : 9, end: open }
  }
  /** Duas piscadas dos dois olhos valem quando os olhos continuam abertos depois delas. */
  #wait(t) {
    const p = this.pair
    if (!p || this.shut) return
    if (p.n === 2 && t - p.end >= EYES.sureMs) { this.pair = null; this.emit({ type: 'double', t }) } else if (t - p.end > EYES.gapMs) this.pair = null
  }

  /** Mapeamento: a pessoa fecha um olho, depois o outro, e o app guarda como isso aparece nela. */
  learn(t) { this.reset(); this.map = { step: 'right', since: t, got: {}, hold: null }; this.emit({ type: 'map', step: 'right', t }) }
  #learn(t) {
    const m = this.map, c = this.shift
    if (Math.hypot(...c) > EYES.hint) { m.hold ??= { t0: t, list: [] }; m.hold.list.push(c) } else if (m.hold) {
      const { t0, list } = m.hold
      m.hold = null
      // O meio do gesto diz mais do que o começo e o fim dele.
      if (t - t0 >= EYES.learnMs) { const mid = list.slice(Math.floor(list.length * 0.2), Math.ceil(list.length * 0.9)); const v = [median(mid.map((v) => v[0])), median(mid.map((v) => v[1]))], own = m.step === 'right' ? 0 : 1
        // Fechou o outro olho por engano: continua esperando este.
        if (v[own] * 1.3 > v[1 - own]) { m.got[m.step] = v; return this.#nextStep(t) }
      }
    }
    if (t - m.since > EYES.stepMs) this.#nextStep(t)
  }
  #nextStep(t) {
    const m = this.map, next = m.step === 'right' && 'left'
    if (next) { m.step = next; m.since = t; return this.emit({ type: 'map', step: next, t }) }
    this.map = null
    const { right, left } = m.got
    if (right) this.full[0] = right[0]
    if (left) this.full[1] = left[1]
    // Quem não consegue fechar um olho só fica sem aquele comando, em vez de ter comandos trocados.
    for (const [side, v, i] of [['right', right, 0], ['left', left, 1]]) if (v) {
      const leak = v[1 - i] / this.full[1 - i]
      this.able[side] = leak < 0.85
      this.leak[side] = clamp(leak, 0.2, 0.7)
    }
    this.blinks = 6
    this.reset()
    this.deaf = t + 600 // o olho ainda está acabando de abrir
    this.emit({ type: 'mapped', able: this.able, heard: Object.keys(m.got).length, t })
  }
}
