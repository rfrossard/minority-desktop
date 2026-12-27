// Mãos animadas que mostram cada gesto. Usam a mesma mão simulada dos testes: o que se vê é o que o motor reconhece.
import { synthHand } from './synth.js'

const ease = (k) => k * k * (3 - 2 * k)
const clamp = (v) => Math.min(1, Math.max(0, v))
/** De 0 a 1 entre dois instantes da animação. */
const ramp = (k, a, b) => ease(clamp((k - a) / (b - a)))
/** Sobe entre a e b, fica, e desce entre c e d. */
const hold = (k, a, b, c, d) => ramp(k, a, b) - ramp(k, c, d)
const mix = (a, b, k) => a + (b - a) * k

// x e y vão de 0 a 1 no quadro. A mão da esquerda tem o polegar para a direita; flip a espelha.
const right = (x, y, o) => ({ x, y, flip: true, ...o })
const left = (x, y, o) => ({ x, y, ...o })
const pair = (gap, o, y = 0.52) => [left(0.5 - gap / 2, y, { scale: 2, ...o }), right(0.5 + gap / 2, y, { scale: 2, ...o })]
const box = (x, y, w, h = w * 0.85) => ({ x, y, w, h })
const pinchMove = (dx, dy, card = true) => (k) => {
  const p = hold(k, 0.08, 0.2, 0.78, 0.88), m = ramp(k, 0.28, 0.7), x = 0.5 + dx * (m - 0.5), y = 0.57 + dy * (m - 0.5)
  return { hands: [right(x, y, { pinch: p, scale: 2.5 })], box: card && box(x - 0.2, y - 0.3, 0.2) }
}
const frame = (a, b, back) => (k) => {
  const g = mix(a, b, back ? hold(k, 0.12, 0.4, 0.55, 0.86) : ramp(k, 0.22, 0.78)), l = 1
  return { hands: [left(0.5 - g / 2 - 0.05, 0.5 + g * 0.36, { ell: l, scale: 1.75 }), left(0.5 + g / 2 + 0.05, 0.5 - g * 0.36, { ell: l, roll: Math.PI, scale: 1.75 })], box: box(0.5, 0.5, g * 0.62, g * 0.62) }
}
const spread = (a, b) => (k) => { const g = mix(a, b, ramp(k, 0.25, 0.75)); return { hands: pair(g), box: box(0.5, 0.5, Math.max(0.05, g * 0.42)) } }
const zoom = (a, b) => (k) => { const g = mix(a, b, ramp(k, 0.28, 0.72)); return { hands: pair(g, { pinch: hold(k, 0.08, 0.2, 0.82, 0.92) }), box: box(0.5, 0.42, g * 0.4) } }
const sweep = (d) => (k) => ({ hands: [right(0.5 + d * 0.28 * (ramp(k, 0.25, 0.48) * 2 - 1), 0.55, { scale: 2.4, fade: hold(k, 0, 0.12, 0.72, 0.9) })] })
// O pulso fica no lugar e a mão cai para um lado.
const fall = (d) => (k) => ({ hands: [{ x: 0.5, y: 0.86, flip: d > 0, onWrist: true, yaw: 1.25, roll: 1.35 * hold(k, 0.35, 0.5, 0.75, 0.95), scale: 2.6 }] })
// A mão sai pouco do ponto da pinça, para um lado e para o outro.
const jog = (k) => { const m = hold(k, 0.24, 0.36, 0.48, 0.58) - hold(k, 0.6, 0.7, 0.8, 0.9); return { hands: [right(0.5 + 0.13 * m, 0.6, { pinch: hold(k, 0.06, 0.16, 0.9, 0.97), scale: 2.4 })], track: m } }
// As duas mãos seguram o objeto: vão juntas para o lado e depois se afastam.
const both = (k) => { const m = hold(k, 0.18, 0.32, 0.38, 0.52), g = mix(0.4, 0.62, hold(k, 0.58, 0.72, 0.8, 0.92)); return { hands: pair(g, { pinch: hold(k, 0.05, 0.14, 0.92, 0.98) }).map((h) => ({ ...h, x: h.x + 0.13 * m })), box: box(0.5 + 0.03 * m, 0.42, g * 0.4), turn: m } }
const fist = (o = {}) => ({ curl: 1, scale: 2.7, ...o })

// Cada gesto: duração em ms e a pose em cada instante.
export const MIMES = {
  palm: [1800, (k) => ({ hands: [right(0.5, 0.55, { scale: 2.7 })], ring: ramp(k, 0.1, 0.8) })],
  palms: [1800, () => ({ hands: pair(0.5) })],
  tap: [1500, (k) => ({ hands: [right(0.5, 0.55, { pinch: hold(k, 0.25, 0.4, 0.5, 0.65), scale: 2.7 })] })],
  vee: [2000, (k) => { const v = ramp(k, 0.05, 0.25) - ramp(k, 0.9, 1); return { hands: [right(0.5, 0.58, { vee: v, scale: 2.5 })], ring: k < 0.9 ? ramp(k, 0.3, 0.75) : 0 } }],
  pinches: [1700, (k) => ({ hands: pair(0.5, { pinch: hold(k, 0.2, 0.35, 0.8, 0.95) }) })],
  drag: [2300, pinchMove(0.42, 0)],
  scroll: [2300, pinchMove(0, 0.3, false)],
  push: [2500, (k) => ({ hands: [right(0.5, 0.55, { pinch: hold(k, 0.06, 0.18, 0.86, 0.95), scale: mix(1.9, 3, hold(k, 0.25, 0.5, 0.55, 0.82)) })] })],
  spin: [2600, (k) => { const m = Math.sin(clamp((k - 0.2) / 0.6) * 6.2832); return { hands: [right(0.5 + 0.17 * m, 0.55, { pinch: hold(k, 0.06, 0.18, 0.84, 0.94), scale: 2.5 })], turn: m } }],
  open: [2200, spread(0.32, 0.68)], close: [2200, spread(0.68, 0.32)],
  frameOut: [2400, frame(0.34, 0.6)], frameIn: [2400, frame(0.6, 0.34)],
  frame: [3600, frame(0.34, 0.6, true)],
  zoomOut: [2300, zoom(0.34, 0.68)], zoomIn: [2300, zoom(0.68, 0.34)],
  both: [3400, both],
  jog: [3000, jog],
  fist: [2000, (k) => ({ hands: [right(0.5, 0.52, fist({ curl: ramp(k, 0.05, 0.22) - ramp(k, 0.9, 1) }))], ring: k < 0.9 ? ramp(k, 0.25, 0.7) : 0 })],
  gather: [2200, (k) => { const c = ramp(k, 0.1, 0.28) - ramp(k, 0.84, 0.97); return { hands: pair(0.5, { curl: c }, 0.52), ring: k < 0.84 ? ramp(k, 0.32, 0.72) : 0 } }],
  pull: [2100, (k) => ({ hands: [right(mix(0.32, 0.72, ramp(k, 0.38, 0.66)), 0.52, fist({ curl: hold(k, 0.05, 0.22, 0.84, 0.97), scale: 2.4 }))] })],
  // O punho gira no próprio lugar, como quem vira uma chave.
  turn: [2300, (k) => { const r = hold(k, 0.34, 0.6, 0.8, 0.95); return { hands: [right(0.5, 0.55, fist({ curl: hold(k, 0.05, 0.2, 0.84, 0.98), roll: 1.15 * r }))], arc: r } }],
  // A mão aberta gira pelo pulso; o arco mostra para que lado o tempo corre.
  dial: [3200, (k) => { const m = hold(k, 0.16, 0.3, 0.42, 0.54) - hold(k, 0.6, 0.72, 0.84, 0.96); return { hands: [{ x: 0.5, y: 0.82, flip: true, onWrist: true, roll: 0.75 * m, scale: 2.1 }], dial: m } }],
  sweepRight: [1700, sweep(1)], sweepLeft: [1700, sweep(-1)],
  fallLeft: [2200, fall(-1)], fallRight: [2200, fall(1)],
  // O indicador sai de pé e deita para a direita, depois para a esquerda.
  point: [3200, (k) => { const m = hold(k, 0.1, 0.2, 0.36, 0.46) - hold(k, 0.56, 0.66, 0.82, 0.92); return { hands: [right(0.5 - 0.1 * m, 0.56, { point: 1, roll: (m > 0 ? 0.85 : 1.4) * m, scale: 2.3 })] } }],
  // Mão fechada, de costas: o polegar da direita sai, depois o da esquerda.
  thumb: [3400, (k) => { const a = hold(k, 0.08, 0.18, 0.4, 0.5), b = hold(k, 0.56, 0.66, 0.88, 0.98); return { hands: [left(0.27, 0.56, { curl: 1, thumb: b, yaw: Math.PI, roll: -1.2, scale: 2.1, fade: 0.45 + 0.55 * b }), right(0.73, 0.56, { curl: 1, thumb: a, yaw: Math.PI, roll: -1.2, scale: 2.1, fade: 0.45 + 0.55 * a })] } }],
  // O polegar aponta para cima e depois para baixo.
  like: [3400, (k) => { const a = hold(k, 0.06, 0.16, 0.42, 0.5), b = hold(k, 0.56, 0.66, 0.9, 0.98), down = k > 0.53; return { hands: [right(0.5, 0.55, { curl: 1, thumb: down ? b : a, roll: down ? -1.9 : 1.2, scale: 2.6, fade: down ? b : a })] } }],
  release: [1700, (k) => ({ hands: [right(0.5, 0.55, { pinch: 1 - ramp(k, 0.35, 0.55), scale: 2.7 })] })],
}

// Medidas em metros, na escala da mão simulada: raio na base e na ponta de cada dedo.
const FINGERS = [
  { p: [17, 18, 19, 20], r: [0.0078, 0.0056], splay: 0.2 },
  { p: [13, 14, 15, 16], r: [0.0088, 0.0064], splay: 0.075 },
  { p: [9, 10, 11, 12], r: [0.0092, 0.0066], splay: -0.02 },
  { p: [5, 6, 7, 8], r: [0.009, 0.0064], splay: -0.12 },
  { p: [1, 2, 3, 4], r: [0.0125, 0.0076], splay: 0 },
]
const LINE = 'rgba(206,238,252,.82)', GOLD = '#ffce8c'

/** Curva suave que passa por todos os pontos, fechada ou não. */
function curve(pts, steps, closed) {
  const out = [], n = pts.length, at = (i) => (closed ? pts[(i + n) % n] : pts[Math.min(n - 1, Math.max(0, i))])
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let j = 0; j < steps; j++) {
    const t = j / steps, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    out.push([0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)))
  }
  if (!closed) out.push(pts[n - 1])
  return out
}

/** A mão simulada com os dedos em leque, em pixels a partir do centro. Vale para o desenho fino e para o raio-x. */
function posed({ flip, pinch = 0, curl = 0, ell = 0, scale, ...rest }) {
  const s = scale * (scale > 2.2 ? 1.36 : 1.24) // enche o quadro
  // Na pinça, os outros dedos ficam levemente dobrados, como ficam de verdade.
  const { image } = synthHand({ ...rest, ell: Math.max(ell, 0.16 * pinch, 0.05), curl, pinch, scale: s, cx: 0, cy: 0, aspect: 1 })
  const q = image.map((v) => [v.x, v.y, v.z]), flat = Math.abs(Math.cos(rest.yaw ?? 0))
  for (const { p, splay } of FINGERS) {
    // Os dedos se abrem em leque; dobrados ou encostados no polegar, se juntam.
    const bent = p[0] === 1 && rest.thumb ? 1 : p[0] === 5 ? Math.max(curl, pinch) : Math.max(curl, ell, p[0] > 4 ? rest.point ?? 0 : 0, p[0] > 12 ? rest.vee ?? 0 : 0)
    const a = (rest.vee && p[0] > 4 && p[0] < 12 ? splay + Math.sign(splay + 0.05) * 0.12 * rest.vee : splay) * (1 - bent) * flat, [ox, oy] = q[p[0]], c = Math.cos(a), d = Math.sin(a)
    for (const i of p.slice(1)) { const dx = q[i][0] - ox, dy = q[i][1] - oy; q[i][0] = ox + dx * c - dy * d; q[i][1] = oy + dx * d + dy * c }
  }
  const m = flip ? 1 : -1
  return { s, q: q.map(([a, b, z]) => [m * a, b, z]) }
}
/** As mãos de um gesto dentro de um quadro da tela, em pixels, para quem as desenha de outro jeito. */
export function handsOf(name, k, { x, y, w, h }) {
  return MIMES[name][1](k).hands.map((o) => { const { s, q } = posed(o); return { pinching: (o.pinch ?? 0) > 0.85, size: 0.092 * s * h, points: q.map(([a, b]) => [x + o.x * w + a * h, y + o.y * h + b * h]) } })
}
export const lasts = (name) => MIMES[name][0]

let sheet
/** Uma mão: só o contorno, em traço fino, com um véu de luz por dentro. */
function drawHand(g, W, H, { x, y, flip, fade = 1, pinch = 0, curl = 0, scale, ...rest }) {
  const ell = rest.ell ?? 0, { s, q } = posed({ ...rest, flip, pinch, curl, scale })
  const P = q.map(([a, b, z]) => [x * W + a * H, y * H + b * H, z]), u = s * H
  const add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1]]
  const across = sub(P[17], P[5]), up = sub(P[9], P[0]), L = Math.hypot(...up) || 1, wide = Math.hypot(...across) || 1
  // De lado a palma tem a espessura da mão, não some.
  const thick = Math.max(wide, 0.03 * u), side = wide > 0.2 * thick ? [across[0] / wide * thick, across[1] / wide * thick] : [-up[1] / L * thick, up[0] / L * thick]
  const wrist = (k, down) => add(add(P[0], side, k), up, -down)
  const palm = curve([wrist(-0.33, 0.34), wrist(-0.34, 0.06), add(P[1], side, -0.06), add(mixP(P[2], P[5], 0.42), side, -0.02), add(P[5], side, -0.12), add(P[9], up, 0.03), add(P[13], up, 0.03), add(P[17], side, 0.12), add(mixP(P[17], P[0], 0.55), side, 0.2), wrist(0.36, 0.06), wrist(0.34, 0.34)], 8, true)
  const fingers = FINGERS.map(({ p, r }) => {
    const path = curve(p.map((i) => P[i]), 7), n = path.length - 1
    return { id: p[0], z: P[p[3]][2], tucked: p[0] === 1 ? !(rest.thumb > 0.5) && Math.max(curl, pinch, rest.vee ?? 0, rest.point ?? 0) > 0.5 : Math.max(curl, p[0] === 5 ? pinch * 0.6 : Math.max(ell, rest.point ?? 0), p[0] > 12 ? rest.vee ?? 0 : 0) > 0.5, dots: path.map((c, i) => [c[0], c[1], u * mix(r[0], r[1], Math.min(1, i / n) ** 1.2)]) }
  })
  const blob = (c, list, grow) => { c.beginPath(); for (const [a, b, r] of list) { c.moveTo(a + r + grow, b); c.arc(a, b, Math.max(0.4, r + grow), 0, 7) } c.fill() }
  const shape = (c, list, grow) => { c.beginPath(); list.forEach((v, i) => (i ? c.lineTo(...v) : c.moveTo(...v))); c.closePath(); c.fill(); if (grow > 0) { c.lineWidth = grow * 2; c.lineJoin = 'round'; c.stroke() } }

  // A silhueta é desenhada inteira e depois esvaziada: sobra um contorno único, sem emendas entre dedos e palma.
  const { a: k } = g.getTransform(), w = Math.ceil(W * k), h = Math.ceil(H * k), line = Math.max(1, 0.0135 * H)
  sheet ??= document.createElement('canvas')
  if (sheet.width < w || sheet.height < h) { sheet.width = Math.max(w, sheet.width); sheet.height = Math.max(h, sheet.height) }
  const c = sheet.getContext('2d')
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, sheet.width, sheet.height); c.setTransform(k, 0, 0, k, 0, 0)
  const paint = (parts, body) => {
    c.globalCompositeOperation = 'source-over'; c.fillStyle = c.strokeStyle = LINE
    if (body) shape(c, palm, line)
    for (const f of parts) blob(c, f.dots, line)
    c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'
    if (body) shape(c, palm, 0)
    for (const f of parts) blob(c, f.dots, 0)
  }
  // De costas, os dedos dobrados ficam atrás da mão.
  const behind = curl > 0.5 && Math.cos(rest.yaw ?? 0) < -0.5, folded = fingers.filter((f) => f.tucked).sort((a, b) => (a.id === 1) - (b.id === 1) || a.id - b.id)
  if (behind) for (const f of folded) paint([f], false)
  paint(fingers.filter((f) => !f.tucked), true)
  // Dedos dobrados passam na frente da palma, um a um, do mais fundo ao mais próximo; o polegar por último.
  if (!behind) for (const f of folded) paint([f], false)
  // O pulso se desfaz, sem um corte.
  c.globalCompositeOperation = 'destination-out'
  const from = wrist(0, 0.04), to = wrist(0, 0.36), out = c.createLinearGradient(...from, ...to)
  out.addColorStop(0, 'rgba(0,0,0,0)'); out.addColorStop(0.85, '#000')
  c.fillStyle = out; c.beginPath(); const e = [[-1, 0.04], [1, 0.04], [1, 0.6], [-1, 0.6]].map(([a, b]) => wrist(a, b)); e.forEach((v, i) => (i ? c.lineTo(...v) : c.moveTo(...v))); c.fill()
  // Véu de luz, mais forte perto dos dedos.
  c.globalCompositeOperation = 'destination-over'
  const veil = c.createLinearGradient(...add(P[0], up, 1.9), ...P[0])
  veil.addColorStop(0, 'rgba(150,215,240,.2)'); veil.addColorStop(1, 'rgba(150,215,240,0)')
  c.fillStyle = veil; c.beginPath(); palm.forEach((v, i) => (i ? c.lineTo(...v) : c.moveTo(...v))); c.closePath()
  for (const f of fingers) for (const [a, b, r] of f.dots) { c.moveTo(a + r, b); c.arc(a, b, r, 0, 7) }
  c.fill()

  g.save()
  g.globalAlpha *= fade
  g.drawImage(sheet, 0, 0, w, h, 0, 0, w / k, h / k)
  if (pinch > 0.85) { const [a, b] = mixP(P[4], P[8], 0.5), r = 0.0062 * u; g.fillStyle = GOLD; g.shadowColor = GOLD; g.shadowBlur = r * 3; g.beginPath(); g.arc(a, b, r, 0, 7); g.fill() }
  g.restore()
}
const mixP = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k)]

export function drawMime(g, W, H, name, k) {
  const [, pose] = MIMES[name]
  const { hands, box: b, ring, turn, arc, track, dial } = pose(k)
  if (b) { g.strokeStyle = 'rgba(255,206,140,.6)'; g.fillStyle = 'rgba(255,206,140,.06)'; g.lineWidth = 1.1; const w = b.w * W, h = b.h * H; g.beginPath(); g.rect(b.x * W - w / 2, b.y * H - h / 2, w, h); g.fill(); g.stroke() }
  if (turn !== undefined) {
    // Um anel que gira junto com a mão.
    g.strokeStyle = 'rgba(255,206,140,.6)'; g.lineWidth = 1.1
    g.beginPath(); g.ellipse(W * 0.5, H * 0.52, H * 0.46, H * 0.13, 0, 0, 7); g.stroke()
    const a = 1.57 - turn * 1.3
    g.fillStyle = '#ffce8c'; g.beginPath(); g.arc(W * 0.5 + Math.cos(a) * H * 0.46, H * 0.52 + Math.sin(a) * H * 0.13, 3, 0, 7); g.fill()
  }
  if (track !== undefined) {
    // O meio e as duas pontas do trilho; o traço dourado cresce com a mão.
    const x = W / 2, y = H * 0.1, l = W * 0.28
    g.lineWidth = 1.2; g.strokeStyle = 'rgba(206,238,252,.55)'; g.beginPath(); g.moveTo(x - l, y); g.lineTo(x + l, y); g.moveTo(x, y - 4); g.lineTo(x, y + 4)
    for (const s of [-1, 1]) { g.moveTo(x + s * (l + 3), y - 4); g.lineTo(x + s * (l + 8), y); g.lineTo(x + s * (l + 3), y + 4) }
    g.stroke()
    g.lineWidth = 2.6; g.strokeStyle = '#ffce8c'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l * track, y); g.stroke()
  }
  for (const h of hands) drawHand(g, W, H, h)
  if (arc !== undefined) {
    const R = H * 0.42, a = -1.95, b = a + 1.75 * arc
    g.strokeStyle = 'rgba(255,206,140,.3)'; g.lineWidth = 1.4; g.beginPath(); g.arc(W / 2, H * 0.55, R, a, a + 1.75); g.stroke()
    g.strokeStyle = g.fillStyle = '#ffce8c'; g.beginPath(); g.arc(W / 2, H * 0.55, R, a, b); g.stroke()
    g.save(); g.translate(W / 2 + Math.cos(b) * R, H * 0.55 + Math.sin(b) * R); g.rotate(b + Math.PI / 2); g.beginPath(); g.moveTo(6, 0); g.lineTo(-3, -5); g.lineTo(-3, 5); g.fill(); g.restore()
  }
  if (dial !== undefined) {
    const y = H * 0.6, R = H * 0.52, a = -Math.PI / 2, e = a + 0.9 * dial
    g.strokeStyle = 'rgba(206,238,252,.4)'; g.lineWidth = 1.1; g.beginPath(); g.arc(W / 2, y, R, a - 1.1, a + 1.1); g.stroke()
    g.strokeStyle = g.fillStyle = GOLD; g.lineWidth = 2; g.beginPath(); g.arc(W / 2, y, R, Math.min(a, e), Math.max(a, e)); g.stroke()
    g.beginPath(); g.arc(W / 2 + Math.cos(e) * R, y + Math.sin(e) * R, 2.6, 0, 7); g.fill()
  }
  if (ring) { g.strokeStyle = '#ffce8c'; g.lineWidth = 1.4; g.beginPath(); g.arc(W / 2, H / 2, H * 0.46, -Math.PI / 2, -Math.PI / 2 + ring * Math.PI * 2); g.stroke() }
}

// O instante de cada animação que melhor a resume: é o que se vê enquanto ela espera a vez.
const KEY = { like: 0.3, vee: 0.6, gather: 0.6, dial: 0.36, palm: 0.8, tap: 0.45, drag: 0.6, scroll: 0.6, spin: 0.4, push: 0.5, fist: 0.85, pull: 0.62, turn: 0.72, fallLeft: 0.6, fallRight: 0.6, sweepLeft: 0.5, sweepRight: 0.5, release: 0.7, frame: 0.48 }
const REST = 500
const live = new Set()
let drawnAt = 0
/** Um quadro com a mão animada. Em grupo, uma se mexe de cada vez. Sai da lista sozinho quando deixa a tela. */
export function mime(name, width = 92, height = 68, group = [name], index = 0) {
  const c = document.createElement('canvas'), dpr = Math.min(2, devicePixelRatio || 1)
  c.width = width * dpr; c.height = height * dpr
  c.style.width = `${width}px`; c.style.height = `${height}px`
  c.className = 'mime'; c.setAttribute('aria-hidden', 'true')
  Object.assign(c, { gesture: name, group, index, born: performance.now() })
  live.add(c)
  return c
}
/** Quanto da animação já passou e a força do traço, em um instante do rodízio do grupo. */
export function turnOf(group, index, t) {
  const spans = group.map((n) => MIMES[n][0] * 1.15 + REST)
  let at = t % spans.reduce((a, b) => a + b, 0)
  for (let i = 0; i < index; i++) at -= spans[i]
  const ms = spans[index] - REST
  if (at < 0 || at >= ms) return { k: KEY[group[index]] ?? 0.5, alpha: group.length > 1 ? 0.5 * clamp(at < 0 ? -at / 160 : (at - ms) / 160) : clamp((at - ms) / 160) }
  return { k: at / ms, alpha: Math.min(1, at / 160, (ms - at) / 160) }
}
export function stepMimes(t) {
  if (t - drawnAt < 30) return
  drawnAt = t
  for (const c of live) {
    if (!c.isConnected) { if (t - c.born > 1000) live.delete(c); continue }
    const { k, alpha } = turnOf(c.group, c.index, Math.max(0, t - c.born))
    // Parada, a mão não é redesenhada.
    const now = `${k.toFixed(3)} ${alpha.toFixed(2)}`
    if (now === c.now) continue
    c.now = now
    const g = c.getContext('2d'), z = c.width / parseFloat(c.style.width)
    g.setTransform(z, 0, 0, z, 0, 0)
    g.clearRect(0, 0, c.width, c.height)
    g.globalAlpha = alpha
    drawMime(g, c.width / z, c.height / z, c.gesture, k)
  }
}
