// Painéis holográficos: camadas de luz em profundidades diferentes, com dados reais desta máquina e desta sessão.
import * as THREE from 'three'
import { locale, tr } from './i18n.js'

const ICE = '#8fe3ff', PALE = '#e4f8ff', AMBER = '#ffbf6b'
const S = 512, C = S / 2, TAU = Math.PI * 2
const plane = new THREE.PlaneGeometry(1, 1)
const FONT = "'Avenir Next Condensed','Avenir Next','Helvetica Neue',system-ui,sans-serif"

function sheet(size = S) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')
  g.scale(size / S, size / S)
  return { c, g }
}
const arc = (g, r, a, b, w, color, alpha = 1) => {
  g.globalAlpha = alpha; g.strokeStyle = color; g.lineWidth = w
  g.beginPath(); g.arc(C, C, r, a - Math.PI / 2, b - Math.PI / 2); g.stroke(); g.globalAlpha = 1
}
const text = (g, s, x, y, size, color = PALE, align = 'center', weight = 300) => {
  g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(tr(s), x, y)
}
const ticks = (g, r0, r1, n, w, color, alpha, every = 0) => {
  g.strokeStyle = color
  for (let i = 0; i < n; i++) {
    const big = every && i % every === 0, a = (i / n) * TAU
    g.globalAlpha = big ? 1 : alpha; g.lineWidth = big ? w * 2 : w
    g.beginPath(); g.moveTo(C + Math.sin(a) * (big ? r0 - 8 : r0), C - Math.cos(a) * (big ? r0 - 8 : r0)); g.lineTo(C + Math.sin(a) * r1, C - Math.cos(a) * r1); g.stroke()
  }
  g.globalAlpha = 1
}
// Anéis fixos no desenho; quem gira é a camada.
const RINGS = {
  frame: (g) => { arc(g, 246, 0, TAU, 1, ICE, 0.5); arc(g, 238, 0.3, 1.5, 5, ICE, 0.9); arc(g, 238, 3.4, 4.1, 5, ICE, 0.7); arc(g, 238, 4.8, 4.9, 5, AMBER); ticks(g, 222, 230, 120, 1.2, ICE, 0.5, 10) },
  gear: (g) => { for (let i = 0; i < 24; i++) arc(g, 208, (i / 24) * TAU, ((i + 0.62) / 24) * TAU, 11, ICE, i % 6 === 0 ? 0.85 : 0.28); arc(g, 196, 0, TAU, 1, ICE, 0.7) },
  sweep: (g) => { for (let i = 0; i < 40; i++) arc(g, 180, (i / 40) * 2.4, ((i + 1.1) / 40) * 2.4, 14, ICE, (i / 40) * 0.6); arc(g, 180, 3.3, 5.6, 1.5, PALE, 0.8) },
  dots: (g) => { g.fillStyle = PALE; for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU; g.globalAlpha = i % 5 ? 0.35 : 1; g.beginPath(); g.arc(C + Math.sin(a) * 165, C - Math.cos(a) * 165, i % 5 ? 1.4 : 3, 0, 7); g.fill() } g.globalAlpha = 1 },
}
const [ALPHA, clamp] = [0.9, (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))]
const gauge = (g, r, v, w, color = ICE) => { arc(g, r, -2.3, 2.3, w, ICE, 0.16); if (v > 0.005) arc(g, r, -2.3, -2.3 + 4.6 * clamp(v), w, color) }
const HAND = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]]
const NAMES = { tap: 'Tocar', grabstart: 'Agarrar', zoomstart: 'Zoom', sweep: 'Varrer', flip: 'Virar', open: 'Abrir', close: 'Fechar', scrubstart: 'Tempo', freeze: 'Congelar', back: 'Voltar' }

const DRAW = {
  relogio(g) {
    const d = new Date(), s = d.getSeconds() + d.getMilliseconds() / 1000
    arc(g, 150, 0, (s / 60) * TAU, 6, PALE)
    arc(g, 136, 0, ((d.getMinutes() + s / 60) / 60) * TAU, 4, ICE, 0.9)
    arc(g, 124, 0, (((d.getHours() % 12) + d.getMinutes() / 60) / 12) * TAU, 8, AMBER, 0.9)
    text(g, d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }), C, C - 8, 76)
    text(g, d.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' }).replace('-feira', ''), C, C + 46, 21, ICE)
  },
  leitura(g, { fps, ms, history }) {
    gauge(g, 150, fps / 60, 12); gauge(g, 132, ms / 60, 5, AMBER)
    text(g, fps ? String(fps) : 'sem leitura', C, C - 34, fps ? 84 : 30); if (fps) text(g, 'leituras por segundo', C, C + 20, 21, ICE)
    text(g, `${ms} ms por leitura`, C, C + 118, 20, AMBER)
    g.strokeStyle = PALE; g.lineWidth = 2; g.beginPath()
    history.forEach((v, i) => g.lineTo(C - 88 + (i / 59) * 176, C + 88 - clamp(v / 60) * 42)); g.stroke()
  },
  maos(g, { hands }) {
    arc(g, 160, 0, TAU, 1, ICE, 0.3)
    if (!hands.length) return text(g, 'Mostre as mãos', C, C, 30, ICE)
    hands.forEach((h, n) => {
      const p = h.landmarks, k = (hands.length > 1 ? 66 : 92) / h.size, cx = C + (hands.length > 1 ? (h.cx < hands[1 - n].cx ? -72 : 72) : 0)
      const at = (i) => [cx + ((1 - p[i].x) * h.aspect - h.cx) * k, C + 6 + (p[i].y - h.cy) * k]
      g.strokeStyle = ICE; g.lineWidth = 2; g.globalAlpha = 0.75
      for (const chain of HAND) { g.beginPath(); for (const i of chain) g.lineTo(...at(i)); g.stroke() }
      g.globalAlpha = 1; g.fillStyle = PALE
      for (let i = 0; i < 21; i++) { g.beginPath(); g.arc(...at(i), i % 4 || !i ? 2.5 : 6, 0, 7); g.fill() }
      const side = cx < C || (hands.length === 1) ? -1 : 1
      h.flex.forEach((f, i) => { const v = 1 - clamp((f - 30) / 200); const a = side * (1 + i * 0.32); arc(g, 184, a - 0.13, a + 0.13, 10, ICE, 0.18); arc(g, 184, a - 0.13, a - 0.13 + 0.26 * v, 10, PALE) })
    })
  },
  sistema(g, { battery, frames, memory }) {
    gauge(g, 150, battery ? battery.level : 0, 14, battery?.level < 0.2 ? AMBER : ICE); gauge(g, 126, frames / 60, 5)
    text(g, battery ? `${Math.round(battery.level * 100)}%` : 'na tomada', C, C - 22, battery ? 78 : 38)
    text(g, battery ? (battery.charging ? 'bateria, carregando' : 'bateria') : 'sem bateria', C, C + 30, 23, ICE)
    text(g, `${frames} quadros/s`, C, C + 82, 23, PALE); if (memory) text(g, `${memory} MB em uso`, C, C + 114, 21, ICE)
  },
  gestos(g, { counts }) {
    const keys = Object.keys(NAMES), top = Math.max(4, ...keys.map((k) => counts[k] ?? 0))
    keys.forEach((k, i) => {
      const a = (i / keys.length) * TAU, v = (counts[k] ?? 0) / top, n = 14
      for (let j = 0; j < n; j++) arc(g, 62 + j * 6, a + 0.05, a + TAU / keys.length - 0.05, 4, j < v * n ? (v === 1 ? AMBER : PALE) : ICE, j < v * n ? 0.95 : 0.1)
      const m = a + TAU / keys.length / 2
      text(g, NAMES[k], C + Math.sin(m) * 176, C - Math.cos(m) * 176, 20, ICE, 'center', 400)
    })
    text(g, String(keys.reduce((s, k) => s + (counts[k] ?? 0), 0)), C, C, 58)
  },
}
// [anel, giro por segundo, profundidade, escala]
const LAYERS = {
  relogio: [['frame', 0.05, -0.3, 1.06], ['dots', -0.03, -0.1, 1.12], ['gear', 0.12, 0.1, 0.98]],
  leitura: [['frame', -0.06, -0.3, 1.06], ['sweep', 0.9, -0.1, 1.12], ['gear', -0.1, 0.12, 1]],
  maos: [['frame', 0.04, -0.35, 1.08], ['sweep', -0.5, 0.15, 1.2]],
  sistema: [['frame', -0.05, -0.3, 1.06], ['gear', 0.2, -0.05, 1]],
  gestos: [['frame', 0.04, -0.3, 1.1], ['dots', 0.1, 0.15, 1.32]],
}
const cache = {}
const ring = (name) => (cache[name] ??= (() => { const { c, g } = sheet(1024); RINGS[name](g); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace; return t })())
const light = (map) => new THREE.MeshBasicMaterial({ map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false })

export class Holo {
  constructor(id) {
    this.id = id
    this.group = new THREE.Group()
    this.layers = LAYERS[id].map(([name, spin, z, k]) => {
      const mesh = new THREE.Mesh(plane, light(ring(name)))
      mesh.scale.setScalar(k)
      this.group.add(mesh)
      return { mesh, spin, z }
    })
    this.page = sheet(768)
    this.tex = new THREE.CanvasTexture(this.page.c)
    this.tex.colorSpace = THREE.SRGBColorSpace
    this.tex.anisotropy = 4
    const face = new THREE.Mesh(plane, light(this.tex))
    this.group.add(face)
    this.layers.push({ mesh: face, spin: 0, z: 0 })
    this.time = 0
    this.next = Math.random() * 200
  }
  /** explode: 0 fechado, 1 com as camadas separadas no espaço. */
  step(t, dt, data, alpha, explode, speed = 1) {
    this.time += dt * speed
    for (const { mesh, spin, z } of this.layers) {
      mesh.rotation.z = -spin * this.time
      mesh.position.z = z * (0.35 + 1.5 * explode)
      mesh.material.opacity = alpha * ALPHA
    }
    if (t < this.next) return
    this.next = t + (this.id === 'maos' ? 45 : 110)
    this.page.g.clearRect(0, 0, S, S)
    this.page.g.shadowColor = 'rgba(90,200,255,.7)'; this.page.g.shadowBlur = 10
    DRAW[this.id](this.page.g, data)
    this.tex.needsUpdate = true
  }
}
