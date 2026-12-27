import { expect, it } from 'vitest'
import { offsetOf, pause, push, reachFrom, forceFor, speed } from '../src/jog.js'
it('no meio fica parado e o tremor não move nada', () => {
  for (const o of [0, 0.1, -0.19]) expect(push(o)).toEqual({ dir: 0, k: 0 })
  expect(push(0.5).dir).toBe(1); expect(push(-0.5).dir).toBe(-1)
})
it('perto da borda o curso encolhe: a velocidade máxima cabe na tela', () => {
  for (const x of [0.04, 0.1, 0.5, 0.9, 0.96]) { const r = reachFrom(x, 0.11); expect(x + r.right).toBeLessThan(1); expect(x - r.left).toBeGreaterThan(0); expect(push(offsetOf(r.right, r)).k).toBe(1) }
})
it('mais longe do meio, mais rápido', () => {
  expect(speed(0, 60)).toBe(1.5); expect(speed(1, 60)).toBe(7.5); expect(speed(1, 3600)).toBe(60)
  expect(pause(1)).toBeLessThan(pause(0.1))
})
it('a força para uma velocidade é o contrário da velocidade, sem passar do máximo do vídeo', () => {
  for (const d of [100, 3600]) for (const v of [4, 10]) expect(speed(forceFor(v, d), d)).toBeCloseTo(v)
  expect(speed(forceFor(60, 100), 100)).toBeCloseTo(speed(1, 100))
})
