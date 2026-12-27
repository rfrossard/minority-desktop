import { expect, it } from 'vitest'
import { ACTIONS } from '../src/guide.js'
import { MIMES } from '../src/mime.js'
import { GESTURES } from '../src/trial.js'

it('toda sugestão e todo gesto medido têm uma mão que os mostra', () => {
  for (const [name] of Object.values(ACTIONS)) expect(MIMES[name], name).toBeDefined()
  for (const { mime } of Object.values(GESTURES)) for (const name of mime) expect(MIMES[name], name).toBeDefined()
})
it('as mãos ficam dentro do quadro e a animação não salta', () => {
  for (const [name, [ms, pose]] of Object.entries(MIMES)) {
    let last = null
    for (let t = 0; t < ms; t += 33) {
      const { hands } = pose(t / ms)
      for (const [i, h] of hands.entries()) {
        expect(h.x > 0.05 && h.x < 0.95 && h.y > 0.1 && h.y < 0.9, name).toBe(true)
        if (last && !h.fade) expect(Math.abs(h.x - last[i].x), name).toBeLessThan(0.12)
      }
      last = hands
    }
  }
})
