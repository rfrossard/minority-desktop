// Curadoria: uma notícia de cada vez, como uma carta. Levar para a direita pede mais assim; para a esquerda, menos.
// O polegar para cima ou para baixo, os botões e as setas do teclado fazem o mesmo.
import { api } from './api.js'
import { face } from './icons.js'
import { mime } from './mime.js'
import { mainLang, newsIn } from './translate.js'

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n }
const button = (icon, label, act, cls = 'hot') => { const b = el('button', { type: 'button', className: cls }); b.dataset.act = act; face(b, icon, '', label); b.append(el('span', { textContent: label })); return b }
const PULL = 0.12 // parte da tela que a mão anda até a carta valer
export const ago = (date) => { const h = (Date.now() - date) / 36e5; return h < 24 ? 'hoje' : h < 48 ? 'ontem' : `há ${Math.floor(h / 24)} dias` }

export class Curate {
  /** onVote avisa que a ordem das novidades mudou; onEnd fecha a curadoria. */
  constructor({ say, onVote, onEnd }) {
    Object.assign(this, { say, onVote, onEnd, items: [], at: 0, up: 0, down: 0, kept: 0, last: null })
    this.root = el('section', { id: 'curate' }, el('p', { textContent: 'Separando notícias para você avaliar' }))
  }
  async start() {
    this.items = (await api.curate()).items
    this.#draw()
    // Os títulos chegam ao idioma principal enquanto a pessoa lê a primeira.
    const lang = mainLang()
    for (let i = 0; i < this.items.length && this.root.isConnected; i += 3) {
      const done = await newsIn(this.items.slice(i, i + 3), lang).catch(() => null)
      if (!done) return
      done.forEach((d, k) => (this.items[i + k] = d))
      if (this.at >= i && this.at < i + 3 && !this.from) this.#draw()
    }
  }
  get item() { return this.items[this.at] }
  #draw() {
    const i = this.item
    this.moved = 0
    if (!i) return this.#end()
    const image = i.image ? el('img', { alt: '', onerror: (e) => e.target.remove() }) : ''
    if (image) api.image(i.id).then((src) => (image.src = src)).catch(() => image.remove())
    this.card = el('article', { className: 'card' }, image, el('div', {},
      el('small', { textContent: [i.source, ago(i.date), i.kind === 'video' ? 'vídeo' : ''].filter(Boolean).join('  ·  ') }), el('h2', { textContent: i.title, translate: false }), el('p', { textContent: i.summary || '', translate: false }), ...(i.why ? [el('em', { textContent: i.why })] : [])))
    this.root.replaceChildren(
      el('div', { className: 'stack' }, el('b', { className: 'no', textContent: 'Menos assim' }), this.card, el('b', { className: 'yes', textContent: 'Mais assim' })),
      el('footer', {}, button('dislike', 'Menos assim', 'curate:-1'), button('next', 'Pular', 'curate:0'), button('reset', 'Desfazer', 'curate:undo'), button('full', i.pinned ? 'Já está na parede' : 'Pôr na parede', 'curate:pin'), button('like', 'Mais assim', 'curate:1', 'hot main')),
      this.hint ??= this.#hint())
    this.count.textContent = `${this.at + 1} de ${this.items.length}`
    this.root.querySelector('[data-act="curate:undo"]').disabled = !this.last
    this.root.querySelector('[data-act="curate:pin"]').disabled = !!i.pinned
  }
  /** A contagem e os dois gestos, desenhados. Fica a mesma de uma carta para a outra, para a animação não recomeçar. */
  #hint() {
    const signs = ['like', 'drag']
    this.count = el('b')
    return el('p', { className: 'count' }, this.count, ...['polegar para cima ou para baixo', 'ou pinça mantida, para o lado'].flatMap((t, i) => [mime(signs[i], 46, 36, signs, i), el('span', { textContent: t })]))
  }
  async #end() {
    this.card = null
    const n = this.up + this.down
    const { learned } = await api.config()
    const list = (name, l) => (l?.length ? [el('p', { textContent: `${name}: ${l.slice(0, 5).map((t) => t.label).join(', ')}` })] : [])
    this.root.replaceChildren(el('div', { className: 'done' },
      el('h2', { textContent: n ? `${n} ${n === 1 ? 'notícia avaliada' : 'notícias avaliadas'}` : this.items.length ? 'Nada avaliado desta vez' : 'Não há notícias novas para avaliar' }),
      ...(n ? [...list('Mais sobre', learned?.likes), ...list('Menos sobre', learned?.dislikes), el('p', { textContent: 'As Novidades já seguem essa ordem.' })] : []),
      el('div', { className: 'pair' }, ...(this.last ? [button('reset', 'Desfazer', 'curate:undo')] : []), button('small', 'Voltar às fontes', 'curate:end', 'hot main'))))
  }
  async act(what) {
    if (what === 'end') return this.onEnd()
    if (what === 'undo') return this.#undo()
    if (this.busy || !this.item) return
    if (what === 'pin') return this.#pin()
    return this.vote(Number(what))
  }
  async vote(v) {
    const i = this.item
    if (this.busy || !i || !this.card) return
    this.busy = true
    try {
      if (v) await api.send('vote', { id: i.id, v })
      this.last = { v, at: this.at }
      if (v > 0) this.up++
      if (v < 0) this.down++
      if (v) { this.onVote(); this.say(v > 0 ? `Mais assim: ${i.source}` : `Menos assim: ${i.source}`) } else this.say('Pulada')
      this.card.classList.add(v > 0 ? 'right' : v < 0 ? 'left' : 'gone')
      await new Promise((go) => setTimeout(go, 230))
      this.at++
    } catch (e) { this.say(e.message) }
    this.busy = false
    this.from = null
    this.#draw()
  }
  async #undo() {
    if (this.busy || !this.last) return
    const { v, at } = this.last
    this.last = null
    // O mesmo voto de novo o desfaz.
    if (v) { await api.send('vote', { id: this.items[at].id, v }).catch(() => {}); if (v > 0) this.up--; else this.down--; this.onVote() }
    this.at = at
    this.say('Desfeito')
    this.#draw()
  }
  async #pin() { const i = this.item; try { await api.send('pin', { id: i.id }); i.pinned = true; this.onVote(); this.say('Está na parede, em Novidades'); this.#draw() } catch (e) { this.say(e.message) } }
  /** Pinça mantida: a carta acompanha a mão. */
  event(e) {
    if (!this.card || this.busy) return
    if (e.type === 'grabstart') this.from = true
    if (!this.from) return
    if (e.type === 'grabmove') this.#move(e.dx)
    if (e.type === 'grabend') { const dx = this.moved; this.from = null; if (Math.abs(dx) >= PULL) return this.vote(Math.sign(dx)); this.#move(0) }
    if (e.type === 'grabcancel') { this.from = null; this.#move(0) }
  }
  #move(dx) {
    this.moved = dx
    const k = Math.min(1, Math.abs(dx) / PULL)
    this.card.style.transform = dx ? `translateX(${dx * innerWidth}px) rotate(${dx * 28}deg)` : ''
    this.card.classList.toggle('held', !!dx)
    this.root.querySelector('.yes').style.opacity = dx > 0 ? k : ''
    this.root.querySelector('.no').style.opacity = dx < 0 ? k : ''
  }
}
