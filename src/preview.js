// Prévia da parede, dentro da tela de conteúdos: a mesma parede, desenhada em um quadro pequeno.
// Assim o que se vê aqui é o que vai aparecer, com as mesmas peças, lugares e luz.
import { api } from './api.js'
import { loadContent, loadOne, NEWS, PAGES } from './content.js'
import { mainLang, newsIn } from './translate.js'
import { Wall } from './wall.js'

const VIEW = { armed: true, hands: [] }, LIVE = { hands: [], fps: 0, ms: 0, frames: 0 }

export class Preview {
  constructor() {
    this.canvas = Object.assign(document.createElement('canvas'), { ariaHidden: 'true' })
    this.view = 'parede' // como ver a peça escolhida: na parede, aberta ou em tela cheia
    this.stage = Object.assign(document.createElement('div'), { className: 'stage', hidden: true })
    this.said = ''
  }
  /** what: { path } de um arquivo, { entry } de uma novidade, { source } de uma fonte, { pin } de um item incluído à mão, { page: 3, person } de um influenciador, { item } de um objeto ou painel, ou { page } da parede. fresh: algo mudou nas pastas ou fontes. */
  async show(what, fresh) {
    const mine = (this.asked = Symbol('pedido'))
    if (fresh) this.all = this.news = null
    this.all ??= loadContent()
    const all = await this.all, now = what.page === 2 ? await (this.news ??= this.#news()) : []
    // Uma fonte sem nada na parede de agora aparece com o que publicou por último.
    let late = false
    const last = what.source && !now.some((n) => n.from === what.source) ? await api.newsFrom(what.source).then(async (r) => { late = !r.items.some((i) => i.date > Date.now() - r.days * 864e5); return newsIn(r.items.slice(0, NEWS), mainLang()) }).catch(() => []) : []
    const news = [...last, ...now]
    // O título aparece no idioma principal, como vai ficar na parede.
    const entry = what.entry && (await newsIn([what.entry], mainLang()).catch(() => [what.entry]))[0]
    // A parede mostra só os arquivos mais novos; os outros também têm prévia, sozinhos.
    const placed = what.item ? all.find((q) => q.id === what.item) : what.path && all.find((q) => q.path === what.path), alone = what.path && !placed
    let why = 'Ainda está sendo preparada'
    const p = alone ? await loadOne(what.path).catch((e) => { why = e.message; return null }) : placed
    const people = what.page === 3 ? await api.people(what.person).then((r) => newsIn(r.items, mainLang()).catch(() => r.items)) : []
    if (this.asked !== mine) return
    this.what = what
    const page = p ? p.page : what.page
    // Sem lugar na parede, a peça só existe nas fileiras: a prévia mostra a fileira dela.
    const kin = alone ? null : p && page < 0 ? all.filter((q) => q.kind === p.kind) : null
    const near = alone ? p && [p] : kin && kin.slice(Math.max(0, kin.indexOf(p) - 3), kin.indexOf(p) + 4)
    const key = what.path && !p ? '' : JSON.stringify([page, near?.map((q) => q.id), fresh ? performance.now() : 0])
    if (what.path && !p) { this.close(); this.can = false; this.said = why; return }
    if (key !== this.key || !this.wall) {
      this.#clear()
      this.key = key
      this.wall = new Wall(this.canvas, near ?? all.filter((q) => q.page === page), () => [this.canvas.clientWidth || 480, Math.round(((this.canvas.clientWidth || 480) * innerHeight) / innerWidth)])
      this.wall.quiet = true
      this.wall.restore({ mode: near ? 'rows' : 'wall', page: Math.max(0, page), row: 0 })
      this.wall.pos.v = this.wall.pos.to; this.wall.mix.v = this.wall.mix.to
    } else if (this.wall.open) this.wall.close()
    if (near) { const r = this.wall.rows[0]; r.side.v = r.side.to = near.indexOf(p) }
    let mark = p ? [p.id] : []
    if (page === 2) {
      // Uma novidade ainda não incluída aparece como ficaria: a mais nova, no primeiro lugar.
      const list = entry ? [entry, ...news.filter((n) => n.id !== entry.id)] : news
      this.wall.setNews(list.slice(0, NEWS))
      mark = list.slice(0, NEWS).flatMap((n, i) => (what.entry ? i === 0 : what.pin ? n.id === what.pin : what.source && n.from === what.source) ? [`ia-${i}`] : [])
    }
    if (page === 3) {
      this.wall.setNews(people.slice(0, NEWS), 'people')
      if (what.entry) mark = people.slice(0, NEWS).flatMap((n, i) => (n.id === what.entry.id ? [`gente-${i}`] : []))
    }
    this.marked = this.wall.items.filter((q) => mark.includes(q.id))
    this.can = !!p
    this.#look()
    this.said = alone && p.raw?.opts?.place === 'fora' ? 'Escondido: não aparece na parede nem para apresentar' : alone ? `Fora da parede: ela mostra ${p.kind === 'clip' ? 'os 14 vídeos' : 'as 8 apresentações'} que chegaram por último` : near ? `Só nas fileiras: os ${all.filter((q) => q.kind === p.kind && q.page >= 0).length} lugares da parede já têm dono` : p ? `Na parede, em ${PAGES[page]}` : what.person ? (people.length ? 'Assim fica em Influenciadores' : 'Ainda sem contas para mostrar') : what.source && !mark.length ? 'Nada recente desta fonte' : last.length ? (late ? 'Fora da parede: nada no período. Estas são as mais novas da fonte' : 'As mais novas desta fonte') : what.source ? `Desta fonte na parede: ${mark.length}` : what.entry ? 'Assim ela fica em Novidades' : `${PAGES[page]}, como está agora`
  }
  async #news() {
    const { items } = await api.news()
    return newsIn(items.slice(0, NEWS), mainLang()).catch(() => items)
  }
  set(view) { this.view = view; this.#look() }
  /** Tela cheia usa a própria imagem do vídeo ou do slide, como no modo apresentação. */
  #look() {
    const p = this.marked?.[0], full = this.can && this.view === 'cheia' && !!p?.path
    this.stage.replaceChildren()
    this.stage.hidden = !full || !p
    this.drawn = null
    if (!this.wall || !this.can || !p) return
    if (this.view === 'parede') return this.wall.close()
    this.wall.focus(p)
    if (full) this.stage.append(p.kind === 'clip' ? p.body.video : document.createElement('canvas'))
  }
  /** Quanto dura o vídeo ou quantos slides tem: os limites do ponto de início. */
  get length() { const b = this.can && this.marked?.[0]?.body; return !b ? 0 : b.slides ? b.slides.length : b.video?.duration || 0 }
  /** Um ajuste novo aparece na hora, sem montar a prévia de novo. */
  async tune(path, opts) {
    const q = (await this.all)?.find((x) => x.path === path)
    if (q) q.raw.opts = opts
    this.wall?.tune(path, opts)
  }
  #slide() {
    const b = this.marked[0]?.body, c = this.stage.firstChild
    if (!b?.slides?.length || !c || this.drawn === b.slide) return
    const n = (this.drawn = b.slide)
    b.slides[n].load(1280).then((im) => { if (this.drawn !== n || !c.isConnected) return; c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0) }).catch(() => {})
  }
  tick(now, dt) {
    if (!this.wall || !this.canvas.isConnected) return
    const spot = this.wall.open ? [] : this.marked
    this.wall.step(now, dt, spot, VIEW, LIVE, 1)
    if (!this.stage.hidden) this.#slide()
  }
  #clear() {
    this.wall?.dispose()
    this.wall = this.key = null
    this.stage.replaceChildren(); this.stage.hidden = true
    // Uma tela já usada em 3D não serve para outra: cada montagem ganha a sua.
    const c = this.canvas.cloneNode()
    this.canvas.replaceWith(c)
    this.canvas = c
  }
  close() { this.asked = null; this.#clear(); this.all = this.news = null; this.marked = [] }
}
