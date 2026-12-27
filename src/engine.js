// Motor de gestos: recebe as mãos de cada quadro e emite eventos.
// Não conhece câmera nem tela, por isso é testado com mãos simuladas.
// Regra geral: na dúvida, não faz nada.
import { offsetOf, reachFrom } from './jog.js'
import { measureHand } from './geometry.js'
import { OneEuro } from './filter.js'
import { edge } from './lens.js'

export const DEFAULTS = {
  armMs: 600, // palma parada para armar
  armThumb: 0.42, // polegar afastado: mão relaxada, com ele colado no indicador, não arma
  armMaxSpeed: 1.2, // em palmas por segundo
  relaxMs: 600, // mão caída até desarmar
  lostMs: 350, // tolerância a falhas do rastreamento
  keepMs: 0, // quanto tempo o controle continua ligado sem mãos; a tela decide
  auto: false, // levantar a mão já liga, sem a palma parada
  calm: false, // apresentando: só pinça, com a mão de frente e quieta antes, e punho girado
  calmMs: 250,
  joinMs: 200, // segunda mão entra com o sistema já armado
  pinchClose: 0.34, // fecha a pinça abaixo disto
  pinchOpen: 0.5, // só solta acima disto
  pinchDrop: 0.16, // a pinça é um fechamento, não um polegar que já estava perto
  pinchWindowMs: 900, // tempo para fechar os dedos, mesmo devagar
  pinchTight: 0.2, // dedos de fato encostados valem sempre
  pinchFistMs: 110, // com os outros dedos fechados, espera para ver se não é um punho
  pinchCurl: 13, // graus que os outros dedos podem fechar ou abrir em 0,1 s durante a pinça
  pinchLift: 0.2, // quanto os dedos se afastam para soltar
  pinchLetMs: 70, // abertura curta demais é tremor da leitura, não soltar
  pinchFall: 0.3, // também vale fechar até esta parte da maior abertura recente
  pinchFar: 0.36, // sem contato medido, nunca mais longe que isto
  pinchAim: 0.04, // com a mira presa em alguma coisa, a intenção é clara: vale fechar um pouco menos
  pinchSureMs: 45, // dedos juntos por este tempo antes de valer
  pinchBoost: 0, // sensibilidade escolhida em Ajustes
  tapMs: 350,
  quickMs: 450, // pinça rápida: a mão anda um pouco ao fechar os dedos, e ainda é um toque
  quickMove: 0.06, // até aqui, em partes da tela
  carryMs: 600, // na parede, pinça parada por este tempo pega a peça; antes disso, o movimento passa os conteúdos
  soundRange: 0.4, // parte da tela, para cima ou para baixo, que leva o som de zero ao máximo
  soundHand: 'left',
  stillMs: 1500, // pinça demorada, mas parada: a intenção era escolher
  grabMove: 0.03, // fração da tela
  drag: 0.65, // quanto o conteúdo anda para cada parte que a mão anda; a pessoa escolhe em Ajustes
  gatherMs: 500, // os dois punhos fechados e parados até rearrumar
  fistMs: 600, // punho parado até congelar
  fistDrift: 0.45, // palmas: até aqui o punho conta como parado
  fistRestMs: 120, // punho fechado antes de puxar
  pullTravel: 1.4, // palmas de lado para voltar
  pullMs: 600,
  fistBlinkMs: 110,
  turnTilt: 40, // graus girando como uma chave, para fechar
  turnYaw: 55, // graus girando para mostrar o lado da mão
  turnTravel: 0.9, // palmas: girar não é mover o braço
  turnMs: 900,
  dial: null, // vídeo ou slides abertos: girar a mão aberta passa o tempo
  dialRest: 20, // graus: até aqui a mão está em pé, no meio do giro
  dialStart: 25, // graus a partir do meio para começar
  dialHoldMs: 180,
  dialMaxMs: 900, // quem demora mais que isso só está com a mão torta
  dialTurn: 45, // graus até a velocidade máxima
  dialDrift: 0.9, // o pulso fica no lugar, em palmas
  dialEndMs: 250, // de volta ao meio, solta
  turns: true, // falso no verso da notícia: levar a mão depressa até um botão não troca de página
  page: 1, // esforço para mudar de página; a pessoa escolhe em Ajustes
  sweepStart: 5.5, // palmas por segundo
  sweepPeak: 7,
  sweepSettle: 2.5,
  sweepTravel: 1.1, // palmas
  sweepMaxMs: 900,
  sweepIgnoreMs: 900, // a volta da mão é ignorada
  flipReadyMs: 80, // mão de lado e em pé antes de cair
  flipUpright: 32, // graus: até aqui a mão conta como em pé
  flipFall: 50, // graus: daqui em diante a mão caiu
  flipMaxMs: 750,
  flipWrist: 0.9, // o pulso quase não sai do lugar, em palmas; baixar o braço não vira página
  flipReturnMs: 1600, // tempo para levantar a mão de novo sem desarmar
  reach: 0.9, // o ponto da mão que mede os movimentos fica acima da palma, em palmas; some perto da borda de baixo
  tipFade: 0.35, // parte de baixo da tela em que o seletor desce para alcançar a borda sem a mão sair da câmera
  lockAt: 0.28, // quanto a pinça precisa estar fechada para a mira prender no alvo
  lockOff: 0.1,
  lockSlip: 0.045, // a mão andou isto: a mira solta e procura outro alvo
  extendedMax: 115, // dobra máxima de um dedo esticado, em graus
  pairNear: 2.6, // mãos juntas, em palmas entre os centros
  pairTravel: 2.2, // quanto se afastam para abrir
  pairHoldMs: 150, // as duas paradas antes de abrir ou fechar: gesticular não conta
  pairStill: 2.5, // palmas por segundo
  pairShare: 0.4, // cada mão precisa andar isto; uma só não abre nem fecha
  pairMaxMs: 1500,
  pairRestMs: 700,
  frameHoldMs: 180, // as duas mãos em L antes de a moldura valer
  frameBlinkMs: 130, // falha curta de leitura não desfaz a moldura
  frameMaxSpeed: 5,
  veeMs: 800, // dois dedos em V, parados, até ligar ou desligar os olhos
  point: false, // apresentação aberta: o indicador apontado para um lado passa os slides
  pointMs: 220, // dedo quase deitado, firme, até valer
  pointSlowMs: 380, // dedo só inclinado: espera mais, para não confundir com quem ergue o dedo ao falar
  pointLean: 33, // graus a partir de "para cima" até contar como apontado
  pointKeep: 24, // abaixo disto o dedo voltou para cima
  pointFlat: 58, // graus: daqui em diante o dedo está deitado
  thumbMs: 320, // só o polegar esticado, firme, até passar o slide
  thumbOut: 0.58, // palmas entre a ponta do polegar e as juntas dos outros dedos
  vote: false, // uma notícia aberta: só o polegar, para cima ou para baixo, diz se a pessoa gostou
  voteMs: 420, // polegar na vertical, firme, até valer
  thumbKeep: 0.46, // abaixo disto o polegar foi recolhido
  pointRestMs: 180, // dedo recolhido ou erguido antes de valer de novo
  zone: { x0: 0.2, x1: 0.8, y0: 0.22, y1: 0.78 }, // parte da imagem que cobre a tela
}

// Mão em L: indicador esticado, polegar afastado e os outros três recolhidos. Uma vez formada, tolera mais.
function isEll({ flex, thumbGap, thumbAngle }, extendedMax, kept) {
  const slack = kept ? 20 : 0
  return flex[0] < extendedMax + slack && flex.slice(1).every((f) => f > 125 - slack) && thumbGap > (kept ? 0.4 : 0.5) && thumbAngle > (kept ? 24 : 34)
}
// Mão em V: indicador e médio esticados, anelar e mínimo recolhidos, polegar longe da pinça.
const isVee = ({ flex, upright, facing, pinchRatio }, extendedMax) => facing && upright && pinchRatio > 0.55 && flex[0] < extendedMax && flex[1] < extendedMax && flex[2] > 135 && flex[3] > 135
// Só o indicador esticado, inclinado para um lado. Devolve { dir, lean }: 1 é direita, e lean são graus a partir de "para cima".
// Para fora do corpo o pulso quase não vira (mão direita para a direita, esquerda para a esquerda): o dedo inclinado já conta.
function pointing({ flex, pinchRatio, aimX, aimY }, { extendedMax, pointLean, pointKeep }, kept) {
  const rest = flex.slice(1), curl = rest.reduce((a, b) => a + b, 0) / 3
  const alone = flex[0] < extendedMax && Math.min(...rest) > 85 && curl > 115 && curl - flex[0] > 50 && pinchRatio > 0.4
  const lean = (Math.atan2(Math.abs(aimX), -aimY) * 180) / Math.PI
  return alone && Math.hypot(aimX, aimY) > 0.35 && lean > (kept ? pointKeep : pointLean) && lean < 130 ? { dir: Math.sign(aimX), lean } : null
}
// Só o polegar esticado, em qualquer direção, com os outros quatro dedos fechados.
const isThumb = ({ flex, pinchRatio, thumbOut }, o, kept) => Math.min(...flex) > (kept ? 100 : 120) && flex.reduce((a, b) => a + b, 0) / 4 > (kept ? 130 : 150) && pinchRatio > (kept ? 0.4 : 0.52) && thumbOut > (kept ? o.thumbKeep : o.thumbOut)
// O mesmo botão, mesmo que a tela o tenha desenhado de novo no meio da pinça.
const same = (a, b) => !!a && (a.el === b.el || (!!a.act && a.act === b.act))
const wrap = (d) => ((d + 540) % 360) - 180
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))

class Track {
  constructor(id, t) {
    this.id = id
    this.fx = new OneEuro()
    this.fy = new OneEuro()
    this.fox = new OneEuro()
    this.foy = new OneEuro()
    this.lock = null
    this.last = t
    this.seen = t
    this.history = []
    this.vx = 0
    this.vy = 0
    this.active = false
    this.stillSince = null
    this.uprightSince = null
    this.droppedSince = null
    this.closedFrames = 0
    this.ratios = []
    this.openSince = null
    this.pinching = false
    this.pinch = null
    this.fistSince = null
    this.fistDone = false
    this.sweep = null
    this.sideSince = null
    this.flip = null // { t0, x, y } do último instante em pé e de lado
    this.flipped = 0
    this.ignore = { dir: 0, until: 0 }
    this.ellSince = null
    this.ellSeen = 0
    this.votes = 0 // de que lado é esta mão, por maioria: uma leitura trocada não muda nada
  }
}

export class GestureEngine {
  /**
   * @param emit (evento) => void
   * @param hit (x, y) => alvo sob o ponto da tela (0 a 1), ou null
   */
  constructor(emit, hit = () => null, options = {}) {
    this.emit = emit
    this.hit = hit
    this.o = { ...DEFAULTS, ...options }
    this.tracks = []
    this.nextId = 1
    this.armed = false
    this.zoom = null
    this.pair = null // referência de abrir
    this.pairHold = null
    this.pairRest = 0
    this.dial = null // mão que está girando o tempo
    this.gather = null // os dois punhos fechados
    this.scrub = null // mão que está passando o tempo
    this.idleSince = null // desde quando o controle está ligado sem nenhuma mão
  }

  /** Liga sem pedir a palma: quem acabou de calibrar já mostrou as mãos. */
  arm(t) { if (!this.armed) { this.armed = true; this.idleSince = t } }

  update(t, detections, aspect) {
    this.gap = t - (this.now ?? t)
    this.now = t
    this.aspect = aspect
    this.#associate(t, detections, aspect)
    for (const h of this.tracks) if (h.seen === t) this.#activation(h, t)
    this.#expire(t)
    if (this.armed && this.idleSince !== null && t - this.idleSince > this.o.keepMs) this.#rest(t)
    for (const h of this.tracks) if (h.seen === t && h.active) { this.#aim(h, t); this.#pinch(h, t) }
    if (!this.o.calm) { this.#zoom(); this.#frame(t); this.#pair(t) } else if (this.zoom) this.#endZoom()
    for (const h of this.tracks) if (h.seen === t) this.#thumb(h, t)
    if (!this.o.calm) this.#gather(t)
    for (const h of this.tracks) if (h.seen === t) this.#point(h, t)
    for (const h of this.tracks) {
      if (h.seen !== t || !h.active) continue
      this.#vee(h, t)
      this.#grab(h, t)
      if (!this.o.calm) this.#turn(h, t)
      if (this.dial?.h === h) continue
      if (!this.o.calm && this.o.turns) this.#flip(h, t)
      else this.#dropFlip(h)
      this.#fist(h, t)
      if (!this.o.calm && this.o.turns) this.#sweep(h, t)
      else if (h.sweep) this.#cancelSweep(h, t)
    }
    return this.view(t)
  }

  view(t) {
    return {
      armed: this.armed,
      zooming: !!this.zoom,
      framing: this.zoom?.frame ? this.zoom.scale : 0,
      scrubbing: !!(this.scrub || this.dial),
      spreading: this.pair?.moving ? this.pair.dir * this.pair.k : 0,
      hands: this.tracks.map((h) => ({
        id: h.id,
        x: h.sx,
        y: h.sy,
        // Mira presa: o alvo escolhido antes de a pinça fechar, e o que a mão segura depois.
        lock: h.lock && !h.pinching ? { x: h.lock.sx, y: h.lock.sy } : null,
        held: h.pinching && h.pinch ? { target: h.pinch.target, use: h.pinch.sound ? 'sound' : h.pinch.jog ? 'jog' : h.pinch.grabbing ? 'move' : 'tap' } : null,
        size: h.m.size,
        cx: h.m.x,
        cy: h.m.y,
        speed: Math.hypot(h.vx, h.vy),
        open: h.m.open,
        facing: h.m.facing,
        upright: h.m.upright,
        seen: h.seen === t,
        active: h.active,
        pinching: h.pinching,
        grabbing: !!h.pinch?.grabbing,
        jog: h.pinch?.jog ?? null,
        dial: this.dial?.h === h ? { offset: this.dial.offset, angle: this.dial.angle } : null,
        sweeping: !!h.sweep,
        flipReady: h.active && !!h.flip,
        flipping: !!h.flip?.moving || (!!h.flipped && t - h.flipped < 450),
        flex: h.m.flex,
        fisted: h.m.fist,
        pinchRatio: h.m.pinchRatio,
        // Quanto falta para a pinça valer, de 0 a 1: aparece no cursor.
        closing: this.#closing(h),
        side: h.side,
        pinchAt: this.#closeAt(h),
        landmarks: h.landmarks,
        world: h.world,
        whose: this.#hand(h),
        arming: h.active || h.stillSince === null ? 0 : clamp((t - h.stillSince) / this.o.armMs),
        fist: h.fistSince === null || h.fistDone ? 0 : clamp((t - h.fistSince) / this.o.fistMs),
        pull: h.pull ?? 0,
        turn: h.turn ?? 0,
        vote: h.vote ? { dir: h.vote.dir, k: h.vote.done ? 1 : h.vote.k } : null,
        point: h.point ? { dir: h.point.dir, k: h.point.done ? 1 : h.point.k, thumb: h.point.thumb } : null,
        vee: h.veeSince && !h.veeDone ? clamp((t - h.veeSince) / this.o.veeMs) : 0,
        gather: this.gather && !this.gather.done ? clamp((t - this.gather.since) / this.o.gatherMs) : 0,
      })),
    }
  }

  #associate(t, detections, aspect) {
    const found = detections.map((d) => ({ d, m: measureHand(d.image, d.world, aspect, this.o.extendedMax) }))
    const pairs = []
    for (const f of found)
      for (const h of this.tracks) {
        const dt = (t - h.seen) / 1000
        const dist = Math.hypot(f.m.x - (h.m.x + h.vx * h.m.size * dt), f.m.y - (h.m.y + h.vy * h.m.size * dt))
        pairs.push({ f, h, d: Math.min(dist, Math.hypot(f.m.x - h.m.x, f.m.y - h.m.y)) / h.m.size })
      }
    pairs.sort((a, b) => a.d - b.d)
    const single = found.length === 1 && this.tracks.length === 1
    for (const p of pairs) {
      if (p.f.h || p.h.seen === t || (p.d > 3 && !single)) continue
      p.f.h = p.h
      this.#measure(p.h, p.f, t, aspect)
    }
    for (const f of found) {
      if (f.h || this.tracks.length >= 2) continue
      const h = new Track(this.nextId++, t)
      this.#measure(h, f, t, aspect)
      this.tracks.push(h)
    }
  }

  #measure(h, f, t, aspect) {
    const dt = Math.max(0.004, (t - h.last) / 1000)
    const prev = h.m
    h.m = f.m
    h.landmarks = f.d.image
    h.world = f.d.world
    if (f.d.side) { h.votes = clamp(h.votes + (f.d.side === 'Left' ? 1 : -1), -20, 20); h.side = h.votes >= 0 ? 'Left' : 'Right'; h.lately = clamp((h.lately ?? 0) + (f.d.side === 'Right' ? 1 : -1), -3, 3) }
    if (prev) {
      // Velocidade em palmas por segundo: não depende da distância até a câmera.
      const k = 1 - Math.exp(-dt / 0.035)
      h.vx += k * ((f.m.x - prev.x) / dt / f.m.size - h.vx)
      h.vy += k * ((f.m.y - prev.y) / dt / f.m.size - h.vy)
    }
    const { x0, x1, y0, y1 } = this.o.zone
    h.cam = h.fx.next(f.m.x, dt) / aspect // posição na imagem, sem o limite da tela
    h.gx = clamp(edge((h.cam - x0) / (x1 - x0)))
    const p = (h.fy.next(f.m.y, dt) - y0) / (y1 - y0)
    h.lift ??= f.m.size
    h.lift += (f.m.size - h.lift) * Math.min(1, dt * 4)
    h.gy = clamp(edge(p - ((this.o.reach * h.lift) / (y1 - y0)) * clamp(1 - p)))
    // O seletor (sx, sy) fica entre o polegar e o indicador e escolhe o alvo. Arrastar e ajustar medem a mão (gx, gy),
    // que não se mexe quando os dedos abrem e fecham. No punho não há pinça: vale a última posição dos dedos.
    if (!f.m.fist || h.ox === undefined) { h.ox = h.fox.next(f.m.tipX - f.m.x, dt); h.oy = h.foy.next(f.m.tipY - f.m.y, dt) }
    h.sx = clamp(edge((h.cam + h.ox / aspect - x0) / (x1 - x0)))
    h.sy = clamp(edge(p + (h.oy / (y1 - y0)) * clamp((1 - p) / this.o.tipFade)))
    h.history.push({ t, cam: h.cam, sx: h.sx, sy: h.sy, gx: h.gx, gy: h.gy, x: f.m.x, ratio: f.m.pinchRatio, wx: f.m.wristX, wy: f.m.wristY })
    while (t - h.history[0].t > 400) h.history.shift()
    h.ratios.push({ t, r: f.m.pinchRatio, c: (f.m.flex[1] + f.m.flex[2] + f.m.flex[3]) / 3 })
    while (t - h.ratios[0].t > this.o.pinchWindowMs) h.ratios.shift()
    // A normal da palma não pode trocar de sinal de um quadro para o outro.
    const n = f.m.normal
    const flipped = h.n && n[0] * h.n[0] + n[1] * h.n[1] + n[2] * h.n[2] < 0
    // Com a palma para a tela, o lado do polegar diz de quem é a mão.
    if (f.m.facing) h.whose = clamp((h.whose ?? 0) + (n[2] > 0 ? 1 : -1), -8, 8)
    const s = flipped || (!h.n && n[2] < 0) ? -1 : 1
    const k = Math.min(1, dt * 12)
    h.n = n.map((v, i) => (h.n ? h.n[i] + (v * s - h.n[i]) * k : v * s))
    if (isEll(f.m, this.o.extendedMax, h.ellSince !== null)) { h.ellSince ??= t; h.ellSeen = t } else if (t - h.ellSeen > this.o.frameBlinkMs) h.ellSince = null
    if (!isVee(f.m, this.o.extendedMax)) { if (t - (h.veeSeen ?? 0) > this.o.frameBlinkMs) h.veeSince = null } else { h.veeSeen = t; h.veeSince ??= t }
    h.last = h.seen = t
  }

  /** Mão da pessoa: 'left' ou 'right'. Com as duas à vista, vale a posição; com uma só, o lado do polegar. */
  #hand(h) {
    const o = this.tracks.find((q) => q !== h && q.active && Math.abs(q.m.x - h.m.x) > h.m.size)
    return (o ? h.m.x < o.m.x : (h.whose ?? 0) >= 0) ? 'right' : 'left'
  }

  #at(h, t) {
    let best = h.history[0]
    for (const p of h.history) if (p.t <= t) best = p
    return best
  }

  #activation(h, t) {
    const { m } = h
    h.uprightSince = m.upright ? (h.uprightSince ?? t) : null
    h.droppedSince = m.upright ? null : (h.droppedSince ?? t)

    // Na moldura uma das mãos pode ficar de cabeça para baixo: isso não é baixar o braço.
    const ell = h.ellSince !== null
    if (ell || this.dial?.h === h) h.droppedSince = null
    if (h.active) {
      const patience = h.flipped && t - h.flipped < this.o.flipReturnMs ? this.o.flipReturnMs : this.o.relaxMs
      if (h.droppedSince !== null && t - h.droppedSince >= patience) this.#release(h, t)
      return
    }
    const raised = h.uprightSince !== null && t - h.uprightSince >= this.o.joinMs
    const quiet = Math.hypot(h.vx, h.vy) < this.o.pairStill
    if (this.armed) {
      // Falha curta da câmera: a mão volta na hora. Depois de uma pausa, ela precisa chegar e parar.
      const away = this.idleSince !== null && t - this.idleSince > 1000
      if ((raised && (!away || quiet)) || (ell && t - h.ellSince >= this.o.joinMs)) { h.active = true; this.idleSince = null }
      return
    }
    if (this.o.auto && raised && quiet) {
      h.active = this.armed = true
      this.emit({ type: 'arm', t })
      return
    }
    const framing = ell && this.tracks.some((o) => o !== h && o.ellSince !== null)
    const still = (framing || (m.open && m.facing && m.upright && m.pinchRatio > this.o.armThumb)) && Math.hypot(h.vx, h.vy) < this.o.armMaxSpeed
    h.stillSince = still ? (h.stillSince ?? t) : null
    if (still && t - h.stillSince >= this.o.armMs) {
      h.active = true
      this.armed = true
      this.idleSince = null
      this.emit({ type: 'arm', t })
    }
  }

  #expire(t) {
    for (const h of [...this.tracks]) {
      const gone = t - h.seen
      // A mão pode sair da imagem, ou borrar, no meio da varredura.
      if (gone > 120 && h.sweep) this.#finishSweep(h, t)
      if (gone <= this.o.lostMs) continue
      this.#release(h, t)
      this.tracks.splice(this.tracks.indexOf(h), 1)
    }
  }

  #release(h, t) {
    if (this.zoom) this.#endZoom()
    if (this.dial?.h === h) this.#endDial(t)
    if (h.pinch?.sound) this.#endSound(h.pinch)
    else if (this.scrub === h) this.#endScrub()
    else if (h.pinch?.grabbing) this.emit({ type: 'grabend', target: h.pinch.target, x: h.sx, y: h.sy, t })
    if (h.sweep) this.#cancelSweep(h)
    if (h.flip?.moving) this.emit({ type: 'sweepcancel' })
    h.flip = null
    h.sideSince = null
    h.flipped = 0
    h.pinch = null
    h.pinching = false
    h.closedFrames = 0
    h.fistSince = null
    h.stillSince = null
    const was = h.active
    h.active = false
    if (was && this.armed && !this.tracks.some((o) => o.active)) {
      this.idleSince = t
      if (!this.o.keepMs) this.#rest(t)
    }
  }
  #rest(t) {
    this.armed = false
    this.idleSince = null
    this.emit({ type: 'disarm', t })
  }

  /** Os limites da pinça desta mão: a calibragem mede a esquerda e a direita em separado. */
  #limits(h) { return { ...this.o, ...this.o.hands?.[h.side] } }
  #closeAt(h, o = this.#limits(h)) {
    const widest = Math.max(...h.ratios.map((p) => p.r))
    const aimed = h.lock && !this.o.calm && (h.lock.on ??= !!this.hit(h.lock.sx, h.lock.sy) && this.hit(h.lock.sx, h.lock.sy).id !== 'space')
    return Math.max(o.pinchClose, Math.min(o.pinchFar, widest * o.pinchFall)) + o.pinchBoost + (aimed ? this.o.pinchAim : 0)
  }

  #pinch(h, t) {
    const { m } = h, o = this.#limits(h)
    // Um quadro lido como punho no meio da pinça é falha de leitura.
    h.clenched = m.fist ? (h.clenched ?? t) : null
    const clenched = m.fist && t - h.clenched >= 80
    if (h.pinching) {
      // Punho no começo da pinça: a intenção era fechar a mão.
      const fist = clenched && h.pinch && !h.pinch.grabbing && t - h.pinch.t0 < 350
      if (fist) h.pinch = null
      // Quem abre pouco os dedos também solta: vale o quanto se afastaram do ponto mais fechado.
      h.tightest = Math.min(h.tightest, m.pinchRatio)
      const limit = Math.min(o.pinchOpen + o.pinchBoost, h.tightest + this.o.pinchLift)
      h.openSince = m.pinchRatio > limit ? (h.openSince ?? t) : null
      if (fist || m.pinchRatio > limit + 0.2 || (h.openSince !== null && t - h.openSince >= this.o.pinchLetMs)) {
        h.openSince = null
        h.ratios = [h.ratios.at(-1)]
        h.pinching = false
        h.closedFrames = 0
        h.releasedAt = t
      }
      return
    }
    // Falando, a mão junta os dedos o tempo todo: só conta a que estava de frente e quieta.
    if (h.m.facing && h.m.upright && Math.hypot(h.vx, h.vy) < this.o.armMaxSpeed) h.calmSince ??= t
    else if (h.closedFrames === 0) h.calmSince = null
    const widest = Math.max(...h.ratios.map((p) => p.r))
    const closing = h.closedFrames > 0 || widest - m.pinchRatio > o.pinchDrop || m.pinchRatio < o.pinchTight
    const shut = m.pinchRatio < this.#closeAt(h, o) && closing && !clenched && !h.sweep
    if (!shut) { h.closedFrames = 0; return }
    if (++h.closedFrames === 1) h.closedAt = t
    // Mais de um quadro confirma; com a câmera lenta, dedos bem encostados valem no primeiro.
    const sure = (h.closedFrames >= 2 && t - h.closedAt >= this.o.pinchSureMs) || (this.gap > 60 && m.pinchRatio < o.pinchTight)
    if (this.o.calm && (h.calmSince == null || h.closedAt - h.calmSince < this.o.calmMs)) return
    if (!sure || m.fist || (m.curled && t - h.closedAt < this.o.pinchFistMs)) return
    // Os outros dedos ainda se mexem: pode ser um punho fechando ou abrindo. Espera pararem.
    const now = h.ratios.at(-1).c, before = h.ratios.findLast((p) => t - p.t >= 95) ?? h.ratios[0]
    if (Math.max(now, before.c) > 50 && Math.abs(now - before.c) > this.o.pinchCurl) return
    h.pinching = true
    h.openSince = null
    h.tightest = m.pinchRatio
    // Fechar os dedos move a mão: vale o ponto de um instante antes.
    // Com a mira presa, vale o alvo em que ela prendeu.
    const p = h.lock ?? this.#at(h, h.closedAt - 60)
    h.pinch = { t0: t, x0: p.sx, y0: p.sy, gx0: p.gx, gy0: p.gy, cam0: p.cam, target: this.hit(p.sx, p.sy), grabbing: false }
  }

  /** Só o polegar esticado. Depois de mostrado, a mão fechada só volta a ser punho quando se abre: recolher o polegar não congela nem fecha nada. */
  #thumb(h, t) {
    if (this.o.vote) return this.#vote(h, t)
    if (h.vote) h.vote = null
    // De que lado está o polegar na imagem, contado só enquanto ele aparece: a mão aberta de antes não interfere.
    const shown = this.o.point && isThumb(h.m, this.o, !!h.thumb), z = h.m.normal[2]
    h.backing = !shown ? 0 : Math.abs(z) > 0.45 ? clamp((h.backing ?? 0) + Math.sign(z), -3, 3) : (h.backing ?? 0) * 0.6
    h.thumb = shown && !h.pinching && !this.zoom && this.#back(h)
    h.thumbAt = h.thumb ? (h.thumbAt ?? t) : null
    if (h.thumb && t - h.thumbAt >= 200) h.thumbed = true // fechando o punho, o polegar passa por aqui mais depressa
    if (!this.o.point || h.m.open) h.thumbed = false
    if (!h.thumb && !h.thumbed) return
    h.fistSince = h.closed = null
    h.pull = h.turn = 0
  }

  /** Polegar para cima, gostei; para baixo, menos disso. Vale com qualquer uma das mãos, de frente, de costas ou de lado, uma vez por sinal. */
  #vote(h, t) {
    const { x, y } = h.m.thumbUp, up = Math.abs(y) > (h.vote ? 0.5 : 0.66) * Math.hypot(x, y) ? -Math.sign(y) : 0
    const dir = isThumb(h.m, this.o, !!h.vote) && !h.pinching && !this.zoom ? up : 0
    h.thumb = !!dir
    if (dir) {
      if (h.vote?.dir !== dir) h.vote = { dir, t0: t, k: 0, done: false }
      const v = h.vote
      v.seen = t
      v.k = clamp((t - v.t0) / this.o.voteMs)
      if (t - v.t0 >= 200) h.thumbed = true
      if (v.k === 1 && !v.done) { v.done = true; if (h.sweep) this.#cancelSweep(h, t); this.#dropFlip(h); h.ignore = { dir: 0, until: t + 700 }; this.emit({ type: 'vote', v: dir, t }) }
    } else if (h.vote && t - h.vote.seen > (h.vote.done ? 250 : 140)) h.vote = null
    if (h.m.open) h.thumbed = false
    if (!h.thumb && !h.thumbed) return
    h.fistSince = h.closed = null
    h.pull = h.turn = 0
  }

  /** As costas da mão estão para a tela, ou a mão está de lado. Com a palma para a tela, polegar esticado ainda é só um punho.
   *  Só recusa quando os dois sinais concordam: a mão que o rastreador reconheceu e os dedos dobrados na frente da palma. */
  #back(h) { return !(h.side && h.m.normal[2] * h.lately > (h.thumb ? 2 : 1.3) && h.m.curlFront > 0) }

  /** De quem é a mão que mostra o polegar, de costas para a tela: 1 é a direita, -1 a esquerda, 0 ainda não se sabe. */
  #owner(h) {
    // De costas, o lado do polegar na imagem basta, e não depende da profundidade. De lado, vale o que o rastreador reconheceu.
    // Contam só as últimas leituras: uma mão pode entrar no lugar da outra sem a imagem ficar vazia.
    const v = Math.abs(h.backing ?? 0) >= 2 ? -h.backing : h.side ? h.lately : 0
    return Math.abs(v) < 2 ? 0 : Math.sign(v)
  }

  /** O indicador apontado para um lado, ou só o polegar: o da mão direita avança, o da esquerda volta. Vale mesmo sem o controle ligado: a mão deitada não conta como erguida.
   *  Uma vez por sinal: para repetir, recolher ou erguer o dedo e apontar de novo. */
  #point(h, t) {
    const p = h.point, to = this.o.point && !h.pinching && !this.zoom ? pointing(h.m, this.o, !!p && !p.thumb) : null, thumb = !to && h.thumb
    const dir = to?.dir ?? (thumb ? this.#owner(h) || (p?.thumb ? p.dir : 0) : 0)
    if (dir) {
      if (p && p.dir === dir && p.thumb === thumb) { p.seen = t; if (p.done) return } else if (p && t - p.seen < this.o.pointRestMs) return
      else { h.point = { dir, t0: t, seen: t, k: 0, done: false, thumb }; return }
      p.k = clamp((t - p.t0) / (thumb ? this.o.thumbMs : to.lean >= this.o.pointFlat ? this.o.pointMs : this.o.pointSlowMs))
      if (p.k < 1) return
      p.done = true
      if (h.sweep) this.#cancelSweep(h, t)
      this.#dropFlip(h)
      h.ignore = { dir: 0, until: t + 700 }
      this.emit({ type: 'point', dir, thumb, t })
    } else if (p && t - p.seen > (p.done ? this.o.pointRestMs : 140)) h.point = null
  }

  /** Quanto falta para a pinça valer, de 0 a 1. */
  #closing(h) { return h.active && !h.m.fist ? clamp(1 - (h.m.pinchRatio - this.#closeAt(h)) / 0.35) : 0 }

  // Os dedos começam a fechar: a mira prende no que estava sob o seletor, e o movimento dos dedos não troca o alvo.
  #aim(h, t) {
    if (h.pinching) return
    const k = this.#closing(h), l = h.lock
    if (l && (k < this.o.lockOff || Math.hypot(h.gx - l.gx, h.gy - l.gy) > this.o.lockSlip)) h.lock = null
    if (!h.lock && k >= this.o.lockAt && !h.sweep) h.lock = this.#at(h, t - 90)
  }

  #zoom() {
    const pair = this.tracks.filter((h) => h.active && h.pinching && h.pinch)
    if (this.zoom?.frame) return
    if (this.zoom) {
      if (pair.length < 2) return this.#endZoom()
      const d = this.#spread(pair)
      const z = this.zoom
      z.scale = d / z.d0
      const now = this.#pose(z.pair)
      this.emit({
        type: 'zoommove', target: z.target, scale: z.scale,
        roll: wrap(now.angle - z.pose.angle), // girar como um volante
        yaw: (now.lead - z.pose.lead) * 90, // uma mão à frente da outra vira o conteúdo de lado
        dx: now.x - z.pose.x, dy: now.y - z.pose.y,
      })
      return
    }
    if (pair.length < 2) return
    const holder = pair.find((h) => h.pinch.grabbing)
    const loud = pair.filter((h) => h.pinch.sound)
    for (const h of loud) this.#endSound(h.pinch)
    if (this.scrub) this.#endScrub()
    else if (loud.length) { /* o som já parou */ } else if (holder) this.emit({ type: 'grabcancel', target: holder.pinch.target })
    const [a, b] = pair
    const target = holder?.pinch.target ?? this.hit((a.sx + b.sx) / 2, (a.sy + b.sy) / 2) ?? a.pinch.target ?? b.pinch.target
    const sides = a.sx <= b.sx ? [a, b] : [b, a]
    this.zoom = { d0: this.#spread(pair), scale: 1, target, pair: sides, pose: this.#pose(sides) }
    this.emit({ type: 'zoomstart', target })
  }

  // Polegares e indicadores formam uma janela: afastar as mãos amplia, aproximar reduz.
  #frame(t) {
    const pair = this.tracks.filter((h) => h.active && h.ellSince !== null && !h.pinching)
    const z = this.zoom
    if (z?.frame) {
      if (pair.length < 2) return this.#endZoom()
      if (pair.some((h) => h.seen !== t)) return
      z.scale = this.#spread(pair) / z.d0
      this.emit({ type: 'zoommove', target: z.target, frame: true, scale: z.scale, roll: 0, yaw: 0, dx: 0, dy: 0 })
      return
    }
    if (z || pair.length < 2 || pair.some((h) => h.seen !== t || t - h.ellSince < this.o.frameHoldMs || Math.hypot(h.vx, h.vy) > this.o.frameMaxSpeed)) return
    const [a, b] = pair
    const target = this.hit((a.sx + b.sx) / 2, (a.sy + b.sy) / 2)
    for (const h of pair) { if (h.sweep) this.#cancelSweep(h, t); this.#dropFlip(h); h.pinch = null }
    this.zoom = { frame: true, d0: this.#spread(pair), scale: 1, target, pair }
    this.emit({ type: 'zoomstart', target, frame: true })
  }

  /** Dois dedos em V, parados: o comando dos olhos. Vale uma vez até a mão mudar. */
  #vee(h, t) {
    if (!h.veeSince) { h.veeDone = false; return }
    if (h.pinching || Math.hypot(h.vx, h.vy) > this.o.armMaxSpeed) h.veeSince = t
    if (h.veeDone || t - h.veeSince < this.o.veeMs) return
    h.veeDone = true
    this.emit({ type: 'vee', x: h.sx, y: h.sy, t })
  }

  #spread([a, b]) {
    return Math.max(0.05, Math.hypot(a.m.x - b.m.x, a.m.y - b.m.y))
  }

  #pose([a, b]) {
    return {
      angle: (Math.atan2(b.m.y - a.m.y, b.m.x - a.m.x) * 180) / Math.PI,
      lead: Math.log(a.lift / b.lift),
      x: (a.gx + b.gx) / 2,
      y: (a.gy + b.gy) / 2,
    }
  }

  // Duas mãos abertas: juntas e depois separadas abrem.
  #pair(t) {
    const both = this.tracks.filter((h) => h.active)
    const usable = both.length === 2 && both.every((h) => !h.pinching && !h.m.fist && h.m.upright) && !both.every((h) => h.ellSince !== null) && !this.zoom
    const p = this.pair
    if (!usable) return this.#dropPair()
    if (both.some((h) => h.seen !== t)) return
    const [a, b] = both[0].m.x <= both[1].m.x ? both : [both[1], both[0]]
    const size = (a.lift + b.lift) / 2
    const d = Math.hypot(a.m.x - b.m.x, a.m.y - b.m.y) / size
    const still = both.every((h) => Math.hypot(h.vx, h.vy) < this.o.pairStill)
    const near = d < this.o.pairNear
    if (near && still && t > this.pairRest) {
      if (!this.pairHold) this.pairHold = { since: t }
      if (t - this.pairHold.since >= this.o.pairHoldMs) {
        if (p?.moving) this.emit({ type: 'spreadcancel' })
        this.pair = { dir: 1, t, d0: d, ax: a.m.x, bx: b.m.x, k: 0, moving: false }
        return
      }
    } else this.pairHold = null
    if (!p) return
    if (t - p.t > this.o.pairMaxMs) return this.#dropPair()
    p.k = clamp((d - p.d0) / this.o.pairTravel)
    const share = Math.min((p.ax - a.m.x) / size, (b.m.x - p.bx) / size)
    if (p.k > 0.12 && share > 0.12) {
      p.moving = true
      for (const h of both) if (h.sweep) this.#cancelSweep(h, t)
      this.emit({ type: 'spreadmove', dir: p.dir, k: p.k })
    }
    if (p.k >= 1 && share >= this.o.pairShare) this.#donePair(t)
  }

  #donePair(t) {
    const two = this.tracks.filter((h) => h.active)
    this.pair = null
    this.pairRest = t + this.o.pairRestMs
    for (const h of two) { h.ignore = { dir: 0, until: t + 600 }; h.flip = null }
    const x = two.reduce((s, h) => s + h.sx, 0) / two.length
    const y = two.reduce((s, h) => s + h.sy, 0) / two.length
    this.emit({ type: 'open', target: this.hit(x, y), x, y, t })
  }

  #dropPair() {
    if (this.pair?.moving) this.emit({ type: 'spreadcancel' })
    this.pair = null
    this.pairHold = null
  }

  #endZoom() {
    const { target, scale, frame, pair } = this.zoom
    this.zoom = null
    // As duas pinças já foram usadas: soltar a segunda não vira seleção.
    for (const h of this.tracks) h.pinch = null
    // Desfazer a moldura abre ou baixa as mãos: isso não é abrir, fechar nem varrer.
    if (frame) for (const h of pair) { h.ellSince = null; h.ignore = { dir: 0, until: h.seen + 700 }; this.pairRest = h.seen + 900 }
    this.emit({ type: 'zoomend', target, scale, frame })
  }

  #grab(h, t) {
    const p = h.pinch
    if (!p || this.zoom) return
    if (!h.pinching) {
      const quick = p.grabbing && !p.jog && !p.sound && t - p.t0 <= this.o.quickMs + this.o.pinchLetMs && p.far < this.o.quickMove
      const still = quick || (p.grabbing && !p.strayed && t - p.t0 <= this.o.stillMs)
      if (p.sound) this.#endSound(p)
      else if (this.scrub === h) this.#endScrub()
      else if (still) this.emit({ type: 'grabcancel', target: p.target, still })
      else if (p.grabbing) this.emit({ type: 'grabend', target: p.target, x: h.sx, y: h.sy, t })
      // Num botão não há o que arrastar: vale a pinça mais longa, se a mão ficou nele até soltar.
      const press = p.target?.id === 'button' && !p.grabbing && t - p.t0 <= this.o.stillMs * 1.6 && (!p.strayed || same(this.hit(h.sx, h.sy), p.target))
      if (p.target && (still || press || (!p.grabbing && t - p.t0 <= (p.strayed ? this.o.tapMs : this.o.stillMs)))) this.emit({ type: 'tap', target: p.first ?? p.target, x: p.x0, y: p.y0, t, hand: this.#hand(h) })
      h.pinch = null
      return
    }
    const gone = Math.hypot(h.gx - p.gx0, h.gy - p.gy0), moved = gone > this.o.grabMove
    p.far = Math.max(p.far ?? 0, gone)
    p.lift0 ??= h.lift
    p.strayed ||= moved || Math.abs(Math.log(h.lift / p.lift0)) > 0.18
    if (!p.grabbing) {
      const held = t - p.t0 > (p.target?.carry ? this.o.carryMs : this.o.tapMs)
      if (!p.target?.draggable || !(moved || held)) return
      p.grabbing = true
      if (!held && p.target.carry) { p.first = p.target; p.target = p.target.carry }
      // Com um vídeo aberto, uma das mãos cuida do som: para cima aumenta, para baixo diminui.
      if (p.target.jog && this.o.loud && this.#hand(h) === this.o.soundHand) {
        p.sound = true
        return this.emit({ type: 'soundstart', target: p.target })
      }
      // Vídeo ou apresentação aberta: a pinça mantida passa o tempo, com um movimento curto.
      if (p.target.jog && !this.scrub) {
        this.scrub = h
        const { x0, x1 } = this.o.zone
        // Mede na imagem da câmera: o cursor encosta na borda da tela antes de a mão parar.
        const reach = reachFrom(p.cam0, h.lift / this.aspect), left = reach.left / (x1 - x0), right = reach.right / (x1 - x0)
        p.jog = { cam0: p.cam0, reach, offset: 0, far: 0, x0: clamp(p.x0, left + 0.03, 0.97 - right), y0: p.y0, left, right }
        this.emit({ type: 'scrubstart', target: p.target })
      } else {
        p.pose = { tilt: h.m.tilt, lift: h.lift, n: [...h.n] }
        this.emit({ type: 'grabstart', target: p.target, x: p.x0, y: p.y0 })
      }
    }
    if (p.sound) return this.emit({ type: 'soundmove', target: p.target, by: (p.gy0 - h.gy) / this.o.soundRange })
    if (p.jog) {
      p.jog.offset = offsetOf(h.cam - p.jog.cam0, p.jog.reach)
      if (Math.abs(p.jog.offset) > Math.abs(p.jog.far)) p.jog.far = p.jog.offset
      this.emit({ type: 'scrubmove', target: p.target, offset: p.jog.offset })
      return
    }
    // O conteúdo sai do lugar aos poucos, sem salto, e anda menos que a mão.
    const { drag } = this.o, far = Math.hypot(h.gx - p.gx0, h.gy - p.gy0), calm = far ? (Math.max(0, far - this.o.grabMove) / far) * drag : 0
    const deg = (v) => (Math.asin(clamp(v, -1, 1)) * 180) / Math.PI
    this.emit({
      type: 'grabmove', target: p.target, x: h.sx, y: h.sy, dx: (h.gx - p.gx0) * calm, dy: (h.gy - p.gy0) * calm,
      go: (h.gx - p.gx0) * calm / 0.65, // passar conteúdos acompanha a mão inteira; só mover uma peça anda menos
      // Três dimensões: girar o pulso, virar a palma e aproximar ou afastar a mão.
      roll: wrap(h.m.tilt - p.pose.tilt) * drag, yaw: (deg(h.n[0]) - deg(p.pose.n[0])) * drag, pitch: (deg(h.n[1]) - deg(p.pose.n[1])) * drag, depth: (h.lift / p.pose.lift) ** drag,
    })
  }

  // Mão aberta, de frente, que gira pelo pulso como um botão de volume: para a direita avança, para a esquerda volta.
  #turn(h, t) {
    const { m } = h, d = this.dial, target = this.o.dial
    const free = target && m.open && !h.pinching && !m.fist && !this.zoom && !this.scrub && !h.sweep && h.ellSince === null && !this.pair?.moving
    if (d) {
      if (d.h !== h) return
      const angle = wrap(m.tilt - d.base), wrist = Math.hypot(m.wristX - d.x, m.wristY - d.y) / m.size
      // Um quadro mal lido no meio do giro não solta o vídeo.
      d.bad = free && target === d.target && wrist < 1.6 && Math.abs(angle) < 100 ? null : (d.bad ?? t)
      d.rest = Math.abs(angle) < this.o.dialTurn * 0.2 ? (d.rest ?? t) : null
      if (h.pinching || target !== d.target || (d.bad !== null && t - d.bad > 120) || (d.rest !== null && t - d.rest >= this.o.dialEndMs)) return this.#endDial(t)
      if (d.bad !== null) return
      d.angle = clamp(angle, -75, 75)
      d.offset = clamp(angle / this.o.dialTurn, -1.2, 1.2)
      if (Math.abs(d.offset) > Math.abs(d.far)) d.far = d.offset
      return this.emit({ type: d.sound ? 'soundmove' : 'scrubmove', target: d.target, offset: d.offset })
    }
    if (!free || this.dial || !m.facing || this.#busyPair(h)) { h.level = h.tilted = null; return }
    if (Math.abs(m.tilt) <= this.o.dialRest) {
      // O meio do giro é o jeito de cada um deixar a mão em pé.
      const quiet = Math.hypot(h.vx, h.vy) < this.o.pairStill
      h.level = quiet ? { t, since: h.level?.since ?? t, base: h.level ? h.level.base + (m.tilt - h.level.base) * 0.15 : m.tilt, x: m.wristX, y: m.wristY } : null
      h.tilted = null
      return
    }
    const l = h.level
    if (!l || l.t - l.since < 150) return
    const angle = wrap(m.tilt - l.base), wrist = Math.hypot(m.wristX - l.x, m.wristY - l.y) / m.size
    if (t - l.t > this.o.dialMaxMs || wrist > this.o.dialDrift) { h.level = null; return }
    h.tilted = Math.abs(angle) >= this.o.dialStart ? (h.tilted ?? t) : null
    if (h.tilted === null || t - h.tilted < this.o.dialHoldMs) return
    this.#dropFlip(h)
    const sound = !!this.o.loud && this.#hand(h) === this.o.soundHand
    this.dial = { h, target, sound, base: l.base, x: l.x, y: l.y, offset: 0, far: 0, angle, rest: null, bad: null }
    h.level = h.tilted = null
    this.emit({ type: sound ? 'soundstart' : 'scrubstart', target, dial: true })
  }
  #endDial(t) {
    const { h, target, offset, far, sound } = this.dial
    this.dial = null
    // Voltar a mão ao lugar não é varrer nem virar.
    h.ignore = { dir: 0, until: t + 600 }
    h.flip = h.sideSince = null
    this.emit({ type: sound ? 'soundend' : 'scrubend', target, offset, far, dial: true })
  }

  #endSound(p) { p.sound = false; this.emit({ type: 'soundend', target: p.target }) }

  #endScrub() {
    const p = this.scrub.pinch
    this.scrub = null
    if (p) this.emit({ type: 'scrubend', target: p.target, offset: p.jog.offset, far: p.jog.far })
  }

  // Mão de lado, em pé, que cai pelo pulso para a esquerda ou para a direita.
  #flip(h, t) {
    const { m } = h
    const tilt = Math.abs(m.tilt)
    if (h.pinch?.grabbing || this.zoom || h.sweep || h.ellSince !== null || h.closed || h.point || this.#busyPair(h)) return this.#dropFlip(h)
    if (tilt <= this.o.flipUpright) {
      // Só vale de novo depois de levantar a mão.
      h.sideSince = m.side ? (h.sideSince ?? t) : null
      if (h.flip?.moving) this.emit({ type: 'sweepcancel' })
      // O pulso se compara com um instante antes: quem baixa o braço já o moveu.
      const p = this.#at(h, t - 200)
      h.flip = m.side && t - h.sideSince >= this.o.flipReadyMs ? { t0: t, x: p.wx, y: p.wy, moving: false } : null
      return
    }
    h.sideSince = null
    const f = h.flip
    if (!f) return
    const wrist = Math.hypot(m.wristX - f.x, m.wristY - f.y) / m.size
    if (t - f.t0 > this.o.flipMaxMs || wrist > this.o.flipWrist) return this.#dropFlip(h)
    const dir = Math.sign(m.tilt)
    if (tilt < this.o.flipFall) {
      f.moving = true
      this.emit({ type: 'sweepmove', offset: dir * 0.5 * ((tilt - this.o.flipUpright) / (this.o.flipFall - this.o.flipUpright)) })
      return
    }
    h.flip = null
    h.flipped = t
    h.pinch = null
    h.fistSince = null
    h.ignore = { dir: 0, until: t + 700 }
    this.emit({ type: 'flip', dir, t })
  }

  #dropFlip(h) {
    if (h.flip?.moving) this.emit({ type: 'sweepcancel' })
    h.flip = null
  }

  // Os dois punhos fechados, como quem junta tudo nas mãos: rearruma a tela. Enquanto durar, nenhum deles congela nem fecha.
  #gather(t) {
    const both = this.tracks.filter((h) => h.active && h.m.fist && !h.thumb && !h.thumbed && !h.pinching && !this.zoom)
    const g = this.gather
    if (both.length < 2) {
      if (g && t - g.last > this.o.fistBlinkMs) {
        this.gather = null
        // Os punhos já foram usados: só valem de novo depois de abrir as mãos.
        for (const h of this.tracks) if (h.m.fist) { h.closed ??= { t, path: [] }; h.fistSeen = t; h.fistDone = h.pulled = true }
      }
      return
    }
    if (!g) { this.gather = { since: t, last: t, done: false }; return }
    g.last = t
    if (both.some((h) => Math.hypot(h.vx, h.vy) > this.o.pairStill)) g.since = t
    if (g.done || t - g.since < this.o.gatherMs) return
    g.done = true
    for (const h of both) h.ignore = { dir: 0, until: t + 700 }
    this.emit({ type: 'reset', t })
  }

  // Punho parado congela; punho puxado para o lado volta à tela anterior. Um punho faz cada coisa uma vez.
  #fist(h, t) {
    if (h.thumb || h.thumbed) return
    if (this.gather) { h.fistSince = null; h.pull = h.turn = 0; return }
    // Girar a mão borra a imagem: um instante sem ler o punho não o desfaz.
    if (h.m.fist) h.fistSeen = t
    const kept = h.closed && t - h.fistSeen < this.o.fistBlinkMs
    if (!(h.m.fist || kept) || (!h.closed && !h.m.upright) || h.pinching || this.zoom || this.tracks.some((o) => o.pinching)) {
      h.fistSince = null
      h.pull = h.turn = 0
      if (!h.m.fist && !kept) { h.fistDone = h.pulled = false; h.closed = null }
      return
    }
    if (!h.m.fist) return
    h.closed ??= { t, path: [] }
    const path = h.closed.path, rested = t - h.closed.t > this.o.fistRestMs
    // Ao fechar os dedos a mão ainda se ajeita: o giro só conta depois.
    const yaw = (Math.atan2(h.n[0], h.n[2]) * 180) / Math.PI
    path.push({ t, x: h.m.x, y: h.m.y, tilt: h.m.tilt, yaw, rested })
    while (t - path[0].t > this.o.turnMs) path.shift()
    if (!h.pulled && rested) {
      const from = path.find((p) => t - p.t <= this.o.pullMs)
      const dx = (h.m.x - from.x) / h.m.size, dy = (h.m.y - from.y) / h.m.size
      h.pull = Math.abs(dx) > 2 * Math.abs(dy) ? clamp((Math.abs(dx) - this.o.fistDrift) / (this.o.pullTravel - this.o.fistDrift)) : 0
      // Girar é mudar a mão de ângulo sem tirá-la do lugar: como uma chave, ou mostrando as costas dela.
      const start = path.find((p) => p.rested)
      const moved = start ? Math.hypot(h.m.x - start.x, h.m.y - start.y) / h.m.size : 0
      const angle = start ? Math.max(Math.abs(wrap(h.m.tilt - start.tilt)) / this.o.turnTilt, Math.abs(wrap(yaw - start.yaw)) / this.o.turnYaw) : 0
      h.turn = moved < this.o.turnTravel ? clamp((angle - 0.3) / 0.7) : 0
      h.turnFrames = h.turn >= 1 ? (h.turnFrames ?? 0) + 1 : 0
      const type = h.pull >= 1 ? 'back' : h.turnFrames >= 2 ? 'close' : null
      if (type) {
        h.pulled = h.fistDone = true
        h.pull = h.turn = h.turnFrames = 0
        h.ignore = { dir: 0, until: t + 700 }
        return this.emit(type === 'back' ? { type, t } : { type, target: this.hit(h.gx, h.gy), x: h.gx, y: h.gy, t })
      }
    }
    // Andou ou girou: a contagem para congelar recomeça de onde a mão está.
    if (h.fistSince === null || h.turn > 0.5 || Math.hypot(h.m.x - h.fistAt.x, h.m.y - h.fistAt.y) / h.m.size > this.o.fistDrift) { h.fistSince = t; h.fistAt = { x: h.m.x, y: h.m.y } }
    if (!h.fistDone && t - h.fistSince >= this.o.fistMs) {
      h.fistDone = true
      this.emit({ type: 'freeze', t })
    }
  }

  #sweep(h, t) {
    const free = !h.pinching && h.ellSince === null && !this.zoom && !h.m.fist && !this.#opposed(h)
    const s = h.sweep
    if (s) {
      if (!free) return this.#cancelSweep(h)
      s.travel = ((h.m.x - s.x0) / h.m.size) * s.dir
      s.peak = Math.max(s.peak, h.vx * s.dir)
      this.emit({ type: 'sweepmove', offset: s.dir * clamp(s.travel / 4, 0, 1) })
      if (h.vx * s.dir < this.o.sweepSettle || t - s.t0 > this.o.sweepMaxMs) this.#finishSweep(h, t)
      return
    }
    const speed = Math.abs(h.vx)
    const dir = Math.sign(h.vx)
    const ignored = t < h.ignore.until && (h.ignore.dir === 0 || h.ignore.dir === dir)
    if (h.flip?.moving) return
    const settling = h.releasedAt && t - h.releasedAt < 250
    if (!free || !h.m.open || ignored || settling || speed < this.o.sweepStart * this.o.page || speed < 1.7 * Math.abs(h.vy)) return
    // Só uma varredura por vez, mesmo com as duas mãos no ar.
    if (this.tracks.some((o) => o.sweep || o.pinching) || this.#busyPair(h)) return
    h.sweep = { dir, t0: t, x0: this.#at(h, t - 100).x, travel: 0, peak: speed }
  }

  // A outra mão vai para o lado contrário: é um gesto das duas, não uma varredura.
  #opposed(h) {
    return this.tracks.some((o) => o !== h && o.active && Math.abs(o.vx) > 2 && Math.sign(o.vx) !== Math.sign(h.vx))
  }
  // Mãos juntas e prontas para abrir, abrindo ou fechando, ou uma segurando a cena.
  #busyPair(h) {
    return this.pair?.dir === 1 || !!this.pair?.moving || this.tracks.some((o) => o !== h && o.pinch?.grabbing)
  }

  #finishSweep(h, t) {
    const s = h.sweep
    const ok = s.peak >= this.o.sweepPeak * this.o.page && s.travel >= this.o.sweepTravel * this.o.page && t - s.t0 <= this.o.sweepMaxMs + 150
    if (!ok) return this.#cancelSweep(h, t)
    h.sweep = null
    h.ignore = { dir: -s.dir, until: t + this.o.sweepIgnoreMs }
    this.emit({ type: 'sweep', dir: s.dir, t })
  }

  #cancelSweep(h, t = h.seen) {
    h.sweep = null
    h.ignore = { dir: 0, until: t + 250 }
    this.emit({ type: 'sweepcancel' })
  }
}
