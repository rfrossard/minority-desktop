// A parede: vidro curvo em volta de quem olha, com vídeos e hologramas em três dimensões.
// Cada valor persegue um alvo com mola: a mão conduz o movimento e ele termina sozinho.
import * as THREE from 'three'
import { caption, glass } from './clips.js'
import { PAGES, ROWS } from './content.js'
import { drive } from './jog.js'
import { hold } from './hold.js'
import { mod, nearest, seam, wrap } from './loop.js'

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const RAD = Math.PI / 180
/** Solta, a tela vai para a vizinha com um movimento curto; mais longe, para a mais próxima de onde está. */
const nextOf = (from, to, least) => { const d = to - from; return Math.abs(d) < 0.5 && Math.abs(d) > least ? Math.round(from) + Math.sign(d) : Math.round(to) }
const SPACING = 1.32 // radianos entre partes da parede
const FRAMES = 12
const GAP = 5.2 // distância entre fileiras
const RISE = 1.35 // cada fileira de trás fica mais alta
const STEP = 3.7 // distância entre peças da mesma fileira
const timed = (p) => p?.kind === 'clip' || p?.kind === 'deck' || !!p?.body?.timed // o que tem começo, meio e fim
export const SPACE = { id: 'space', draggable: true }
const BESIDE = { id: 'space', draggable: true, jog: true } // em volta de um vídeo ou slide aberto
const jogs = (p) => p?.kind === 'clip' || p?.kind === 'deck'

class Spring {
  constructor(v, k = 170) { this.v = this.to = v; this.s = 0; this.k = k }
  step(dt) {
    this.s += (this.k * (this.to - this.v) - 2 * Math.sqrt(this.k) * this.s) * dt
    return (this.v += this.s * dt)
  }
}
// Tremor da mão não gira nada: só conta o que passa da folga.
const past = (v, slack) => Math.sign(v) * Math.max(0, Math.abs(v) - slack)

function dusk() {
  const c = document.createElement('canvas'); c.width = c.height = 128
  const g = c.getContext('2d'), f = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  f.addColorStop(0, 'rgba(255,255,255,1)'); f.addColorStop(0.55, 'rgba(255,255,255,.75)'); f.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = f; g.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}

export class Wall {
  /** box: o tamanho em que a parede é desenhada. A prévia usa um quadro pequeno. */
  constructor(canvas, content, box = () => [innerWidth, innerHeight]) {
    this.box = box
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setClearColor(0, 0)
    this.renderer.sortObjects = true
    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(50, 1.6, 0.1, 60)
    this.ray = new THREE.Raycaster()
    this.page = 0
    this.turn = 0 // parte da parede contando as voltas; page é a mesma parte, sem elas
    this.pos = new Spring(0, 90)
    this.dolly = new Spring(0, 120)
    this.wake = new Spring(0, 18)
    this.look = [new Spring(0, 30), new Spring(0, 30)]
    this.reveal = 1
    this.open = null
    this.counts = {}
    this.history = []
    this.dusk = dusk()
    this.items = content.map((c, i) => {
      const body = c.make(c.w)
      const spring = (v, k) => new Spring(v, k)
      const item = {
        ...c, body, order: i, draggable: true, lift: 0, holder: new THREE.Group(),
        s: { az: spring(c.az, 260), y: spring(c.y, 260), r: spring(c.r, 160), k: spring(1, 200), rx: spring(0, 150), ry: spring(0, 150), rz: spring(0, 150), focus: spring(0, 75) },
      }
      // Na parede, a pinça que já sai andando passa os conteúdos; parada um instante, pega a peça.
      Object.defineProperty(item, 'carry', { get: () => (this.mode === 'wall' && !this.open ? SPACE : null) })
      item.holder.add(body.group)
      this.scene.add(item.holder)
      // Um plano invisível recebe o toque: o vidro se deforma, o alvo não.
      item.touch = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }))
      item.touch.item = item
      item.holder.add(item.touch)
      if (!c.flat) {
        // Sombra atrás dos hologramas: a luz deles se destaca dos vídeos.
        item.shade = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: this.dusk, color: 0x000000, transparent: true, depthTest: false, depthWrite: false }))
        item.shade.position.z = -0.3
        item.holder.add(item.shade)
      }
      return item
    })
    this.#glassLines()
    this.#fan()
    this.#rows()
    // Sem vídeos na pasta, a parede começa nas apresentações ou nos objetos 3D, não em uma parte vazia.
    const first = [0, 1, 5].find((n) => this.items.some((p) => p.page === n))
    if (first) { this.#go(first); this.pos.v = first }
  }

  // Nervuras quase invisíveis do vidro: sem elas a curva da parede não se percebe.
  #glassLines() {
    const p = []
    const at = (a, y, r = 11) => [r * Math.sin(a), y, -r * Math.cos(a)]
    // O desenho se repete a cada parte: basta girar um pedaço para a parede não ter fim.
    const tick = SPACING / 48, n = 72
    for (const y of [-4.2, -2.9, 3.1, 4.3]) for (let i = -n; i < n; i++) p.push(...at(i * tick, y), ...at((i + 1) * tick, y))
    for (let i = -n; i < n; i++) p.push(...at(i * tick, -4.2), ...at(i * tick, i % 6 ? -4.12 : -3.98))
    for (let i = -1; i <= 2; i++) { const a = (i - 0.5) * SPACING; p.push(...at(a, -4.2), ...at(a, 4.3)) }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#9fe0f8', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))
    this.scene.add(this.lines)
  }

  #rows() {
    this.mode = 'wall'
    this.mix = new Spring(0, 26)
    this.row = 0
    this.deep = new Spring(0, 70)
    this.rows = ROWS.map(([name, kind, feed]) => [name, this.items.filter((p) => p.kind === kind && (!feed || p.feed === feed))]).filter(([, list]) => list.length).map(([name, list], i) => {
      list.forEach((p, j) => Object.assign(p, { row: i, col: j }))
      const label = caption(name, true)
      label.scale.setScalar(3)
      const p = []
      for (let x = -30; x < 30; x += 0.5) p.push(x, 0, 0, x + 0.5, 0, 0, x, 0, 0, x, x % 5 ? 0.05 : 0.14, 0)
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
      const rail = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#9fe0f8', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))
      this.scene.add(label, rail)
      return { name, kind: list[0].kind, feed: list[0].feed, total: list.length, count: list.length, side: new Spring(Math.min(2, Math.floor((list.length - 1) / 2)), 90), label, rail }
    })
  }
  /** O idioma mudou: o que está desenhado em textura é desenhado de novo. */
  relabel() { this.scene.traverse((o) => o.relabel?.()) }
  arrange(mode) { this.tidy(); this.mode = mode; this.mix.to = mode === 'rows' ? 1 : 0 }
  #enter(n) { this.deep.to = n; this.row = mod(n, this.rows.length) }
  #slide(n) { this.rows[this.row].side.to = Math.round(n) }

  // A cena aberta se desdobra em quadros: tocar em um leva o vídeo até ele.
  #fan() {
    this.fan = new Spring(0, 60)
    this.frames = Array.from({ length: FRAMES }, (_, i) => {
      const mat = glass(null, { soft: 0.02, clear: 0.75 })
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 8, 1), mat)
      mesh.frame = { id: 'frame', index: i, name: `Quadro ${i + 1}` }
      mesh.renderOrder = 60
      mesh.visible = false
      this.scene.add(mesh)
      return { mesh, mat, lift: 0 }
    })
  }

  /** Troca as novidades, ou o que vem dos influenciadores, sem mexer no resto da parede. */
  setNews(entries, feed = 'news') {
    this.items.filter((p) => p.feed === feed).forEach((p, i) => {
      const e = entries[i]
      p.off = !e
      if (!e) return
      p.name = e.title.length > 48 ? e.title.slice(0, 46).replace(/\W+$/, '') + '…' : e.title
      if (['id', 'title', 'why', 'vote'].some((k) => p.body.entry?.[k] !== e[k])) p.body.set(e)
    })
    const row = this.rows.find((q) => q.feed === feed)
    if (row) {
      const count = Math.max(1, Math.min(entries.length, row.total))
      // Com outra quantidade a volta muda de tamanho: recomeça a contar de onde está.
      if (count !== row.count) { row.count = count; row.side.v = row.side.to = Math.min(mod(Math.round(row.side.to), row.total), count - 1); row.side.s = 0 }
    }
    if (this.open?.off) this.close()
  }

  get name() { return this.mode === 'rows' ? this.rows[this.row].name : PAGES[this.page] }
  /** Peça no meio da fileira. */
  get front() { const r = this.rows[this.row]; return this.items.find((p) => p.row === this.row && p.col === mod(Math.round(r.side.to), r.count))?.name }
  get zone() { return this.mode === 'rows' ? this.items.filter((p) => p.row === this.row && !p.off).sort((a, b) => a.col - b.col) : this.items.filter((p) => p.page === this.page && !p.off) }

  hit(x, y) {
    if (this.fan.v > 0.6) {
      const f = this.#pick(x, y, this.frames.map((q) => q.mesh))
      if (f) return f.frame
    }
    const pool = this.open ? [this.open] : this.items.filter((p) => p.holder.visible && (this.mode === 'rows' ? p.near > -0.4 && p.edge > 0.4 : Math.abs(wrap(p.page - this.pos.v, PAGES.length)) < 0.6))
    // A mão treme: vale também a borda em volta do alvo.
    const edge = [[0, 0], [0.02, 0], [-0.02, 0], [0, 0.03], [0, -0.03]]
    if (!this.open) edge.push([0.04, 0], [-0.04, 0], [0, 0.055], [0, -0.055])
    for (const [dx, dy] of edge) {
      const m = this.#pick(x + dx, y + dy, pool.map((p) => p.touch))
      if (m) return m.item
    }
    return this.open?.jog ? BESIDE : SPACE
  }
  /** Contorno de uma peça na tela, em pixels, para a mira se fechar em volta dela. */
  rect(target) {
    const mesh = target?.touch ?? this.frames.find((q) => q.mesh.frame === target)?.mesh
    if (!mesh?.visible || (target.holder && !target.holder.visible)) return null
    mesh.geometry.boundingBox ?? mesh.geometry.computeBoundingBox()
    const { min, max } = mesh.geometry.boundingBox, [W, H] = this.box(), v = new THREE.Vector3()
    let [x0, y0, x1, y1] = [1e9, 1e9, -1e9, -1e9]
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyMatrix4(mesh.matrixWorld).project(this.camera)
      if (v.z > 1) return null
      const x = ((v.x + 1) / 2) * W, y = ((1 - v.y) / 2) * H
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
  }
  #pick(x, y, meshes) {
    this.ray.setFromCamera(new THREE.Vector2(x * 2 - 1, 1 - y * 2), this.camera)
    return this.ray.intersectObjects(meshes, false)[0]?.object
  }

  focus(p) {
    if (this.open === p) return
    this.close()
    this.open = p
    p.jog = jogs(p)
    p.s.focus.to = 1
    // Aberta por qualquer gesto, a peça chega sempre do mesmo tamanho: o normal ou o escolhido para ela.
    this.dolly.to = 0
    this.was = p.s.k.to; this.#shape(p)
    // Nas fileiras, a peça aberta é a do meio: ao fechar, a pessoa está onde parou.
    if (this.mode === 'rows') { const r = this.rows[p.row]; r.side.to = nearest(p.col, r.side.to, r.count) }
    this.spin = { rx: 0, ry: 0, rz: 0, k: 1 }
    this.fan.to = 0
    p.body.watch?.(true)
    if (p.body.sheet && !p.body.broken) p.body.sheet(() => this.open === p).then((image) => {
      if (this.open !== p || !image) return
      const map = new THREE.Texture(image), n = p.body.frames
      map.needsUpdate = true
      this.frames[0].mat.uniforms.map.value?.dispose()
      this.frames.forEach((f, i) => { const u = f.mat.uniforms; u.map.value = u.map2.value = i < n ? map : null; u.crop.value.set(i / n, 0, (i + 1) / n, 1) })
      this.fan.to = 1
    }).catch(() => {})
  }
  close() {
    const p = this.open
    if (!p) return
    this.coast = null
    p.s.ry.to = Math.round(p.s.ry.to / (2 * Math.PI)) * 2 * Math.PI
    p.s.ry.v -= p.s.ry.to; p.s.ry.to = 0
    p.s.focus.to = 0
    p.body.paused = false
    p.body.watch?.(false)
    for (const k of ['rx', 'ry', 'rz']) p.s[k].to = 0
    p.s.k.to = this.was ?? 1
    this.open = null
    this.scrub = null
    p.jog = false
    this.fan.to = 0
  }
  #shape(p) { const { scale = 1, angle = 0 } = p.body.opts ?? {}; p.s.k.to = scale; p.s.ry.to = angle * RAD }
  /** Os ajustes de um arquivo mudaram: a peça passa a segui-los na hora. */
  tune(path, opts) {
    const p = path && this.items.find((q) => q.path === path)
    if (!p) return
    const old = p.body.opts
    p.body.opts = opts
    if (p.kind === 'deck' && old.pace !== opts.pace) { const at = p.body.slide; p.body.setSlides(p.body.slides); p.body.go(at); p.body.release() }
    if (p !== this.open) return
    this.#shape(p)
    if (p.kind === 'deck') { p.body.paused = opts.auto === 'nao'; if (old.first !== opts.first) { p.body.go((opts.first ?? 1) - 1); p.body.release() } return }
    const { rate = 1, haze = 0, volume, repeat, start = 0 } = opts
    Object.assign(p.body.video, { playbackRate: rate, loop: !!repeat })
    p.body.see = haze
    if (volume !== undefined) p.body.volume = volume
    if (old.start !== opts.start) { p.body.video.currentTime = start; p.body.paused = false }
  }
  /** Separa as partes do objeto aberto, ou junta de novo. O mesmo acontece ao ampliar com as duas mãos. */
  #part(p) { p.apart = p.s.k.to < 1.45; p.s.k.to = p.apart ? 1.8 : 1 }
  tidy() {
    for (const p of this.items) for (const [k, v] of [['az', p.az], ['y', p.y], ['r', p.r], ['k', 1], ['rx', 0], ['ry', 0], ['rz', 0]]) p.s[k].to = v
    this.dolly.to = 0
  }
  get messy() { return this.mode === 'wall' && this.items.some((p) => Math.abs(p.s.az.to - p.az) + Math.abs(p.s.y.to - p.y) * 0.2 + Math.abs(p.s.k.to - 1) > 0.05) }
  /** Tudo de volta ao lugar: a peça aberta de frente e no tamanho original, ou a tela inteira arrumada. */
  reset() {
    this.coast = this.from = null
    const p = this.open
    if (p) { p.s.rx.to = p.s.rz.to = 0; this.#shape(p); this.dolly.to = 0; return }
    this.tidy()
    if (this.mode === 'rows') { const r = this.rows[this.row]; this.#slide(nearest(0, r.side.to, r.count)); this.#enter(Math.round(this.deep.to)) } else this.#go(Math.round(this.pos.to))
  }
  /** Onde a pessoa está, para poder voltar. */
  get spot() { return { mode: this.mode, page: this.page, row: this.row, open: this.open } }
  restore({ mode, page, row, open }) {
    if (this.mode !== mode) this.arrange(mode)
    this.#go(nearest(page, this.turn, PAGES.length))
    this.#enter(nearest(row, this.deep.to, this.rows.length))
    this.dolly.to = 0
    if (open && !open.off) this.focus(open); else this.close()
  }
  /** Congelada, a parede para no quadro em que está: vídeos, slides, objetos e peças. */
  freeze(on) {
    this.frozen = on
    if (on) for (const p of this.items) p.body.video?.pause()
  }
  /** Escondida por outra tela, a parede não gasta o computador: só o vídeo que está sendo mostrado continua. */
  rest(keep) { for (const p of this.items) if (p !== keep && p.body.video && !p.body.video.paused) p.body.video.pause() }
  #go(n) { this.turn = this.pos.to = n; this.page = mod(n, PAGES.length) }
  #next(dir) {
    const r = this.rows[this.row]
    if (!this.open && this.mode === 'rows') return this.#slide(r.side.to + dir * (r.count > 4 ? 2 : 1))
    if (!this.open) return this.#go(this.turn + dir)
    const list = this.zone
    const n = list[(list.indexOf(this.open) + dir + list.length) % list.length]
    this.focus(n)
  }

  /** Aplica o evento e devolve o nome do que mudou, para o painel de ações. */
  event(e) {
    // Com uma peça aberta, pinçar fora dela também vale para ela.
    if (e.target === BESIDE) e.target = e.type === 'tap' ? SPACE : this.open ?? SPACE
    if (this.open && e.target === SPACE && e.type !== 'tap') e.target = this.open
    if (this.mode === 'rows' && !this.open && this.#rowEvent(e)) return
    const p = e.target?.s ? e.target : null
    if (['tap', 'grabstart', 'zoomstart', 'sweep', 'flip', 'open', 'close', 'scrubstart'].includes(e.type) && !(e.type === 'tap' && e.target === SPACE)) this.counts[e.type] = (this.counts[e.type] ?? 0) + 1
    const s = p?.s
    switch (e.type) {
      case 'tap':
        if (p && p === this.open && p.body.made) this.#part(p)
        else if (e.target.id === 'frame') { this.open?.body.seek(this.open.body.frameTime(e.target.index)); this.settle = this.open?.body }
        else if (p && p === this.open) { if (timed(p)) p.body.paused = !p.body.paused; else if (p.kind === 'news') this.onread?.(p) }
        else if (p) { this.focus(p); if (p.body.entry) this.onread?.(p) }
        break
      case 'open': { if (this.open?.body.made) { this.#part(this.open); break } const n = p ?? this.#nearest(e.x, e.y); if (!n) break; this.focus(n); if (n.body.entry) this.onread?.(n); break }
      case 'close': if (this.open) this.close(); else this.arrange('rows'); break
      case 'spreadmove':
        if (e.dir === 1 && !this.open) this.dolly.to = -1.6 * e.k
        break
      case 'spreadcancel': this.dolly.to = 0; if (this.open) this.open.s.focus.to = 1; break
      case 'grabstart':
        if (p) { p.held = true; p.from = Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.to])); p.top = ++this.top || (this.top = 1) } else this.from = { pos: this.pos.to, dolly: this.dolly.to }
        break
      case 'grabmove': {
        const wide = 2 * Math.atan(Math.tan(25 * RAD) * this.camera.aspect)
        if (!p) {
          if (!this.from || this.open) break
          this.pos.to = this.from.pos - ((e.go ?? e.dx) * wide * 2.2) / SPACING
          this.dolly.to = clamp(past(Math.log(e.depth), 0.08) * 6, -3, 3)
          break
        }
        if (!p.from) break
        if (p === this.open) {
          // Aberta, a peça gira na mão como um objeto.
          s.ry.to = p.from.ry + e.dx * 3.6; s.rx.to = clamp(p.from.rx + e.dy * 2.4, -1.2, 1.2); s.rz.to = p.from.rz - past(e.roll, 10) * RAD
          s.k.to = clamp(p.from.k * Math.exp(-past(Math.log(e.depth), 0.08) * 1.4), 0.5, Math.max(1.8, p.from.k))
          break
        }
        s.az.to = clamp(p.from.az + e.dx * wide, -0.85, 0.85)
        s.y.to = clamp(p.from.y - e.dy * 2 * Math.tan(25 * RAD) * p.r, -4, 4)
        s.r.to = clamp(p.from.r * Math.exp(past(Math.log(e.depth), 0.08) * 1.8), 4, 15)
        s.rz.to = p.from.rz - past(e.roll, 10) * RAD; s.ry.to = p.from.ry + clamp(past(e.yaw, 12) * 1.3, -70, 70) * RAD; s.rx.to = p.from.rx + clamp(past(e.pitch, 15), -50, 50) * RAD
        break
      }
      case 'grabend':
      case 'grabcancel':
        if (p) {
          if (e.still && p.from && p !== this.open) for (const [k, v] of Object.entries(p.from)) if (k in s) s[k].to = v // era um toque: a peça volta ao lugar
          p.held = false; p.from = null
          // Solta em movimento, a peça continua girando e para aos poucos.
          if (p === this.open || p.kind === 'model') this.coast = { p, y: clamp(s.ry.s, -6, 6), x: clamp(s.rx.s, -3, 3) }
          if (p !== this.open) for (const k of ['rx', 'ry', 'rz']) if (p.kind !== 'model') s[k].to = 0
        } else if (this.from) {
          this.#go(e.still ? Math.round(this.from.pos) : nextOf(this.from.pos, this.pos.to, 0.06)); this.dolly.to = 0; this.from = null
        }
        break
      case 'zoomstart': this.zoom0 = p ? { k: s.k.to, rx: s.rx.to, ry: s.ry.to, rz: s.rz.to, az: s.az.to, y: s.y.to } : { dolly: this.dolly.to }; if (p) p.held = true; break
      case 'zoommove': {
        const z = this.zoom0
        if (!z) break
        if (!p) { this.dolly.to = clamp(z.dolly - Math.log(e.scale) * 5, -4, 3); break }
        // Um objeto 3D, ou qualquer peça aberta, gira e muda de tamanho entre as duas mãos.
        if (p === this.open || p.kind === 'model') {
          const now = hold(z, e)
          for (const n of ['k', 'rx', 'ry', 'rz']) s[n].to = now[n]
          break
        }
        s.k.to = clamp(z.k * e.scale, 0.45, 2.6)
        s.rz.to = z.rz - past(e.roll, 6) * RAD
        s.ry.to = z.ry + clamp(past(e.yaw, 9) * 1.6, -80, 80) * RAD
        s.az.to = clamp(z.az + e.dx, -0.85, 0.85); s.y.to = clamp(z.y - e.dy * 8, -4, 4)
        break
      }
      case 'zoomend': if (p) p.held = false; this.zoom0 = null; break
      case 'scrubstart':
        this.settle = null
        this.scrub = p && jogs(p) ? { p, from: p.body.at, offset: 0, dir: 0, next: 0 } : null
        break
      case 'scrubmove':
        if (this.scrub) this.scrub.offset = e.offset
        break
      case 'scrubend':
        if (this.scrub) {
          this.scrub.p.body.release()
          // Quem passou os slides à mão está apresentando: eles deixam de passar sozinhos.
          if (this.scrub.p.kind === 'deck' && this.scrub.moved) this.scrub.p.body.paused = true
        }
        this.scrub = null
        break
      case 'sweepmove':
        if (!this.open) this.pos.to = this.turn - e.offset * 0.7
        break
      case 'flip':
      case 'sweep': this.#next(-e.dir); break
      case 'sweepcancel': if (!this.open) this.#go(this.turn); break
    }
  }
  // Nas fileiras a mão move o espaço: de lado percorre a fileira, empurrar e puxar troca de fileira.
  #rowEvent(e) {
    const r = this.rows[this.row]
    switch (e.type) {
      case 'close': this.#count(e); this.arrange('wall'); return true
      case 'grabstart': this.#count(e); this.from = { side: r.side.to, deep: this.deep.to }; return true
      case 'grabmove':
        if (!this.from) return true
        r.side.to = this.from.side - (e.go ?? e.dx) * 5.2
        this.deep.to = this.from.deep + past(Math.log(e.depth), 0.07) * 5
        return true
      case 'grabend':
      case 'grabcancel':
        if (e.still && this.from) { r.side.to = this.from.side; this.deep.to = this.from.deep }
        this.#settleRow(); return true
      case 'zoomstart': this.#count(e); this.zoom0 = { deep: this.deep.to }; return true
      case 'zoommove': if (this.zoom0) this.deep.to = this.zoom0.deep + Math.log(e.scale) * 3; return true
      case 'zoomend': this.zoom0 = null; this.#settleRow(); return true
      case 'flip': this.#count(e); this.#enter(Math.round(this.deep.to) - e.dir); return true
      case 'sweepmove': case 'sweepcancel': return true
      default: return false
    }
  }
  #count(e) { this.counts[e.type] = (this.counts[e.type] ?? 0) + 1 }
  #settleRow() {
    const side = this.from && this.rows[this.row].side
    // Solta em movimento, a fileira ainda corre um pouco antes de parar.
    if (side) this.#slide(nextOf(this.from.side, side.to + clamp(side.s * 0.12, -1.5, 1.5), 0.15))
    const deep = nextOf(this.from?.deep ?? this.deep.to, this.deep.to, 0.25)
    this.from = null
    this.#enter(deep)
  }
  #nearest(x, y) {
    const d = (p) => { const v = p.holder.position.clone().project(this.camera); return Math.hypot((v.x + 1) / 2 - x, (1 - v.y) / 2 - y) }
    return this.zone.reduce((a, b) => (a && d(a) <= d(b) ? a : b), null)
  }

  /** Quantas fileiras à frente: a que passa por quem olha volta para o fundo. */
  #depth(i, deep) { return mod(i - deep + 0.6, this.rows.length) - 0.6 }
  #behind(d) { return clamp((this.rows.length - 0.6 - d) / 0.4, 0, 1) }

  /** Um passo pelas setas da tela ou do teclado. Devolve o que aconteceu. */
  nudge(dir) {
    const p = this.open, b = p?.body
    if (!b || this.scrub) return ''
    if (p.kind === 'news') return ''
    if (p.kind === 'deck') { b.go(b.slide + dir); b.release(); b.paused = true; return `${p.name}: slide ${b.slide + 1} de ${b.slides.length}` }
    if (p.kind === 'clip') { b.seek(b.at + dir * p.body.hop); this.settle = b; return `${p.name}: ${dir < 0 ? 'voltou' : 'avançou'} ${b.hop} s` }
    if (p.id === 'campus') { b.go(dir); return `Caminho: ${b.clock} até ${b.goal}` }
    return ''
  }
  /** O que as setas fazem com a peça aberta, ou null quando não há o que passar. */
  get arrows() {
    const p = this.open
    return p?.kind === 'deck' && p.body.slides.length > 1 ? ['Anterior', 'Próximo'] : p?.kind === 'clip' && !p.body.broken ? [`Voltar ${p.body.hop} s`, `Avançar ${p.body.hop} s`] : p?.id === 'campus' ? ['Passo anterior', 'Próximo passo'] : null
  }

  /** Tempo da cena que a mão está movendo, em pixels da tela, para o cursor desenhar. */
  clock() {
    const p = timed(this.open) ? this.open : null
    if (!p || p.body.broken) return null
    const v = new THREE.Vector3(0, -p.body.height / 2, 0).applyMatrix4(p.body.group.matrixWorld).project(this.camera)
    // As setas nunca ficam sobre o painel de ações, à esquerda.
    const x = Math.max(Math.min(430, innerWidth / 2), Math.min(innerWidth - 390, ((v.x + 1) / 2) * innerWidth))
    return { x, y: ((1 - v.y) / 2) * innerHeight + 30, text: p.body.clock, at: p.body.at, total: p.body.duration, dir: this.scrub?.dir ?? 0, paused: p.body.paused }
  }

  /** Solta vídeos, imagens e a placa de vídeo. */
  dispose() {
    for (const { body } of this.items) if (body.video) { body.video.pause(); body.video.removeAttribute('src'); body.video.load() }
    this.scene.traverse((o) => { for (const u of Object.values(o.material?.uniforms ?? {})) u.value?.isTexture && u.value.dispose(); o.material?.map?.dispose?.() })
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }

  step(t, dt, hover, view, live, quality) {
    const [W, H] = this.box()
    if (this.frozen && this.w === W && this.h === H) return
    const { renderer, camera } = this
    const ratio = Math.min(devicePixelRatio, 2) * quality
    if (this.w !== W || this.h !== H || this.ratio !== ratio) {
      [this.w, this.h, this.ratio] = [W, H, ratio]
      renderer.setPixelRatio(ratio); renderer.setSize(W, H, false)
      camera.aspect = W / H; camera.updateProjectionMatrix(); (this.pixels ??= new THREE.Vector2()).set(W * ratio, H * ratio)
    }
    if (this.scrub) drive(this.scrub, t, dt)
    const pos = this.pos.step(dt), dolly = this.dolly.step(dt)
    this.wake.to = view.armed ? 1 : 0.55
    const wake = this.wake.step(dt)
    // As mãos deslocam o olhar: as camadas se separam e a profundidade aparece.
    const hands = view.hands.filter((h) => h.active)
    const mean = (k) => (hands.length ? hands.reduce((s, h) => s + h[k], 0) / hands.length - 0.5 : 0)
    this.look[0].to = mean('x') * 1.5; this.look[1].to = -mean('y') * 0.8
    camera.position.set(this.look[0].step(dt), this.look[1].step(dt), dolly)
    camera.lookAt(camera.position.x * 0.35, camera.position.y * 0.35, -9)
    camera.updateMatrixWorld()
    this.lines.rotation.y = wrap(pos, 1) * SPACING
    const mode = clamp(this.mix.step(dt), 0, 1), deep = this.deep.step(dt)
    this.rows.forEach((r, i) => {
      const d = this.#depth(i, deep), side = r.side.step(dt)
      const near = clamp(d < 0 ? 1 + d * 1.7 : 1 / (1 + d * 0.7), 0, 1) * this.#behind(d) * mode * this.reveal * (this.open ? 0.15 : 1)
      const y = -2.25 + d * RISE, z = -7.4 - d * GAP
      r.rail.visible = r.label.visible = near > 0.01
      r.rail.position.set(-mod(side * STEP, 5), y, z); r.rail.material.opacity = 0.4 * near
      r.label.position.set(d < 0.5 ? 1.7 : 1.7 - d * 0.4, y - 0.4, z); r.label.material.opacity = near
    })
    this.lines.material.opacity = 0.2 * (1 - mode) * wake * this.reveal * (this.open ? 0.5 : 1)
    const data = { ...live, history: this.history, counts: this.counts }
    if (t - (this.sampled ?? 0) > 1000) { this.sampled = t; this.history.push(live.fps); if (this.history.length > 60) this.history.shift() }

    if (this.coast) {
      const { p, x, y } = this.coast
      if (p.held || Math.hypot(x, y) < 0.02) this.coast = null
      else { p.s.ry.to += y * dt; p.s.rx.to = clamp(p.s.rx.to + x * dt, -1.2, 1.2); this.coast.x *= Math.exp(-dt * 2.4); this.coast.y *= Math.exp(-dt * 1.1) }
    }
    const sight = Math.atan(Math.tan(25 * RAD) * camera.aspect) + 0.04 + Math.abs(camera.position.x) * 0.1 + Math.max(0, camera.position.z) * 0.05
    const anyFocus = Math.max(0, ...this.items.map((p) => p.s.focus.v))
    for (const p of this.items) {
      const { s, holder } = p
      for (const k in s) s[k].step(dt)
      const f = clamp(s.focus.v, 0, 1.05)
      const a = wrap(s.az.v + (p.page - pos) * SPACING, PAGES.length * SPACING)
      // As peças trocam de arrumação uma a uma, não todas juntas.
      const m0 = clamp(mode * 1.6 - ((p.order * 7) % 10) * 0.06, 0, 1), m = m0 * m0 * (3 - 2 * m0)
      const row = this.rows[p.row], d = this.#depth(p.row, deep), slot = wrap(p.col - row.side.v, row.count), rx = slot * STEP
      // Na emenda da volta a peça some de um lado, recuando, e aparece do outro.
      const edge = seam(slot, row.count / 2, 0.35) * this.#behind(d)
      p.near = d; p.edge = edge
      const inRow = m > 0.01 && edge > 0.01 && d > -0.6 && Math.abs(rx) < 9 + d * 3
      // Fora do campo de visão a peça não é desenhada: a parede dá a volta, e quase tudo está atrás de quem olha.
      const onWall = p.page >= 0 && Math.abs(a) - (p.w * s.k.v) / 2 / s.r.v < sight
      const seen = !p.off && ((m < 0.99 && onWall) || inRow || f > 0.01)
      holder.visible = seen
      const height = p.flat ? p.body.height : p.w
      if (!seen) { if (p.flat) p.body.step(t, dt, { alpha: 0, lift: 0, reveal: 0, focus: 0, awake: false }); continue }
      const back = p === this.open ? 0 : anyFocus * 2.5
      const r = s.r.v + back
      const bob = Math.sin(t / 2600 + p.order * 1.7) * 0.05
      const big = p.flat ? Math.min(6.1 / p.w, 3.45 / height) : (p.id === 'campus' ? 5.7 : p.kind === 'model' ? 4.6 : 3.9) / p.w
      const mix = (u, v) => u + (v - u) * f
      const lay = (u, v) => u + (v - u) * m
      const size = p.flat ? Math.min(2.1 / height, 3.4 / p.w) : (p.body.u ? 2 : 2.5) / p.w // tamanho igual para todos nas fileiras
      holder.position.set(
        mix(lay(r * Math.sin(a), rx), camera.position.x * 0.3 + (p.id === 'campus' ? -0.75 : p.kind === 'model' ? 0.55 : 0)),
        mix(lay(s.y.v, -2.15 + d * RISE + (height * size) / 2) + bob * (1 - m), p.flat ? 0.3 : p.id === 'campus' ? 0.12 : 0),
        mix(lay(-r * Math.cos(a), -7.4 - d * GAP - back * m - (1 - edge) * 1.5), -6.6))
      holder.rotation.set(mix(lay(Math.atan2(s.y.v, r) * 0.5, 0), 0), mix(lay(-a, -rx * 0.035), 0), 0)
      const lag = p === this.open ? 0 : clamp(s.az.s * 0.35 - this.pos.s * 0.1, -0.6, 0.6)
      p.body.group.rotation.set(s.rx.v + (p === this.open ? 0 : clamp(s.y.s * 0.04, -0.4, 0.4)), s.ry.v + lag, s.rz.v)
      // Aberto, ampliar um objeto separa as partes dele antes de aumentar o tamanho.
      let zoom = s.k.v
      if (p.body.u) {
        const apart = clamp((zoom - 1.1) / 0.7, 0, 1) * clamp(f, 0, 1)
        zoom -= apart * 0.68
        p.body.split = apart; p.body.zoom = zoom; p.body.lane = m; p.body.screen = this.pixels
      }
      const scale = zoom * mix(lay(1, size), big)
      holder.scale.setScalar(p.flat ? scale : scale * p.w)
      p.touch.scale.set(p.flat ? p.w : 1, p.flat ? height : 1, 1)
      const hot = hover.includes(p) || p.held
      p.lift += ((p.held ? 1 : hot ? 0.6 : 0) - p.lift) * Math.min(1, dt * 12)
      // A parede acende peça por peça.
      const reveal = clamp(this.reveal * 2.2 - (p.order % 7) * 0.17, 0, 1)
      const far = clamp(1.35 - (s.r.v - 7) * 0.11, 0.4, 1)
      const place = lay(clamp(1.2 - Math.abs(a) * 0.35, 0, 1) * far, clamp(d < 0 ? 1 + d * 1.7 : 1 / (1 + d * 0.6), 0, 1) * clamp(1.5 - Math.abs(rx) * 0.12, 0.2, 1) * edge)
      const alpha = (f > 0.3 ? 1 : place) * (0.45 + 0.55 * wake) * (p === this.open || f > 0.3 ? 1 : 1 - (this.open?.body.u ? 0.95 : 0.82) * anyFocus)
      const order = Math.round(lay(40 - r * 2, 30 - d * 6) + f * 60) + (p.held ? 30 : 0)
      p.body.group.traverse((o) => (o.renderOrder = order + (o.userData.over ?? 0)))
      if (p.shade) { p.shade.renderOrder = order - 0.5; p.shade.material.opacity = (0.62 + (p.body.u ? 0.3 * clamp(f, 0, 1) : 0)) * alpha * reveal; if (p.body.u) p.shade.scale.setScalar(1 + 1.3 * clamp(f, 0, 1)) }
// Com uma peça aberta, as outras param: o computador trabalha só para ela.
      const near = this.mode === 'rows' ? Math.abs(d) < 0.8 && Math.abs(rx) < 9 : Math.abs(wrap(p.page - pos, PAGES.length)) < 0.75
      if (p.flat) p.body.step(t, dt, { alpha, lift: p.lift, reveal, focus: f, awake: this.open ? p === this.open : near && this.reveal > 0.3, sound: p === this.open && f > 0.5 && !this.quiet })
      else p.body.step(t, dt, data, alpha * reveal, clamp(f + p.lift * 0.25, 0, 1.1), 1)
    }
    if (this.settle?.settled) { this.settle.release(); this.settle = null }

    const fan = this.fan.step(dt)
    const now = timed(this.open) ? this.open.body.frame ?? -1 : -1, count = this.open?.body.frames ?? FRAMES
    this.frames.forEach((q, i) => {
      const { mesh, mat } = q
      mesh.visible = fan > 0.01 && !!mat.uniforms.map.value
      if (!mesh.visible) return
      const spread = ((i - (count - 1) / 2) * 0.07 + (count > 8 ? 0.075 : 0)) * fan
      const R = 6.4
      q.mesh.visible = i < count
      q.lift += ((i === now ? 1 : hover.includes(mesh.frame) ? 0.7 : 0) - q.lift) * Math.min(1, dt * 14)
      mesh.position.set(R * Math.sin(spread), -1.98 + q.lift * 0.12 - (1 - fan) * 0.8, -R * Math.cos(spread) + q.lift * 0.3)
      mesh.rotation.set(-0.16, -spread * 1.6, 0)
      mesh.scale.setScalar(1)
      mat.uniforms.size.value.set(0.41, 0.41 / Math.max(1, this.open ? this.open.w / this.open.body.height : 1.7) * 1.25)
      mat.uniforms.alpha.value = fan * (0.6 + 0.4 * q.lift); mat.uniforms.lift.value = q.lift
    })
    renderer.render(this.scene, camera)
  }
}
