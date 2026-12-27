// O círculo da abertura, em volta da mão. O mesmo em todas as telas: calibrar, segurar um gesto e girar o vídeo.
import { push } from './jog.js'
const ICE = '225,248,255', GOLD = '255,206,140'

/** Raio em pixels para uma mão deste tamanho, sem passar do círculo da calibragem. */
export const ringSize = (size, zone, w, h) => Math.min(Math.min(w, h) * 0.24, Math.max(64, ((size / (zone.y1 - zone.y0)) * h) * 1.35))

/** k: quanto já foi cumprido, de 0 a 1. spin: ângulo das marcas, em radianos. */
export function ring(g, x, y, R, { k = 0, spin = 0, alpha = 1, gold = false } = {}) {
  g.save()
  g.lineWidth = 1; g.strokeStyle = `rgba(160,226,250,${0.25 * alpha})`
  g.beginPath(); g.arc(x, y, R, 0, 7); g.stroke()
  g.strokeStyle = `rgb(${ICE})`
  for (const far of [false, true]) {
    g.globalAlpha = (far ? 0.6 : 0.2) * alpha
    g.beginPath()
    for (let i = 0; i < 48; i++) if ((i % 4 === 0) === far) { const a = (i / 48) * 6.2832 + spin, c = Math.cos(a), s = Math.sin(a), end = R + (far ? 18 : 13); g.moveTo(x + c * (R + 8), y + s * (R + 8)); g.lineTo(x + c * end, y + s * end) }
    g.stroke()
  }
  g.globalAlpha = 1
  if (k > 0) { g.strokeStyle = `rgba(${gold ? GOLD : ICE},.95)`; g.lineWidth = gold ? 3 : 2; g.beginPath(); g.arc(x, y, R, -Math.PI / 2, -Math.PI / 2 + Math.min(1, k) * Math.PI * 2); g.stroke() }
  g.restore()
}

/** Girar o vídeo: o arco sai do alto e acompanha a mão; as marcas giram junto. */
export function dial(g, x, y, R, { offset, angle }) {
  const { dir, k } = push(offset), a = (angle * Math.PI) / 180, top = -Math.PI / 2
  ring(g, x, y, R, { spin: a })
  g.save()
  g.lineCap = 'round'
  g.strokeStyle = g.fillStyle = dir ? `rgb(${GOLD})` : `rgb(${ICE})`; g.lineWidth = dir ? 2 + 3 * k : 2
  g.beginPath(); g.arc(x, y, R, Math.min(top, top + a), Math.max(top, top + a)); g.stroke()
  g.beginPath(); g.arc(x + Math.cos(top + a) * R, y + Math.sin(top + a) * R, 5 + 3 * k, 0, 7); g.fill()
  // Setas do lado para onde o tempo corre: mais setas, mais rápido.
  if (dir) { g.lineWidth = 3; for (let i = 0; i < 1 + Math.floor(k * 2.99); i++) { const e = x + dir * (R + 30 + i * 13); g.beginPath(); g.moveTo(e, y - 10); g.lineTo(e + dir * 9, y); g.lineTo(e, y + 10); g.stroke() } }
  g.restore()
}
