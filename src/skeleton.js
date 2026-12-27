// Esqueleto da mão a partir dos 21 pontos: falanges, metacarpos, carpo, rádio e ulna.
// O MediaPipe só vê articulações; carpo e antebraço são estimados pela posição da palma.
const FINGERS = [[5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]]
// [ao longo da palma, através dela, raio], em frações do comprimento e da largura da palma
const CARPALS = [
  [0.09, -0.27, 0.075], [0.06, -0.02, 0.068], [0.09, 0.2, 0.06], [0.15, 0.29, 0.038],
  [0.21, -0.38, 0.06], [0.23, -0.18, 0.055], [0.23, 0.02, 0.075], [0.21, 0.22, 0.068],
]
export const BONES = 29

const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]
const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** pts: 21 pontos em pixels. Devolve segmentos {a, b, r, taper, flesh, hot}. */
export function buildBones(pts) {
  const s = Math.max(len(pts[0], pts[9]), len(pts[5], pts[17]) * 1.25)
  const out = []
  // Pequena folga nas pontas: é o espaço da articulação.
  const bone = (a, b, r, taper, flesh, hot = 0, gap = 0.05) => out.push({ a: mix(a, b, gap), b: mix(b, a, gap), r: r * s, taper, flesh: flesh * s, hot })

  bone(pts[1], pts[2], 0.074, 0.95, 0.15)
  bone(pts[2], pts[3], 0.064, 0.85, 0.115)
  bone(pts[3], pts[4], 0.058, 0.62, 0.1, 1, 0.07)

  const across = [pts[17][0] - pts[5][0], pts[17][1] - pts[5][1]]
  const middle = mix(pts[9], pts[13], 0.4)
  const along = [middle[0] - pts[0][0], middle[1] - pts[0][1]]
  const palm = (u, v) => [pts[0][0] + along[0] * u + across[0] * v, pts[0][1] + along[1] * u + across[1] * v]

  FINGERS.forEach((f, i) => {
    const slim = [1, 1.04, 0.97, 0.86][i]
    bone(palm(0.33, [-0.27, -0.08, 0.1, 0.27][i]), pts[f[0]], 0.076 * slim, 1.05, 0.165, 0, 0.035)
    bone(pts[f[0]], pts[f[1]], 0.068 * slim, 0.84, 0.112 * slim)
    bone(pts[f[1]], pts[f[2]], 0.057 * slim, 0.84, 0.1 * slim)
    bone(pts[f[2]], pts[f[3]], 0.05 * slim, 0.66, 0.088 * slim, i === 0 ? 1 : 0, 0.08)
  })
  for (const [u, v, r] of CARPALS) {
    const p = palm(u, v)
    out.push({ a: p, b: p, r: r * s, taper: 1, flesh: 0.17 * s, hot: 0 })
  }
  // Antebraço na direção oposta à dos dedos.
  bone(palm(-0.02, -0.16), palm(-1.25, -0.13), 0.105, 0.62, 0.24, 0, 0.02)
  bone(palm(0.0, 0.2), palm(-1.25, 0.14), 0.07, 0.95, 0.22, 0, 0.02)
  return { bones: out, size: s }
}
