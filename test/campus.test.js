import { expect, it } from 'vitest'
import data from '../src/campus.json'
import { DURATION, LEGS, whereAt } from '../src/campus.js'

it('percorre os três trechos em ordem, sem saltos, e para em cada chegada', () => {
  let last = { leg: 0, meters: 0, step: 0 }
  const arrivals = new Set()
  for (let s = 0; s < DURATION; s += 0.05) {
    const w = whereAt(s)
    expect(w.leg === last.leg ? w.meters >= last.meters && w.meters - last.meters < 6 && w.step >= last.step : w.leg === last.leg + 1 && w.meters < 6).toBe(true)
    if (w.arrived) arrivals.add(w.leg)
    last = w
  }
  expect([...arrivals]).toEqual([0, 1, 2])
})
it('os trechos se ligam nas paradas e os passos cabem neles', () => {
  data.legs.forEach(({ p, m }, i) => {
    const length = p.slice(1).reduce((s, q, j) => s + Math.hypot(q[0] - p[j][0], q[1] - p[j][1]), 0) / 10
    expect(Math.abs(length - m)).toBeLessThan(m * 0.03)
    expect(Math.hypot(p[0][0] - data.stops[i][0], p[0][1] - data.stops[i][1])).toBeLessThan(5)
    expect(Math.hypot(p.at(-1)[0] - data.stops[i + 1][0], p.at(-1)[1] - data.stops[i + 1][1])).toBeLessThan(5)
    expect(LEGS[i].steps.at(-1)[0]).toBeLessThan(m)
  })
})
