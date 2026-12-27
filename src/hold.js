// Segurar um objeto com as duas mãos, como quem pega uma caixa:
// levar as duas para o lado ou para cima gira; afastar amplia; girar como um volante inclina.
const RAD = Math.PI / 180
const past = (v, slack) => Math.sign(v) * Math.max(0, Math.abs(v) - slack)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
export const SMALL = 0.45, LARGE = 3

/** z: o objeto no começo do gesto; e: o que as duas mãos fizeram desde então. Pequenos desvios não giram. */
export function hold(z, e) {
  return {
    k: clamp(z.k * e.scale, SMALL, LARGE),
    ry: z.ry + past(e.dx, 0.025) * 6 + past(e.yaw, 9) * 1.6 * RAD, // uma mão à frente da outra também vira
    rx: clamp(z.rx + past(e.dy, 0.035) * 4, -1.4, 1.4),
    rz: z.rz - past(e.roll, 6) * RAD,
  }
}
