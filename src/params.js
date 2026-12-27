// O que dá para ajustar em cada arquivo, com os valores por que passam os botões − e +.
const range = (a, b, step) => Array.from({ length: Math.round((b - a) / step) + 1 }, (_, i) => Math.round((a + i * step) * 100) / 100)
const pct = (v) => `${Math.round(v * 100)}%`
const time = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const place = (n) => ({ key: 'place', name: 'Lugar na parede', values: [undefined, ...range(1, n, 1), 'fora'], text: (v) => (v === 'fora' ? 'Escondido' : v ?? 'Automático'), moves: true })
const SHAPE = [
  { key: 'scale', name: 'Tamanho', values: range(0.5, 1.6, 0.1), base: 1, text: pct },
  { key: 'angle', name: 'Ângulo', values: range(-60, 60, 15), base: 0, text: (v) => `${v}°` },
]
/** Passo do ponto de início: vídeo longo anda mais. */
const starts = (d) => range(0, Math.max(0, Math.floor((d || 6) - 1)), d > 3600 ? 60 : d > 600 ? 30 : d > 60 ? 5 : 1)
export const PARAMS = {
  clip: [
    place(7),
    { key: 'start', name: 'Começa em', values: (length) => starts(length), base: 0, text: time },
    { key: 'volume', name: 'Som ao abrir', values: [undefined, ...range(0, 1, 0.1)], text: (v) => (v === undefined ? 'O último' : v ? pct(v) : 'Mudo') },
    { key: 'rate', name: 'Velocidade', values: [0.5, 0.75, 1, 1.25, 1.5, 2], base: 1, text: (v) => `${String(v).replace('.', ',')}×` },
    ...SHAPE,
    { key: 'haze', name: 'Transparência', values: range(0, 0.8, 0.1), base: 0, text: pct },
    { key: 'captions', name: 'Legenda', values: [undefined, 'sim', 'nao'], text: (v) => ({ sim: 'Ligada', nao: 'Desligada' })[v] ?? 'A última' },
    { key: 'repeat', name: 'Ao terminar', values: [undefined, 'sim'], text: (v) => (v ? 'Recomeça' : 'Para') },
  ],
  deck: [
    place(4),
    { key: 'first', name: 'Começa no slide', values: (length) => range(1, Math.max(1, length || 1), 1), base: 1, text: String },
    { key: 'pace', name: 'Tempo por slide', values: [undefined, 3, 5, 8, 10, 15, 20, 30, 45, 60, 90, 120], text: (v) => (v ? `${v} s` : 'De leitura') },
    { key: 'auto', name: 'Aberta na parede', values: [undefined, 'nao'], text: (v) => (v ? 'Fica parada' : 'Passa sozinha') },
    { key: 'show', name: 'Ao apresentar', values: [undefined, 'sim'], text: (v) => (v ? 'Passa sozinha' : 'Eu passo') },
    ...SHAPE,
  ],
}
export const valueOf = (param, opts) => opts?.[param.key] ?? param.base
/** O valor vizinho, para a frente ou para trás. Com poucas opções dá a volta; nas listas longas, para na ponta. */
export function stepped(param, opts, dir, length) {
  const list = typeof param.values === 'function' ? param.values(length) : param.values, now = valueOf(param, opts)
  let i = list.indexOf(now)
  if (i < 0) { i = list.findIndex((v) => v > now); if (i < 0) i = list.length; if (dir > 0) i-- } // valor de um vídeo que mudou de tamanho
  return list.length <= 3 ? list[(i + dir + list.length) % list.length] : list[Math.min(list.length - 1, Math.max(0, i + dir))]
}
/** Os ajustes com um valor novo. O padrão não ocupa lugar. */
export function withParam(param, opts, value) {
  const { [param.key]: _, ...rest } = opts ?? {}
  return value === param.base || value === undefined ? rest : { ...rest, [param.key]: value }
}
