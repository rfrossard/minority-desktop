// Demonstração sem câmera (?demo): mãos simuladas passam pelo mesmo motor de gestos.
import { DEFAULTS } from './engine.js'
import { unedge } from './lens.js'
import { synthHand } from './synth.js'
const ease = (k) => k * k * (3 - 2 * k)
const lerp = (a, b, k) => a + (b - a) * ease(k)
const one = (x, y, o) => [{ x, y, ...o }]

const pair = (gap, y = 0.5, o = {}, mid = 0.5) => [{ x: mid - gap / 2, y, ...o }, { x: mid + gap / 2, y, ...o }]
const side = { yaw: 1.4 }

// [duração em ms, k => mãos]. x e y são a posição do cursor na tela.
const RITUAL = [
  [900, () => []],
  [2000, () => pair(0.46)],
  [900, (k) => pair(0.46, 0.5, { pinch: Math.min(1, k * 4) })],
  [500, () => pair(0.46)],
  [1000, (k) => pair(lerp(0.46, 0.22, k))],
  [400, () => pair(0.22)],
  [1300, (k) => pair(lerp(0.22, 0.8, k))],
  [900, () => pair(0.8)],
  [900, () => []],
]
const window2 = (k) => [{ x: 0.38 - 0.16 * k, y: 0.66 + 0.1 * k, ell: 1 }, { x: 0.64 + 0.16 * k, y: 0.6 - 0.24 * k, roll: Math.PI, ell: 1 }]
const move = (ms, from, to, o = {}) => [ms, (k) => one(lerp(from[0], to[0], k), lerp(from[1], to[1], k), o)]
// A segunda mão sobe e desce fora do caminho: não vira gesto.
const join = (ms, a, b) => [ms, (k) => [a, { ...b, y: lerp(1.25, b.y, k) }]]
const leave = (ms, a, b) => [ms, (k) => [a, { ...b, y: lerp(b.y, 1.3, k) }]]
// Fecha o punho, gira como uma chave e solta.
const twist = (x, y) => [[500, (k) => one(x, y, { curl: Math.min(1, k * 3) })], [350, (k) => one(x, y, { curl: 1, roll: 1.1 * ease(k) })], [250, () => one(x, y, { curl: 1, roll: 1.1 })], [500, (k) => one(x, y, { curl: 1 - k, roll: 1.1 * (1 - ease(k)) })], [900, () => one(x, y)]]
const STEPS = [
  [1100, () => one(0.5, 0.5)],
  // Agarra a cena da direita, traz para perto e gira.
  move(1000, [0.5, 0.5], [0.84, 0.3]),
  [200, () => one(0.84, 0.3, { pinch: 1 })],
  [1500, (k) => one(lerp(0.84, 0.66, k), lerp(0.3, 0.42, k), { pinch: 1, scale: lerp(2.2, 1.75, k), roll: 0.4 * Math.sin(k * 3.14) })],
  [300, () => one(0.66, 0.42, { scale: 1.75 })],
  move(700, [0.66, 0.42], [0.4, 0.68]),
  // Duas mãos abrem a cena do meio.
  join(700, { x: 0.4, y: 0.68 }, { x: 0.6, y: 0.68 }),
  [600, () => pair(0.2, 0.68)],
  [700, (k) => pair(lerp(0.2, 0.74, k), 0.68)],
  [900, () => pair(0.74, 0.68)],
  // Uma mão só: pinça e um movimento curto avança; para o outro lado, volta.
  move(900, [0.13, 0.68], [0.5, 0.45]),
  [350, () => one(0.5, 0.45, { pinch: 1 })],
  move(400, [0.5, 0.45], [0.58, 0.45], { pinch: 1 }),
  [1300, () => one(0.58, 0.45, { pinch: 1 })],
  move(700, [0.58, 0.45], [0.43, 0.45], { pinch: 1 }),
  [900, () => one(0.43, 0.45, { pinch: 1 })],
  move(300, [0.43, 0.45], [0.5, 0.45], { pinch: 1 }),
  [500, () => one(0.5, 0.45)],
  move(900, [0.5, 0.45], [0.14, 0.68]),
  // Punho girado: fecha a cena. De novo: organiza em fileiras.
  ...twist(0.14, 0.68),
  move(700, [0.14, 0.68], [0.4, 0.68]),
  move(900, [0.4, 0.68], [0.14, 0.68]),
  ...twist(0.14, 0.68),
  move(700, [0.14, 0.68], [0.4, 0.68]),
  // Percorre a fileira e entra nas de trás.
  [200, () => one(0.4, 0.68, { pinch: 1 })],
  move(1300, [0.4, 0.68], [0.75, 0.62], { pinch: 1 }),
  [1700, (k) => one(0.75, 0.62, { pinch: 1, scale: lerp(2.2, 3.4, k) })],
  [900, (k) => one(0.75, 0.62, { scale: lerp(3.4, 2.2, k) })],
  move(900, [0.75, 0.62], [0.5, 0.5]),
  [700, () => one(0.5, 0.5, side)],
  [260, (k) => one(0.5, 0.5, { ...side, roll: 1.35 * ease(k) })],
  [400, () => one(0.5, 0.5, { ...side, roll: 1.35 })],
  [500, (k) => one(0.5, 0.5, { ...side, roll: 1.35 * (1 - k) })],
  // Abre o núcleo e gira com as duas mãos.
  [900, () => one(0.5, 0.5)],
  [180, () => one(0.5, 0.5, { pinch: 1 })],
  move(900, [0.5, 0.5], [0.3, 0.5]),
  join(700, { x: 0.3, y: 0.5 }, { x: 0.7, y: 0.5 }),
  [2200, (k) => { const a = 0.7 * Math.sin(k * 3.14); return [-1, 1].map((s) => ({ x: 0.5 + s * lerp(0.2, 0.28, k) * Math.cos(a), y: 0.5 + s * 0.3 * Math.sin(a), pinch: 1 })) }],
  leave(900, { x: 0.22, y: 0.5 }, { x: 0.78, y: 0.5 }),
  // Moldura com polegares e indicadores: amplia e reduz.
  [600, () => one(0.22, 0.5)],
  [700, (k) => [{ x: lerp(0.22, 0.38, k), y: lerp(0.5, 0.66, k), ell: Math.min(1, k * 2) }, { x: 0.64, y: lerp(1.25, 0.6, k), roll: Math.PI, ell: 1 }]],
  [500, () => window2(0)],
  [1500, (k) => window2(ease(k))],
  [500, () => window2(1)],
  [1500, (k) => window2(1 - 0.7 * ease(k))],
  [900, (k) => [{ x: lerp(0.35, 0.22, k), y: lerp(0.71, 0.5, k) }, { x: 0.67, y: lerp(0.55, 1.4, k), roll: Math.PI, ell: 1 - k }]],
  // Punho parado congela; puxado para o lado, volta à tela anterior.
  [1500, (k) => one(0.22, 0.5, { curl: Math.min(1, k * 5) })],
  [1200, () => one(0.22, 0.5)],
  [400, (k) => one(0.22, 0.5, { curl: Math.min(1, k * 3) })],
  [450, (k) => one(lerp(0.22, 0.5, k), 0.5, { curl: 1 })],
  [700, (k) => one(lerp(0.5, 0.22, k), 0.5)],
  move(900, [0.22, 0.5], [0.14, 0.68]),
  ...twist(0.14, 0.68),
  move(700, [0.14, 0.68], [0.4, 0.68]),
  // Varre para os painéis.
  move(900, [0.4, 0.68], [0.75, 0.5]),
  [260, (k) => one(lerp(0.75, 0.3, k), 0.5)],
  [2500, () => one(0.3, 0.5)],
  [900, () => []],
]
const total = (list) => list.reduce((s, [ms]) => s + ms, 0)
const play = (list, r, zone) => {
  for (const [ms, f] of list) {
    if (r < ms) return f(r / ms).map((p) => screenHand(p, zone))
    r -= ms
  }
  return []
}

/** Mão simulada cujo seletor, com os dedos abertos, cai em (x, y) da tela. */
export function screenHand({ x, y, ...pose }, z) {
  // Onde ficam as pontas da mão simulada em relação à palma, em parte da imagem.
  const { image } = synthHand({ cx: 0, cy: 0, scale: pose.scale, yaw: pose.yaw })
  const ox = (image[4].x + image[8].x) / 2, c = (image[4].y + image[8].y) / 2 / (z.y1 - z.y0), f = DEFAULTS.tipFade
  const v = y < 1 ? unedge(y) : y
  const p = y >= 1 ? y : v - c <= 1 - f ? v - c : (v - c / f) / (1 - c / f)
  return synthHand({ ...pose, cx: 1 - (z.x0 + unedge(x) * (z.x1 - z.x0)) - ox, cy: z.y0 + p * (z.y1 - z.y0) })
}

let start = null
export function demoHands(t, zone) {
  start ??= t
  const intro = total(RITUAL), r = t - start
  return r < intro ? play(RITUAL, r, zone) : play(STEPS, (r - intro) % total(STEPS), zone)
}
