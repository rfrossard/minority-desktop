// Medidas da mão a partir dos 21 pontos do MediaPipe.
// Flexão dos dedos e referencial da palma adaptados de gesture-based-hci
// (Copyright (c) 2026 Bryce Lewis, licença MIT; ver NOTICE.md).

const CHAINS = [
  [0, 5, 6, 7, 8],
  [0, 9, 10, 11, 12],
  [0, 13, 14, 15, 16],
  [0, 17, 18, 19, 20],
]

const sub = (a, b) => [a.x - b.x, a.y - b.y, a.z - b.z]
const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2]
const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
const mag = (u) => Math.hypot(u[0], u[1], u[2]) || 1e-9

const angle = (u, v) => (Math.acos(Math.min(1, Math.max(-1, dot(u, v) / (mag(u) * mag(v))))) * 180) / Math.PI
const turn = (p, a, b, c) => angle(sub(p[b], p[a]), sub(p[c], p[b]))

/** Soma das dobras do dedo, em graus: perto de 0 é esticado, acima de 150 é fechado. */
function flexion(p, chain) {
  let sum = 0
  for (let i = 0; i + 2 < chain.length; i++) sum += turn(p, chain[i], chain[i + 1], chain[i + 2])
  return sum
}

export const EXTENDED_MAX = 115
const CURLED_MIN = 145
const TUCKED_MAX = 0.75 // palmas entre a ponta do indicador e o meio da palma, no punho

/**
 * @param image 21 pontos normalizados pela imagem (0 a 1)
 * @param world 21 pontos em metros
 * @param aspect largura / altura da imagem
 * @param extendedMax até quantos graus de dobra o dedo conta como esticado (vem da calibração)
 */
export function measureHand(image, world, aspect, extendedMax = EXTENDED_MAX) {
  const flex = CHAINS.map((c) => flexion(world, c))
  const palm = mag(sub(world[9], world[0]))
  const n = cross(sub(world[17], world[5]), sub(world[9], world[0]))

  // Unidade comum: altura da imagem. x já espelhado, como a pessoa se vê.
  const px = (i) => (1 - image[i].x) * aspect
  const py = (i) => image[i].y
  const anchors = [0, 5, 9, 17]
  const x = anchors.reduce((s, i) => s + px(i), 0) / 4
  const y = anchors.reduce((s, i) => s + py(i), 0) / 4
  const length = Math.hypot(px(9) - px(0), py(9) - py(0))
  const width = Math.hypot(px(17) - px(5), py(17) - py(5))
  const size = Math.max(length, width * 1.25, 0.02)

  const front = Math.abs(n[2]) / mag(n)
  // A profundidade é a medida mais incerta da câmera. De frente, a distância vista na imagem corrige a pinça.
  const deep = mag(sub(world[4], world[8])) / palm
  const flat = Math.hypot(px(4) - px(8), py(4) - py(8)) / size
  const trust = Math.min(1, Math.max(0, (front - 0.5) / 0.3)) * 0.5
  const center = { x: (world[0].x + world[5].x + world[17].x) / 3, y: (world[0].y + world[5].y + world[17].y) / 3, z: (world[0].z + world[5].z + world[17].z) / 3 }
  // Para onde o indicador aponta na tela, em palmas: positivo é direita e baixo.
  const aimX = (px(8) - px(5)) / size, aimY = (py(8) - py(5)) / size
  const curled = flex.every((f) => f > CURLED_MIN)
  const extended = flex.filter((f) => f < extendedMax).length
  return {
    x,
    y,
    size,
    // Meio entre as pontas do polegar e do indicador: onde a pinça fecha.
    tipX: (px(4) + px(8)) / 2,
    tipY: (py(4) + py(8)) / 2,
    flex,
    aimX,
    aimY,
    pinchRatio: deep * (1 - trust) + Math.min(deep, flat) * trust,
    open: extended >= 3,
    // Abertura entre polegar e indicador: a mão em L da moldura.
    thumbGap: mag(sub(world[4], world[5])) / palm,
    // Distância da ponta do polegar às juntas do indicador e do médio: no punho ele pousa sobre elas; de joinha, se afasta.
    thumbOut: Math.min(mag(sub(world[4], world[6])), mag(sub(world[4], world[10]))) / palm,
    // Para onde o polegar aponta na tela.
    thumbUp: { x: px(4) - px(2), y: py(4) - py(2) },
    // Positivo quando os dedos dobrados estão mais perto da câmera que as juntas: a palma está para ela.
    curlFront: [0, 1, 2, 3].reduce((a, i) => a + world[5 + i * 4].z - world[7 + i * 4].z, 0) / 4 / palm,
    thumbAngle: angle(sub(world[4], world[2]), sub(world[8], world[5])),
    curled,
    // Na pinça com a mão fechada o indicador aponta para fora; no punho ele encosta na palma.
    fist: curled && mag(sub(world[8], center)) / palm < TUCKED_MAX,
    facing: front > 0.55,
    // De lado: a palma aponta para a esquerda ou a direita, não para a câmera.
    side: front < 0.5,
    // Inclinação na tela, em graus: 0 é dedos para cima, -90 caída para a esquerda, 90 para a direita.
    tilt: (Math.atan2(px(9) - px(0), py(0) - py(9)) * 180) / Math.PI,
    // Para onde a palma aponta, com x espelhado. O sinal depende de qual mão é.
    normal: [-n[0] / mag(n), n[1] / mag(n), n[2] / mag(n)],
    wristX: px(0),
    wristY: py(0),
    upright: py(0) - py(9) > 0.45 * size,
  }
}
