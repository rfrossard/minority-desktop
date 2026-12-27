// Os olhos na tela: um quadro pequeno no canto com os olhos onde a câmera os vê, abrindo e fechando, a lista dos comandos ao lado e a leitura logo acima.
// Tocar no quadro liga e desliga os comandos; a leitura continua aparecendo.
import { Eyes } from './eyes.js'

const KEY = 'maestro.olhos.medida', ARMED = 'maestro.olhos.comandos'
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) } catch { return null } }
// Cada comando: o desenho dos olhos (esquerdo, direito, como no espelho), o que fazer e o que acontece.
const ROWS = [
  { id: 'blink', side: 'right', eyes: 'o-', does: 'Piscar o direito', then: 'pausar ou tocar', deck: 'parar ou passar' },
  { id: 'right', side: 'right', eyes: 'o-', does: 'Direito fechado', then: 'avançar', deck: 'próximo slide' },
  { id: 'left', side: 'left', eyes: '-o', does: 'Esquerdo fechado', then: 'voltar', deck: 'slide anterior' },
  { id: 'double', eyes: '--', does: 'Piscar os dois, 2 vezes', then: 'tela cheia ou normal' },
]
const STEPS = { right: 'Feche só o olho direito por um segundo', left: 'Agora só o esquerdo' }
const lid = (x, open) => (open ? `<path d="M${x - 9} 7Q${x} -1.5 ${x + 9} 7Q${x} 15.5 ${x - 9} 7Z"/><circle cx="${x}" cy="7" r="2"/>` : `<path d="M${x - 9} 6Q${x} 11 ${x + 9} 6"/>`)
const glyph = (e) => `<svg viewBox="0 0 44 14" aria-hidden="true">${lid(11, e[0] === 'o')}${lid(33, e[1] === 'o')}</svg>`

const W = 110, H = 62 // o quadro da câmera, em miniatura

export class EyesUI {
  /** onCommand recebe 'blink', 'double', 'hold' e 'holdend'; onState avisa que ligou, desligou ou foi mapeado. */
  constructor(root, { onCommand, onState }) {
    this.root = root
    this.line = root.querySelector('span')
    this.face = root.querySelector('button')
    this.svg = this.face.querySelector('svg')
    this.lids = [...root.querySelectorAll('g')]
    this.spot = { x: W / 2, y: H / 2, gap: 11, tilt: 0 }
    this.list = root.querySelector('ol')
    this.rows = ROWS.map((r) => { const li = document.createElement('li'); li.innerHTML = `${glyph(r.eyes)}<span>${r.does}</span><em>${r.then}</em>`; this.list.append(li); return li })
    this.onCommand = onCommand
    this.onState = onState
    const known = read()
    this.known = !!known
    this.eyes = new Eyes((e) => this.#event(e), known ?? {})
    this.on = false // o rosto pode ser lido
    this.armed = (() => { try { return localStorage.getItem(ARMED) !== '0' } catch { return true } })() // as piscadas comandam
    this.#able()
  }
  /** Um olho que não se distingue do outro perde os comandos dele, e a lista mostra isso. */
  #able() { ROWS.forEach((r, i) => this.rows[i].classList.toggle('off', !!r.side && !this.eyes.able[r.side])) }
  #light(id, until) { this.lit = { id, until }; if (until < Infinity) this.shown = Math.max(this.shown ?? 0, until) }
  get mapping() { return !!this.eyes.map }
  /** O rastreador do rosto abriu. */
  ready() { this.on = true; this.onState() }
  arm(on) {
    this.armed = on
    this.eyes.map = null
    this.eyes.reset()
    this.lit = null
    this.say('', 0, 0)
    try { localStorage.setItem(ARMED, on ? '1' : '0') } catch {}
    this.onState()
  }
  map(now) { this.eyes.learn(now) }
  say(text, now, ms = 1600) { this.line.textContent = text; this.until = now + ms }
  #event(e) {
    const now = performance.now()
    if (e.type === 'map') return this.say(STEPS[e.step], now, 60000)
    if (e.type === 'mapped') {
      const { right, left } = e.able, lost = !right && !left ? 'Não distingui um olho do outro' : !right ? 'Não distingui o olho direito' : !left ? 'Não distingui o esquerdo' : ''
      if (e.heard) { this.known = true; try { localStorage.setItem(KEY, JSON.stringify(this.eyes.known)) } catch {} }
      this.say(!e.heard ? 'Não vi seus olhos fecharem. Usando o padrão' : lost || 'Olhos medidos', now, lost ? 4000 : 1600)
      this.#able()
      return this.onState()
    }
    const text = this.onCommand(e)
    if (text === '') return
    if (e.type === 'hold') { this.#light(e.side, Infinity); return this.say(text, now, 60000) }
    this.#light(e.type === 'holdend' ? e.side : e.type, now + 900)
    this.say(text, now)
  }
  /** ready: há um vídeo ou apresentação para comandar e nenhuma mão no meio de um gesto. Sem isso, a leitura segue, mas não comanda. */
  update(t, look, ready) {
    if (!this.on || look === undefined) return
    this.fed = performance.now()
    this.look = look
    this.eyes.update(t, look)
    if (!this.mapping && !(ready && this.armed)) this.eyes.reset()
  }
  /** full: o vídeo ocupa a tela; a lista aparece no começo e a cada comando, depois sai de cima dele. */
  tick(now, piece, full = false, live = false) {
    const { eyes } = this
    // Fora de vídeos e apresentações os olhos não aparecem, a não ser enquanto são medidos.
    this.root.hidden = !this.on || !(piece || full || eyes.map)
    if (this.root.hidden) { this.full = false; return }
    const deck = piece?.kind === 'deck'
    if (this.deck !== deck) { this.deck = deck; ROWS.forEach((r, i) => (this.rows[i].lastChild.textContent = (deck && r.deck) || r.then)) }
    let watching = !!piece
    if (this.until && now > this.until) { this.until = 0; this.line.textContent = '' }
    // Sem imagem nova, um olho que estava fechado não pode continuar valendo.
    if (eyes.shut?.hold && now - (this.fed ?? 0) > 500) eyes.reset()
    watching &&= this.armed
    if (full && !this.full) this.shown = now + 5000
    this.full = full
    if (this.lit && now > this.lit.until) this.lit = null
    this.list.hidden = !watching || !!eyes.map || (full && !this.lit && now > (this.shown ?? 0) + 1500)
    this.rows.forEach((li, i) => li.classList.toggle('lit', this.lit?.id === ROWS[i].id))
    live ||= !!eyes.map
    const fresh = live && !!this.look?.at && now - (this.fed ?? 0) < 700
    this.root.classList.toggle('live', live)
    this.root.classList.toggle('blind', live && !fresh)
    this.root.classList.toggle('off', !this.armed)
    this.root.classList.toggle('full', full)
    const name = `Comandos dos olhos: ${this.armed ? 'ligados' : 'desligados'}`
    if (this.name !== name) { this.face.setAttribute('aria-label', (this.name = name)); this.face.setAttribute('aria-pressed', this.armed) }
    // Como no espelho: o olho direito da pessoa fica à direita. O quadro é a imagem da câmera; a distância entre os olhos cresce de perto.
    const s = this.spot, k = 0.3, go = (key, v) => { s[key] += (v - s[key]) * k }
    if (fresh) {
      const [r, l] = this.look.at, rx = (1 - r[0]) * W, lx = (1 - l[0]) * W, ry = r[1] * H, ly = l[1] * H
      go('x', Math.min(W - 24, Math.max(24, (rx + lx) / 2))); go('y', Math.min(H - 10, Math.max(10, (ry + ly) / 2)))
      go('gap', Math.min(19, Math.max(10.5, Math.hypot(rx - lx, ry - ly) * 0.8))); go('tilt', (Math.atan2(ry - ly, rx - lx) * 180) / Math.PI)
    } else if (!live) Object.assign(s, { x: W / 2, y: H / 2, gap: 11, tilt: 0 })
    this.svg.setAttribute('viewBox', live ? `0 0 ${W} ${H}` : `${W / 2 - 22} ${H / 2 - 7} 44 14`)
    this.svg.firstElementChild.setAttribute('transform', `translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) rotate(${s.tilt.toFixed(1)})`)
    this.lids.slice(1).forEach((g, i) => {
      const open = fresh ? Math.round((1 - Math.min(1, eyes.closed[1 - i])) * 20) / 20 : 1, u = s.gap / 11, y = 5 * open
      g.setAttribute('transform', `translate(${(i ? 1 : -1) * s.gap} 0) scale(${u.toFixed(2)})`)
      // A pupila acompanha para onde a pessoa olha.
      const [dx, dy] = (fresh && this.look.iris?.[1 - i]) || [0, 0]
      g.lastChild.setAttribute('cx', (-dx * 14).toFixed(1)); g.lastChild.setAttribute('cy', (dy * 9).toFixed(1))
      if (g.k === open) return
      g.k = open
      g.firstChild.setAttribute('d', `M-9 0Q0 ${-1.7 * y} 9 0Q0 ${1.7 * y} -9 0Z`)
      g.lastChild.style.opacity = open > 0.35 ? 1 : 0
    })
  }
}
