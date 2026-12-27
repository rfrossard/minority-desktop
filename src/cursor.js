// Luz nas pontas dos dedos, cursor, legenda do gesto e relógio da cena, por cima de tudo.
import { push } from './jog.js'
import { dial, ring, ringSize } from './ring.js'
import { tr } from './i18n.js'
import { toScreen } from './lens.js'
const TIPS = [4, 8, 12, 16, 20]

function spark(rgb) {
  const c = document.createElement('canvas'); c.width = c.height = 128
  const g = c.getContext('2d'), f = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  f.addColorStop(0, '#fff'); f.addColorStop(0.09, '#fff'); f.addColorStop(0.17, `rgba(${rgb},.75)`); f.addColorStop(0.42, `rgba(${rgb},.17)`); f.addColorStop(1, `rgba(${rgb},0)`)
  g.fillStyle = f; g.fillRect(0, 0, 128, 128)
  return c
}

export class Cursor {
  constructor(canvas) {
    this.canvas = canvas
    this.g = canvas.getContext('2d')
    this.cold = spark('120,214,255')
    this.warm = spark('255,190,110')
    this.memory = new Map()
  }

  begin() {
    const { canvas, g } = this
    const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio, 2)
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr) }
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, w, h)
    // Um quadro só apagado pode não ser entregue à tela, e o último círculo ficaria parado sobre a página.
    g.fillStyle = 'rgba(0,0,0,.01)'; g.fillRect(0, 0, 1, 1)
    return [g, w, h]
  }

  /** lit: quanto cada mão está acesa no ritual, [esquerda, direita]; null fora dele. */
  draw(view, zone, clock, lit) {
    const { g } = this
    const w = innerWidth, h = innerHeight
    for (const id of this.memory.keys()) if (!view.hands.some((x) => x.id === id)) this.memory.delete(id)
    const live = view.hands.filter((x) => x.active)
    if (view.framing && live.length === 2 && !lit && !view.frozen) this.#window(live, view.framing, zone, w, h)
    else if (view.zooming && live.length === 2 && !lit) {
      const [a, b] = live.map((q) => this.#pinchPoint(q, zone, w, h))
      g.strokeStyle = 'rgba(255,206,140,.55)'; g.lineWidth = 1
      g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke()
      g.beginPath(); g.arc((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 5, 0, 7); g.stroke()
    }
    for (const hand of view.hands) {
      this.#tips(hand, zone, w, h, lit)
      if (!lit) this.#ring(hand, view, zone, w, h)
      if (!lit) this.#mark(hand, view, zone, w, h)
    }
    if (clock) this.#clock(clock, view.scrubbing, w)
  }
  /** Apresentando: só um ponto discreto e, durante o avanço, o trilho. */
  drawQuiet(view, zone, w, h) {
    const { g } = this
    for (const hand of view.hands) if (hand.point) this.#arrow(hand, zone, w, h)
    for (const hand of view.hands) if (hand.active) {
      if (hand.jog) this.#track(hand.jog, w, h)
      const x = hand.x * w, y = hand.y * h
      g.strokeStyle = 'rgba(2,12,18,.55)'; g.lineWidth = 4; g.beginPath(); g.arc(x, y, 8, 0, 7); g.stroke()
      g.strokeStyle = hand.pinching ? 'rgb(255,206,140)' : 'rgba(255,255,255,.85)'; g.lineWidth = 1.6; g.beginPath(); g.arc(x, y, hand.pinching ? 5 : 8, 0, 7); g.stroke()
      if (hand.turn > 0) { g.strokeStyle = 'rgb(255,206,140)'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 18, -Math.PI / 2, -Math.PI / 2 + hand.turn * Math.PI * 2); g.stroke() }
    }
  }
  /** A janela entre as duas mãos em L, com cantos marcados e o tamanho atual. */
  #window(hands, scale, zone, w, h) {
    const { g } = this
    const at = hands.flatMap((q) => [2, 4, 5, 8].map((i) => toScreen(q.landmarks[i], zone, w, h)))
    const xs = at.map((p) => p[0]), ys = at.map((p) => p[1])
    const x = Math.min(...xs), y = Math.min(...ys), W = Math.max(...xs) - x, H = Math.max(...ys) - y
    const c = Math.min(46, W / 4, H / 4)
    g.save()
    g.fillStyle = 'rgba(200,238,255,.07)'; g.fillRect(x, y, W, H)
    g.strokeStyle = 'rgba(255,206,140,.4)'; g.lineWidth = 1; g.strokeRect(x, y, W, H)
    g.strokeStyle = 'rgb(255,214,158)'; g.lineWidth = 3; g.lineCap = 'round'
    g.beginPath()
    for (const [px, py, sx, sy] of [[x, y, 1, 1], [x + W, y, -1, 1], [x, y + H, 1, -1], [x + W, y + H, -1, -1]]) { g.moveTo(px + sx * c, py); g.lineTo(px, py); g.lineTo(px, py + sy * c) }
    g.stroke()
    g.shadowColor = 'rgba(2,12,18,.9)'; g.shadowBlur = 8
    g.font = "300 26px 'Avenir Next Condensed','Avenir Next','Helvetica Neue',system-ui,sans-serif"; g.textAlign = 'center'; g.fillStyle = 'rgb(255,226,188)'
    g.fillText(`${Math.round(scale * 100)}%`, x + W / 2, y > 60 ? y - 16 : y + H + 34)
    g.restore()
  }
  #pinchPoint(hand, zone, w, h) {
    const [a, b] = [4, 8].map((i) => toScreen(hand.landmarks[i], zone, w, h))
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  }

  #tips(hand, zone, w, h, lit) {
    const { g } = this
    const m = this.memory.get(hand.id) ?? { trail: TIPS.map(() => []), glow: 0 }
    this.memory.set(hand.id, m)
    const want = hand.guide ? hand.glow : lit ? 0.45 + 0.75 * lit[hand.x < 0.5 ? 0 : 1] : hand.active ? 1 : 0.35 + 0.5 * hand.arming
    m.glow += (want - m.glow) * 0.18
    const base = Math.max(12, ((hand.size / (zone.y1 - zone.y0)) * h) * 0.17)
    g.save()
    g.globalCompositeOperation = 'lighter'
    TIPS.forEach((i, n) => {
      const p = toScreen(hand.landmarks[i], zone, w, h)
      const tail = m.trail[n]
      tail.push(p)
      if (tail.length > 9) tail.shift()
      const hot = hand.pinching && n < 2
      g.lineCap = 'round'
      for (let j = 1; j < tail.length; j++) {
        g.strokeStyle = `rgba(${hot ? '255,200,130' : '150,224,255'},${(j / tail.length) ** 2 * 0.22 * m.glow})`
        g.lineWidth = (j / tail.length) * base * 0.09
        g.beginPath(); g.moveTo(...tail[j - 1]); g.lineTo(...p.map((v, k) => (j === tail.length - 1 ? v : tail[j][k]))); g.stroke()
      }
      const s = base * (hot ? 1.5 : 1.15) * (0.55 + 0.45 * m.glow)
      g.globalAlpha = Math.min(1, m.glow) * (hot ? 0.9 : 0.75)
      g.drawImage(hot ? this.warm : this.cold, p[0] - s, p[1] - s, s * 2, s * 2)
      g.globalAlpha = 1
    })
    g.restore()
  }

  /** Trilho curto em volta do ponto da pinça: o meio para, e a ponta é a velocidade máxima. */
  #track({ x0, y0, left, right, offset }, w, h) {
    const { g } = this, x = x0 * w, y = y0 * h, [a, b] = [x - left * w, x + right * w]
    const { dir } = push(offset)
    g.save()
    g.lineCap = 'round'
    for (const [color, width] of [['rgba(2,12,18,.5)', 6], ['rgba(214,244,255,.6)', 2]]) { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.moveTo(a, y); g.lineTo(b, y); g.stroke() }
    g.fillStyle = 'rgba(214,244,255,.9)'; g.fillRect(x - 1, y - 11, 2, 22)
    for (const [end, s] of [[a, -1], [b, 1]]) {
      g.strokeStyle = dir === s ? 'rgb(255,206,140)' : 'rgba(214,244,255,.7)'; g.lineWidth = dir === s ? 3 : 2
      for (const d of [0, 8]) { g.beginPath(); g.moveTo(end + s * (8 + d), y - 8); g.lineTo(end + s * (16 + d), y); g.lineTo(end + s * (8 + d), y + 8); g.stroke() }
    }
    if (dir) { g.strokeStyle = 'rgb(255,206,140)'; g.lineWidth = 4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + offset * (dir < 0 ? left : right) * w, y); g.stroke() }
    g.restore()
  }

  /** O círculo da abertura: conta o gesto que está sendo segurado e gira com o vídeo. */
  #ring(hand, view, zone, w, h) {
    if (!hand.seen) return
    const { g } = this, [x, y] = toScreen({ x: 1 - hand.cx / view.aspect, y: hand.cy }, zone, w, h), R = ringSize(hand.size, zone, w, h)
    const k = hand.arming || hand.gather || hand.pull || hand.turn || hand.fist
    if (hand.dial) return dial(g, x, y, R, hand.dial)
    if (k > 0) ring(g, x, y, R, { k, gold: true, spin: hand.turn ? hand.turn * 0.9 : 0 })
  }

  /** O seletor, entre as pontas do polegar e do indicador. Livre, são dois arcos que se fecham com a pinça;
   *  sobre um alvo, cantoneiras o contornam; preso, elas encostam nele e o seletor mostra o que a mão controla. */
  #mark(hand, view, zone, w, h) {
    const { g } = this, { frozen } = view
    if (hand.jog) this.#track(hand.jog, w, h)
    if (hand.vote) return this.#ballot(hand, zone, w, h)
    if (hand.point) return this.#arrow(hand, zone, w, h)
    const x = hand.x * w, y = hand.y * h, m = this.memory.get(hand.id)
    const [a, b] = [4, 8].map((i) => toScreen(hand.landmarks[i], zone, w, h)), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    const locked = hand.pinching || !!hand.lock, color = locked ? '255,206,140' : '214,244,255'
    this.#target(hand, m, locked, color, x, y, w, h)
    const line = (width, alpha, path) => { for (const [c, extra, k] of [['2,12,18', 2.2, 0.45], [color, 0, 1]]) { g.strokeStyle = `rgba(${c},${alpha * k})`; g.lineWidth = width + extra; g.beginPath(); path(); g.stroke() } }
    const alpha = hand.active ? 0.95 : 0.35
    g.save()
    g.lineCap = 'round'
    // Perto das bordas o seletor adianta: um fio mostra de quais dedos ele é.
    const far = Math.hypot(x - mid[0], y - mid[1])
    if (far > 26) line(1, 0.45 * alpha, () => { g.moveTo(...mid); g.lineTo(x + ((mid[0] - x) / far) * 14, y + ((mid[1] - y) / far) * 14) })
    if (hand.pinching) {
      const use = hand.aim?.use
      g.fillStyle = `rgb(${color})`; g.beginPath(); g.moveTo(x, y - 5); g.lineTo(x + 5, y); g.lineTo(x, y + 5); g.lineTo(x - 5, y); g.fill()
      // Setas para onde a mão pode ir: lados para o tempo, altura para o som, todos para mover.
      const ways = { sound: [1, 3], jog: [0, 2], move: [0, 1, 2, 3] }[use] ?? []
      for (const n of ways) { const q = (n * Math.PI) / 2, c = Math.cos(q), s = Math.sin(q); line(1.6, 1, () => { g.moveTo(x + c * 13 - s * 4, y + s * 13 + c * 4); g.lineTo(x + c * 18, y + s * 18); g.lineTo(x + c * 13 + s * 4, y + s * 13 - c * 4) }) }
    } else {
      const q = Math.atan2(b[1] - a[1], b[0] - a[0]), r = 11 - 5 * (hand.closing ?? 0)
      for (const side of [q, q + Math.PI]) line(1.5, alpha, () => g.arc(x, y, r, side - 0.85, side + 0.85))
      g.fillStyle = `rgba(${color},${alpha})`; g.beginPath(); g.arc(x, y, 1.6, 0, 7); g.fill()
    }
    g.restore()
    const label = hand.gather ? 'Rearrumar' : hand.pull > 0.15 ? 'Voltar' : hand.turn > 0.1 ? 'Fechar' : hand.fist ? (frozen ? 'Soltar a tela' : 'Congelar') : hand.flipping ? 'Virando' : hand.flipReady ? 'Deixe cair' : ''
    if (!label) return
    const say = tr(label)
    g.font = "500 14px 'Avenir Next Condensed','Avenir Next','Helvetica Neue',system-ui,sans-serif"; g.textAlign = 'center'
    g.lineWidth = 4; g.strokeStyle = 'rgba(2,12,18,.6)'; g.strokeText(say, x, y - 34); g.fillStyle = `rgb(${color})`; g.fillText(say, x, y - 34)
  }

  /** Cantoneiras em volta do alvo: folgadas e claras ao apontar, justas e douradas quando a mira prende. */
  #target(hand, m, locked, color, x, y, w, h) {
    const { g } = this, aim = hand.active ? hand.aim : null, box = aim?.box
    if (!box) { m.box = null; m.key = null; if (aim?.text) this.#tag(aim.text, x + 26, y - 22, color, w, h); return }
    const pad = locked ? (aim.button ? 3 : 5) : aim.button ? 7 : 16, want = [box.x - pad, box.y - pad, box.x + box.w + pad, box.y + box.h + pad]
    if (m.key !== aim.key) { m.key = aim.key; m.fade = 0; m.box = [want[0] - 14, want[1] - 14, want[2] + 14, want[3] + 14] }
    m.box = m.box.map((v, i) => v + (want[i] - v) * 0.35)
    m.fade = Math.min(1, m.fade + 0.12)
    // O contorno nunca sai da tela, mesmo com a peça maior que ela.
    const x0 = Math.max(5, m.box[0]), y0 = Math.max(5, m.box[1]), x1 = Math.min(w - 5, m.box[2]), y1 = Math.min(h - 5, m.box[3])
    if (x1 - x0 < 8 || y1 - y0 < 8) return
    const c = Math.min(aim.button ? 8 : 22, (x1 - x0) / 3, (y1 - y0) / 3)
    g.save()
    for (const [rgb, extra, k] of [['2,12,18', 2.5, 0.5], [color, 0, 1]]) {
      g.strokeStyle = `rgba(${rgb},${m.fade * k * (locked ? 1 : 0.6)})`; g.lineWidth = (locked ? 2.4 : 1.2) + extra
      g.beginPath()
      for (const [px, py, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) { g.moveTo(px + sx * c, py); g.lineTo(px, py); g.lineTo(px, py + sy * c) }
      g.stroke()
    }
    g.restore()
    // Os botões de ícone já mostram o próprio nome ao serem apontados.
    if (locked && aim.text) this.#tag(aim.text, x0, y0 - 27 > 4 ? y0 - 27 : y0 + 8, color, w, h)
  }

  /** Voto pelo polegar: um arco se fecha em volta da ponta dele, dourado para mais, azul para menos. */
  #ballot({ landmarks, vote: { dir, k } }, zone, w, h) {
    const { g } = this, [x, y] = toScreen(landmarks[4], zone, w, h), c = dir > 0 ? '255,206,140' : '150,205,235'
    g.save()
    g.lineCap = 'round'
    g.strokeStyle = 'rgba(2,12,18,.5)'; g.lineWidth = 6; g.beginPath(); g.arc(x, y, 20, 0, 7); g.stroke()
    g.strokeStyle = `rgba(${c},.35)`; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 20, 0, 7); g.stroke()
    g.strokeStyle = `rgb(${c})`; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 20, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); g.stroke()
    g.beginPath(); g.moveTo(x - 6, y - dir * 32); g.lineTo(x, y - dir * 39); g.lineTo(x + 6, y - dir * 32); g.stroke()
    g.restore()
  }

  /** Seta na ponta do dedo que passa os slides: enche enquanto o dedo fica firme. */
  #arrow({ landmarks, point: { dir, k, thumb } }, zone, w, h) {
    const { g } = this, [x, y] = toScreen(landmarks[thumb ? 4 : 8], zone, w, h), e = x + dir * 26
    g.save()
    g.lineCap = g.lineJoin = 'round'
    for (const [c, width] of [['rgba(2,12,18,.5)', 6], [k >= 1 ? 'rgb(255,206,140)' : 'rgba(225,248,255,.9)', 2.4]]) {
      g.strokeStyle = c; g.lineWidth = width; g.globalAlpha = 0.35 + 0.65 * k
      g.beginPath(); g.moveTo(e, y - 9); g.lineTo(e + dir * 9, y); g.lineTo(e, y + 9); g.moveTo(e - dir * 8, y); g.lineTo(e - dir * 8 + dir * 17 * k, y); g.stroke()
    }
    g.restore()
  }

  /** Etiqueta pequena, no estilo das outras caixas da tela. */
  #tag(source, x, y, color, w, h) {
    const { g } = this, text = tr(source)
    g.save()
    g.font = "500 13px 'Avenir Next Condensed','Avenir Next','Helvetica Neue',system-ui,sans-serif"; g.textAlign = 'left'; g.textBaseline = 'middle'
    const W = Math.min(320, g.measureText(text).width) + 14, X = Math.min(w - W - 5, Math.max(5, x)), Y = Math.min(h - 26, y)
    g.fillStyle = 'rgba(6,20,28,.82)'; g.fillRect(X, Y, W, 21)
    g.fillStyle = `rgb(${color})`; g.fillRect(X, Y, 2, 21); g.fillText(text, X + 8, Y + 11, 320)
    g.restore()
  }

  #clock(c, scrubbing, w) {
    const { g } = this
    const len = scrubbing ? Math.min(460, w * 0.4) : 200
    const x0 = Math.min(w - len - 20, Math.max(20, c.x - len / 2)), y = c.y
    const k = c.at / c.total
    g.save()
    g.strokeStyle = 'rgba(190,234,252,.35)'; g.lineWidth = 1
    g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + len, y)
    if (scrubbing) for (let i = 0; i <= 60; i++) { g.moveTo(x0 + (i / 60) * len, y); g.lineTo(x0 + (i / 60) * len, y + (i % 10 ? 5 : 11)) }
    g.stroke()
    g.strokeStyle = scrubbing ? 'rgb(255,206,140)' : 'rgba(230,249,255,.9)'; g.lineWidth = 2
    g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + len * k, y); g.stroke()
    g.beginPath(); g.moveTo(x0 + len * k, y - 9); g.lineTo(x0 + len * k, y + 9); g.stroke()
    g.shadowColor = 'rgba(2,12,18,.9)'; g.shadowBlur = 8
    g.font = `${scrubbing ? 400 : 500} ${scrubbing ? 28 : 14}px 'Avenir Next Condensed','Avenir Next','Helvetica Neue',system-ui,sans-serif`
    g.fillStyle = scrubbing ? 'rgb(255,226,188)' : 'rgb(224,246,255)'; g.textAlign = 'center'
    const sign = scrubbing ? (c.dir < 0 ? '◀◀  ' : c.dir > 0 ? '▶▶  ' : '') : c.paused ? `${tr('Pausa')}  ` : ''
    g.fillText(`${sign}${tr(c.text)}`, x0 + len * 0.5, y - (scrubbing ? 22 : 16))
    g.restore()
  }
}
