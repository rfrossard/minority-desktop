import { expect, it } from 'vitest'
import { mod, nearest, seam, wrap } from '../src/loop.js'

it('sempre na mesma direção, completa a volta e recomeça', () => {
  const n = 5
  const front = (pos) => Array.from({ length: n }, (_, i) => i).find((i) => Math.abs(wrap(i - pos, n)) < 0.01)
  expect([0, 1, 2, 3, 4, 5, 6, 12].map(front)).toEqual([0, 1, 2, 3, 4, 0, 1, 2])
  expect([0, -1, -5, -6].map(front)).toEqual([0, 4, 0, 4])
})
it('há sempre vizinhos dos dois lados, também na emenda', () => {
  for (let pos = -9; pos <= 9; pos++) {
    const off = Array.from({ length: 5 }, (_, i) => Math.round(wrap(i - pos, 5))).sort((a, b) => a - b)
    expect(off).toEqual([-2, -1, 0, 1, 2])
  }
})
it('voltar a uma tela usa o caminho mais curto', () => {
  expect(nearest(0, 3, 4)).toBe(4)
  expect(nearest(3, 8, 4)).toBe(7)
  expect(mod(nearest(2, -7, 4), 4)).toBe(2)
})
it('a peça já está apagada quando troca de lado', () => {
  for (let pos = 0; pos < 5; pos += 0.01) {
    const a = wrap(2 - pos, 5), b = wrap(2 - pos - 0.01, 5)
    if (Math.abs(a - b) > 1) expect(Math.max(seam(a, 2.5, 0.35), seam(b, 2.5, 0.35))).toBeLessThan(0.05)
  }
})
