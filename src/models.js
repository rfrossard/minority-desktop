// Objetos em três dimensões. Todos giram na mão; abertos, mostram os nomes das partes e se separam quando ampliados.
import * as THREE from 'three'
import { buildCampus, DURATION, LEGS, STEPS_AT, whereAt } from './campus.js'
import { agents, chip, earth, ideas, network, payments, quantum } from './objects/built.js'
import { Callouts, Wire, clamp, floor, heat, label, shared, smooth } from './objects/kit.js'
import { brain, car, hand, robot } from './objects/meshes.js'

const BUILD = { rede: network, chip, ideias: ideas, quantico: quantum, agentes: agents, cerebro: brain, mao: hand, terra: earth, robo: robot, carro: car, pagamentos: payments }
const HOLD = 4200 // tempo de cada nome em destaque, em milissegundos

// Montar um objeto leva um instante: um por vez, e primeiro o que está à vista.
const queue = []
let busy = false
async function work() {
  if (busy) return
  busy = true
  while (queue.length) {
    const i = Math.max(0, queue.findIndex((m) => m.wanted))
    await queue.splice(i, 1)[0].build()
    await new Promise((ok) => setTimeout(ok, 60))
  }
  busy = false
}

/** Um objeto e o seu palco: chão com anéis, giro lento, nomes ligados às partes. */
export class Model {
  constructor(id, name) {
    this.id = id
    this.group = new THREE.Group(); this.tilt = new THREE.Group(); this.turn = new THREE.Group()
    this.u = shared()
    this.tilt.add(this.turn); this.group.add(this.tilt)
    this.title = label(name, { height: 0.042, side: 0.5 }); this.title.position.y = -0.62
    this.front = new THREE.Group(); this.front.add(this.title); this.group.add(this.front)
    Object.assign(this, { split: 0, zoom: 1, screen: null, hot: -1, at: 0, scan: 9 })
    queue.push(this); work()
  }
  async build() {
    try {
      const made = await BUILD[this.id](this.u)
      const base = (this.base = floor(this.u, made.ring))
      base.position.y = made.floor
      this.tilt.add(base); this.turn.add(made.root)
      for (const a of made.apart ?? []) a.push(a[0].position.clone())
      this.tags = []; this.wires = []
      this.group.traverse((o) => { if (o instanceof Wire) this.wires.push(o); if (o.dim) this.tags.push(o) })
      this.notes = new Callouts(made.names, this.u); this.front.add(this.notes)
      this.turn.rotation.y = made.face
      this.made = made
    } catch (e) { console.warn(`Objeto ${this.id} não pôde ser montado: ${e.message}`) }
  }
  step(t, dt, data, alpha, explode) {
    const { u, made, group, front } = this, open = clamp(explode)
    this.wanted = true
    // Os nomes ficam de frente e do mesmo tamanho, com o objeto girado ou ampliado.
    front.quaternion.copy(group.quaternion).invert(); front.scale.setScalar(1 / this.zoom)
    this.title.position.y = -0.62 + 1.2 * (this.lane ?? 0) // nas fileiras o nome fica em cima: embaixo está o da fileira
    this.title.material.opacity = alpha * (1 - smooth(0.2, 0.6, open)) * 0.85
    if (!made) return
    u.alpha.value = alpha; if (this.screen) u.screen.value.copy(this.screen)
    group.getWorldPosition(u.mid.value); u.span.value = group.getWorldScale(front.userData.size ??= new THREE.Vector3()).x * 0.58
    const detail = open > 0.35, split = smooth(0, 1, this.split)
    if (detail !== this.detail) { this.detail = detail; for (const w of this.wires) w.detail(detail) }
    // Ao abrir, e de tempos em tempos, uma faixa de luz varre o objeto de baixo para cima.
    if (detail && !this.was) { this.scan = -1.3; this.at = t } else if (this.scan < 9) this.scan = this.scan > 1.4 ? 9 : this.scan + dt * 1.5
    this.was = detail; u.wave.value.w = this.scan
    this.tilt.rotation.x = (made.tilt ?? 0.2) + 0.08 * open
    this.tilt.scale.setScalar((made.high ?? 1) * (1 - 0.2 * split))
    if (!made.still) {
      // Na parede gira sem parar; aberto, vira para a melhor vista e só balança.
      if (open < 0.3) this.turn.rotation.y += dt * 0.16
      else { const want = made.face + 0.22 * Math.sin((t - this.at) / 3800), now = this.turn.rotation.y; this.turn.rotation.y = now + (Math.atan2(Math.sin(want - now), Math.cos(want - now))) * Math.min(1, dt * 2.2) }
    }
    for (const [o, way, home] of made.apart ?? []) o.position.copy(home).addScaledVector(way, split)
    made.tick({ t, dt, split, open, hands: data?.hands ?? [] })
    this.base.show(open)
    const show = alpha * smooth(0.6, 0.95, open), hot = show > 0.05 ? Math.floor(Math.max(0, t - this.at - 900) / HOLD) % made.names.length : -1
    if (hot !== this.hot) { for (const n of made.names) paint(n, 0); if (hot >= 0) paint(made.names[hot], 1); this.hot = hot }
    for (const s of this.tags) { s.material.opacity = show * (s.of === undefined ? s.dim : s.of === hot ? 1 : s.dim) * (s.globe ? this.#facing(s) : 1); s.visible = s.material.opacity > 0.02 }
    this.notes.step(show, hot)
  }
  /** Nomes presos ao globo somem quando a cidade passa para o outro lado. */
  #facing(s) { const v = s.getWorldPosition(new THREE.Vector3()).sub(s.parent.getWorldPosition(new THREE.Vector3())); return smooth(0.1, 0.35, v.z / (v.length() || 1)) }
}
const paint = (n, v) => n.heat.forEach((o) => heat(o, v * 0.85))

/** O campus tem começo, meio e fim: o caminho toca, pausa e volta como um vídeo. */
export class Campus {
  constructor() {
    this.id = 'campus'
    // A inclinação fica por fora do giro: a base não balança.
    this.group = new THREE.Group(); this.tilt = new THREE.Group(); this.turn = new THREE.Group(); this.inner = new THREE.Group()
    this.tilt.rotation.x = 0.5
    this.turn.add(this.inner); this.tilt.add(this.turn); this.group.add(this.tilt)
    this.tick = buildCampus(this.inner)
    Object.assign(this, { timed: true, at: 0, duration: DURATION, height: 0.86, paused: false, wanted: null, settled: true })
  }
  get where() { return whereAt(this.at) }
  get clock() { const { leg, meters } = this.where; return `${Math.round(meters / 10) * 10} de ${Math.round(LEGS[leg].meters / 10) * 10} m` }
  get goal() { return LEGS[this.where.leg].to }
  seek(s) { this.wanted = this.at = Math.min(this.duration - 0.05, Math.max(0, s)) }
  release() { this.wanted = null }
  /** Passo seguinte ou anterior das orientações. */
  go(dir) {
    const near = STEPS_AT.findLastIndex((s) => s <= this.at + 0.05)
    this.at = STEPS_AT[Math.min(STEPS_AT.length - 1, Math.max(0, near + dir))]
  }
  step(t, dt, _data, alpha, explode) {
    if (this.wanted === null && !this.paused) this.at = (this.at + dt) % this.duration
    this.inner.traverse((o) => o.material && (o.material.opacity = o.base * alpha))
    // Fechado, balança devagar. Aberto, põe o norte para cima e se inclina, para ler o caminho como num mapa.
    const open = explode > 0.6
    const turn = open ? 0 : 0.45 * Math.sin(t / 5200)
    this.turn.rotation.y += (turn - this.turn.rotation.y) * Math.min(1, dt * 2.5)
    this.tilt.rotation.x += ((open ? 0.92 : 0.5) - this.tilt.rotation.x) * Math.min(1, dt * 2.5)
    this.tick(t, this.where)
  }
}
