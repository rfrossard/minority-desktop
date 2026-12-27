import { expect, it } from 'vitest'
import { GestureEngine } from '../src/engine.js'
import { hold } from '../src/hold.js'
import { synthHand } from '../src/synth.js'

const START = { k: 1, rx: 0.2, ry: 0.5, rz: 0 }
/** Duas pinças em volta do objeto; `move(k)` diz onde cada mão está, na tela já espelhada. */
function both(move, fps = 30) {
  const events = [], engine = new GestureEngine((e) => events.push(e), () => ({ id: 'campus', draggable: true }))
  let t = 0
  const play = (ms, f) => { const n = Math.round((ms / 1000) * fps); for (let i = 1; i <= n; i++) engine.update((t += 1000 / fps), f(i / n).map((h) => synthHand({ ...h, cx: 1 - h.x, cy: h.y })), 16 / 9) }
  const at = (k, pinch) => move(k).map((h) => ({ ...h, pinch }))
  play(1000, () => at(0, 0)); play(400, (k) => at(0, Math.min(1, k * 2))); play(700, (k) => at(k, 1)); play(200, () => at(1, 1))
  const last = events.filter((e) => e.type === 'zoommove').at(-1)
  play(400, () => at(1, 0))
  return { last, types: events.map((e) => e.type).filter((n) => !/move$|^arm$/.test(n)) }
}
const L = 0.38, R = 0.62
it.each([20, 30, 60])('duas pinças levadas juntas giram o objeto sem mudar o tamanho (%i quadros)', (fps) => {
  const side = both((k) => [{ x: L + 0.1 * k, y: 0.5 }, { x: R + 0.1 * k, y: 0.5 }], fps)
  const a = hold(START, side.last)
  expect(a.ry - START.ry).toBeGreaterThan(0.35)
  expect(a.k).toBeCloseTo(1, 1); expect(a.rx).toBeCloseTo(START.rx, 1)
  expect(side.types.filter((n) => /^zoom|tap|sweep|flip|close/.test(n))).toEqual(['zoomstart', 'zoomend'])
  const b = hold(START, both((k) => [{ x: L, y: 0.45 + 0.13 * k }, { x: R, y: 0.45 + 0.13 * k }], fps).last)
  expect(b.rx - START.rx).toBeGreaterThan(0.3); expect(b.ry).toBeCloseTo(START.ry, 1)
})
it('afastar amplia e juntar reduz, sem girar', () => {
  const big = hold(START, both((k) => [{ x: L - 0.08 * k, y: 0.5 }, { x: R + 0.08 * k, y: 0.5 }]).last)
  expect(big.k).toBeGreaterThan(1.4); expect(big.ry).toBeCloseTo(START.ry, 1)
  expect(hold(START, both((k) => [{ x: L + 0.05 * k, y: 0.5 }, { x: R - 0.05 * k, y: 0.5 }]).last).k).toBeLessThan(0.75)
})
