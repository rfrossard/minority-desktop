// Mão simulada com os 21 pontos do MediaPipe, para testes e demonstração sem câmera.
const MCP = [[-0.026, -0.088], [-0.002, -0.092], [0.02, -0.086], [0.04, -0.074]]
const BONES = [[0.042, 0.025, 0.02], [0.046, 0.029, 0.021], [0.042, 0.027, 0.02], [0.033, 0.02, 0.018]]
const mix = (a, b, k) => a + (b - a) * k

/** yaw: gira a palma para o lado. onWrist: cx e cy passam a ser o pulso.
 *  ell: 1 recolhe os três últimos dedos, a mão em L da moldura.
 *  vee: 1 recolhe o anelar, o mínimo e o polegar.
 *  point: 1 deixa só o indicador esticado.
 *  thumb: 1, com curl 1, deixa só o polegar esticado.
 *  curl: 0 aberta, 1 punho. pinch: 0 solta, 1 fechada. cx e cy: centro na imagem, sem espelhar. */
export function synthHand({ cx = 0.5, cy = 0.5, scale = 2.2, curl = 0, pinch = 0, ell = 0, vee = 0, point = 0, thumb = 0, roll = 0, yaw = 0, onWrist = false, aspect = 16 / 9 } = {}) {
  const w = new Array(21)
  w[0] = [0, 0, 0]
  MCP.forEach(([mx, my], f) => {
    const c = f === 0 ? Math.max(curl, pinch * 0.42) : Math.max(curl, ell, point, f > 1 ? vee : 0)
    let [x, y, z] = [mx, my, 0]
    let a = 0.12
    w[5 + f * 4] = [x, y, z]
    BONES[f].forEach((len, j) => {
      a += c * [1.25, 1.55, 0.9][j]
      y -= Math.cos(a) * len
      z -= Math.sin(a) * len
      w[6 + f * 4 + j] = [x, y, z]
    })
  })
  const tip = w[8]
  const open = [[-0.025, -0.02, -0.005], [-0.048, -0.042, -0.01], [-0.066, -0.062, -0.012], [-0.08, -0.08, -0.014]]
  const shut = [[-0.022, -0.022, -0.012], [-0.03, -0.045, -0.028], [-0.02, -0.06, -0.045], [0.002, -0.066, -0.052]]
  const near = [[-0.025, -0.02, -0.012], mix3([-0.048, -0.042, -0.02], tip, 0.2), mix3([-0.05, -0.05, -0.03], tip, 0.55), [tip[0] - 0.008, tip[1] + 0.006, tip[2]]]
  const out = [[-0.027, -0.022, -0.004], [-0.054, -0.044, -0.008], [-0.084, -0.056, -0.01], [-0.112, -0.064, -0.012]]
  for (let i = 0; i < 4; i++) w[1 + i] = mix3(mix3(mix3(open[i], shut[i], Math.max(curl, vee, point)), near[i], pinch), out[i], thumb)

  const [cy1, sy1] = [Math.cos(yaw), Math.sin(yaw)]
  for (const p of w) [p[0], p[2]] = [p[0] * cy1 + p[2] * sy1, p[2] * cy1 - p[0] * sy1]
  const s = Math.sin(roll)
  const k = Math.cos(roll)
  const world = w.map(([x, y, z]) => ({ x: x * k - y * s, y: x * s + y * k, z }))
  const mid = [0, 5, 9, 17].reduce((m, i) => [m[0] + world[i].x / 4, m[1] + world[i].y / 4], [0, 0])
  if (onWrist) mid.fill(0)
  const image = world.map((p) => ({ x: cx + ((p.x - mid[0]) * scale) / aspect, y: cy + (p.y - mid[1]) * scale, z: p.z * scale }))
  return { image, world }
}

function mix3(a, b, k) {
  return [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)]
}
