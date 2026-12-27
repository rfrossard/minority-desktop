import { expect, it } from 'vitest'
import { judge, Quiet, Series } from '../src/trial.js'

const go = (s, t, state) => { s.tick(t, state); s.tick(t + 1000, state); return t + 1000 }

it('conta acerto, gesto errado e tempo esgotado', () => {
  const s = new Series('pull', 3)
  const st = { armed: true, busy: false }
  let t = go(s, 0, st); s.event({ type: 'back' })
  t = go(s, t, st); s.event({ type: 'tap' })
  t = go(s, t, st); s.tick(t + 5000, st)
  expect(s.result()).toMatchObject({ ok: 1, wrong: 1, miss: 1, pass: false })
})
it('eventos fora da repetição não contam', () => {
  const s = new Series('pull', 1)
  s.event({ type: 'back' })
  expect(s.index).toBe(0)
})
it('19 de 20 passa, 18 de 20 não', () => {
  for (const [bad, pass] of [[1, true], [2, false]]) {
    const s = new Series('sweep')
    s.outcomes = Array(20).fill('ok').fill('miss', 0, bad)
    expect(s.result().pass).toBe(pass)
  }
})
it('direção do varrer e sentido do zoom precisam bater', () => {
  expect(judge('sweep', 0, { type: 'sweep', dir: -1 })).toBe(false)
  expect(judge('sweep', 1, { type: 'sweep', dir: -1 })).toBe(true)
  expect(judge('zoom', 0, { type: 'zoomend', scale: 1.1 })).toBe(false)
  expect(judge('zoom', 1, { type: 'zoomend', scale: 0.6 })).toBe(true)
})
it('conversa: até um disparo falso, e só com os 10 minutos completos', () => {
  const q = new Quiet(0)
  q.event({ type: 'arm' }, 10)
  q.event({ type: 'sweep' }, 65000)
  expect(q.result(300000).pass).toBe(false)
  expect(q.result(600000)).toMatchObject({ pass: true, arms: 1, false: [{ type: 'sweep', at: 65 }] })
  q.event({ type: 'tap' }, 70000)
  expect(q.result(600000).pass).toBe(false)
})
