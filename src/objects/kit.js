// O jeito dos objetos 3D: corpo translúcido que acende na borda, arestas que brilham, chão com anéis e nomes ligados às partes.
import * as THREE from 'three'
import { tr } from '../i18n.js'

export const BLUE = '#3d6dff', ICE = '#9fd0ff', PALE = '#e6f1ff', ORANGE = '#ff9440', GOLD = '#ffc069'
export const TAU = Math.PI * 2
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const smooth = (a, b, v) => { const x = clamp((v - a) / (b - a)); return x * x * (3 - 2 * x) }
export const seeded = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647)
const V = (...a) => new THREE.Vector3(...a)
const light = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide }

/** O que todas as peças de um objeto dividem: transparência, tamanho da tela, onde está o meio e a onda que passa por ele. */
export const shared = () => ({
  alpha: { value: 0 }, screen: { value: new THREE.Vector2(1440, 900) }, mid: { value: V() }, span: { value: 1 }, far: { value: 0.3 }, reach: { value: 1 },
  wave: { value: new THREE.Vector4(0, 1, 0, 9) }, waveSize: { value: 0.05 },
})
const COMMON = `uniform float alpha, span, hot, waveSize, far, reach; uniform vec2 screen; uniform vec3 mid, tint; uniform vec4 wave;
  // Perto acende, longe apaga: é o que dá volume a um desenho só de linhas.
  float near(vec4 v) { return mix(far, 1.0, smoothstep(-1.0, 1.0, (v.z - (viewMatrix * vec4(mid, 1.0)).z) / span / reach)); }
  float pass(vec3 world) { float d = (dot(world - mid, wave.xyz) / span - wave.w) / waveSize; return exp(-d * d); }`
// A luz sai com a transparência do seu brilho: linha fraca não vira linha preta sobre a imagem da câmera.
const GLOW = 'vec4 glow(vec3 c) { float a = clamp(max(c.r, max(c.g, c.b)), 0.0001, 1.0); return vec4(c / a, a); }'
const own = (u, more) => ({ ...u, hot: { value: 0 }, ...more })

/** Corpo translúcido: quase invisível de frente, aceso no contorno. */
export function glass(geometry, u, { tint = BLUE, fill = 0.035, rim = 0.55 } = {}) {
  const uniforms = own(u, { tint: { value: new THREE.Color(tint) }, fill: { value: fill }, rim: { value: rim } })
  if (!geometry.attributes.normal) geometry.computeVertexNormals()
  return new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    ...light, uniforms,
    vertexShader: `${COMMON} varying vec3 n, v; varying float k;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0), m = viewMatrix * w; n = normalMatrix * normal; v = m.xyz; k = near(m) + pass(w.xyz) * 1.5; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `uniform float alpha, hot, fill, rim; uniform vec3 tint; varying vec3 n, v; varying float k;
      void main() { float f = 1.0 - abs(dot(normalize(n), normalize(v))); f *= f;
        vec3 c = mix(tint, vec3(1.0, 0.5, 0.16), hot); gl_FragColor = vec4(c * (1.0 + 0.5 * f * f), (fill + rim * f * f) * k * alpha * (1.0 + hot * 1.8)); }`,
  }))
}

const QUAD = new THREE.BufferGeometry()
QUAD.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3))
QUAD.setIndex([0, 1, 2, 0, 2, 3])
/**
 * Arestas. `ends` traz 8 números por aresta: x, y, z e força de cada ponta. De perto são faixas com halo; de longe, linhas simples.
 */
export class Wire extends THREE.Group {
  constructor(ends, u, { tint = BLUE, width = 1.15, halo = 0.2, gain = 1, every = 1 } = {}) {
    super()
    const whole = ends instanceof Int16Array, uniforms = own(u, { tint: { value: new THREE.Color(tint) }, width: { value: width }, halo: { value: halo }, gain: { value: gain } })
    this.uniforms = uniforms
    this.count = ends.length / 8
    const buffer = (this.buffer = new THREE.InstancedInterleavedBuffer(ends, 8, 1)), g = new THREE.InstancedBufferGeometry()
    g.index = QUAD.index; g.setAttribute('position', QUAD.attributes.position)
    g.setAttribute('a', new THREE.InterleavedBufferAttribute(buffer, 4, 0, whole)); g.setAttribute('b', new THREE.InterleavedBufferAttribute(buffer, 4, 4, whole))
    this.fat = new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...light, uniforms,
      vertexShader: `${COMMON} uniform float width; attribute vec4 a, b; varying float x, k, half_; varying vec3 c;
        void main() {
          vec4 wa = modelMatrix * vec4(a.xyz, 1.0), wb = modelMatrix * vec4(b.xyz, 1.0), A = viewMatrix * wa, B = viewMatrix * wb;
          vec4 p = projectionMatrix * A, q = projectionMatrix * B; bool end = position.y > 0.5;
          float px = screen.y / 900.0; half_ = 3.2 * px;
          vec2 d = (q.xy / q.w - p.xy / p.w) * screen; float l = length(d); d = l > 0.001 ? d / l : vec2(1.0, 0.0);
          vec4 o = end ? q : p; vec2 off = vec2(-d.y, d.x) * position.x * half_ + d * (end ? 0.5 : -0.5);
          o.xy += off * 2.0 / screen * o.w; x = position.x * half_;
          float go = pass(end ? wb.xyz : wa.xyz); k = (end ? b.w : a.w) * near(end ? B : A) + go * 0.9;
          c = mix(tint, vec3(1.0, 0.5, 0.16), hot);
          gl_Position = min(p.w, q.w) < 0.05 ? vec4(2.0, 2.0, 2.0, 1.0) : o;
        }`,
      fragmentShader: `${GLOW} uniform float alpha, hot, width, halo, gain; uniform vec2 screen; varying float x, k, half_; varying vec3 c;
        void main() { float r = abs(x), w = width * screen.y / 900.0 * 0.5, line = 1.0 - smoothstep(w - 0.5, w + 0.7, r), soft = exp(-r * r / (half_ * half_) * 4.5) * halo;
          vec3 bright = mix(c, vec3(0.93, 0.97, 1.0), clamp(k * 0.75 - hot * 0.45, 0.0, 0.8));
          gl_FragColor = glow((bright * line + c * soft) * k * alpha * gain * (1.0 + hot * 0.7)); }`,
    }))
    this.fat.frustumCulled = false
    // De longe basta uma linha comum, e parte das arestas.
    const thin = new THREE.BufferGeometry(), step = every, n = Math.ceil(this.count / step), list = new (whole ? Int16Array : Float32Array)(n * 8)
    for (let i = 0; i < n; i++) list.set(ends.subarray(i * step * 8, i * step * 8 + 8), i * 8)
    const flat = new THREE.InterleavedBuffer(list, 4)
    thin.setAttribute('position', new THREE.InterleavedBufferAttribute(flat, 3, 0, whole)); thin.setAttribute('w', new THREE.InterleavedBufferAttribute(flat, 1, 3, whole))
    this.flat = flat
    this.thin = new THREE.LineSegments(thin, new THREE.ShaderMaterial({
      ...light, uniforms,
      vertexShader: `${COMMON} attribute float w; varying float k; varying vec3 c; void main() { vec4 q = modelMatrix * vec4(position, 1.0), m = viewMatrix * q; k = w * near(m) + pass(q.xyz) * 0.9; c = mix(tint, vec3(1.0, 0.5, 0.16), hot); gl_Position = projectionMatrix * m; }`,
      fragmentShader: `${GLOW} uniform float alpha, gain; varying float k; varying vec3 c; void main() { gl_FragColor = glow(mix(c, vec3(0.9, 0.96, 1.0), 0.35) * k * alpha * gain * 0.8); }`,
    }))
    this.thin.frustumCulled = false
    this.add(this.fat, this.thin)
    this.detail(false)
  }
  detail(on) { this.fat.visible = on; this.thin.visible = !on }
  /** As pontas mudaram de lugar: só para desenhos pequenos. */
  refresh() { this.buffer.needsUpdate = true; this.flat.array.set(this.buffer.array.subarray(0, this.flat.array.length)); this.flat.needsUpdate = true }
}

/** Pares de pontos [x, y, z, x, y, z, ...] viram arestas de mesma força. */
export function wire(points, u, { power = 0.7, ...look } = {}) {
  const n = points.length / 6, ends = new Float32Array(n * 8)
  for (let i = 0; i < n; i++) { ends.set([points[i * 6], points[i * 6 + 1], points[i * 6 + 2], power, points[i * 6 + 3], points[i * 6 + 4], points[i * 6 + 5], power], i * 8) }
  return new Wire(ends, u, look)
}
const flatten = (g) => { const p = g.attributes.position.array; return Array.from(p) }
/** Uma forma simples já com corpo e arestas. */
export function shape(geometry, u, { tint = BLUE, fill = 0.03, rim = 0.4, power = 0.7, angle = 20, body = true, ...look } = {}) {
  const g = new THREE.Group()
  if (body) g.add(glass(geometry, u, { tint, fill, rim }))
  g.add(wire(flatten(new THREE.EdgesGeometry(geometry, angle)), u, { tint, power, ...look }))
  return g
}
export const circle = (r, y = 0, n = 96, from = 0, to = TAU) => { const p = []; for (let i = 0; i < n; i++) for (const j of [i, i + 1]) { const a = from + ((to - from) * j) / n; p.push(r * Math.cos(a), y, r * Math.sin(a)) } return p }
export const path = (list) => { const p = []; for (let i = 1; i < list.length; i++) p.push(...list[i - 1], ...list[i]); return p }
export const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z)
export const rod = (r, h, n = 24, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(r, r, h, n).translate(x, y, z)

/** Pontos de luz. Cada um tem cor própria e pode ter tamanho próprio. */
export function dots(points, u, { tint = PALE, size = 5, sizes, tints, gain = 1 } = {}) {
  const n = points.length / 3, g = new THREE.BufferGeometry(), c = new THREE.Color(tint)
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  g.setAttribute('s', new THREE.Float32BufferAttribute(sizes ?? new Array(n).fill(1), 1))
  g.setAttribute('c', new THREE.Float32BufferAttribute(tints ? tints.flatMap((t) => new THREE.Color(t).toArray()) : new Array(n).fill(0).flatMap(() => c.toArray()), 3))
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    ...light, uniforms: own(u, { tint: { value: c }, size: { value: size }, gain: { value: gain } }),
    // O tamanho acompanha o do objeto: de longe os pontos não viram borrão.
    vertexShader: `${COMMON} uniform float size; attribute float s; attribute vec3 c; varying vec3 k; void main() { vec4 w = modelMatrix * vec4(position, 1.0), m = viewMatrix * w; k = mix(c, vec3(1.0, 0.5, 0.16), hot) * near(m) * (1.0 + pass(w.xyz) * 2.0); gl_Position = projectionMatrix * m; gl_PointSize = max(1.5, size * s * screen.y / 900.0 * span * 3.1 / -m.z); }`,
    fragmentShader: `uniform float alpha, gain; varying vec3 k; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; float f = exp(-r * r * 5.0) * 0.7 + 1.0 - smoothstep(0.2, 0.42, r); gl_FragColor = vec4(k * f, alpha * gain); }`,
  }))
  m.frustumCulled = false
  return m
}

/** Pinta de laranja um grupo de peças: 0 é a cor normal. */
export const heat = (o, v) => o.traverse((q) => { const h = q.material?.uniforms?.hot; if (h) h.value = v })

/** Lê uma malha preparada por scripts/objetos/preparar.py. */
const files = new Map()
export function load(name) {
  if (!files.has(name)) files.set(name, fetch(`objetos/${name}.bin`, { priority: 'low' }).then((r) => { if (!r.ok) throw new Error(name); return r.arrayBuffer() }).then((raw) => {
    const n = new DataView(raw).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n)))
    let at = 4 + n
    const take = (T, length) => { const a = new T(raw, at, length); at += a.byteLength; at += -at & 3; return a }
    for (const p of head.parts) { p.points = take(Int16Array, p.v * 4); p.faces = take(p.big ? Uint32Array : Uint16Array, p.f * 3); p.ends = take(Int16Array, p.e * 8) }
    return head
  }))
  return files.get(name)
}
const GRID = 32767 / 32000
/** Uma parte da malha, com o maior lado do objeto valendo `size`. */
export function mesh(part, u, { size = 1, tint = BLUE, fill, rim, width, halo, gain, every = 3 } = {}) {
  const g = new THREE.Group()
  if (part.f) {
    const q = new THREE.BufferGeometry()
    q.setAttribute('position', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(part.points, 4), 3, 0, true))
    q.setIndex(new THREE.BufferAttribute(part.faces, 1)); q.computeBoundingBox()
    part.box = q.boundingBox.clone(); part.box.min.multiplyScalar(size * GRID); part.box.max.multiplyScalar(size * GRID)
    // A normal é calculada à parte: a de 16 bits perderia precisão.
    const f = new THREE.BufferGeometry(), a = new Float32Array(part.v * 3)
    for (let i = 0; i < part.v; i++) for (let k = 0; k < 3; k++) a[i * 3 + k] = part.points[i * 4 + k]
    f.setAttribute('position', new THREE.BufferAttribute(a, 3)); f.setIndex(q.index); f.computeVertexNormals()
    q.setAttribute('normal', f.attributes.normal)
    g.add(glass(q, u, { tint, fill, rim }))
  }
  if (part.e) g.add(new Wire(part.ends, u, { tint, width, halo, gain, every }))
  g.children.forEach((c) => c.scale.setScalar(size * GRID))
  return g
}

const FONT = "'SF Mono','Menlo','DejaVu Sans Mono',monospace"
/** Nome em maiúsculas, com letra de máquina. O tamanho é a altura da letra. */
export function label(text, { color = PALE, height = 0.03, side = 0 } = {}) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), font = `500 40px ${FONT}`
  const draw = () => {
    const words = tr(text).toLocaleUpperCase()
    g.font = font; if ('letterSpacing' in g) g.letterSpacing = '3px'
    c.width = Math.ceil(g.measureText(words).width) + 16; c.height = 56
    g.font = font; if ('letterSpacing' in g) g.letterSpacing = '3px'
    g.textBaseline = 'middle'; g.shadowColor = '#01040c'; g.shadowBlur = 8; g.fillStyle = '#ffffff'
    for (let i = 0; i < 2; i++) g.fillText(words, 8, 29)
  }
  draw()
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthTest: false, depthWrite: false, opacity: 0 }))
  const fit = () => s.scale.set((height * c.width) / c.height * 1.5, height * 1.5, 1)
  fit(); s.center.set(side, 0.5); s.userData.over = 0.4
  return Object.assign(s, { relabel: () => { draw(); map.dispose(); map.needsUpdate = true; fit() }, get width() { return s.scale.x } })
}

/** O chão: grade que some ao longe e anéis, um deles laranja. */
export function floor(u, r = 0.5) {
  const g = new THREE.Group()
  const grid = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    ...light, uniforms: own(u, { tint: { value: new THREE.Color('#2d4fd8') }, show: { value: 0 } }),
    vertexShader: 'varying vec2 p; void main() { p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float alpha, show; uniform vec3 tint; varying vec2 p; void main() { vec2 q = p * 14.0, w = fwidth(q), l = 1.0 - smoothstep(vec2(0.0), w * 1.4, abs(fract(q - 0.5) - 0.5)); float r = length(p); gl_FragColor = vec4(tint, max(l.x, l.y) * 0.3 * (1.0 - smoothstep(0.4, 2.1, r)) * alpha * show); }',
  }))
  const band = new THREE.Mesh(new THREE.RingGeometry(r - 0.0055, r + 0.0055, 160).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...light, uniforms: own(u, {}), vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform float alpha; void main() { gl_FragColor = vec4(1.0, 0.55, 0.22, 0.9 * alpha); }' }))
  const ticks = []
  for (let i = 0; i < 72; i++) { const a = (i / 72) * TAU, b = i % 6 ? 1.25 : 1.28; ticks.push(Math.cos(a) * r * 1.22, 0, Math.sin(a) * r * 1.22, Math.cos(a) * r * b, 0, Math.sin(a) * r * b) }
  g.add(grid, band, wire([...circle(r * 0.86), ...circle(r * 1.06), ...circle(r * 1.22, 0, 128)], u, { power: 0.55 }), wire(circle(r * 1.38, 0, 120, 0.4, 5.2), u, { power: 0.3 }), wire(ticks, u, { power: 0.35 }))
  return Object.assign(g, { show: (v) => (grid.material.uniforms.show.value = v) })
}

/** Nomes à esquerda, cada um ligado por uma linha à sua parte. Um por vez fica laranja, e a parte dele acende. */
export class Callouts extends THREE.Group {
  constructor(list, u) {
    super()
    this.list = list
    this.on = -1
    const n = list.length, gap = Math.min(0.125, 0.8 / n)
    this.tags = list.map((c, i) => {
      const s = label(c.name, { height: 0.0215 })
      s.position.set(-1.1, ((n - 1) / 2 - i) * gap + 0.05, 0.02)
      this.add(s)
      return s
    })
    this.own = { ...u, alpha: { value: 0 }, wave: { value: new THREE.Vector4(0, 1, 0, 99) } }
    this.lines = list.map(() => { const w = wire(new Array(12).fill(0), this.own, { tint: ICE, power: 0.5, width: 0.9, halo: 0.06 }); this.add(w); return w })
    this.pins = dots(new Array(n * 3).fill(0), this.own, { size: 9, sizes: new Array(n).fill(1) })
    this.add(this.pins)
  }
  /** @param show quanto aparecem; @param hot qual está em destaque */
  step(show, hot, flip) {
    this.visible = show > 0.01
    if (!this.visible) return
    this.own.alpha.value = show
    const v = V(), pin = this.pins.geometry.attributes, w = V()
    this.list.forEach((c, i) => {
      const s = this.tags[i], a = this.lines[i].buffer.array, on = i === hot
      s.material.color.set(on ? ORANGE : PALE); s.material.opacity = show * (on ? 1 : 0.8)
      c.to.getWorldPosition(w); if (c.at) c.to.localToWorld(w.copy(c.at))
      this.worldToLocal(v.copy(w))
      const x = s.position.x + s.width + 0.015, y = s.position.y, elbow = Math.max(x + 0.02, Math.min(-0.62, v.x - 0.05))
      const k = on ? 0.95 : 0.42
      a.set([x, y, 0, k, elbow, y, 0, k, elbow, y, 0, k, v.x, v.y, v.z, k])
      this.lines[i].refresh(); this.lines[i].uniforms.hot.value = on ? 1 : 0
      pin.position.setXYZ(i, v.x, v.y, v.z); pin.s.setX(i, on ? 2 : 0.9); pin.c.setXYZ(i, 1, on ? 0.6 : 0.95, on ? 0.25 : 1)
    })
    pin.position.needsUpdate = pin.s.needsUpdate = pin.c.needsUpdate = true
  }
}
