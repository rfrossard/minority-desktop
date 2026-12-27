// Medição da fase 1: 20 repetições por gesto (meta 95%) e conversa de 10 minutos (meta: até 1 disparo falso).
export const REPS = 20
export const QUIET_MS = 10 * 60 * 1000
export const ACTIONS = ['tap', 'grabstart', 'zoomstart', 'sweep', 'flip', 'freeze', 'back', 'open', 'close', 'scrubstart', 'reset']

export const GESTURES = {
  arm: { name: 'Ligar o controle', mime: ['palm'], ask: () => 'Mostre a palma aberta e parada' },
  tap: { name: 'Pinça', mime: ['tap'], ask: () => 'Faça uma pinça curta no alvo' },
  drag: { name: 'Arrastar', mime: ['drag'], ask: () => 'Agarre o cartão e solte no círculo' },
  window: { name: 'Moldura', mime: ['frameOut', 'frameIn'], ask: (i) => (i % 2 ? 'Moldura com polegares e indicadores: aproxime as mãos' : 'Moldura com polegares e indicadores: afaste as mãos') },
  zoom: { name: 'Zoom', mime: ['zoomOut', 'zoomIn'], ask: (i) => (i % 2 ? 'Duas pinças: junte as mãos' : 'Duas pinças: afaste as mãos') },
  sweep: { name: 'Varrer', mime: ['sweepRight', 'sweepLeft'], ask: (i) => (i % 2 ? 'Varra para a esquerda' : 'Varra para a direita') },
  flip: { name: 'Virar página', mime: ['fallLeft', 'fallRight'], ask: (i) => (i % 2 ? 'Mão de lado: deixe cair para a direita' : 'Mão de lado: deixe cair para a esquerda') },
  spread: { name: 'Abrir', mime: ['open'], ask: () => 'Mãos juntas e abertas: separe' },
  turn: { name: 'Fechar', mime: ['turn'], ask: () => 'Feche o punho e gire a mão' },
  scrub: { name: 'Avançar e voltar', mime: ['jog'], ask: (i) => (i % 2 ? 'Pinça no cartão e leve a mão um pouco para a direita' : 'Pinça no cartão e leve a mão um pouco para a esquerda') },
  freeze: { name: 'Congelar', mime: ['fist'], ask: () => 'Feche o punho e segure parado' },
  reset: { name: 'Rearrumar', mime: ['gather'], ask: () => 'Feche os dois punhos e segure' },
  pull: { name: 'Voltar', mime: ['pull'], ask: () => 'Feche o punho e puxe para o lado' },
}
const LIMIT_MS = { arm: 5000, tap: 4000, drag: 8000, zoom: 7000, window: 7000, sweep: 4000, flip: 5000, spread: 7000, turn: 4500, scrub: 9000, freeze: 4500, reset: 5000, pull: 4500 }

/** Diz se o evento conclui a repetição: true, false, ou null quando ainda não decide. */
export function judge(kind, i, e) {
  switch (e.type) {
    case 'arm': return kind === 'arm' ? true : null
    case 'tap': return kind === 'tap' ? e.target?.id === 'trial-target' : false
    case 'grabstart': return ['drag', 'tap', 'scrub'].includes(kind) ? null : false
    case 'grabend': return kind === 'scrub' ? null : kind === 'drag' ? !!e.inside : false
    case 'zoomstart': return kind === (e.frame ? 'window' : 'zoom') ? null : false
    case 'zoomend': return kind === (e.frame ? 'window' : 'zoom') ? (i % 2 ? e.scale < 0.8 : e.scale > 1.25) : null
    case 'sweep': return kind === 'sweep' ? e.dir === (i % 2 ? -1 : 1) : false
    case 'flip': return kind === 'flip' ? e.dir === (i % 2 ? 1 : -1) : false
    case 'open': return kind === 'spread'
    case 'close': return kind === 'turn'
    case 'scrubstart': return kind === 'scrub' ? null : false
    case 'scrubend': return kind === 'scrub' ? (i % 2 ? e.far > 0.4 : e.far < -0.4) : null
    case 'freeze': return kind === 'freeze'
    case 'reset': return kind === 'reset'
    case 'back': return kind === 'pull'
    default: return null
  }
}

/** Uma série de repetições. Cada uma espera a mão ficar pronta antes de contar o tempo. */
export class Series {
  constructor(kind, reps = REPS) {
    this.kind = kind
    this.reps = reps
    this.outcomes = []
    this.phase = 'ready'
    this.readySince = null
  }
  get index() { return this.outcomes.length }
  get done() { return this.index >= this.reps }
  get hits() { return this.outcomes.filter((o) => o === 'ok').length }

  tick(t, { armed, busy }) {
    if (this.done) return
    if (this.phase === 'go') {
      if (t - this.t0 > LIMIT_MS[this.kind]) this.#end('miss')
      return
    }
    // Ligar se mede com o controle em descanso; os outros, com ele ligado e a mão livre.
    const ready = (this.kind === 'arm' ? !armed : armed) && !busy
    this.readySince = ready ? (this.readySince ?? t) : null
    if (ready && t - this.readySince > 900) {
      this.phase = 'go'
      this.t0 = t
    }
  }
  event(e) {
    if (this.phase !== 'go' || this.done) return
    const r = judge(this.kind, this.index, e)
    if (r !== null) this.#end(r ? 'ok' : 'wrong')
  }
  #end(outcome) {
    this.outcomes.push(outcome)
    this.phase = 'ready'
    this.readySince = null
  }
  result() {
    const count = (o) => this.outcomes.filter((x) => x === o).length
    return { kind: this.kind, reps: this.reps, ok: count('ok'), wrong: count('wrong'), miss: count('miss'), pass: count('ok') / this.reps >= 0.95 }
  }
}

/** Conversa gesticulando: qualquer ação é disparo falso. */
export class Quiet {
  constructor(t, duration = QUIET_MS) {
    this.t0 = t
    this.duration = duration
    this.false = []
    this.arms = 0
  }
  event(e, t) {
    if (e.type === 'arm') this.arms++
    if (ACTIONS.includes(e.type)) this.false.push({ type: e.type, at: Math.round((t - this.t0) / 1000) })
  }
  left(t) { return Math.max(0, this.duration - (t - this.t0)) }
  result(t) {
    const ms = Math.min(this.duration, t - this.t0)
    return { minutes: +(ms / 60000).toFixed(1), complete: ms >= this.duration, false: this.false, arms: this.arms, pass: ms >= this.duration && this.false.length <= 1 }
  }
}
