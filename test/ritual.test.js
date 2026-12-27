import { expect, it } from 'vitest'
import { GestureEngine } from '../src/engine.js'
import { ACTIONS, describe as say, suggest } from '../src/guide.js'
import { firmer, profileFrom, Ritual } from '../src/ritual.js'
import { synthHand } from '../src/synth.js'

function run() {
  const engine = new GestureEngine(() => {}), ritual = new Ritual()
  let t = 0
  const api = {
    ritual,
    play(ms, f) {
      const n = Math.round(ms / 33)
      for (let i = 1; i <= n && !ritual.done; i++) { t += 33; ritual.tick(t, engine.update(t, f(i / n).map((p) => synthHand({ cy: 0.5, ...p, cx: 1 - p.x })), 16 / 9).hands) }
      return api
    },
  }
  return api
}
const two = (gap, o) => [{ x: 0.5 - gap / 2, ...o }, { x: 0.5 + gap / 2, ...o }]

it('completa com as duas mãos e mede a pinça', () => {
  const r = run().play(1500, () => two(0.4)).play(900, () => two(0.4, { pinch: 1 })).play(300, () => two(0.4)).play(900, (k) => two(0.4 - 0.18 * k))
  expect(r.ritual.step).toBe('part')
  r.play(1200, (k) => two(0.22 + 0.4 * k))
  expect(r.ritual.done).toBe(true)
  const p = r.ritual.profile()
  expect(p.pinchClose).toBeLessThan(p.pinchOpen)
  expect(p.extendedMax).toBeGreaterThanOrEqual(105)
})
it('funciona com uma mão só', () => {
  const one = (o) => [{ x: 0.5, ...o }]
  const r = run().play(4200, () => one()).play(900, () => one({ pinch: 1 })).play(300, () => one()).play(600, () => one({ curl: 1 })).play(600, () => one())
  expect([r.ritual.single, r.ritual.done]).toEqual([true, true])
})
it('sem mãos não avança e avisa', () => {
  const r = run().play(4000, () => [])
  expect(r.ritual.step).toBe('palms')
  expect(r.ritual.hint).toMatch(/Não vejo/)
})
it('medidas estranhas não estragam os limites', () => {
  expect(profileFrom({ rest: [0.4], shut: [0.38], flex: [300] })).toEqual({ armThumb: 0.34, extendedMax: 132 })
  expect(profileFrom({ rest: [], shut: [], flex: [] })).toEqual({})
})

it('sugestões existem, mudam com a situação e sempre mostram como fechar', () => {
  const all = [{}, { armed: true }, { armed: true, open: 'clip' }, { armed: true, open: 'model' }, { armed: true, held: 'clip' }, { armed: true, scrubbing: true }, { armed: true, mode: 'rows' }]
  for (const s of all) for (const k of suggest(s)) expect(ACTIONS[k]).toBeDefined()
  expect(suggest({ armed: true, open: 'clip' })).toContain('close')
  expect(suggest({ armed: true }, new Set(['open']))).not.toContain('open')
})
it('descreve o que aconteceu', () => {
  const canal = { name: 'Canal', kind: 'clip' }
  expect(say({ type: 'open' }, {}, { open: canal })[0]).toBe('Canal: aberto')
  expect(say({ type: 'scrubend', target: canal, seconds: -2.34 }, {}, {})[0]).toBe('Canal: voltou 2,3 s')
  expect(say({ type: 'sweep' }, { page: 'Cena' }, { page: 'Painéis' })[0]).toBe('Agora em Painéis')
})

it('mede cada mão em separado, mesmo a que não acende', () => {
  const p = profileFrom({ rest: [1, 1], shut: [0.2], flex: [60], hands: { Right: { rest: [1.1], shut: [0.2], pinch: [0.2] }, Left: { rest: [0.95], shut: [], pinch: [0.9, 0.5, 0.48, 0.47, 0.5, 0.49, 0.5, 0.52, 0.9, 0.95] } } })
  expect(p.hands.Left.pinchClose).toBeGreaterThan(0.52)
  expect(p.hands.Right.pinchClose).toBeLessThan(0.5)
})

it('a medida guardada pela regra antiga da pinça fica mais perto do contato, uma vez só', () => {
  const old = { pinchClose: 0.49, pinchOpen: 0.67, hands: { Left: { pinchClose: 0.6, pinchOpen: 0.7 } } }, now = firmer(old)
  expect(now.pinchClose).toBeCloseTo(0.392, 2)
  expect(now.hands.Left.pinchClose).toBeLessThan(0.56)
  expect(firmer({ ...now, firm: true }).pinchClose).toBe(now.pinchClose)
  expect(firmer({})).toEqual({})
})
