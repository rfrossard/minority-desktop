// Painel de ações: o que acabou de acontecer e o que dá para fazer agora, com o gesto de cada coisa.
// Os comandos de voz entram no campo `voice` de cada ação quando a voz existir.
// O primeiro campo é a animação de mão que mostra o gesto (mime.js).
import { SAY } from './commands.js'
import { mime } from './mime.js'
import { mainLang } from './translate.js'

export const ACTIONS = {
  arm: ['palm', 'Mostre a palma, parada', 'ligar o controle'],
  raise: ['release', 'Levante a mão e pare um instante', 'usar o controle, que já está ligado'],
  tap: ['tap', 'Pinça curta em uma peça', 'abrir'],
  open: ['open', 'Mãos abertas e juntas: separe', 'abrir a peça do meio'],
  drag: ['drag', 'Pinça parada por um instante, depois mova', 'arrastar; perto ou longe muda a profundidade'],
  spin: ['spin', 'Pinça mantida e mova', 'girar em 3D'],
  window: ['frame', 'Moldura com polegares e indicadores: afaste ou aproxime', 'ampliar ou reduzir'],
  zoom: ['zoomOut', 'Duas pinças: afaste ou gire', 'ampliar e virar'],
  hold: ['both', 'Duas pinças: mova juntas, afaste ou aproxime', 'segurar, girar e ampliar'],
  part: ['tap', 'Pinça curta no objeto', 'separar ou juntar as partes'],
  copy: ['release', 'Mexa a mão e os dedos devagar', 'a mão robótica copia'],
  scrub: ['jog', 'Pinça mantida: leve a mão um pouco para o lado', 'voltar ou avançar o vídeo'],
  dial: ['dial', 'Mão aberta: gire para um lado, como um botão', 'avançar ou voltar'],
  present: ['tap', 'Pinça curta no botão dos quatro cantos', 'tela cheia, só com o conteúdo'],
  thumb: ['thumb', 'Só o polegar, costas da mão para a tela', 'mão direita avança, esquerda volta'],
  point: ['point', 'Só o indicador, apontado para um lado', 'próximo slide ou anterior'],
  slides: ['jog', 'Pinça mantida: leve a mão um pouco para o lado', 'passar os slides'],
  sound: ['scroll', '', 'ajustar o som'],
  mute: ['tap', '', 'tirar ou devolver o som'],
  skip: ['tap', '', 'avançar 10 segundos'],
  steer: ['jog', 'Mais longe, mais rápido; no meio, para', 'voltar ou avançar'],
  faster: ['dial', 'Gire mais para ir mais rápido', 'avançar ou voltar'],
  level: ['dial', 'Volte a mão para o meio do giro', 'tocar a partir daqui'],
  knob: ['jog', 'Pinça nos controles, à direita da tela', 'ajustar velocidade, legenda e imagem'],
  read: ['tap', 'Pinça curta na peça', 'ver o vídeo ou ler a notícia'],
  turnPage: ['drag', 'Pinça mantida e mão para o lado', 'girar a página e ler o resumo'],
  turnBack: ['drag', 'Pinça mantida e mão para o lado', 'voltar à notícia'],
  share: ['tap', 'Pinça curta em “Compartilhar no WhatsApp”', 'mandar o resumo e o link'],
  like: ['like', 'Só o polegar, para cima ou para baixo', 'pedir mais ou menos notícias assim'],
  eyes: ['vee', 'Dois dedos em V, parados', 'comandar com os olhos'],
  leave: ['pull', 'Feche o punho e puxe para o lado', 'fechar e voltar à peça'],
  freeze: ['fist', 'Feche o punho e segure parado', 'congelar a tela'],
  thaw: ['fist', 'Feche o punho e segure parado', 'soltar a tela'],
  undo: ['pull', 'Feche o punho e puxe para o lado', 'voltar à tela anterior'],
  reset: ['gather', 'Feche os dois punhos e segure', 'rearrumar a tela'],
  walk: ['tap', 'Pinça curta nas setas da tela', 'ir ao passo seguinte'],
  scroll: ['scroll', 'Pinça mantida e mova', 'rolar a página'],
  play: ['tap', 'Pinça curta na cena', 'pausar ou tocar'],
  frame: ['tap', 'Pinça curta em um quadro', 'ir para esse momento'],
  close: ['turn', 'Feche o punho e gire a mão', 'fechar'],
  rows: ['turn', 'Feche o punho e gire a mão', 'organizar em fileiras'],
  wall: ['turn', 'Feche o punho e gire a mão', 'voltar à parede'],
  along: ['drag', 'Pinça mantida e mova de lado, ou varra', 'percorrer a fileira, sem fim'],
  deeper: ['push', 'Pinça mantida: empurre ou puxe', 'trocar de fileira'],
  flipRow: ['fallLeft', 'Vire a mão de lado e deixe cair', 'ir para a fileira de trás'],
  next: ['drag', 'Faça a pinça e leve a mão para o lado, ou varra', 'girar a parede, sem fim'],
  nextItem: ['sweepLeft', 'Varra, ou vire a mão de lado e deixe cair', 'ver a peça seguinte'],
  release: ['release', 'Abra os dedos', 'soltar'],
}

/** Com um vídeo aberto, cada mão tem a sua função. `sound` é a mão do som, ou vazio quando as duas avançam. */
let split = null
export function handed(sound) {
  if (sound === split) return
  split = sound
  const [a, b] = sound === 'right' ? ['direita', 'esquerda'] : ['esquerda', 'direita']
  ACTIONS.sound[1] = `Mão ${a}: pinça mantida, para cima ou para baixo`
  ACTIONS.mute[1] = `Duas pinças seguidas com a mão ${a}`
  ACTIONS.skip[1] = `Duas pinças seguidas com a mão ${sound ? b : 'direita ou esquerda'}`
  ACTIONS.scrub[1] = sound ? `Mão ${b}: pinça mantida, um pouco para o lado` : 'Pinça mantida: leve a mão um pouco para o lado'
}
handed('left')

const pick = (list, used, max) => [...list.filter((k) => !used.has(k)), ...list.filter((k) => used.has(k))].slice(0, max)

/** Próximas ações que valem nesta situação. As que a pessoa ainda não usou vêm primeiro. */
export function suggest({ armed, open, held, scrubbing, dialing, zooming, framing, mode, reading, back, frozen, idle, messy, eyes }, used = new Set(), max = 3) {
  if (!armed) return ['arm']
  if (idle) return ['raise']
  if (frozen) return open ? ['thaw', 'undo', 'close'] : ['thaw', 'undo']
  if (dialing) return ['faster', 'level']
  if (reading) return reading === 'video' ? pick(['like', ...(split ? ['sound'] : []), 'scrub', 'skip', 'knob', ...(split ? ['mute'] : []), 'dial', ...(eyes ? [] : ['eyes']), 'play', 'freeze', 'nextItem'], used, 2).concat('close') : back ? [...pick(['share', 'like', 'turnBack'], used, 2), 'close'] : [...pick(['turnPage', 'like', 'scroll'], used, 2), 'close']
  if (scrubbing) return ['steer', 'release']
  if (framing) return ['window']
  if (zooming || held) return [open === 'route' || open === 'model' || held === 'model' || held === 'route' ? 'hold' : 'zoom', 'release']
  if (held === undefined && mode === 'rows' && !open) return pick(['deeper', 'along', 'tap', 'freeze', 'undo', 'flipRow', 'reset', 'wall'], used, max)
  const list = open
    ? open === 'news' ? ['read', 'like', 'close', 'undo', 'nextItem', 'zoom'] : open === 'deck' ? ['thumb', 'point', 'slides', 'dial', 'present', 'freeze', 'close', 'undo', 'frame', 'play', 'window', 'zoom', 'nextItem'] : open === 'clip' ? [...(split ? ['sound'] : []), 'scrub', 'skip', 'present', 'knob', ...(split ? ['mute'] : []), 'dial', ...(eyes ? [] : ['eyes']), 'freeze', 'close', 'undo', 'window', 'reset', 'frame', 'play', 'zoom', 'nextItem'] : open === 'route' ? ['walk', 'hold', 'play', 'close', 'spin', 'window', 'freeze', 'undo', 'nextItem'] : open === 'hand' ? ['copy', 'hold', 'close', 'undo'] : open === 'model' ? ['part', 'hold', 'spin', 'window', 'reset', 'close', 'freeze', 'undo', 'nextItem'] : ['spin', 'window', 'zoom', 'reset', 'close', 'freeze', 'undo', 'nextItem']
    : ['open', 'rows', 'window', 'freeze', 'next', 'drag', 'reset', 'undo', 'tap', 'zoom']
  const out = pick(list, used, max)
  // Peças fora do lugar: mostra logo como arrumar.
  if (messy && !open && !out.includes('reset')) out[0] = 'reset'
  // Com algo aberto, a saída está sempre à vista.
  if (open && !out.includes('close')) out[out.length - 1] = 'close'
  return out
}

const row = (s) => `Fileira: ${s.page}${s.front ? `, ${s.front}` : ''}`
const secs = (s) => `${Math.abs(s).toFixed(1).replace('.', ',')} s`
/** Descreve o evento em uma frase curta, ou null quando não há o que dizer. before e after: { open, page, paused }. */
export function describe(e, before, after) {
  const name = e.target?.name
  const by = e.dial ? 'dial' : null
  switch (e.type) {
    case 'arm': return ['Controle ligado', 'arm']
    case 'ready': return ['Calibragem pronta']
    case 'note': return e.text ? [e.text] : null
    case 'disarm': return ['Controle em descanso']
    case 'tap':
      if (e.target?.id === 'frame') return [`${name} de ${before.open?.name ?? 'cena'}`, 'frame']
      if (after.open && after.open !== before.open) return [`${after.open.name}: aberto`, 'tap']
      if (after.open?.kind === 'news') return [`Abrindo: ${after.open.name}`, 'read']
      if (after.open?.kind === 'model' && after.open.id !== 'campus') return e.target === after.open ? [`${after.open.name}: ${after.open.apart ? 'partes separadas' : 'partes juntas'}`, 'part'] : null
      if (after.open?.kind === 'clip' || after.open?.kind === 'deck' || after.open?.id === 'campus') return [after.paused ? `${after.open.name}: em pausa` : `${after.open.name}: tocando`, 'play']
      return null
    case 'open': return after.open && after.open !== before.open ? [`${after.open.name}: aberto`, 'open'] : after.open?.kind === 'model' && after.open.id !== 'campus' ? [`${after.open.name}: ${after.open.apart ? 'partes separadas' : 'partes juntas'}`, 'part'] : null
    case 'close': return before.open ? [`${before.open.name}: fechado`, 'close'] : after.mode === 'rows' ? ['Conteúdo em fileiras', 'rows'] : ['De volta à parede', 'wall']
    case 'freeze': return after.frozen ? ['Tela congelada', 'freeze'] : ['Tela solta', 'thaw']
    case 'back': return e.first ? ['Esta é a primeira tela'] : [`De volta: ${after.open?.name ?? after.page}`, 'undo']
    case 'grabstart': if (after.mode === 'rows' && !after.open) return ['Movendo as fileiras']
      return [name ? `Segurando: ${name}` : 'Segurando a parede']
    case 'grabend': if (after.mode === 'rows' && !after.open) return after.page !== before.page ? [`Fileira: ${after.page}`, 'deeper'] : [row(after), 'along']
      return name ? [`${name}: ${before.open ? 'girado' : 'no novo lugar'}`, before.open ? 'spin' : 'drag'] : [after.page !== before.page ? `Agora em ${after.page}` : 'Parede solta', 'next']
    case 'zoomend': if (after.mode === 'rows' && !after.open) return [`Fileira: ${after.page}`, 'deeper']
      if (e.frame) return [Math.abs(Math.log(e.scale)) < 0.08 ? `${name ?? 'Parede'}: mesmo tamanho` : `${name ?? 'Parede'}: ${e.scale > 1 ? 'ampliado' : 'reduzido'}`, 'window']
      if (e.target?.kind === 'model') return [`${name}: ${Math.abs(Math.log(e.scale)) < 0.08 ? 'girado' : e.scale > 1 ? 'ampliado' : 'reduzido'}`, 'hold']
      return Math.abs(Math.log(e.scale)) < 0.08 ? [`${name ?? 'Parede'}: girado`, 'zoom'] : [`${name ?? 'Parede'}: ${e.scale > 1 ? 'ampliado' : 'reduzido'}`, 'zoom']
    case 'step': return e.text ? [e.text, e.uses] : null
    case 'scrubend':
      if (e.slide) return [`${name ?? 'Apresentações'}: slide ${e.slide}`, by ?? 'slides']
      return e.seconds ? [`${name ?? 'Todas as cenas'}: ${e.seconds < 0 ? 'voltou' : 'avançou'} ${secs(e.seconds)}`, by ?? 'scrub'] : [`${name ?? 'Tempo'}: solto`, 'scrub']
    case 'flip':
    case 'sweep':
      if (after.open && after.open !== before.open) return [`${after.open.name}: aberto`, 'nextItem']
      if (after.mode === 'rows') return [row(after), e.type === 'flip' ? 'flipRow' : 'along']
      return after.page !== before.page ? [`Agora em ${after.page}`, 'next'] : ['Parede no lugar']
    default: return null
  }
}

/** Com a voz ligada, a dica do gesto traz também o que dizer. */
let voiced = false, called = false
export const voicing = (on, name) => { voiced = on; called = name }
const saying = (k) => { const en = mainLang() === 'en', say = voiced && SAY[k]?.[en ? 1 : 0]; return say && called ? `${en ? 'computer' : 'computador'}, ${say}` : say }
export class Guide {
  constructor(root) {
    this.root = root
    this.used = new Set()
    this.said = root.querySelector('h2')
    this.list = root.querySelector('ul')
  }
  event(e, before, after, t) {
    const r = describe(e, before, after)
    if (!r) return
    if (r[1]) this.used.add(r[1])
    this.said.textContent = r[0]
    this.root.classList.remove('new')
    void this.root.offsetWidth
    this.root.classList.add('new')
    this.key = null
    this.last = t
  }
  step(t, state) {
    // Troca de sugestão só depois de um instante: nada pisca enquanto a mão decide.
    const next = suggest(state, this.used)
    const key = next.join() + voiced + called
    if (key === this.key) return
    if (this.pending !== key) { this.pending = key; this.since = t }
    if (t - this.since < 350 && this.key) return
    this.key = key
    this.list.replaceChildren(...next.map((k, i) => {
      const [sign, how, what] = ACTIONS[k], voice = saying(k)
      const li = document.createElement('li')
      const add = (tag, value) => { const n = document.createElement(tag); n.textContent = value; li.append(n) }
      li.append(mime(sign, 40, 32, next.map((n) => ACTIONS[n][0]), i)); add('b', what); add('span', voice ? `${how}, ou diga “${voice}”` : how)
      return li
    }))
  }
}
