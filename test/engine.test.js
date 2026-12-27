import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { GestureEngine } from '../src/engine.js'
import { synthHand } from '../src/synth.js'

const PANEL = { id: 'p', draggable: true }
const ACTIONS = ['tap', 'grabstart', 'zoomstart', 'sweep', 'flip', 'freeze', 'back', 'open', 'close', 'scrubstart', 'reset']

// Gera quadros com ruído parecido com o da webcam. x é a posição como a pessoa se vê.
function rig({ fps = 30, noise = 0.0015, hit = () => PANEL, seed = 7 } = {}) {
  let r = seed
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647 - 0.5) * 2
  const events = []
  const engine = new GestureEngine((e) => events.push(e), hit)
  let t = 0
  const hand = (p) => {
    const h = synthHand({ ...p, cx: 1 - p.x, cy: p.y })
    const jx = rnd() * noise, jy = rnd() * noise
    for (const q of h.image) { q.x += jx + rnd() * noise * 0.5; q.y += jy + rnd() * noise * 0.5 }
    for (const q of h.world) { q.x += rnd() * 0.001; q.y += rnd() * 0.001; q.z += rnd() * 0.002 }
    return h
  }
  const api = {
    events,
    engine,
    names: () => events.map((e) => e.type),
    actions: () => events.filter((e) => ACTIONS.includes(e.type)).map((e) => e.type),
    /** f(k) devolve a lista de mãos; k vai de 0 a 1. */
    play(ms, f) {
      const n = Math.round((ms / 1000) * fps)
      for (let i = 1; i <= n; i++) engine.update((t += 1000 / fps), f(i / n).map(hand), 16 / 9)
      return api
    },
    hold: (ms, ...hands) => api.play(ms, () => hands),
    arm: (p = { x: 0.5, y: 0.5 }) => api.hold(900, p),
  }
  return api
}
const ease = (k) => k * k * (3 - 2 * k)
const at = { x: 0.5, y: 0.5 }

it('dois dedos em V, parados, chamam os olhos uma vez; os outros gestos não', () => {
  const vee = (r) => r.names().filter((n) => n === 'vee').length
  const r = rig().arm().hold(2500, { ...at, vee: 1 })
  expect([vee(r), r.actions()]).toEqual([1, []])
  r.hold(500, at).hold(1200, { ...at, vee: 1 })
  expect(vee(r)).toBe(2)
  for (const pose of [{}, { pinch: 1 }, { pinch: 1, curl: 0.72 }, { curl: 1 }, { ell: 1 }]) expect(vee(rig().arm().hold(1500, { ...at, ...pose }))).toBe(0)
  // Passar pela tela com a mão em V não vale: ela precisa parar.
  expect(vee(rig().arm().play(1200, (k) => [{ x: 0.15 + 0.7 * k, y: 0.5, vee: 1 }]))).toBe(0)
})

describe.each([20, 30, 60])('gestos a %i quadros por segundo', (fps) => {
  it('arma com a palma parada e desarma ao baixar a mão', () => {
    const r = rig({ fps }).arm().hold(600)
    expect(r.names()).toEqual(['arm', 'disarm'])
  })
  it('nada acontece antes de armar', () => {
    const r = rig({ fps })
    r.play(300, () => [{ ...at, pinch: 1 }]).play(250, (k) => [{ x: 0.3 + 0.4 * ease(k), y: 0.5 }]).hold(900, { ...at, curl: 1 })
    expect(r.actions()).toEqual([])
  })
  it('pinça curta seleciona uma vez', () => {
    const r = rig({ fps }).arm().hold(200, { ...at, pinch: 1 }).hold(500, at)
    expect(r.actions()).toEqual(['tap'])
  })
  it.each([['com contato lido de longe', { pinch: 0.76 }], ['com os outros dedos fechados', { pinch: 1, curl: 0.72 }]])('pinça %s segura e solta uma vez', (_n, o) => {
    const r = rig({ fps }).arm().play(300, (k) => [{ ...at, pinch: o.pinch * k, curl: (o.curl ?? 0) * k }]).hold(900, { ...at, ...o }).play(200, (k) => [{ ...at, pinch: o.pinch * (1 - k), curl: (o.curl ?? 0) * (1 - k) }]).hold(400, at)
    expect(r.names().filter((n) => n !== 'grabmove')).toEqual(['arm', 'grabstart', 'grabcancel', 'tap'])
  })
  it('cada mão usa a sua medida: a esquerda, lida de longe, também faz pinça', () => {
    // A esquerda é o espelho da direita e nunca é lida abaixo de 0,4.
    const events = [], engine = new GestureEngine((e) => events.push(e), () => PANEL, { hands: { Left: { pinchClose: 0.55, pinchOpen: 0.75, pinchTight: 0.4 }, Right: { pinchClose: 0.3 } } })
    const right = (o) => ({ ...synthHand({ cx: 0.3, cy: 0.5, ...o }), side: 'Right' })
    const left = (o) => { const h = synthHand({ cx: 0.3, cy: 0.5, ...o }), f = (s) => (p) => ({ ...p, x: s - p.x }); return { image: h.image.map(f(1)), world: h.world.map(f(0)), side: 'Left' } }
    let t = 0
    const play = (ms, f) => { const n = Math.round((ms / 1000) * fps); for (let i = 1; i <= n; i++) engine.update((t += 1000 / fps), f(i / n), 16 / 9) }
    play(1000, () => [right(), left()])
    play(300, (k) => [right(), left({ pinch: 0.62 * k })])
    play(700, () => [right(), left({ pinch: 0.62 })])
    play(300, (k) => [right(), left({ pinch: 0.62 * (1 - k) })])
    play(400, () => [right(), left()])
    expect(events.map((e) => e.type).filter((n) => /^(grab(start|cancel)|tap)$/.test(n))).toEqual(['grabstart', 'grabcancel', 'tap'])
  })
  it('dedos só próximos, ou que se encostam por um instante, não são pinça', () => {
    expect(rig({ fps }).arm().play(300, (k) => [{ ...at, pinch: 0.66 * k }]).hold(800, { ...at, pinch: 0.66 }).hold(300, at).actions()).toEqual([])
    if (fps >= 30) expect(rig({ fps }).arm().hold(30, { ...at, pinch: 1 }).hold(400, at).actions()).toEqual([])
  })
  it('punho fechado e aberto devagar não vira pinça', () => {
    const r = rig({ fps }).arm().play(700, (k) => [{ ...at, curl: k }]).hold(150, { ...at, curl: 1 }).play(600, (k) => [{ ...at, curl: 1 - k }]).hold(400, at)
    expect(r.actions()).toEqual([])
  })
  it('pinça mantida agarra e arrasta', () => {
    const r = rig({ fps }).arm().hold(150, { ...at, pinch: 1 }).play(600, (k) => [{ x: 0.5 + 0.15 * ease(k), y: 0.5, pinch: 1 }]).hold(400, { x: 0.65, y: 0.5 })
    expect(r.actions()).toEqual(['grabstart'])
    const end = r.events.find((e) => e.type === 'grabend')
    // O seletor fica nos dedos, ao lado da palma.
    expect(end.x).toBeCloseTo(0.84, 1)
  })
  it.each([1, -1])('varrer dispara uma vez e ignora a volta (direção %i)', (d) => {
    const r = rig({ fps }).arm()
    r.play(260, (k) => [{ x: 0.5 + d * 0.22 * ease(k), y: 0.5 }]).hold(150, { x: 0.5 + d * 0.22, y: 0.5 })
    r.play(300, (k) => [{ x: 0.5 + d * 0.22 * (1 - ease(k)), y: 0.5 }]).hold(400, at)
    expect(r.actions()).toEqual(['sweep'])
    expect(r.events.find((e) => e.type === 'sweep').dir).toBe(d)
  })
  it('varrer vale mesmo quando a mão sai da imagem', () => {
    const r = rig({ fps }).arm().play(200, (k) => [{ x: 0.5 + 0.3 * k, y: 0.5 }]).hold(600)
    expect(r.actions()).toEqual(['sweep'])
  })
  it('mover o foco em velocidade normal não varre', () => {
    const r = rig({ fps }).arm()
    r.play(700, (k) => [{ x: 0.5 - 0.2 * ease(k), y: 0.5 }]).play(900, (k) => [{ x: 0.3 + 0.4 * ease(k), y: 0.5 }]).hold(300, { x: 0.7, y: 0.5 })
    expect(r.actions()).toEqual([])
  })
  it.each([[0.08, 0.2, 'maior'], [0.2, 0.08, 'menor']])('duas pinças fazem zoom sem selecionar (%f para %f)', (a, b, way) => {
    const two = (d, pinch) => [{ x: 0.5 - d, y: 0.5, pinch }, { x: 0.5 + d, y: 0.5, pinch }]
    const r = rig({ fps }).arm({ x: 0.5 - a, y: 0.5 }).hold(400, ...two(a, 0)).hold(200, ...two(a, 1))
    r.play(600, (k) => two(a + (b - a) * ease(k), 1)).hold(500, ...two(b, 0))
    expect(r.actions()).toEqual(['zoomstart'])
    const { scale } = r.events.find((e) => e.type === 'zoomend')
    way === 'maior' ? expect(scale).toBeGreaterThan(1.8) : expect(scale).toBeLessThan(0.6)
  })
  const L = (x, y, o) => ({ x, y, ell: 1, ...o })
  const flip = { roll: Math.PI }
  it.each([['de cabeça para baixo', flip], ['para cima', {}]])('moldura amplia ao afastar e reduz ao aproximar, com a outra mão %s', (_n, o) => {
    const win = (d) => [L(0.5 - d, 0.55), L(0.5 + d, 0.45, o)]
    for (const [a, b] of [[0.1, 0.24], [0.24, 0.1]]) {
      const r = rig({ fps }).arm({ x: 0.5 - a, y: 0.55 }).hold(500, ...win(a)).play(900, (k) => win(a + (b - a) * ease(k))).hold(700, ...win(b))
      r.play(300, (k) => win(b).map((h) => ({ ...h, ell: 1 - k }))).hold(500, { x: 0.5 - b, y: 0.55 })
      expect(r.actions()).toEqual(['zoomstart'])
      const { scale, frame } = r.events.find((e) => e.type === 'zoomend')
      expect(frame).toBe(true)
      b > a ? expect(scale).toBeGreaterThan(1.7) : expect(scale).toBeLessThan(0.6)
    }
  })
  it('levantar as duas mãos já em moldura arma e amplia', () => {
    const win = (d) => [L(0.5 - d, 0.55), L(0.5 + d, 0.45, flip)]
    const r = rig({ fps }).hold(1100, ...win(0.1)).play(800, (k) => win(0.1 + 0.1 * ease(k)))
    expect(r.actions()).toEqual(['zoomstart'])
  })
  it('uma mão em L, ou a outra aberta, não faz moldura', () => {
    const one = rig({ fps }).arm().hold(600, L(0.5, 0.5)).play(600, (k) => [L(0.5 + 0.15 * ease(k), 0.5)]).hold(300, L(0.65, 0.5))
    const mixed = rig({ fps }).arm({ x: 0.4, y: 0.5 }).hold(900, L(0.4, 0.5), { x: 0.62, y: 0.5 })
    expect([one.actions(), mixed.actions()]).toEqual([[], []])
  })
  it('uma falha curta não desfaz a moldura', () => {
    const win = [L(0.38, 0.55), L(0.62, 0.45, flip)]
    const r = rig({ fps }).arm({ x: 0.38, y: 0.55 }).hold(500, ...win).hold(100, win[0]).hold(400, ...win)
    expect(r.actions()).toEqual(['zoomstart'])
  })
  // Pulso fixo, palma para o lado. roll positivo cai para a esquerda de quem olha a tela.
  const side = (roll, o) => ({ x: 0.5, y: 0.65, onWrist: true, yaw: 1.4, roll, ...o })
  it.each([[1, -1], [-1, 1]])('mão de lado que cai vira a página uma vez (%i)', (s, dir) => {
    const r = rig({ fps }).arm().hold(500, side(0)).play(280, (k) => [side(s * 1.35 * ease(k))]).hold(500, side(s * 1.35))
    r.play(350, (k) => [side(s * 1.35 * (1 - ease(k)))]).hold(400, side(0))
    expect(r.actions()).toEqual(['flip'])
    expect(r.events.find((e) => e.type === 'flip').dir).toBe(dir)
    expect(r.engine.armed).toBe(true)
  })
  it('duas quedas seguidas viram duas páginas', () => {
    const r = rig({ fps }).arm().hold(400, side(0))
    for (let i = 0; i < 2; i++) r.play(250, (k) => [side(1.35 * ease(k))]).hold(200, side(1.35)).play(300, (k) => [side(1.35 * (1 - ease(k)))]).hold(300, side(0))
    expect(r.actions()).toEqual(['flip', 'flip'])
  })
  it('de lado sem cair, cair devagar, cair com a palma de frente ou baixar o braço não viram a página', () => {
    const still = rig({ fps }).arm().hold(1500, side(0)).play(300, (k) => [side(0.5 * ease(k))]).play(300, (k) => [side(0.5 * (1 - ease(k)))])
    const slow = rig({ fps }).arm().hold(500, side(0)).play(3500, (k) => [side(1.35 * k)])
    const front = rig({ fps }).arm().play(280, (k) => [side(1.35 * ease(k), { yaw: 0 })]).hold(400, side(1.35, { yaw: 0 }))
    const arm = rig({ fps }).arm().hold(500, side(0)).play(300, (k) => [side(1.35 * ease(k), { y: 0.65 + 0.33 * ease(k) })]).hold(700)
    for (const r of [still, slow, front, arm]) expect(r.actions()).toEqual([])
  })
  const fist = (o) => ({ ...at, curl: 1, ...o })
  const close = (r) => r.play(200, (k) => [{ ...at, curl: k }])
  it('punho parado congela uma vez, e outro punho repete', () => {
    const r = close(rig({ fps }).arm()).hold(1500, fist()).play(200, (k) => [fist({ curl: 1 - k })]).hold(300, at)
    expect(r.actions()).toEqual(['freeze'])
    close(r).hold(900, fist()).hold(300, at)
    expect(r.actions()).toEqual(['freeze', 'freeze'])
  })
  it('a mão que treme um pouco ainda congela', () => {
    const r = close(rig({ fps }).arm()).play(1200, (k) => [fist({ x: 0.5 + 0.008 * Math.sin(k * 40) })])
    expect(r.actions()).toEqual(['freeze'])
  })
  it.each([1, -1])('punho puxado para o lado volta uma vez, sem congelar nem varrer (%i)', (d) => {
    const r = close(rig({ fps }).arm()).hold(200, fist()).play(400, (k) => [fist({ x: 0.5 + d * 0.22 * ease(k) })]).hold(1200, fist({ x: 0.5 + d * 0.22 }))
    r.hold(200, { x: 0.5 + d * 0.22, y: 0.5 }).play(500, (k) => [{ x: 0.5 + d * 0.22 * (1 - ease(k)), y: 0.5 }]).hold(300, at)
    expect(r.actions()).toEqual(['back'])
  })
  it.each([['como uma chave, para a direita', { roll: -1.1 }], ['como uma chave, para a esquerda', { roll: 1.1 }], ['mostrando o lado da mão', { yaw: 1.3 }], ['mostrando o outro lado', { yaw: -1.3 }]])('punho girado %s fecha uma vez', (_n, to) => {
    const pose = (k) => [fist(Object.fromEntries(Object.entries(to).map(([n, v]) => [n, v * k])))]
    const r = close(rig({ fps }).arm()).hold(200, fist()).play(400, (k) => pose(ease(k))).hold(700, ...pose(1)).play(400, (k) => pose(1 - ease(k))).hold(100, fist()).hold(500, at)
    expect(r.actions()).toEqual(['close'])
    // Devagar, ou logo depois de congelar, também vale.
    const slow = close(rig({ fps }).arm()).hold(900, fist()).play(700, (k) => pose(k)).hold(400, ...pose(1))
    expect(slow.actions()).toEqual(['freeze', 'close'])
  })
  it('puxar ou baixar o braço inclina o punho, mas não fecha', () => {
    // O antebraço gira em torno do cotovelo, três palmas abaixo.
    const arm = (a) => [fist({ x: 0.5 + (0.6 * Math.sin(a)) / (16 / 9), y: 0.5 + 0.6 * (1 - Math.cos(a)), roll: -a })]
    const pull = close(rig({ fps }).arm()).hold(200, fist()).play(400, (k) => arm(0.62 * ease(k))).hold(300, ...arm(0.62))
    const drop = close(rig({ fps }).arm()).hold(200, fist()).play(500, (k) => arm(1.5 * ease(k))).hold(800)
    expect(pull.actions()).toEqual(['back'])
    expect(drop.actions()).not.toContain('close')
  })
  it('um punho que balança pouco congela, não fecha', () => {
    const r = close(rig({ fps }).arm()).play(1200, (k) => [fist({ roll: 0.2 * Math.sin(k * 9), yaw: 0.2 * Math.sin(k * 7) })])
    expect(r.actions()).toEqual(['freeze'])
  })
  it('punho parado que depois puxa congela e então volta', () => {
    const r = close(rig({ fps }).arm()).hold(900, fist()).play(400, (k) => [fist({ x: 0.5 + 0.22 * ease(k) })]).hold(300, fist({ x: 0.72 }))
    expect(r.actions()).toEqual(['freeze', 'back'])
  })
  it('fechar a mão de passagem, baixar o punho ou andar devagar com ele não faz nada', () => {
    const brief = close(rig({ fps }).arm()).hold(200, fist()).hold(500, at)
    const lower = close(rig({ fps }).arm()).play(400, (k) => [fist({ y: 0.5 + 0.35 * ease(k), x: 0.5 + 0.03 * k })]).hold(600)
    const slow = close(rig({ fps }).arm()).play(1800, (k) => [fist({ x: 0.5 + 0.25 * k })]).hold(300, { x: 0.75, y: 0.5 })
    expect([brief, lower, slow].map((r) => r.actions())).toEqual([[], [], []])
  })
})

it('uma falha curta do rastreamento não solta o painel', () => {
  const r = rig().arm().hold(600, { ...at, pinch: 1 }).hold(200).hold(400, { ...at, pinch: 1 })
  expect(r.names().filter((n) => n.startsWith('grab') && n !== 'grabmove')).toEqual(['grabstart'])
})

it('perder a mão solta o painel e desarma', () => {
  const r = rig().arm().hold(600, { ...at, pinch: 1 }).hold(600)
  expect(r.names().slice(-2)).toEqual(['grabend', 'disarm'])
})

it('mão caída não arma, nem com a palma aberta', () => {
  expect(rig().hold(3000, { ...at, roll: Math.PI / 2 }).names()).toEqual([])
})

it('pinça sem alvo não seleciona nada', () => {
  expect(rig({ hit: () => null }).arm().hold(200, { ...at, pinch: 1 }).hold(400, at).actions()).toEqual([])
})

// Pontos lidos pelo MediaPipe em uma foto real de mão relaxada (imagem de teste do MediaPipe),
// movida pela tela: parada, varre para um lado, volta, varre para o outro, volta e some.
describe('mão real', () => {
  const frames = JSON.parse(readFileSync(new URL('./mao-real.json', import.meta.url)))
  const replay = (options) => {
    const events = []
    const engine = new GestureEngine((e) => events.push(e), () => PANEL, options)
    frames.forEach((hands, i) => engine.update((i * 1000) / 30, hands, 16 / 9))
    return events.filter((e) => !e.type.endsWith('move')).map((e) => (e.dir ? `${e.type}${e.dir}` : e.type))
  }
  it('relaxada, com o polegar no indicador, não arma', () => expect(replay()).toEqual([]))
  it('se já armada, varre para os dois lados e nunca vira pinça', () =>
    expect(replay({ armThumb: 0 })).toEqual(['arm', 'sweep1', 'sweep-1', 'disarm']))
})

it('movimentos aleatórios nunca deixam painel preso nem repetem o começo de um gesto', () => {
  for (let seed = 1; seed <= 40; seed++) {
    let r = seed * 7919
    const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647
    const rigged = rig({ seed })
    for (let i = 0; i < 60; i++) {
      const hands = Array.from({ length: Math.floor(rnd() * 3) }, () => ({ x: rnd(), y: rnd(), curl: rnd() > 0.7 ? 1 : 0, pinch: rnd() > 0.6 ? 1 : 0 }))
      rigged.hold(60 + rnd() * 500, ...hands)
    }
    rigged.hold(1000)
    let held = 0, zoom = 0
    for (const { type } of rigged.events) {
      if (type === 'grabstart') held++
      if (type === 'grabend' || type === 'grabcancel') held--
      if (type === 'zoomstart') zoom++
      if (type === 'zoomend') zoom--
      expect(held).toBeGreaterThanOrEqual(0)
      expect(held).toBeLessThanOrEqual(2)
      expect(zoom === 0 || zoom === 1).toBe(true)
    }
    expect([held, zoom, rigged.engine.armed]).toEqual([0, 0, false])
  }
})

describe.each([20, 30, 60])('gestos com as duas mãos a %i quadros por segundo', (fps) => {
  const two = (gap, extra = {}) => [{ x: 0.5 - gap / 2, y: 0.5, ...extra }, { x: 0.5 + gap / 2, y: 0.5, ...extra }]
  const ready = (gap) => rig({ fps }).hold(1100, ...two(gap))
  it('juntas e depois separadas abrem; juntar as mãos não faz nada', () => {
    const r = ready(0.26).play(450, (k) => two(0.26 + 0.4 * ease(k))).hold(1200, ...two(0.66)).play(450, (k) => two(0.66 - 0.4 * ease(k))).hold(400, ...two(0.26))
    expect(r.actions()).toEqual(['open'])
  })
  it('devagar também abre', () => expect(ready(0.26).play(1100, (k) => two(0.26 + 0.42 * k)).hold(300, ...two(0.68)).actions()).toEqual(['open']))
  it('mover só uma das mãos não abre nem fecha', () => {
    const one = (g) => [{ x: 0.3, y: 0.5 }, { x: 0.3 + g, y: 0.5 }]
    const r = rig({ fps }).hold(1100, ...one(0.26)).play(900, (k) => one(0.26 + 0.35 * ease(k))).hold(1000, ...one(0.61)).play(900, (k) => one(0.61 - 0.35 * ease(k))).hold(500, ...one(0.26))
    expect(r.actions()).toEqual([])
  })
  it('com um vídeo aberto, a pinça e um movimento curto passam o tempo; ao soltar, para', () => {
    for (const x of [0.5, 0.12, 0.88]) {
      const events = [], engine = new GestureEngine((e) => events.push(e), () => ({ id: 'v', draggable: true, jog: true }))
      let t = 0
      const play = (ms, f) => { const n = Math.round((ms / 1000) * fps); for (let i = 1; i <= n; i++) engine.update((t += 1000 / fps), [synthHand({ cy: 0.5, ...f(i / n) })], 16 / 9) }
      const cx = 0.5 + (0.5 - x) * 0.7
      play(1000, () => ({ cx })); play(400, (k) => ({ cx, pinch: Math.min(1, k * 2) }))
      play(400, (k) => ({ cx: cx - 0.09 * k, pinch: 1 })); play(300, () => ({ cx: cx - 0.09, pinch: 1 }))
      const right = events.filter((e) => e.type === 'scrubmove').at(-1).offset
      play(500, (k) => ({ cx: cx - 0.09 + 0.18 * k, pinch: 1 })); play(200, () => ({ cx: cx + 0.09, pinch: 1 }))
      const left = events.filter((e) => e.type === 'scrubmove').at(-1).offset
      play(300, () => ({ cx: cx + 0.09 }))
      expect(right).toBeGreaterThan(0.55); expect(left).toBeLessThan(-0.55)
      expect(events.map((e) => e.type).filter((n) => !/move$|^arm$/.test(n))).toEqual(['scrubstart', 'scrubend'])
    }
  })
  it('a segunda mão aberta não mexe em uma cena agarrada', () => {
    const h = (x) => [{ x: 0.35, y: 0.5, pinch: 1 }, { x, y: 0.5 }]
    const r = rig({ fps }).arm({ x: 0.35, y: 0.5 }).hold(600, h(0)[0]).hold(500, ...h(0.7)).play(700, (k) => h(0.7 - 0.2 * ease(k)))
    expect(r.actions()).toEqual(['grabstart'])
  })
  it('girar as duas pinças como um volante informa o ângulo', () => {
    const turn = (a) => [-1, 1].map((s) => ({ x: 0.5 + s * 0.18 * Math.cos(a), y: 0.5 + s * 0.32 * Math.sin(a), pinch: 1 }))
    const r = rig({ fps }).hold(1100, ...turn(0).map((h) => ({ ...h, pinch: 0 }))).hold(300, ...turn(0)).play(700, (k) => turn(0.6 * ease(k)))
    const last = r.events.filter((e) => e.type === 'zoommove').at(-1)
    expect(last.roll).toBeGreaterThan(25)
    expect(last.scale).toBeCloseTo(1, 0)
  })
})

it('agarrar informa giro do pulso e profundidade da mão', () => {
  const r = rig().arm().hold(600, { ...at, pinch: 1 }).play(800, (k) => [{ ...at, pinch: 1, roll: 0.5 * k, scale: 2.2 + 0.8 * k }]).hold(500, { ...at, pinch: 1, roll: 0.5, scale: 3 })
  const e = r.events.filter((x) => x.type === 'grabmove').at(-1)
  expect(Math.abs(e.roll)).toBeGreaterThan(15)
  expect(e.depth).toBeGreaterThan(1.15)
})

describe.each([20, 30, 60])('ligar o controle a %i quadros por segundo', (fps) => {
  const make = (o) => {
    const events = [], engine = new GestureEngine((e) => events.push(e.type), () => ({ id: 'v', draggable: true }), o)
    let t = 0
    const play = (ms, f) => { const n = Math.round((ms / 1000) * fps); for (let i = 1; i <= n; i++) engine.update((t += 1000 / fps), f ? [synthHand({ cx: 0.5, cy: 0.5, ...f(i / n) })] : [], 16 / 9) }
    return { events, engine, play }
  }
  const open = () => ({}), relaxed = () => ({ curl: 0.35, yaw: 0.7 })
  it('ligado uma vez, continua: baixar e levantar a mão não pede a palma de novo', () => {
    const { events, play } = make({ keepMs: 120000 })
    play(900, open); play(5000); play(600, relaxed); play(400, open); play(200, () => ({ pinch: 1 })); play(300, open)
    expect(events).toEqual(['arm', 'tap'])
  })
  it('sem mãos pelo tempo escolhido, descansa e volta a pedir a palma', () => {
    const { events, play } = make({ keepMs: 2000 })
    play(900, open); play(3000); play(500, relaxed); play(200, (k) => ({ pinch: 1 })); play(200, open)
    expect(events).toEqual(['arm', 'disarm'])
  })
  it('mão que só passa correndo pela imagem não entra', () => {
    const { events, engine, play } = make({ keepMs: 120000 })
    play(900, open); play(3000); play(300, (k) => ({ cx: 0.95 - 0.9 * k }))
    expect(engine.view(0).hands.some((h) => h.active)).toBe(false)
    expect(events).toEqual(['arm'])
  })
  it('em telas de botões, levantar a mão basta', () => {
    const { events, play } = make({ auto: true, keepMs: Infinity })
    play(500, relaxed); expect(events).toEqual(['arm'])
  })
  it('apresentando, gesticular não passa slides; a pinça de frente e quieta passa', () => {
    const { events, play } = make({ auto: true, keepMs: Infinity, calm: true })
    play(600, open)
    // Fala com as mãos: anda, junta os dedos de lado, varre, fecha o punho.
    for (let i = 0; i < 6; i++) { play(350, (k) => ({ cx: 0.35 + 0.3 * k, pinch: k > 0.5 ? 1 : 0 })); play(350, (k) => ({ cx: 0.65 - 0.3 * k, pinch: k < 0.5 ? 1 : 0 })) }
    play(500, (k) => ({ yaw: 1.2 * k })); play(300, () => ({ yaw: 1.2, pinch: 1 })); play(500, (k) => ({ yaw: 1.2 * (1 - k) }))
    play(250, (k) => ({ cx: 0.8 - 0.6 * k })); play(300, () => ({ cx: 0.2 }))
    expect(events.filter((n) => !/move$/.test(n))).toEqual(['arm'])
    play(600, () => ({ cx: 0.2 })); play(200, () => ({ cx: 0.2, pinch: 1 })); play(300, () => ({ cx: 0.2 }))
    expect(events.filter((n) => !/move$/.test(n))).toEqual(['arm', 'tap'])
  })
})

describe('girar a mão com um vídeo aberto', () => {
  const film = { id: 'filme', draggable: true, jog: true }
  const up = { x: 0.5, y: 0.6, onWrist: true }
  const start = (dial = film) => { const r = rig().arm(up); r.engine.o.dial = dial; r.events.length = 0; return r }
  it('gira para a direita, avança; no meio, solta', () => {
    const r = start().hold(400, up).play(300, (k) => [{ ...up, roll: -0.7 * k }]).hold(700, { ...up, roll: -0.7 }).play(300, (k) => [{ ...up, roll: -0.7 * (1 - k) }]).hold(500, up)
    const names = r.names().filter((n) => n !== 'scrubmove')
    expect(names).toEqual(['scrubstart', 'scrubend'])
    expect(r.events.find((e) => e.type === 'scrubend').far).toBeGreaterThan(0.6)
    expect(r.events.find((e) => e.type === 'scrubstart').target).toBe(film)
  })
  it('para a esquerda, volta', () => {
    const r = start().hold(400, up).play(300, (k) => [{ ...up, roll: 0.7 * k }]).hold(500, { ...up, roll: 0.7 })
    expect(r.events.filter((e) => e.type === 'scrubmove').at(-1).offset).toBeLessThan(-0.6)
  })
  it('sem vídeo aberto, girar não faz nada', () => {
    expect(start(null).hold(400, up).play(300, (k) => [{ ...up, roll: -0.7 * k }]).hold(600, { ...up, roll: -0.7 }).names()).toEqual([])
  })
  it('mão que chega torta, balança pouco ou se desloca não mexe no vídeo', () => {
    expect(start().hold(400, up).play(1500, (k) => [{ ...up, roll: 0.3 * Math.sin(k * 12) }]).names()).toEqual([])
    expect(start().hold(400, up).play(500, (k) => [{ ...up, x: 0.5 + 0.25 * k, roll: -0.7 * k }]).hold(400, { ...up, x: 0.75, roll: -0.7 }).names().filter((n) => /scrub/.test(n))).toEqual([])
const crooked = rig().hold(100, { ...up, roll: -0.7 }); crooked.engine.o.dial = film
    expect(crooked.hold(2000, { ...up, roll: -0.7 }).names().filter((n) => /scrub/.test(n))).toEqual([])
  })
  it('punho girado continua fechando, com o vídeo aberto', () => {
    const r = start().hold(400, { ...up, curl: 1 }).play(300, (k) => [{ ...up, curl: 1, roll: -1.1 * k }]).hold(300, { ...up, curl: 1, roll: -1.1 })
    expect(r.names()).toEqual(['close'])
  })
  it('se a mão sai no meio, o vídeo é solto', () => {
    const r = start().hold(400, up).play(300, (k) => [{ ...up, roll: -0.7 * k }]).hold(400, { ...up, roll: -0.7 }).play(900, () => [])
    expect(r.names().filter((n) => /scrub(start|end)/.test(n))).toEqual(['scrubstart', 'scrubend'])
  })
})

describe('rearrumar, arrastar e mudar de página', () => {
  const two = (curl, o = {}) => [{ x: 0.3, y: 0.5, curl, ...o }, { x: 0.7, y: 0.5, curl }]
  it.each([20, 30, 60])('dois punhos fechados rearrumam uma vez, sem congelar nem fechar (%i quadros)', (fps) => {
    const r = rig({ fps }).hold(1200, ...two(0)).play(250, (k) => two(k)).hold(1800, ...two(1)).play(250, (k) => two(1 - k)).hold(500, ...two(0))
    expect(r.actions()).toEqual(['reset'])
  })
  it('abrir uma das mãos antes não deixa a outra congelar', () => {
    const r = rig().hold(1200, ...two(0)).play(250, (k) => two(k)).hold(200, ...two(1)).play(200, (k) => two(1, { curl: 1 - k })).hold(900, ...two(1, { curl: 0 }))
    expect(r.actions()).toEqual([])
  })
  it('um punho só continua congelando', () => {
    expect(rig().hold(1200, ...two(0)).play(250, (k) => two(k, { curl: 0 })).hold(900, ...two(1, { curl: 0 })).actions()).toEqual(['freeze'])
  })
  it('ao arrastar, o conteúdo anda menos que a mão e não salta no começo', () => {
    const r = rig().arm().hold(200, { ...at, pinch: 1 }).play(700, (k) => [{ x: 0.5 + 0.2 * k, y: 0.5, pinch: 1 }]).hold(200, { x: 0.7, y: 0.5, pinch: 1 })
    const moves = r.events.filter((e) => e.type === 'grabmove'), last = moves.at(-1)
    expect(Math.abs(moves[0].dx)).toBeLessThan(0.02)
    expect(last.dx).toBeGreaterThan(0.1)
    expect(last.dx).toBeLessThan((last.x - 0.5) * 0.66)
  })
  it('uma varrida mais calma muda de página; em Firme, não', () => {
    const go = (page) => { const r = rig().arm(); r.engine.o.page = page; return r.play(360, (k) => [{ x: 0.5 + 0.2 * ease(k), y: 0.5 }]).hold(300, { x: 0.7, y: 0.5 }).actions() }
    expect(go(1)).toEqual(['sweep'])
    expect(go(1.25)).toEqual([])
  })
})

describe('pinça na parede', () => {
  const WALL = { id: 'space', draggable: true }, item = { id: 'carro', draggable: true, carry: WALL }
  const run = (f, fps = 30, item_ = item) => { const r = rig({ fps, hit: () => item_ }).arm(); f(r); return r.events.filter((e) => /^(tap|grab(start|end|cancel))$/.test(e.type)).map((e) => `${e.type}:${e.target.id}`) }
  const pinch = (dx, ms, hold = 0) => (r) => r.play(120, (k) => [{ ...at, pinch: k }]).hold(hold + 1, { ...at, pinch: 1 }).play(ms, (k) => [{ x: 0.5 + dx * k, y: 0.5, pinch: 1 }]).play(100, (k) => [{ x: 0.5 + dx, y: 0.5, pinch: 1 - k }]).hold(400, { x: 0.5 + dx, y: 0.5 })
  it.each([20, 30, 60])('a mão que anda um pouco na pinça rápida ainda abre o conteúdo (%i quadros)', (fps) => {
    for (const dx of [0, 0.02, -0.03]) expect(run(pinch(dx, 180), fps).at(-1)).toBe('tap:carro')
  })
  it.each([1, -1])('a pinça que sai andando move a parede, não a peça (direção %i)', (d) => {
    expect(run(pinch(d * 0.1, 400))).toEqual(['grabstart:space', 'grabend:space'])
  })
  it('parada um instante, a pinça pega a peça', () => {
    expect(run(pinch(0.12, 500, 900))).toEqual(['grabstart:carro', 'grabend:carro'])
  })
  it('com a mira presa, dedos quase juntos já valem', () => {
    const near = (r) => r.play(300, (k) => [{ ...at, pinch: 0.7 * k }]).hold(200, { ...at, pinch: 0.7 }).hold(400, at)
    expect(run(near)).toEqual(['tap:carro'])
  })
})

describe('pinça em um botão', () => {
  const button = (el) => ({ id: 'button', el, draggable: false })
  it.each([150, 700, 1500])('vale com %i ms de pinça', (ms) => {
    const r = rig({ hit: () => button('a') }).arm().hold(ms, { ...at, pinch: 1 }).hold(400, at)
    expect(r.actions()).toEqual(['tap'])
  })
  it('a mão que treme mas fica no botão ainda vale; a que sai dele desiste', () => {
    const go = (hit, to) => rig({ hit }).arm().hold(200, { ...at, pinch: 1 }).play(500, (k) => [{ x: 0.5 + to * k, y: 0.5, pinch: 1 }]).hold(400, { x: 0.5 + to, y: 0.5 }).actions()
    expect(go(() => button('a'), 0.05)).toEqual(['tap'])
    expect(go((x) => button(x < 0.62 ? 'a' : 'b'), 0.15)).toEqual([])
  })
})

describe('som em uma mão, avanço na outra', () => {
  const film = { id: 'v', draggable: true, jog: true }
  // A mão simulada, de palma para a tela, é a esquerda; espelhada, é a direita.
  const mirror = (h) => ({ image: h.image.map((p) => ({ ...p, x: 2 * h.image[0].x - p.x })), world: h.world.map((p) => ({ ...p, x: -p.x })) })
  const run = (steps, { flip, options = { loud: true } } = {}) => {
    const events = [], engine = new GestureEngine((e) => events.push(e), () => film, options)
    let t = 0
    for (const [ms, f] of steps) { const n = Math.round(ms / 33); for (let i = 1; i <= n; i++) { const h = synthHand({ cx: 0.5, cy: 0.5, ...f(i / n) }); engine.update((t += 33), [flip ? mirror(h) : h], 16 / 9) } }
    return events
  }
  const lift = [[1000, () => ({})], [150, (k) => ({ pinch: k })], [700, (k) => ({ pinch: 1, cy: 0.5 - 0.12 * k })], [200, (k) => ({ pinch: 1 - k, cy: 0.38 })], [300, () => ({ cy: 0.38 })]]
  const kinds = (ev) => ev.map((e) => e.type).filter((n) => /start$|end$/.test(n))
  it('a esquerda para cima aumenta o som', () => {
    const ev = run(lift)
    expect(kinds(ev)).toEqual(['soundstart', 'soundend'])
    expect(ev.filter((e) => e.type === 'soundmove').at(-1).by).toBeGreaterThan(0.25)
  })
  it('a direita continua no avanço', () => expect(kinds(run(lift, { flip: true }))).toEqual(['scrubstart', 'scrubend']))
  it('a escolha pode ser trocada ou desligada', () => {
    expect(kinds(run(lift, { flip: true, options: { loud: true, soundHand: 'right' } }))).toEqual(['soundstart', 'soundend'])
    expect(kinds(run(lift, { options: { loud: false } }))).toEqual(['scrubstart', 'scrubend'])
  })
  it('girar a mão do som mexe no som', () => {
    const spin = [[1200, () => ({ onWrist: true })], [300, (k) => ({ onWrist: true, roll: 0.7 * k })], [600, () => ({ onWrist: true, roll: 0.7 })], [300, (k) => ({ onWrist: true, roll: 0.7 * (1 - k) })], [600, () => ({ onWrist: true })]]
    const go = (flip) => { const events = [], engine = new GestureEngine((e) => events.push(e), () => film, { loud: true, dial: film }); let t = 0; for (const [ms, f] of spin) { const n = Math.round(ms / 33); for (let i = 1; i <= n; i++) { const h = synthHand({ cx: 0.5, cy: 0.6, ...f(i / n) }); engine.update((t += 33), [flip ? mirror(h) : h], 16 / 9) } } return kinds(events) }
    expect(go(false)).toEqual(['soundstart', 'soundend'])
    expect(go(true)).toEqual(['scrubstart', 'scrubend'])
  })
})

describe('seletor entre os dedos', () => {
  const A = { id: 'a', draggable: true }, B = { id: 'b', draggable: true }
  it('fica entre as pontas do polegar e do indicador, com qualquer uma das mãos', () => {
    for (const flip of [false, true]) {
      const e = new GestureEngine(() => {}, () => A, { zone: { x0: 0, x1: 1, y0: 0, y1: 1 } })
      const h = synthHand({ cx: 0.5, cy: 0.55 })
      if (flip) for (const [k, c] of [['image', 1], ['world', 0]]) h[k] = h[k].map((p) => ({ ...p, x: c - p.x }))
      let v
      for (let i = 0; i < 30; i++) v = e.update(i * 33, [h], 16 / 9).hands[0]
      expect(v.x).toBeCloseTo(1 - (h.image[4].x + h.image[8].x) / 2, 2)
      expect(v.y).toBeCloseTo((h.image[4].y + h.image[8].y) / 2, 2)
    }
  })
  it('prende no alvo antes de a pinça fechar, e os dedos se mexendo não trocam o alvo', () => {
    // A divisa entre os dois alvos fica logo ao lado do seletor: fechar os dedos o leva para o outro lado.
    let x0 = 0
    const r = rig({ hit: (x) => (x > x0 ? A : B) }).arm()
    x0 = r.engine.view(0).hands[0].x - 0.012
    r.play(500, (k) => [{ ...at, pinch: k }])
    expect(r.engine.view(0).hands[0].x).toBeLessThan(x0)
    r.hold(300, at)
    expect(r.events.filter((e) => e.type === 'tap').map((e) => e.target.id)).toEqual(['a'])
  })
  it('a mira solta quando a mão vai para outro lugar', () => {
    const r = rig().arm().play(400, (k) => [{ ...at, pinch: 0.62 * k }])
    const lock = () => r.engine.view(0).hands[0].lock
    const first = lock()
    expect(first).not.toBeNull()
    r.play(500, (k) => [{ x: 0.5 + 0.12 * k, y: 0.5, pinch: 0.62 }])
    expect(lock().x - first.x).toBeGreaterThan(0.1)
    r.hold(300, { x: 0.62, y: 0.5 })
    expect(lock()).toBeNull()
  })
})

describe('indicador nos slides', () => {
  const run = (f, o = {}) => { const r = rig(); Object.assign(r.engine.o, { point: true, auto: true, calm: true, keepMs: Infinity }, o); f(r.arm()); return r.events.filter((e) => ['point', 'tap', 'grabstart', 'sweep', 'flip', 'freeze', 'close', 'scrubstart'].includes(e.type)).map((e) => (e.type === 'point' ? e.dir : e.type)) }
  // Na mão simulada, girar para um lado deita o indicador para o outro na imagem espelhada.
  const to = (dir, o) => ({ ...at, point: 1, roll: -1.45 * dir, ...o })
  it.each([true, false])('para a direita avança, para a esquerda volta, uma vez por sinal (calmo: %s)', (calm) => {
    expect(run((r) => r.hold(1500, to(1)).hold(400, { ...at, point: 1 }).hold(500, to(-1)).hold(400, at).hold(500, to(-1)).hold(400, at), { calm })).toEqual([1, -1, -1])
  })
  it.each([[false, 1], [false, -1], [true, 1], [true, -1]])('qualquer mão aponta para os dois lados, mesmo só inclinando o dedo (espelhada: %s, lado %i)', (flip, dir) => {
    // Para fora o pulso vira pouco: 45 graus e a palma um pouco de lado bastam.
    for (const lean of [0.79, 1.45]) for (const yaw of [-0.5, 0, 0.5]) {
      const events = [], e = new GestureEngine((v) => v.type === 'point' && events.push(v.dir), () => null, { point: true, auto: true, calm: true, keepMs: Infinity })
      let t = 0
      const show = (ms, pose) => { for (const end = t + ms; t < end;) { const h = synthHand({ cx: 0.5, cy: 0.5, ...pose }); if (flip) { h.image = h.image.map((p) => ({ ...p, x: 1 - p.x })); h.world = h.world.map((p) => ({ ...p, x: -p.x })) } e.update((t += 33), [h], 16 / 9) } }
      const roll = (flip ? 1 : -1) * dir * lean
      show(500, { point: 1 }); show(900, { point: 1, roll, yaw }); show(400, { point: 1 }); show(700, { point: 1, roll, yaw })
      expect(events, `${lean} ${yaw}`).toEqual([dir, dir])
    }
  })
  it('erguer o dedo com uma leve inclinação, ou passar inclinado sem parar, não troca de slide', () => {
    for (const roll of [-0.4, 0.4]) expect(run((r) => r.hold(1500, { ...at, point: 1, roll }))).toEqual([])
    expect(run((r) => r.hold(200, { ...at, point: 1, roll: 0.79 }).hold(500, { ...at, point: 1 }))).toEqual([])
  })
  it('a mão real gravada, aberta e em pinça, nunca aponta', () => {
    const frames = JSON.parse(readFileSync(new URL('./mao-real.json', import.meta.url))), got = []
    const e = new GestureEngine((v) => got.push(v.type), () => null, { point: true, auto: true, calm: true })
    frames.forEach((f, i) => e.update(i * 33, f, 16 / 9))
    expect(got).not.toContain('point')
  })
  it('vale para quem só levanta a mão já apontando', () => {
    const r = rig()
    Object.assign(r.engine.o, { point: true, auto: true, calm: true })
    r.hold(600, to(1))
    expect(r.events.filter((e) => e.type === 'point')).toHaveLength(1)
  })
  it('dedo para cima, mão aberta, punho, pinça e passagem rápida não valem', () => {
    for (const pose of [{ point: 1 }, {}, { roll: 1.45 }, { curl: 1, roll: 1.45 }, { pinch: 1, roll: 1.45 }, { vee: 1, roll: 1.45 }]) expect(run((r) => r.hold(900, { ...at, ...pose })).filter((n) => typeof n === 'number'), JSON.stringify(pose)).toEqual([])
    expect(run((r) => r.hold(120, to(1)).hold(400, at))).toEqual([])
    expect(run((r) => r.hold(900, to(1)), { point: false })).toEqual([])
  })
})

describe('verso da notícia', () => {
  const button = (el, act) => ({ id: 'button', el, act, draggable: false })
  it('levar a mão depressa até o botão não troca de página', () => {
    const go = (turns) => { const r = rig({ hit: () => button('a') }); r.engine.o.turns = turns; return r.arm({ x: 0.3, y: 0.5 }).play(300, (k) => [{ x: 0.3 + 0.4 * ease(k), y: 0.5 + 0.1 * k }]).hold(500, { x: 0.7, y: 0.6 }).hold(300, { x: 0.7, y: 0.6, pinch: 1 }).hold(400, { x: 0.7, y: 0.6 }).actions() }
    expect(go(true)).toContain('sweep')
    expect(go(false)).toEqual(['tap'])
  })
  it('o botão redesenhado no meio da pinça ainda vale', () => {
    let n = 0
    const r = rig({ hit: () => button(`b${n++}`, 'share') }).arm().hold(200, { ...at, pinch: 1 }).play(500, (k) => [{ x: 0.5 + 0.05 * k, y: 0.5, pinch: 1 }]).hold(400, { x: 0.55, y: 0.5 })
    expect(r.actions()).toEqual(['tap'])
  })
})
describe('polegar nos slides', () => {
  const T = { curl: 1, thumb: 1, yaw: Math.PI } // as costas da mão para a tela
  /** side: como o rastreador chama a mão. A simulada é uma esquerda de frente; a direita é ela espelhada. */
  const run = (side, plan, o = {}) => {
    const events = [], e = new GestureEngine((v) => events.push(v.type === 'point' ? `${v.thumb ? 'polegar' : 'dedo'} ${v.dir}` : v.type), () => PANEL, { point: true, auto: true, calm: true, keepMs: Infinity, ...o })
    let t = 0
    for (const [ms, pose] of plan) for (const end = t + ms; t < end;) {
      const h = synthHand({ cx: 0.5, cy: 0.5, ...pose })
      if (side === 'Right') { h.image = h.image.map((p) => ({ ...p, x: 1 - p.x })); h.world = h.world.map((p) => ({ ...p, x: -p.x })) }
      if (o.named !== false) h.side = side
      e.update((t += o.step ?? 33), [h], 16 / 9)
    }
    return events.filter((v) => !['arm', 'disarm'].includes(v))
  }
  it.each([['Right', 1], ['Left', -1]])('a mão %s passa para o lado dela, de costas para a tela, em qualquer posição, uma vez por sinal', (side, dir) => {
    for (const calm of [true, false]) for (const named of [true, false]) for (const roll of [-1.4, -0.7, 0, 0.7, 1.4])
      expect(run(side, [[500, {}], [900, { ...T, roll }], [300, { ...T, thumb: 0, roll }], [900, { ...T, roll }], [400, {}]], { calm, named }), `${calm} ${named} ${roll}`).toEqual([`polegar ${dir}`, `polegar ${dir}`])
  })
  it('de lado também vale, e com a palma para a tela é só um punho', () => {
    for (const yaw of [Math.PI * 0.6, Math.PI * 0.8, Math.PI * 1.2]) { expect(run('Right', [[500, {}], [900, { ...T, yaw }]])).toEqual(['polegar 1']); expect(run('Left', [[500, {}], [900, { ...T, yaw }]])).toEqual(['polegar -1']) }
    expect(run('Right', [[500, {}], [1200, { ...T, yaw: 0 }]])).toEqual(run('Right', [[500, {}], [1200, { curl: 1 }]]))
  })
  it('trocar de mão no mesmo lugar troca o lado, sem repetir o da mão anterior', () => {
    const events = [], e = new GestureEngine((v) => v.type === 'point' && events.push(v.dir), () => null, { point: true, auto: true, calm: true, keepMs: Infinity })
    let t = 0
    for (const side of ['Right', 'Left', 'Right']) for (const end = t + 1000; t < end;) {
      const h = synthHand({ cx: 0.5, cy: 0.5, ...T })
      if (side === 'Right') { h.image = h.image.map((p) => ({ ...p, x: 1 - p.x })); h.world = h.world.map((p) => ({ ...p, x: -p.x })) }
      e.update((t += 33), [{ ...h, side }], 16 / 9)
    }
    expect(events).toEqual([1, -1, 1])
  })
  it('com a câmera a 15 quadros por segundo, alternar as mãos ainda acerta o lado', () => {
    for (const side of ['Right', 'Left']) expect(run(side, [[400, {}], [700, T], [400, {}], [700, T]], { step: 66 })).toEqual(Array(2).fill(`polegar ${side === 'Right' ? 1 : -1}`))
  })
  it('recolher o polegar e deixar a mão fechada não congela nem fecha; depois de abrir, o punho volta a valer', () => {
    const o = { calm: false }
    expect(run('Right', [[500, {}], [700, T], [1500, { ...T, thumb: 0 }]], o)).toEqual(['polegar 1'])
    expect(run('Right', [[500, {}], [700, T], [400, {}], [1200, { curl: 1 }]], o)).toEqual(['polegar 1', 'freeze'])
  })
  it('punho, mão aberta, pinça e indicador não são o polegar, e um polegar rápido não conta', () => {
    for (const pose of [{ curl: 1 }, {}, { pinch: 1 }, { point: 1 }, { vee: 1 }, { ell: 1 }]) expect(run('Right', [[500, {}], [1500, pose]]).filter((v) => /polegar/.test(v))).toEqual([])
    expect(run('Right', [[500, {}], [200, T], [500, {}]])).toEqual([])
    // Fechar o punho com o polegar para fora por um instante ainda congela.
    expect(run('Right', [[500, {}], [130, T], [1200, { ...T, thumb: 0 }]], { calm: false })).toEqual(['freeze'])
  })
  // As fotos são de palmas. A mesma imagem com a profundidade invertida é a outra mão, de costas.
  it('mãos reais: o polegar de costas vale para a mão certa em qualquer ângulo; de palma, punho, indicador e V não', () => {
    const list = JSON.parse(readFileSync(new URL('./polegar-real.json', import.meta.url))), other = { Right: 'Left', Left: 'Right' }
    const go = (hand, side) => { const got = [], e = new GestureEngine((v) => v.type === 'point' && v.thumb && got.push(v.dir), () => null, { point: true, auto: true, calm: true }); for (let t = 0; t < 900; t += 33) e.update(t, [{ ...hand, side }], 16 / 9); return got }
    for (const { n, side, rot, ...hand } of list) {
      expect(go(hand, side), `palma ${n} ${side} ${rot}`).toEqual([])
      const turned = { image: hand.image.map((p) => ({ ...p, z: -p.z })), world: hand.world.map((p) => ({ ...p, z: -p.z })) }
      const want = n === 'thumb_up' ? [side === 'Right' ? -1 : 1] : []
      expect(go(turned, other[side]), `costas ${n} ${side} ${rot}`).toEqual(want)
      // Mesmo que o rastreador troque o nome da mão, o lado do polegar decide.
      expect(go(turned, side), `nome trocado ${n} ${side} ${rot}`).toEqual(want)
    }
  })
  it('fora da apresentação o polegar não faz nada de novo', () => {
    expect(run('Right', [[500, {}], [1500, T]], { point: false, calm: false }).filter((v) => /polegar/.test(v))).toEqual([])
  })
})

describe('polegar nas notícias', () => {
  const run = (side, poses, o = {}) => {
    const events = [], e = new GestureEngine((v) => /move$/.test(v.type) || events.push(v.type === 'vote' ? `voto ${v.v}` : v.type), () => PANEL, { vote: true, auto: true, keepMs: Infinity, ...o })
    let t = 0
    for (const [ms, p] of poses) for (const end = t + ms; t < end; t += 33) { const h = synthHand({ cy: 0.5, cx: 0.5, ...p }); if (side === 'Right') for (const q of [...h.image, ...h.world]) q.x = q === h.image[0] || h.image.includes(q) ? 1 - q.x : -q.x; h.label = side; e.update(t, [h], 16 / 9) }
    return events.filter((v) => !/^(arm|disarm)$/.test(v))
  }
  const up = { curl: 1, thumb: 1, roll: 1.2 }, down = { curl: 1, thumb: 1, roll: -1.9 }
  it.each(['Left', 'Right'])('para cima gosta, para baixo não, com a mão %s, de frente ou de costas', (side) => {
    for (const yaw of [0, Math.PI, 0.6]) { const s = Math.cos(yaw) < 0 ? -1 : 1; expect(run(side, [[500, {}], [900, { ...up, yaw, roll: s * up.roll }], [400, {}], [900, { ...down, yaw, roll: s * down.roll }], [400, {}]]), `${side} ${yaw}`).toEqual(['voto 1', 'voto -1']) }
  })
  it('mãos reais: só o joinha de pé ou de cabeça para baixo vota', () => {
    for (const { n, side, rot, ...hand } of JSON.parse(readFileSync(new URL('./polegar-real.json', import.meta.url)))) { const v = [], e = new GestureEngine((x) => x.type === 'vote' && v.push(x.v), () => null, { vote: true, auto: true }); for (let t = 0; t < 900; t += 33) e.update(t, [{ ...hand, side }], 16 / 9); if (n !== 'thumb_up' || rot === 0) expect(v, `${n} ${side} ${rot}`).toEqual(rot === 0 && n === 'thumb_up' ? [1] : []); else expect(v, `${n} ${side} ${rot}`).not.toContain(Math.abs(rot) > 60 ? 1 : -1) }
  })
  it('polegar de lado, punho, pinça e sinal rápido não votam, e recolher o polegar não congela', () => {
    for (const p of [{ curl: 1, thumb: 1 }, { curl: 1 }, { pinch: 1 }, { point: 1 }, {}]) expect(run('Left', [[500, {}], [1200, p]]).filter((v) => /voto/.test(v))).toEqual([])
    expect(run('Left', [[500, {}], [200, up], [400, {}]])).toEqual([])
    expect(run('Left', [[500, {}], [800, up], [1500, { ...up, thumb: 0 }]])).toEqual(['voto 1'])
    expect(run('Left', [[500, {}], [900, up]], { vote: false }).filter((v) => /voto/.test(v))).toEqual([])
  })
})
