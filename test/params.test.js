import { expect, it } from 'vitest'
import rules from '../electron/params.cjs'
import { PARAMS, stepped, valueOf, withParam } from '../src/params.js'

it('todo valor que a tela oferece é aceito e guardado como está', () => {
  for (const kind of ['clip', 'deck']) {
    expect(PARAMS[kind].length).toBeGreaterThanOrEqual(5)
    for (const p of PARAMS[kind]) for (const v of typeof p.values === 'function' ? p.values(90) : p.values) {
      const opts = withParam(p, {}, v)
      expect(rules.clean(kind, opts), `${p.key} ${v}`).toEqual(opts)
      expect(valueOf(p, rules.clean(kind, opts))).toBe(v)
      expect(p.text(v)).toBeTruthy()
    }
  }
})
it('o que está fora dos limites ou não existe não entra', () => {
  expect(rules.clean('clip', { rate: 99, volume: -3, place: 8, captions: 'talvez', first: 2, x: 1, start: 'a', haze: NaN })).toEqual({ rate: 2, volume: 0 })
  expect(rules.clean('deck', null)).toEqual({})
})
it('os botões passam pelos valores: listas longas param na ponta, as curtas dão a volta', () => {
  const of = (k, key) => PARAMS[k].find((p) => p.key === key)
  const go = (p, dir, n, length, opts = {}) => { for (let i = 0; i < n; i++) opts = withParam(p, opts, stepped(p, opts, dir, length)); return opts }
  expect(go(of('clip', 'rate'), 1, 9)).toEqual({ rate: 2 }); expect(go(of('clip', 'rate'), 1, 2)).toEqual({ rate: 1.5 })
  expect(go(of('clip', 'repeat'), 1, 1)).toEqual({ repeat: 'sim' }); expect(go(of('clip', 'repeat'), 1, 2)).toEqual({})
  expect(go(of('deck', 'first'), 1, 30, 4)).toEqual({ first: 4 }); expect(go(of('clip', 'place'), 1, 1)).toEqual({ place: 1 })
  expect(go(of('clip', 'start'), -1, 1, 5, { start: 40 })).toEqual({ start: 4 }) // o vídeo ficou mais curto
})
it('quem tem lugar marcado fica nele e o escondido sai', () => {
  const list = [...'abcde'].map((root) => ({ root })), at = (items) => rules.arrange(list, items).map((f) => f.root).join('')
  expect(at({})).toBe('abcde'); expect(at({ e: { place: 1 } })).toBe('eabcd'); expect(at({ a: { place: 3 }, d: { place: 1 }, b: { place: 'fora' } })).toBe('dcae')
  expect(at({ a: { place: 7 } })).toBe('bcdea')
})
