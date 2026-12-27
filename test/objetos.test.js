import { readFileSync } from 'node:fs'
import { expect, it, vi } from 'vitest'
import { synthHand } from '../src/synth.js'

vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} })
const { fingers, palmTurn } = await import('../src/objects/meshes.js')
const { Vector3 } = await import('three')
const hand = (o) => synthHand(o).world, sum = (f) => f[1] + f[2] + f[3]

it('a mão robótica recebe os dedos da pessoa, um por um', () => {
  const open = fingers(hand({})), fist = fingers(hand({ curl: 1 })), point = fingers(hand({ point: 1 }))
  for (let i = 0; i < 4; i++) { expect(sum(open.four[i])).toBeLessThan(0.7); expect(sum(fist.four[i])).toBeGreaterThan(3) }
  expect(sum(point.four[0])).toBeLessThan(0.7); expect(sum(point.four[1])).toBeGreaterThan(3)
})
it('a pinça da pessoa fecha a pinça do robô, e o punho não', () => {
  expect(fingers(hand({ pinch: 1 })).pinch).toBeGreaterThan(0.9)
  expect(fingers(hand({})).pinch).toBeLessThan(0.1)
  expect(fingers(hand({ curl: 1 })).pinch).toBeLessThan(0.1)
})
it('a palma vira junto, com qualquer das mãos', () => {
  const palm = (q) => new Vector3(0, 0, 1).applyQuaternion(q), left = hand({}), right = left.map((p) => ({ ...p, x: -p.x }))
  expect(palm(palmTurn(left, false)).z).toBeCloseTo(1); expect(palm(palmTurn(right, true)).z).toBeCloseTo(1)
  expect(palm(palmTurn(hand({ yaw: 1 }), false)).z).toBeLessThan(0.7)
})
it.each(['carro', 'robo', 'mao', 'cerebro', 'terra'])('a malha %s está inteira', (name) => {
  const b = readFileSync(new URL(`../public/objetos/${name}.bin`, import.meta.url)), n = b.readUInt32LE(0), { parts } = JSON.parse(b.subarray(4, 4 + n))
  const up = (x) => x + (-x & 3)
  let at = 4 + n
  for (const p of parts) { at = up(at + p.v * 8); at = up(at + p.f * 3 * (p.big ? 4 : 2)); at = up(at + p.e * 16) }
  expect(at).toBe(b.length)
  expect(parts.reduce((s, p) => s + p.e, 0)).toBeGreaterThan(5000)
})
