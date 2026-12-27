import { expect, it } from 'vitest'
import { screenHand } from '../src/demo.js'
import { GestureEngine } from '../src/engine.js'
import { toScreen, visibleZone } from '../src/lens.js'
import { BONES, buildBones } from '../src/skeleton.js'

it.each([[1440, 900], [1920, 1080], [1024, 1366], [2560, 1080]])('em %i x %i a imagem não é esticada', (w, h) => {
  const z = visibleZone(w, h, 16 / 9)
  expect(((z.x1 - z.x0) * 16) / 9 / (z.y1 - z.y0)).toBeCloseTo(w / h, 5)
  expect(Math.min(z.x0, z.y0)).toBeGreaterThanOrEqual(0)
})
it('o cursor fica sobre a mão que aparece na tela, entre a palma e a ponta dos dedos', () => {
  const zone = visibleZone(1440, 900, 16 / 9)
  for (const x of [0.15, 0.5, 0.85]) for (const y of [0.15, 0.5, 0.8]) {
    const e = new GestureEngine(() => {}, () => null, { zone })
    const hand = screenHand({ x, y }, zone)
    let v
    for (let i = 0; i < 20; i++) v = e.update(i * 33, [hand], 16 / 9)
    expect(v.hands[0].x).toBeCloseTo(x, 1)
    expect(v.hands[0].y).toBeCloseTo(y, 1)
    const tip = toScreen(hand.image[12], zone, 1, 1), wrist = toScreen(hand.image[0], zone, 1, 1)
    expect(v.hands[0].y).toBeGreaterThan(tip[1])
    expect(v.hands[0].y).toBeLessThan(wrist[1])
  }
})
it('o esqueleto tem todos os ossos e as falanges ligam as articulações lidas', () => {
  const zone = visibleZone(1440, 900, 16 / 9)
  const pts = screenHand({ x: 0.5, y: 0.5 }, zone).image.map((p) => toScreen(p, zone, 1440, 900))
  const { bones } = buildBones(pts)
  expect(bones).toHaveLength(BONES)
  expect(bones.flatMap((b) => [...b.a, ...b.b, b.r]).every(Number.isFinite)).toBe(true)
})
