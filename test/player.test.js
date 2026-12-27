import { expect, it } from 'vitest'
import { lineAt, parseSubs } from '../src/subs.js'
import { KNOBS, turned } from '../src/player.js'
import { GestureEngine } from '../src/engine.js'
import { synthHand } from '../src/synth.js'

it('lê legendas SRT e VTT e acha a fala do momento', () => {
  const srt = parseSubs('\uFEFF1\r\n00:00:01,500 --> 00:00:03,000\r\n<i>Olá</i>\r\nmundo\r\n\r\n2\r\n00:01:00,000 --> 00:01:02,000\r\nFim')
  expect(srt).toEqual([{ from: 1.5, to: 3, text: 'Olá\nmundo' }, { from: 60, to: 62, text: 'Fim' }])
  expect(lineAt(srt, 2)).toBe('Olá\nmundo'); expect(lineAt(srt, 3)).toBe('')
  expect(parseSubs('WEBVTT\n\nNOTE oi\n\n00:02.000 --> 00:04.000 align:start\nA &amp; B')).toEqual([{ from: 2, to: 4, text: 'A & B' }])
})
it('os controles ajustam dentro dos limites e a pinça curta passa pelos valores', () => {
  expect(turned('volume', 0.5, 0.1)).toBeCloseTo(0.8, 1); expect(turned('volume', 0.5, 1)).toBe(1); expect(turned('volume', 0.5, -1)).toBe(0)
  expect(turned('rate', 1, 0.07)).toBe(1.25); expect(turned('angle', 0, -0.9)).toBe(-75)
  const s = { volume: 0.6 }
  s.volume = KNOBS.volume.tap(s); expect(s.volume).toBe(0); s.volume = KNOBS.volume.tap(s); expect(s.volume).toBe(0.6)
  expect(KNOBS.rate.tap({ rate: 2 })).toBe(0.5); expect(KNOBS.rate.text(1.25)).toBe('1,25×')
})
/** Uma pinça de `ms`, parada ou com movimento. */
function pinch(ms, dx, fps, target = { id: 'v', draggable: true }) {
  const events = [], engine = new GestureEngine((e) => events.push(e.type), () => target)
  let t = 0
  const play = (n, f) => { const c = Math.round((n / 1000) * fps); for (let i = 1; i <= c; i++) engine.update((t += 1000 / fps), [synthHand({ cy: 0.5, cx: 0.5, ...f(i / c) })], 16 / 9) }
  play(1000, () => ({})); play(200, (k) => ({ pinch: k })); play(ms, (k) => ({ pinch: 1, cx: 0.5 - dx * k })); play(200, (k) => ({ pinch: 1 - k, cx: 0.5 - dx })); play(300, () => ({ cx: 0.5 - dx }))
  return events.filter((n) => !/move$|^arm$/.test(n))
}
it.each([15, 30, 60])('pinça sem pressa e parada também escolhe (%i quadros)', (fps) => {
  for (const ms of [100, 300, 600, 1000]) expect(pinch(ms, 0, fps).at(-1), `${ms} ms`).toBe('tap')
  expect(pinch(600, 0.12, fps)).toEqual(['grabstart', 'grabend'])
  expect(pinch(2600, 0, fps)).toEqual(['grabstart', 'grabend'])
  expect(pinch(700, 0, fps, { id: 'v', draggable: true, jog: true })).toEqual(['scrubstart', 'scrubend', 'tap'])
})
