// O campus de Stanford em três dimensões, com o caminho do Oval ao Gates, ao SRC e à loja.
// Prédios, alturas e caminhos vêm do OpenStreetMap, pelo Overture Maps; veja NOTICE.md.
import * as THREE from 'three'
import data from './campus.json'
import { tr } from './i18n.js'

const K = 0.5 / (data.r * 10) // do mapa, em decímetros, para o objeto, com raio 0,5
const TALL = 1.8 // as alturas ficam exageradas: em escala real, quase não se notam
const FLOOR = -0.06
const PACE = 80 // metros por minuto, andando
const REST = 3 // segundos de pausa em cada parada

export const STOPS = ['Oval', 'Gates Building', 'SRC', 'Loja de Stanford']
// Cada passo começa a tantos metros do início do trecho.
export const LEGS = [
  { to: 'Gates Building', steps: [[0, 'Desça pela borda do Oval, na direção do Main Quad'], [80, 'Vire à direita e siga pela calçada da Jane Stanford Way'], [391, 'O Gates está à sua direita']] },
  { to: 'SRC', steps: [[0, 'Volte para a calçada da Jane Stanford Way'], [42, 'Siga à direita e atravesse para o Packard'], [66, 'O SRC fica no subsolo do Packard']] },
  { to: 'Loja de Stanford', steps: [[0, 'Saia do Packard e entre à direita na Via Crespi'], [174, 'Vire à esquerda no caminho entre os prédios de ciências'], [291, 'Vire à direita na Lomita Mall'], [394, 'Vire à esquerda na Escondido Mall, por trás do Main Quad'], [673, 'Siga em frente até a Lasuen Mall'], [732, 'Vire à direita na Lasuen Mall'], [787, 'A loja está à sua esquerda, no White Plaza']] },
].map((leg, i) => ({ ...leg, meters: data.legs[i].m, minutes: Math.max(1, Math.round(data.legs[i].m / PACE)) }))

// Linha do tempo: anda um trecho, para, anda o próximo. Trechos curtos passam mais devagar.
let clock = 1.5
const TIMES = LEGS.map((leg) => { const from = clock, to = from + 5 + leg.meters / 55; clock = to + REST; return { from, to } })
export const DURATION = clock

/** Onde se está no caminho em um instante: trecho, metros andados nele e o passo da vez. */
export function whereAt(s) {
  let leg = TIMES.findIndex((q) => s < q.to + REST)
  if (leg < 0) leg = LEGS.length - 1
  const { from, to } = TIMES[leg]
  const k = Math.min(1, Math.max(0, (s - from) / (to - from)))
  const meters = k * LEGS[leg].meters
  return { leg, k, meters, arrived: k >= 1, step: LEGS[leg].steps.findLastIndex(([m]) => m <= meters + 0.01) }
}

/** Instante em que começa cada passo do caminho. */
export const STEPS_AT = (() => {
  const out = []
  let last = ''
  for (let s = 0; s < DURATION; s += 0.05) { const w = whereAt(s), key = `${w.leg}.${w.step}`; if (key !== last) { last = key; out.push(s) } }
  return out
})()

const glow = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }
const at = ([e, n], y = 0) => [e * K, y, -n * K]
const geometry = (p) => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
const lines = (p, color, base) => Object.assign(new THREE.LineSegments(geometry(p), new THREE.LineBasicMaterial({ color, ...glow })), { base })
const ring = (r) => Array.from({ length: 192 }, (_, i) => { const a = (Math.ceil(i / 2) / 96) * 6.2832; return [r * Math.cos(a), 0, r * Math.sin(a)] }).flat()

function label(text, color, height, side = 0.5) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), font = "500 44px 'Avenir Next Condensed','Avenir Next','Helvetica Neue',system-ui,sans-serif"
  const draw = () => {
    const words = tr(text)
    g.font = font
    c.width = Math.ceil(g.measureText(words).width) + 40; c.height = 72
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'
    g.shadowColor = '#02090d'; g.shadowBlur = 12; g.fillStyle = color
    for (let i = 0; i < 2; i++) g.fillText(words, c.width / 2, 37)
  }
  draw()
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false }))
  s.scale.set((height * c.width) / c.height, height, 1)
  s.center.set(side, 0)
  s.userData.over = 0.4 // os nomes ficam por cima dos prédios
  // O nome muda de largura com o idioma: a textura antiga não serve.
  const relabel = () => { draw(); map.dispose(); map.needsUpdate = true; s.scale.set((height * c.width) / c.height, height, 1) }
  return Object.assign(s, { base: 1, relabel })
}

/** Faixa no chão ao longo do caminho. Devolve a malha e o comprimento acumulado em cada ponto. */
function ribbon(points, width, y, color, base) {
  const p = [], sum = [0]
  for (let i = 1; i < points.length; i++) {
    const [ax, , az] = at(points[i - 1]), [bx, , bz] = at(points[i]), l = Math.hypot(bx - ax, bz - az) || 1e-6
    const nx = ((bz - az) / l) * width, nz = (-(bx - ax) / l) * width, ex = ((bx - ax) / l) * width * 0.7, ez = ((bz - az) / l) * width * 0.7
    const a = [ax - ex, az - ez], b = [bx + ex, bz + ez]
    p.push(a[0] + nx, y, a[1] + nz, a[0] - nx, y, a[1] - nz, b[0] + nx, y, b[1] + nz, b[0] + nx, y, b[1] + nz, a[0] - nx, y, a[1] - nz, b[0] - nx, y, b[1] - nz)
    sum.push(sum[i - 1] + l)
  }
  return { mesh: Object.assign(new THREE.Mesh(geometry(p), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, depthWrite: false, depthTest: false })), { base }), sum }
}

export function buildCampus(g) {
  const all = new THREE.Group()
  all.position.y = FLOOR
  g.add(all)
  const wire = [], stops = [[], [], [], []], faces = [[], [], [], []]
  for (const [height, stop, outer, holes] of data.b) {
    const h = height * 10 * K * TALL, out = stop ? stops[stop] : wire
    for (const path of [outer, ...holes]) path.forEach((a, i) => {
      const b = path[(i + 1) % path.length], [ax, , az] = at(a), [bx, , bz] = at(b)
      out.push(ax, h, az, bx, h, bz, ax, 0, az, bx, 0, bz, ax, 0, az, ax, h, az)
      faces[stop].push(ax, 0, az, bx, 0, bz, bx, h, bz, ax, 0, az, bx, h, bz, ax, h, az)
    })
    const flat = (q) => q.map(([e, n]) => new THREE.Vector2(e, n))
    const shape = [outer, ...holes], every = shape.flat()
    for (const tri of THREE.ShapeUtils.triangulateShape(flat(outer), holes.map(flat))) for (const i of tri) faces[stop].push(...at(every[i], h))
  }
  const fill = (p, color, base) => Object.assign(new THREE.Mesh(geometry(p), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, ...glow })), { base })
  const walks = []
  for (const w of data.w) for (let i = 1; i < w.length; i++) walks.push(...at(w[i - 1]), ...at(w[i]))
  const oval = data.oval.flatMap((p, i, q) => (i ? [...at(q[i - 1]), ...at(p)] : []))
  all.add(lines(walks, '#4aa6cc', 0.2), fill(faces[0], '#2f86a8', 0.09), lines(wire, '#9fe6ff', 0.3), lines(oval, '#a5f0c0', 0.8), lines([...ring(0.5), ...ring(0.515)], '#d8f6ff', 0.6))
  const goal = [1, 2, 3].map((i) => { const m = [fill(faces[i], '#ffb45c', 0.2), lines(stops[i], '#ffd9a0', 0.9)]; all.add(...m); return m })

  const legs = data.legs.map(({ p }) => ({ p, ahead: ribbon(p, 0.0028, 0.002, '#c98a3c', 0.75), done: ribbon(p, 0.0046, 0.004, '#ffe3b0', 1) }))
  for (const l of legs) all.add(l.ahead.mesh, l.done.mesh)
  for (const [name, e, n, h] of data.marks) { const s = label(name, '#bfe6f5', 0.03); s.position.set(...at([e, n], h * 10 * K * TALL + 0.012)); s.base = 0.75; all.add(s) }
  const pins = data.stops.map((p, i) => {
    // Gates e SRC são vizinhos: hastes de alturas diferentes separam os nomes.
    const h = [0.1, 0.17, 0.06, 0.1][i], [x, , z] = at(p), s = label(`${i + 1}  ${STOPS[i]}`, '#ffe3b8', 0.04, [0.5, 0.5, 1, -0.03][i])
    s.position.set(x, h, z)
    all.add(lines([x, 0, z, x, h, z], '#ffc47a', 0.9), s)
    return s
  })
  const you = new THREE.Group()
  const disk = Object.assign(new THREE.Mesh(new THREE.SphereGeometry(0.0095, 16, 12), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthTest: false, depthWrite: false })), { base: 1 })
  const halo = Object.assign(new THREE.Mesh(new THREE.RingGeometry(0.014, 0.017, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd9a0', side: THREE.DoubleSide, ...glow })), { base: 1 })
  disk.position.y = 0.01
  you.add(halo, disk)
  all.add(you)

  return (t, { leg, k, arrived }) => {
    legs.forEach((l, i) => {
      const { sum, mesh } = l.done, total = sum.at(-1), far = i < leg ? total : i > leg ? 0 : k * total
      const n = sum.findLastIndex((s) => s <= far)
      mesh.geometry.setDrawRange(0, n * 6)
      if (i !== leg) return
      const a = at(l.p[n]), b = at(l.p[Math.min(n + 1, l.p.length - 1)]), u = n + 1 < sum.length ? (far - sum[n]) / (sum[n + 1] - sum[n] || 1) : 0
      you.position.set(a[0] + (b[0] - a[0]) * u, 0.004, a[2] + (b[2] - a[2]) * u)
    })
    const beat = (t / 1200) % 1
    halo.scale.setScalar(0.8 + beat * 1.4)
    halo.material.opacity *= 1 - beat
    pins.forEach((s, i) => (s.material.opacity *= i === leg + 1 || (i === leg && k < 0.12) ? 1 : 0.8))
    goal.forEach(([face, edge], i) => { const on = i === leg ? (arrived ? 1.7 : 1) : 0.45; face.material.opacity *= on; edge.material.opacity = Math.min(1, edge.material.opacity * on) })
  }
}
