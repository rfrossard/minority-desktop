import { expect, it } from 'vitest'
import { Eyes, NORMAL } from '../src/eyes.js'

/** Uma sequência de [ms, direito, esquerdo] a 30 quadros por segundo; 1 é o olho fechado. leak: quanto o outro olho acompanha. */
function run(list, { eyes, leak = 0.25, step = 33, yaw = 0, noise = 0.03 } = {}) {
  const out = [], e = eyes ?? new Eyes((v) => out.push(v))
  if (eyes) eyes.emit = (v) => out.push(v)
  let t = e.clock ?? 0, r = 0, l = 0, n = 7
  const rand = () => ((n = (n * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * noise
  for (const [ms, a, b] of list) for (let k = 0; k < ms; k += step) {
    const to = [Math.max(a, b * leak), Math.max(b, a * leak)]
    r += (to[0] - r) * 0.7; l += (to[1] - l) * 0.7
    e.update((t += step), { blink: [0.05 + 0.65 * r + rand(), 0.05 + 0.65 * l + rand()], gap: [0.3 * (1 - 0.75 * r) + rand() * 0.1, 0.3 * (1 - 0.75 * l) + rand() * 0.1], yaw })
  }
  e.clock = t
  return { out, e, names: out.map((v) => v.type + (v.side ? `:${v.side}` : '')) }
}
const rest = (ms = 900) => [ms, 0, 0], R = (ms = 220) => [ms, 1, 0], L = (ms = 220) => [ms, 0, 1], B = (ms) => [ms, 1, 1]

it('piscar um olho e manter fechado são comandos diferentes', () => {
  expect(run([rest(), R(), rest()]).names).toEqual(['blink:right'])
  expect(run([rest(), L(), rest()]).names).toEqual(['blink:left'])
  // Cada piscadela vale por si, na hora.
  expect(run([rest(), R(180), [300, 0, 0], R(180), rest()]).names).toEqual(['blink:right', 'blink:right'])
  expect(run([rest(), R(2000), rest()]).names).toEqual(['hold:right', 'holdend:right'])
  expect(run([rest(), L(2000), rest()]).names).toEqual(['hold:left', 'holdend:left'])
})
it('fechar os dois olhos uma vez nunca é comando, por mais ou menos tempo', () => {
  for (const ms of [130, 300, 650, 1200, 3000]) expect(run([rest(), B(ms), rest()]).names).toEqual([])
  expect(run([rest(), [66, 1, 0], B(130), [33, 0, 1], rest()]).names).toEqual([])
})
it('o olho fechado vale até abrir: o outro pode piscar, mas fechar os dois solta', () => {
  expect(run([rest(), R(1200), B(150), R(900), rest()]).names).toEqual(['hold:right', 'holdend:right'])
  expect(run([rest(), R(1200), B(900), R(900), rest()]).names).toEqual(['hold:right', 'holdend:right'])
  const { out } = run([rest(), R(30000), rest()])
  expect(out.map((v) => v.type)).toEqual(['hold', 'holdend'])
  expect(out[1].t - out[0].t).toBeLessThan(20000)
})
it('se o rosto some ou a tela muda, o olho fechado solta', () => {
  const { e, names } = run([rest(), R(1200)]), out = []
  expect(names).toEqual(['hold:right'])
  e.emit = (v) => out.push(v.type)
  e.update((e.clock += 33), null)
  for (let i = 0; i < 30; i++) e.update((e.clock += 33), null)
  expect(out).toEqual(['holdend'])
  const b = run([rest(), L(1200)]).e, more = []
  b.emit = (v) => more.push(v.type); b.reset(); b.reset()
  expect(more).toEqual(['holdend'])
})
it('com o rosto virado não conta', () => {
  expect(run([rest(), R(), rest(), R(1500), rest()], { yaw: 45 }).names).toEqual([])
})
it('piscar os dois olhos duas vezes alterna a tela; uma, três ou muitas não', () => {
  for (const [a, gap, b] of [[130, 150, 130], [200, 250, 160], [300, 200, 300], [130, 380, 200]]) expect(run([rest(), B(a), [gap, 0, 0], B(b), rest()]).names, `${a} ${gap} ${b}`).toEqual(['double'])
  expect(run([rest(), B(150), rest(900), B(150), rest()]).names).toEqual([])
  expect(run([rest(), B(150), [200, 0, 0], B(150), [200, 0, 0], B(150), rest()]).names).toEqual([])
  expect(run([rest(), ...Array.from({ length: 8 }, () => [B(140), [250, 0, 0]]).flat(), rest()]).names).toEqual([])
  expect(run([rest(), B(900), [200, 0, 0], B(150), rest()]).names).toEqual([])
  expect(run([rest(), B(150), [200, 0, 0], B(150), rest()], { step: 66 }).names).toEqual(['double'])
})
it('um olho e depois o outro não viram piscada dupla', () => {
  expect(run([rest(), R(), [200, 0, 0], L(), rest()]).names).toEqual(['blink:right', 'blink:left'])
})
it('com a câmera a 15 quadros por segundo ainda entende', () => {
  expect(run([rest(), R(280), rest()], { step: 66 }).names).toEqual(['blink:right'])
  expect(run([rest(), L(1500), rest()], { step: 66 }).names).toEqual(['hold:left', 'holdend:left'])
})
it('uma piscadela em que o outro olho acompanha bastante ainda vale, sem medir nada', () => {
  for (const leak of [0, 0.3, 0.5, 0.6]) expect(run([rest(), B(150), rest(), B(150), rest(), R(200), rest(), L(1500), rest()], { leak }).names, `${leak}`).toEqual(['blink:right', 'hold:left', 'holdend:left'])
})
it('olhos que quase não mudam na imagem são aprendidos pelas piscadas comuns', () => {
  const out = [], e = new Eyes((v) => out.push(`${v.type}:${v.side}`))
  let t = 0
  const show = (ms, r, l) => { for (const end = t + ms; t < end;) e.update((t += 33), { blink: [0.12 + 0.2 * r, 0.12 + 0.2 * l], gap: [0.2 * (1 - 0.3 * r), 0.2 * (1 - 0.3 * l)], yaw: 0 }) }
  show(1500, 0, 0)
  for (let i = 0; i < 6; i++) { show(150, 1, 1); show(1200, 0, 0) }
  expect(out).toEqual([])
  show(250, 1, 0.3); show(900, 0, 0); show(1200, 0.3, 1); show(900, 0, 0)
  expect(out).toEqual(['blink:right', 'hold:left', 'holdend:left'])
})
it('piscadas comuns com um olho um pouco mais fechado que o outro não comandam', () => {
  for (const k of [0.75, 0.85]) expect(run(Array.from({ length: 12 }, (_, i) => (i % 2 ? [160, 1, k] : rest(700))), {}).names).toEqual([])
})
it('medir pede só um olho e depois o outro, e aprende com quem quase fecha os dois', () => {
  const eyes = new Eyes(() => {}); run([rest()], { eyes })
  const said = []; eyes.emit = (v) => said.push(v); eyes.learn(eyes.clock)
  const { out } = run([rest(500), B(130), rest(300), R(700), rest(500), L(700), rest(500)], { eyes, leak: 0.65 })
  expect(out.map((v) => v.step ?? v.type)).toEqual(['left', 'mapped'])
  expect(said[0].step).toBe('right')
  expect(eyes.leak.right).toBeGreaterThan(NORMAL.leak.right)
  const again = new Eyes(() => {}, JSON.parse(JSON.stringify(eyes.known)))
  expect(run([rest(), R(), rest(), L(180), rest(), B(180), rest(), B(650), rest(), R(1500), rest()], { eyes: again, leak: 0.65 }).names).toEqual(['blink:right', 'blink:left', 'hold:right', 'holdend:right'])
})
it('ao medir, fechar o olho errado não conta', () => {
  const eyes = new Eyes(() => {}); run([rest()], { eyes }); eyes.learn(eyes.clock)
  expect(run([rest(500), L(700), rest(500), R(700), rest(300)], { eyes }).out.map((v) => v.step ?? v.type)).toEqual(['left'])
})
it('quem não fecha um olho só fica sem comandos, em vez de comandos trocados', () => {
  const eyes = new Eyes(() => {}); run([rest()], { eyes }); eyes.learn(eyes.clock)
  run([rest(500), R(700), rest(500), L(700), rest(500)], { eyes, leak: 0.97 })
  expect(eyes.able).toEqual({ right: false, left: false })
  expect(run([rest(), R(), rest(), R(1500), rest()], { eyes, leak: 0.97 }).names).toEqual([])
})
it('quando só um olho se distingue, o outro não vira o comando dele', () => {
  const eyes = new Eyes(() => {}); run([rest()], { eyes }); eyes.learn(eyes.clock)
  run([rest(500), [700, 1, 0.97], rest(500), L(700), rest(500)], { eyes, leak: 0.2 })
  expect(eyes.able).toEqual({ right: false, left: true })
  expect(run([rest(), [220, 1, 0.97], rest(), [1500, 1, 0.97], rest(), L(1500), rest()], { eyes, leak: 0.2 }).names).toEqual(['hold:left', 'holdend:left'])
})
it('medir sem resposta termina sozinho e fica com o padrão', () => {
  const eyes = new Eyes(() => {}); eyes.learn(0)
  const { out } = run([rest(20000)], { eyes })
  expect(out.at(-1)).toMatchObject({ type: 'mapped', heard: 0 })
  expect(eyes.known).toEqual(NORMAL)
})
