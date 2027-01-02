// Configuração: os nomes das partes à esquerda, uma parte por vez à direita, sempre inteira na tela.
// Em Conteúdos, os arquivos, os canais e a prévia do que foi escolhido ficam lado a lado. Lista comprida vira páginas.
import { api } from './api.js'
import { WEB } from './where.js'
import { EXAMPLES } from './commands.js'
import { check } from './check.js'
import { ago, Curate } from './curate.js'
import { PARAMS, stepped, valueOf, withParam } from './params.js'
import { HOLOS, MODELS, PAGES } from './content.js'
import { Preview } from './preview.js'
import { mod } from './loop.js'
import { tr } from './i18n.js'
import { mainLang, newsIn } from './translate.js'

const spanText = (days) => (days === 1 ? 'Últimas 24 horas' : `Últimos ${days} dias`)
const KEY = 'maestro.tamanho', STEP = 0.1
let size = (() => { try { const v = Number(localStorage.getItem(KEY)); return v >= 0.4 && v <= 1 ? v : 1 } catch { return 1 } })()
export const handSize = () => size

// Sensibilidade da pinça: quanto os dedos podem estar longe e ainda valer.
const PINCH = 'maestro.pinca.nivel', LEVELS = [['Firme', -0.05], ['Normal', 0], ['Sensível', 0.07], ['Muito sensível', 0.14]]
let level = (() => { try { const v = Number(localStorage.getItem(PINCH) ?? 1); return LEVELS[v] ? v : 1 } catch { return 1 } })()
export const pinchBoost = () => LEVELS[level][1]

// Quanto o conteúdo acompanha a mão ao arrastar, e quanto movimento muda de página.
const CHOICES = {
  drag: { key: 'maestro.arrastar', levels: [['Muito calmo', 0.35], ['Calmo', 0.5], ['Normal', 0.65], ['Rápido', 0.9]], at: 2 },
  page: { key: 'maestro.pagina', levels: [['Firme', 1.25], ['Normal', 1], ['Sensível', 0.82], ['Muito sensível', 0.68]], at: 1 },
}
for (const c of Object.values(CHOICES)) try { const v = localStorage.getItem(c.key); if (v !== null && c.levels[v]) c.at = Number(v) } catch {}
export const dragGain = () => CHOICES.drag.levels[CHOICES.drag.at][1]
export const pageEffort = () => CHOICES.page.levels[CHOICES.page.at][1]

// O controle continua ligado entre um gesto e outro, a não ser que a pessoa prefira mostrar a palma sempre.
const HOLD = 'maestro.controle'
let always = (() => { try { return localStorage.getItem(HOLD) === 'palma' } catch { return false } })()
export const palmEveryTime = () => always

// Com um vídeo aberto, uma das mãos cuida do som e a outra avança e volta.
const SOUND = 'maestro.som', HANDS = [['left', 'Mão esquerda'], ['right', 'Mão direita'], ['', 'Nenhuma']]
let loud = (() => { try { const v = localStorage.getItem(SOUND); return HANDS.some(([h]) => h === v) ? v : 'left' } catch { return 'left' } })()
export const soundHand = () => loud

// Olhos: o estado e o mapeamento ficam com quem os lê; aqui só aparece.
let eyes = { on: false, known: false }
export const showEyes = (v) => (eyes = v)

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n }
const button = (label, act, props = {}) => { const { data = {}, ...rest } = props; const b = el('button', { className: 'hot', type: 'button', textContent: label, ...rest }); Object.assign(b.dataset, { act, ...data }); return b }

const WHERE = [['tudo', 'Tudo'], ['pt', 'Notícias em português'], ['en', 'Notícias em inglês'], ['artigos', 'Artigos científicos']]
// Sugestões: dá para buscar sem teclado, só com a pinça.
const IDEAS = [['agentes de IA', 'pt'], ['IA em bancos', 'pt'], ['AI agents', 'en'], ['Stanford HAI', 'en'], ['humanoid robots', 'en'], ['human-AI interaction', 'artigos']]
// De onde vem o que uma fonte traz: um canal, um site, ou qualquer lugar que use as palavras escolhidas.
const channelOf = (f) => /youtube\.com\/feeds\/videos\.xml\?channel_id=(UC[\w-]{22})/.exec(f.url)?.[1]
const wordsOf = (f) => (f.words?.length ? f.words.join(', ') : f.search && !f.key ? f.name : f.topic ?? '')
const kindOf = (f) => (f.search && !f.key ? 'Palavras-chave' : `${channelOf(f) ? 'YouTube' : f.search === 'artigos' ? 'Artigos' : 'Site'}${wordsOf(f) ? ', filtrado' : ''}`)
/** As áreas do arXiv têm nome do app; os outros nomes são da fonte ou da pessoa e não se traduzem. */
const ours = (f) => /^arxiv:/.test(f.key ?? '') && !f.topic
const plural = (n, one, more) => `${n} ${n === 1 ? one : more}`

const TABS = [['files', 'Arquivos'], ['feeds', 'Canais e notícias'], ['people', 'Influenciadores'], ['accounts', 'Contas'], ['hands', 'Gestos'], ...(WEB ? [] : [['voice', 'Voz']]), ['tests', 'Testes']]
const NETS = [['youtube', 'YouTube', '@canal'], ['x', 'X', '@conta'], ['linkedin', 'LinkedIn', 'Endereço do perfil'], ['instagram', 'Instagram', '@conta'], ['site', 'Blog', 'Endereço do blog ou da newsletter']]
const netsOf = (p) => NETS.filter(([n]) => p.accounts[n]).map(([, n]) => n).join(', ')
const plainText = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const VIEWS = [['parede', 'Na parede'], ['aberta', 'Aberto'], ['cheia', 'Tela cheia']] // jeitos de ver o arquivo na prévia
const LINE = 34 // altura de uma linha das listas, com o espaço entre elas
const MAIN = 5 // quantos ajustes aparecem de uma vez

export class Settings {
  constructor(root, { onNews, onFiles, onTune, onShow }) {
    this.onShow = onShow
    this.wallNews = [] // o que está agora nas partes de Novidades e Influenciadores, para a busca
    this.onFiles = onFiles
    this.onTune = onTune
    this.tests = new Map() // resultado do teste de cada arquivo
    this.root = root
    this.onNews = onNews
    this.active = false
    this.page = this.last = 'files' // Conteúdos abre na última parte usada
    this.at = { files: 0, feeds: 0, people: 0 } // página de cada lista
    this.facet = 0
    this.where = 'tudo'
    this.preview = new Preview()
    // Com a janela de outro tamanho, cabe outro número de linhas.
    addEventListener('resize', () => { if (this.active && this.lists && document.activeElement?.tagName !== 'INPUT') this.#draw() })
    this.#sizes()
  }
  pinch(dir) {
    level = Math.min(LEVELS.length - 1, Math.max(0, level + dir))
    try { localStorage.setItem(PINCH, level) } catch {}
    this.#sizes()
  }
  choose(name, dir) {
    const c = CHOICES[name]
    c.at = Math.min(c.levels.length - 1, Math.max(0, c.at + dir))
    try { localStorage.setItem(c.key, c.at) } catch {}
    this.#sizes()
  }
  #sizes() {
    for (const [name, c] of Object.entries(CHOICES)) for (const b of document.querySelectorAll(`.${name}-now`)) b.textContent = c.levels[c.at][0]
    for (const b of document.querySelectorAll('.pinch-now')) b.textContent = LEVELS[level][0]
    for (const b of document.querySelectorAll('.size-now')) b.textContent = `${Math.round(size * 100)}%`
  }
  resize(dir) {
    size = Math.min(1, Math.max(0.4, Math.round((size + dir * STEP) * 10) / 10))
    try { localStorage.setItem(KEY, size) } catch {}
    this.#sizes()
  }

  /** Conteúdos e Ajustes levam à mesma tela, cada um na sua parte. */
  async open(page) {
    this.active = true
    this.page = page === 'settings' ? 'hands' : this.last
    this.root.hidden = false
    this.query = ''
    this.pick = this.more = null
    this.at = { files: 0, feeds: 0, people: 0 }
    this.facet = 0
    this.#draw()
    await api.send('find-clear').catch(() => {})
    await this.refresh()
    this.#gather()
    // Depois de abrir, conta de novo o que cada fonte trouxe.
    api.news().then(() => this.active && this.lists && !this.busy && this.refresh())
  }
  /** Junta o que as fontes e as pessoas puseram na parede, com o título no idioma do app e o original. */
  async #gather() {
    const [n, p] = await Promise.all([api.news(), api.people()]), all = [...n.items.map((e) => ({ page: 2, entry: e })), ...p.items.filter((e) => !e.profile).map((e) => ({ page: 3, entry: e }))]
    this.wallNews = all
    const done = await newsIn(all.map((x) => x.entry), mainLang()).catch(() => null)
    if (done) this.wallNews = all.map((x, i) => ({ ...x, entry: done[i] }))
    if (this.active && this.query) this.#filter()
  }
  async refresh() {
    const [config, { whats }, ears] = await Promise.all([api.config(), api.whats(), api.voice()])
    Object.assign(this, { config, whats, ears })
    this.#download()
    this.stale = true
    // Quem está escrevendo não perde o que escreveu.
    if (this.active && !this.curating && document.activeElement?.tagName !== 'INPUT') this.#draw()
  }
  /** Leitura da pinça ao vivo, por mão: a barra é a distância entre os dedos e a marca, o ponto em que a pinça vale. */
  tick(hands) {
    // A duração e o número de slides chegam depois da prévia: os botões de início passam a valer até lá.
    if (this.preview.length !== this.length) { this.length = this.preview.length; if (this.lists && this.config && this.#file) this.#limits(this.#file) }
    const rows = this.root.querySelectorAll('.reading')
    if (!rows.length) return
    const seen = hands.filter((h) => h.seen).sort((a, b) => a.cx - b.cx)
    const by = seen.length === 2 ? seen : seen[0] ? (seen[0].x < 0.5 ? [seen[0], null] : [null, seen[0]]) : [null, null]
    rows.forEach((row, i) => {
      const h = by[i], [bar, mark] = row.querySelectorAll('i, b')
      row.classList.toggle('on', !!h?.pinching)
      bar.style.width = h ? `${Math.min(100, h.pinchRatio * 80)}%` : '0'
      mark.style.left = h ? `${Math.min(100, h.pinchAt * 80)}%` : '-9px'
      row.lastChild.textContent = !h ? 'fora da imagem' : h.pinching ? 'pinça' : h.active ? 'aberta' : 'mostre a palma'
    })
  }
  /** Pinça em um espaço livre e mova: em Arquivos e em Canais passa a página da lista; nas outras partes, rola. */
  scroll(e) {
    if (this.curating) return this.curating.event(e)
    if (this.lists) {
      if (e.type === 'grabstart') this.drag = { list: this.page, dy: 0 }
      if (e.type === 'grabmove' && this.drag) this.drag.dy = e.dy
      if (e.type === 'grabend' && this.drag) { const { list, dy } = this.drag; this.drag = null; if (Math.abs(dy) > 0.05) this.#turn(list, dy < 0 ? 1 : -1) }
      return
    }
    const box = this.root.querySelector('main')
    if (e.type === 'grabstart') this.from = box.scrollTop
    if (e.type === 'grabmove' && this.from !== undefined) box.scrollTop = this.from - e.dy * innerHeight * 2.2
  }
  /** Punho girado ou puxado: sai da curadoria e, fora dela, da tela inteira. */
  leave() { if (this.curating) this.#curate(false); else this.close() }
  #curate(on) {
    this.curating = on ? new Curate({ say: (t) => this.say(t), onVote: () => (this.changed = true), onEnd: () => this.#curate(false) }) : null
    this.sure = null
    if (on) this.preview.close()
    this.#draw(true)
    if (on) this.curating.start(); else this.refresh()
  }
  close() {
    this.active = false
    this.curating = null
    this.preview.close()
    this.root.hidden = true
    this.root.replaceChildren()
    this.sure = this.more = null
    if (this.changed) this.onNews()
    this.onFiles()
    this.changed = false
  }

  async act(name, b) {
    if (name === 'settings-close') return this.close()
    if (name.startsWith('web:')) return api.panels.act(name.slice(4), b, this)
    if (name === 'hold') { always = !always; try { localStorage.setItem(HOLD, always ? 'palma' : '') } catch {} return this.#draw() }
    if (name.startsWith('tab:')) { this.curating = null; this.page = name.slice(4); this.more = this.sure = null; if (this.pick?.loose) this.pick = null; if (this.lists) this.last = this.page; this.#draw(); return this.lists && this.config ? undefined : this.refresh() }
    if (name === 'voice-call') { this.voice.setAlways(!this.voice.always); return this.#draw() }
    if (name === 'voice-remove' && this.sure !== name) { this.sure = name; return this.#draw() }
    if (/^voice-(get|pause|remove)$/.test(name)) {
      this.sure = null
      if (name === 'voice-remove') await this.voice.set(false)
      this.ears = await api.send(name).catch((e) => { this.say(e.message); return this.ears })
      this.#draw()
      return this.#download()
    }
    if (name.startsWith('list:')) { const [, list, dir] = name.split(':'); return this.#turn(list, Number(dir)) }
    if (name.startsWith('more:')) { const list = name.slice(5); this.more = this.more === list ? null : list; this.at[list] = 0; this.sure = null; return this.#draw() }
    if (name.startsWith('facet:')) { const f = name.slice(6); this.facet = f === 'test' ? f : Number(f); this.#draw(); return f === 'test' ? this.#test([this.#file]) : undefined }
    if (name === 'sound-hand') { loud = HANDS[(HANDS.findIndex(([h]) => h === loud) + 1) % HANDS.length][0]; try { localStorage.setItem(SOUND, loud) } catch {} return this.#draw() }
    if (name.startsWith('curate:')) return this.curating?.act(name.slice(7))
    if (name === 'curate') return this.#curate(true)
    if (name.startsWith('style:')) { const [, key, dir] = name.split(':'), now = this.config.learned.style[key] ?? 0; return this.#send('taste-style', { [key]: key === 'level' && now === 1 ? -1 : now + Number(dir) }) }
    if (name === 'taste-drop') return this.#send(name, { key: b.dataset.key })
    if (name === 'taste-reset') { if (this.sure !== name) { this.sure = name; return this.#draw() } this.sure = null; return this.#send(name) }
    if (name.startsWith('days:')) return this.#send('news-days', { url: b.dataset.url, days: name === 'days:usual' ? null : Number(name.slice(5)) })
    if (name.startsWith('weight:')) return this.#send('feed-weight', { url: b.dataset.url, weight: Number(name.slice(7)) })
    if (name.startsWith('view:')) { this.preview.set(name.slice(5)); for (const q of b.parentElement.children) { q.classList.toggle('on', q === b); q.ariaPressed = String(q === b) } return }
    if (name.startsWith('param:')) return this.#param(name.slice(6), Number(b.dataset.dir))
    if (name === 'params-reset') return this.#tune(this.#file, {}, true)
    if (name === 'test-all') { this.more = null; this.#draw(); return this.#test(this.#all.filter((f) => !f.busy)) }
    if (name === 'whats-set' || name === 'whats-clear') {
      const [who, phone] = [...this.root.querySelectorAll('.whats input')].map((i) => i.value)
      return api.send(name, { name: who, phone }).then((r) => { this.whats = r.whats; this.#draw(); this.say(r.whats ? `As mensagens vão abrir na conversa com ${r.whats.name}.` : 'Sem destinatário padrão: você escolhe no WhatsApp.') }).catch((e) => this.say(e.message))
    }
    const { url, path, id, topic, where, key, only } = b?.dataset ?? {}
    // Um resultado de outra parte leva até ela, com a busca no lugar.
    const home = name === 'peek' && path ? 'files' : name === 'feed' || name === 'pinned' ? 'feeds' : name === 'person' ? 'people' : null
    if (home && home !== this.page) { this.page = this.last = home; this.more = null; this.at[home] = 0 }
    if (name === 'loose') { this.pick = { ...this.loose[Number(id)], loose: true }; this.sure = null; if (this.pick.item && this.preview.view === 'parede') this.preview.set('aberta'); return this.#draw() }
    if (name === 'loose-open') { const p = this.pick; this.close(); return this.onShow?.(p) }
    if (name === 'web') { this.page = this.last = 'feeds'; this.#draw(); return this.act('find') }
    if (name === 'search') return this.#search()
    if (name === 'seek') { this.pick = { page: 3, person: id }; return this.#draw() }
    if (name === 'people-keep') { this.query = ''; const f = this.root.querySelector('#find'); if (f) f.value = ''; return this.#send(name, { id }, () => (this.pick = { page: 3, person: this.config.person })) }
    if (name === 'peek' && path && this.preview.view === 'parede') this.preview.set('aberta') // escolher um arquivo já o abre na prévia
    if (name === 'peek') this.sure = null
    if (name === 'peek') { this.pick = path ? { path } : { found: this.pick.found, id }; return this.#draw() }
    if (name === 'found') { this.pick = { found: key }; return this.#draw() }
    if (name === 'pinned') { this.pick = { pin: id }; this.sure = null; return this.#draw() }
    if (name === 'name-save') return this.#send('file-name', { file: path, name: this.root.querySelector('#name').value })
    if (name === 'name-reset') return this.#send('file-name', { file: path })
    const typed = () => this.root.querySelector('#find')
    if (name === 'where') { this.where = WHERE[(WHERE.findIndex(([w]) => w === this.where) + 1) % WHERE.length][0]; return this.act('find') }
    if (name === 'feed') { this.pick = { source: url }; this.sure = null; return this.#draw() }
    if (name === 'feed-open') return api.send(name, { url }).catch((e) => this.say(e.message))
    if (name === 'feed-words') { this.say('Buscando'); return this.#send(name, { url, words: this.root.querySelector('#words').value }).then(() => { const now = this.config.moved; if (now && this.active) { this.pick = { source: now }; this.#draw(); this.say(this.config.said) } }) }
    if (name === 'feed-toggle') return this.#send(name, { url })
    if (name === 'feed-remove' && this.sure !== url) { this.sure = url; return this.#draw() }
    if (name === 'feed-remove') this.pick = this.sure = null
    if (name === 'feed-remove') return this.#send('feed-remove', { url })
    if (name === 'pin-remove' && this.sure !== id) { this.sure = id; return this.#draw() }
    if (name === 'pin-remove') this.pick = this.sure = null
    if (name === 'pin-remove') return this.#send('pin-remove', { id })
    if (name === 'idea') { this.where = where; this.more = null; this.#draw(); typed().value = topic; return this.act('find') }
    if (name === 'find') { if (!typed().value.trim()) return this.say('Escreva um assunto, um site ou um canal'); this.say('Buscando'); this.more = null; return this.#send('find', { text: typed().value, where: this.where }) }
    if (name === 'find-clear') { typed().value = ''; this.pick = null; this.at[this.page] = 0; return this.#send(name) }
    if (name === 'follow') { this.say('Procurando a lista de publicações da fonte'); return this.#send(name, { key, only: !!only }) }
    if (name === 'follow-topic') { this.say('Buscando'); return this.#send(name, { where: this.where }) }
    if (name === 'pin') return this.#send(name, { id })
    if (name === 'youtube-out') return api.send(name).then(() => { b.textContent = 'Conta removida' }).catch(() => {})
    if (name === 'box-show') return api.send(name).catch((e) => this.say(e.message))
    if (name === 'file-show') return this.#tune(this.#file, withParam({ key: 'place' }, this.#file.opts, undefined), true)
    if (/^(file-(remove|hide)|folder-remove)$/.test(name) && this.sure !== path) { this.sure = path; return this.#draw() }
    if (name === 'person') { this.pick = { page: 3, person: id }; this.sure = null; return this.#draw() }
    if (name === 'people-add') {
      const text = this.config.seek?.name || this.query
      return this.#send(name, { text }, () => { this.query = ''; this.pick = { page: 3, person: this.config.person } })
    }
    if (name === 'people-save') {
      const form = this.root.querySelector('.person'), of = (n) => form.querySelector(`[name=${n}]`).value
      this.say('Procurando')
      return this.#send(name, { id, name: of('name'), accounts: Object.fromEntries(NETS.map(([n]) => [n, of(n)])) })
    }
    if (name === 'people-open') return api.send(name, { id, net: b.dataset.net }).catch((e) => this.say(e.message))
    if (name === 'people-press') return this.#send(name, { id })
    if (name === 'people-toggle') return this.#send(name, { id })
    if (name === 'people-remove') { if (this.sure !== id) { this.sure = id; return this.#draw() } this.sure = null; return this.#send(name, { id }) }
    if (name === 'profiles-out') return api.send(name).then(() => { b.textContent = 'Contas removidas' }).catch(() => {})
    this.sure = null
    if (name === 'file-hide') { this.say('Saiu do app. O arquivo continua na pasta dele.'); return this.#tune(this.#file, { ...this.#file.opts, place: 'fora' }, true) }
    if (name === 'file-remove') await this.#send(name, { file: path })
    else if (name === 'folder-remove') await this.#send(name, { folder: path })
    else if (/^(folder-add|files-add|pack-back)$/.test(name)) await this.#send(name)
  }
  async #send(name, body, then) {
    // Uma inclusão por vez: a pinça repetida não inclui duas vezes.
    if (this.busy) return
    this.busy = true
    try {
      this.query = this.root.querySelector('#find')?.value ?? ''
      this.config = await api.send(name, body)
      then?.()
      if (!/^(folder|file|pack|find|people-find)/.test(name)) this.changed = true
      if (name !== 'find') this.stale = true
      if (!this.active) { if (this.changed) this.onNews(); return }
      // A busca já mostra a primeira fonte encontrada.
      if (name === 'find') { this.at.feeds = 0; const first = this.config.results?.sources[0]; if (first) this.pick = { found: first.key } }
      if (name === 'people-find') { this.at.people = 0; const first = this.config.seek?.list[0]; if (first) this.pick = { page: 3, person: first.id } }
      this.#draw()
      this.say(this.config.said ?? '')
    } catch (e) { this.say(e.message) } finally { this.busy = false }
  }
  say(text) { const n = this.root.querySelector('#note'); if (n) n.textContent = text }

  get #tabs() { return api.panels?.admin ? [...TABS, ['users', 'Usuários']] : TABS }
  #draw() {
    const old = this.root.querySelector('main')?.scrollTop ?? 0, content = this.lists, lists = content && this.config && !this.curating
    this.#choose()
    const main = el('main', { className: content ? 'content' : this.page }, ...(content && !this.config ? [el('p', { textContent: 'Lendo' })] : content ? this.#content() : this[`_${this.page}`]()))
    this.root.classList.toggle('curating', !!this.curating)
    if (!lists) this.preview.close()
    this.root.classList.toggle('peeking', !!lists)
    const tongue = (lang, name) => { const on = lang === mainLang(), b = button(name, `main:${lang}`, { className: `hot${on ? ' on' : ''}`, lang, translate: false }); b.ariaPressed = String(on); return b }
    this.root.replaceChildren(
      el('nav', {}, ...this.#tabs.map(([id, name]) => { const b = button(name, `tab:${id}`, { className: `hot${id === this.page ? ' on' : ''}` }); b.setAttribute('aria-current', id === this.page ? 'page' : 'false'); return b }),
        el('div', { className: 'lang' }, el('span', { textContent: 'Idioma' }), tongue('pt', 'Português'), tongue('en', 'English'))),
      el('header', {}, el('h1', { textContent: this.#tabs.find(([id]) => id === this.page)[1] }), el('div', { id: 'note', role: 'status' }), button('Pronto', 'settings-close')),
      main, ...(lists ? [this.#peek()] : []))
    if (lists) this.#fill(this.page)
    main.scrollTop = content ? 0 : old
    this.#sizes()
  }
  /** Põe na lista só as linhas que cabem. Os botões embaixo dela passam as páginas, sem fim. */
  #fill(list) {
    const col = this.root.querySelector(`.col.${list}`), box = col?.querySelector('.list'), rows = this.rows?.[list]
    if (!box || !rows) return
    const fit = Math.max(2, Math.floor((box.clientHeight + 4) / LINE)), pages = Math.max(1, Math.ceil(rows.length / fit)), n = (this.at[list] = mod(this.at[list], pages))
    box.replaceChildren(...rows.slice(n * fit, (n + 1) * fit))
    const foot = col.querySelector('footer')
    foot.classList.toggle('one', pages < 2)
    foot.querySelector('span').textContent = `${n + 1} de ${pages}`
  }
  #turn(list, dir) { this.at[list] += dir; this.#fill(list) }
  redraw() { this.#draw() }
  /** O idioma mudou: a prévia e as cartas trazem textos traduzidos. */
  relabel() { this.stale = true; this.#draw(); this.curating?.start() }
  /** Arquivos, Canais e notícias, e Influenciadores: as partes com lista e prévia. */
  get lists() { return this.page === 'files' || this.page === 'feeds' || this.page === 'people' }
  get #all() { const { box, folders } = this.config; return [...box.files, ...folders.flatMap((f) => f.files ?? [])] }
  /** A peça da prévia: a escolhida, se ainda existe, ou a primeira da lista desta parte. */
  #choose() {
    if (!this.lists || !this.config || this.pick?.loose) return
    const { feeds, pins, results } = this.config, p = this.pick, list = this.#all
    if (this.page === 'files') {
      if (p?.path && list.some((f) => f.path === p.path)) return
      const f = list.find((q) => !q.why && !q.busy)
      return (this.pick = f ? { path: f.path } : { page: 0 })
    }
    if (this.page === 'people') {
      if ([...this.config.people, ...(this.config.seek?.list ?? [])].some((q) => q.id === p?.person)) return
      const q = this.config.people[0]
      return (this.pick = { page: 3, ...(q && { person: q.id }) })
    }
    if (p?.source ? feeds.some((f) => f.url === p.source) : p?.pin ? pins.some((q) => q.id === p.pin) : p?.found && results?.sources.some((q) => q.key === p.found)) return
    const first = feeds.find((f) => f.on) ?? feeds[0]
    this.pick = results?.sources[0] ? { found: results.sources[0].key } : first ? { source: first.url } : { page: 2 }
  }
  /** O quadro com a parede em miniatura e, embaixo, o que dá para fazer com o que foi escolhido. */
  #peek() {
    const { preview, pick } = this, { feeds, pins, results } = this.config, line = el('p', { textContent: 'Montando a prévia' })
    const f = this.#file, feed = feeds.find((q) => q.url === pick.source), pin = pins.find((q) => q.id === pick.pin), found = results?.sources.find((q) => q.key === pick.found)
    const hit = found && (found.items.find((i) => i.id === pick.id) ?? found.items[0])
    const what = f ? { path: f.path } : found ? { page: 2, entry: hit && { ...hit, source: found.name } } : feed || pin ? { page: 2, ...pick } : pick
    const open = el('div', { className: 'views', hidden: !f && !pick.item }, ...VIEWS.slice(0, pick.item ? 2 : 3).map(([v, n]) => button(n, `view:${v}`, { className: `hot${v === preview.view ? ' on' : ''}`, ariaPressed: String(v === preview.view) })))
    const seek = !f && this.config.seek?.list.find((q) => q.id === pick.person)
    const box = el('aside', { id: 'peek', ariaLabel: 'Prévia' }, el('div', { className: 'screen' }), el('div', { className: 'bar' }, line, open), ...(pick.loose ? this.#piece(pick) : f ? this.#detail(f) : seek ? this.#candidate(seek) : found ? this.#found(found, hit) : feed ? this.#feed(feed) : pin ? this.#pin(pin) : pick.person ? this.#person(this.config.people.find((q) => q.id === pick.person)) : []))
    const screen = box.firstChild
    screen.style.setProperty('--ratio', innerWidth / innerHeight)
    screen.append(preview.canvas, preview.stage)
    const fresh = this.stale
    this.stale = false
    preview.show(what, fresh).then(() => { if (!line.isConnected) return; screen.replaceChildren(preview.canvas, preview.stage); line.textContent = preview.said; open.hidden = (!f && !pick.item) || !preview.can; if (f) this.#limits(f) }).catch((e) => { console.error('Prévia:', e.message); line.textContent = 'Não consegui montar a prévia' })
    return box
  }
  /** Uma notícia, um objeto 3D ou um painel achado na busca: a prévia e o botão que o abre na parede. */
  #piece(p) {
    const e = p.entry
    return [el('h2', { textContent: e ? e.title : [...MODELS, ...HOLOS].find(([id]) => id === p.item)[1], translate: !e }), el('p', { textContent: e ? `${e.source}, ${ago(e.date)}` : PAGES[p.page], translate: !e }),
      el('div', { className: 'pair' }, button('Abrir na parede', 'loose-open', { className: 'hot main' }))]
  }
  /** Alguém achado na busca, com as contas que tem. Ainda não está na lista. */
  #candidate(c) {
    const own = (n, h) => (n === 'x' || n === 'instagram' ? `@${h}` : n === 'linkedin' ? `linkedin.com/${h}` : h.startsWith('channel/') ? c.name : h)
    return [el('h2', { textContent: c.name, translate: false }), ...(c.about ? [el('p', { textContent: c.about, translate: false })] : []),
      el('ul', { className: 'nets' }, ...NETS.filter(([n]) => c.accounts[n]).map(([n, label]) => el('li', { translate: false }, el('b', { textContent: label }), el('span', { textContent: own(n, c.accounts[n]) })))),
      ...(c.wiki ? [el('p', { className: 'why', textContent: 'Contas informadas pelo Wikidata. Confira antes de incluir.' })] : []),
      el('div', { className: 'pair' }, c.mine ? el('span', { className: 'done', textContent: 'Já está na sua lista' }) : button('Incluir', 'people-keep', { className: 'hot main', data: { id: c.id }, ariaLabel: `Incluir ${c.name}` }))]
  }
  /** O nome que aparece no app, sem mexer no arquivo. */
  #name(f) {
    return el('form', { className: 'name', onsubmit: (e) => { e.preventDefault(); this.act('name-save', e.target.querySelector('[data-act=name-save]')) } },
      el('label', {}, el('span', { textContent: 'Nome no app' }), el('input', { id: 'name', value: f.name, maxLength: 90, title: f.file })), button('Salvar', 'name-save', { data: { path: f.path } }), ...(f.name === f.file ? [] : [button('Nome do arquivo', 'name-reset', { data: { path: f.path }, title: f.file })]))
  }
  get #file() { return this.#all.find((f) => f.path === this.pick?.path) }
  /** Tudo o que se faz com um arquivo: nome, ajustes, teste e remover. */
  #detail(f) {
    const own = this.config.box.files.includes(f), sure = this.sure === f.path, data = { path: f.path }
    const params = f.why ? [] : PARAMS[f.deck ? 'deck' : 'clip'], shown = this.facet === 'test' ? [] : params.slice(...(this.facet ? [MAIN] : [0, MAIN]))
    const rows = shown.map((q) => {
      const value = el('b', { textContent: q.text(valueOf(q, f.opts)) }), few = Array.isArray(q.values) && q.values.length <= 3
      const row = el('div', { className: 'param' }, el('span', { textContent: q.name }))
      if (few) row.append(button('', `param:${q.key}`, { data: { dir: 1 }, ariaLabel: `${q.name}: trocar` }))
      else row.append(button('−', `param:${q.key}`, { data: { dir: -1 }, ariaLabel: `${q.name}: menos` }), value, button('+', `param:${q.key}`, { data: { dir: 1 }, ariaLabel: `${q.name}: mais` }))
      if (few) row.lastChild.append(value)
      row.dataset.key = q.key
      return row
    })
    // Remover pede uma segunda pinça no mesmo botão. Fora da pasta do app, o arquivo não é apagado: some só daqui.
    const out = f.opts.place === 'fora'
    const remove = own ? button(sure ? 'Mandar para o Lixo?' : 'Remover', 'file-remove', { className: `hot${sure ? ' main' : ''}`, data }) : button(out ? 'Mostrar no app' : sure ? 'Esconder do app?' : 'Remover', out ? 'file-show' : 'file-hide', { className: `hot${sure ? ' main' : ''}`, data })
    if (f.why || f.busy) return [el('h2', { textContent: f.name, translate: false }), el('p', { textContent: f.why ?? 'Ainda está sendo preparada' }), el('div', { className: 'pair' }, remove)]
    const facet = (name, id) => button(name, `facet:${id}`, { className: `hot${id === this.facet ? ' on' : ''}`, ariaPressed: String(id === this.facet) })
    return [this.#name(f),
      el('div', { className: 'pair' }, facet('Ajustes', 0), facet('Mais ajustes', 1), facet('Teste', 'test'), button('Voltar ao padrão', 'params-reset', { hidden: !Object.keys(f.opts).length }), remove),
      this.facet === 'test' ? this.#report(f) : el('div', { className: 'params' }, ...rows)]
  }
  #report(f) {
    const r = this.tests.get(f.path)
    return el('ul', { id: 'report', role: 'status' }, ...(r?.lines ?? []).map(([level, text]) => el('li', { className: level, textContent: text })))
  }
  /** O ajuste vale na hora na prévia e na parede; guardar vem depois, um pedido por vez. */
  #param(key, dir) {
    const f = this.#file, q = f && PARAMS[f.deck ? 'deck' : 'clip'].find((x) => x.key === key)
    if (q) this.#tune(f, withParam(q, f.opts, stepped(q, f.opts, dir, this.preview.length)), q.moves)
  }
  async #tune(f, opts, moves) {
    if (!f) return
    moves &&= opts.place !== f.opts.place
    f.opts = opts
    this.tests.delete(f.path)
    this.#limits(f)
    this.preview.tune(f.path, opts)
    this.onTune?.(f.path, opts)
    const mine = (this.saving = (this.saving ?? Promise.resolve()).then(() => api.send('file-params', { file: f.path, opts })).catch((e) => this.say(e.message)))
    await mine
    // Mudar de lugar mexe com os outros: a parede da prévia é montada de novo quando a pessoa para de tocar.
    if (moves) { clearTimeout(this.later); this.later = setTimeout(() => this.active && this.refresh(), 600) }
  }
  /** Os valores na tela, e quais botões ainda têm para onde ir. */
  #limits(f) {
    for (const row of this.root.querySelectorAll('.param')) {
      const q = PARAMS[f.deck ? 'deck' : 'clip'].find((x) => x.key === row.dataset.key), now = valueOf(q, f.opts), two = row.querySelectorAll('button')
      row.querySelector('b').textContent = q.text(now)
      row.classList.toggle('own', f.opts[q.key] !== undefined)
      if (two.length === 2) two.forEach((b, i) => (b.disabled = stepped(q, f.opts, i ? 1 : -1, this.preview.length) === now))
    }
    const back = this.root.querySelector('[data-act=params-reset]')
    if (back) back.hidden = !Object.keys(f.opts).length
  }
  /** Abre cada arquivo à parte e confere; um por vez, para não pesar no computador. */
  async #test(files) {
    if (this.testing || !files[0]) return
    this.testing = true
    let bad = 0, n = 0
    for (const f of files) {
      if (!this.active) break
      this.say(files.length > 1 ? `Testando ${++n} de ${files.length}` : 'Testando')
      const r = await check(f.path, f.opts)
      this.tests.set(f.path, r)
      if (r.level !== 'ok') bad++
      const row = [...this.root.querySelectorAll('button.file, div.file')].find((q) => q.title === f.path)
      if (row) row.dataset.test = r.level
      if (this.pick?.path === f.path) this.root.querySelector('#report')?.replaceWith(this.#report(f))
    }
    this.testing = false
    this.say(files.length === 1 ? { ok: 'Tudo certo', aviso: 'Abre, com um aviso', erro: 'Não funciona' }[this.tests.get(files[0].path)?.level] ?? '' : bad ? `${plural(bad, 'arquivo merece', 'arquivos merecem')} atenção. Toque nele para ver` : `${files.length} arquivos testados, tudo certo`)
  }
  /** De onde a fonte traz e o que entra dela. As palavras podem ser trocadas aqui. */
  #origin(f) {
    const search = f.search && !f.key, channel = channelOf(f)
    const what = search ? (f.search === 'artigos' ? 'Artigos do arXiv que tenham estas palavras.' : 'Notícias de qualquer jornal que tenham estas palavras.') : channel ? `Canal do YouTube: ${f.name}. Só entra o que este canal publica.` : f.search === 'artigos' ? 'Artigos desta área do arXiv.' : `Site: ${f.name}. Só entra o que este site publica.`
    return [el('p', { textContent: what }),
      el('form', { className: 'name', onsubmit: (e) => { e.preventDefault(); this.act('feed-words', e.target.querySelector('[data-act=feed-words]')) } },
        el('label', {}, el('span', { textContent: search ? 'Palavras-chave' : 'Só com estas palavras (vazio traz tudo)' }), el('input', { id: 'words', value: wordsOf(f), maxLength: 120, placeholder: search || f.search ? '' : 'Separe por vírgula' })), button('Salvar', 'feed-words', { data: { url: f.url } }))]
  }
  /** De quantos dias para cá valem as notícias: o padrão de todas ou, com uma fonte, o período só dela. */
  #days(f) {
    const { days, spans } = this.config, now = f?.days ?? days, at = spans.indexOf(now), data = f ? { url: f.url } : {}, name = f ? 'Período desta fonte' : 'Período de todas as fontes'
    const step = (sign, to, more) => button(sign, `days:${to}`, { data, disabled: to === undefined, ariaLabel: `${name}: ${more}` })
    return el('div', { className: 'days' }, el('span', { textContent: 'Período' }), step('−', spans[at - 1], 'menos dias'), el('b', { textContent: f && !f.days ? `Padrão: ${spanText(now)}` : spanText(now) }), step('+', spans[at + 1], 'mais dias'),
      ...(f?.days ? [button('Usar o padrão', 'days:usual', { data })] : []))
  }
  /** Uma fonte: quanto ela pesa, o que os votos dizem dela, ligar e remover. */
  #feed(f) {
    const { weight, up, down, lean } = f.taste, data = { url: f.url }
    const learned = !up && !down ? 'Ainda sem votos nas notícias dela.' : `${plural(up, 'voto a favor', 'votos a favor')} e ${down} contra. ${lean > 0.2 ? 'Ocupa mais lugares nas Novidades.' : lean < -0.2 ? 'Ocupa menos lugares nas Novidades.' : 'Por enquanto, não muda nada.'}`
    return [el('h2', { textContent: f.name, translate: ours(f) }), ...this.#origin(f), this.#days(f),
      ...(f.on && f.found === 0 ? [el('p', { className: 'why', textContent: f.last ? `Nada no período. Última publicação: ${ago(f.last)}` : 'Nada publicado nos últimos 45 dias' })] : []),
      el('div', { className: 'weights' }, el('span', { textContent: 'Prioridade' }), ...[[-1, 'Menos'], [0, 'Pelos votos'], [1, 'Mais']].map(([w, n]) => button(n, `weight:${w}`, { className: `hot${w === weight ? ' on' : ''}`, ariaPressed: String(w === weight), data }))),
      el('p', { className: 'why', textContent: [channelOf(f) ? 'A prioridade vale só para este canal, não para o nome dele em outras fontes.' : '', learned].filter(Boolean).join(' ') }),
      el('div', { className: 'pair' }, ...(channelOf(f) ? [button('Ver o canal no YouTube', 'feed-open', { data })] : []), button(f.on ? 'Desligar' : 'Ligar', 'feed-toggle', { data }), button(this.sure === f.url ? 'Remover mesmo?' : 'Remover', 'feed-remove', { className: `hot${this.sure === f.url ? ' main' : ''}`, data }))]
  }
  /** O que os votos ensinaram. Tudo à vista, e um toque desfaz. */
  #learned() {
    const { likes, dislikes, up, down, style } = this.config.learned ?? { likes: [], dislikes: [], up: 0, down: 0, style: {} }, { size = 0, level = 0 } = style
    const chip = (t, cls) => button(t.label, 'taste-drop', { translate: false, className: `hot ${cls}`, data: { key: t.key }, ariaLabel: `Esquecer ${t.label}` })
    const row = (name, hint, ...kids) => el('div', { className: 'row' }, el('div', {}, el('b', { textContent: name }), el('small', { textContent: hint })), ...kids)
    return [
      el('p', { textContent: up + down ? `${plural(up, 'notícia aprovada', 'notícias aprovadas')} e ${plural(down, 'recusada', 'recusadas')}. ${likes.length + dislikes.length ? 'Toque em um assunto para eu esquecer.' : 'Com mais alguns votos, os assuntos aparecem aqui.'}` : 'Avalie notícias com o polegar para cima ou para baixo. A ordem das Novidades passa a seguir o seu gosto.' }),
      ...(likes.length ? [el('div', { className: 'chips taste' }, el('span', { textContent: 'Mais' }), ...likes.slice(0, 6).map((t) => chip(t, 'like')))] : []),
      ...(dislikes.length ? [el('div', { className: 'chips taste' }, el('span', { textContent: 'Menos' }), ...dislikes.slice(0, 6).map((t) => chip(t, 'dislike')))] : []),
      row('Tamanho do resumo', 'Muda também no verso', el('div', { className: 'size' }, button('−', 'style:size:-1', { disabled: size <= -2, ariaLabel: 'Resumos: menores' }), el('b', { textContent: plural(3 + size, 'frase', 'frases') }), button('+', 'style:size:1', { disabled: size >= 2, ariaLabel: 'Resumos: maiores' }))),
      ...(WEB ? [] : [row('Linguagem', 'Vale quando o Ollama escreve', button({ [-1]: 'Simples', 0: 'Normal', 1: 'Técnica' }[level], 'style:level:1', { ariaLabel: 'Trocar a linguagem dos resumos' }))]),
      ...(up + down || size || level ? [button(this.sure === 'taste-reset' ? 'Esquecer mesmo?' : 'Esquecer tudo', 'taste-reset', { className: `hot${this.sure === 'taste-reset' ? ' main' : ''}` })] : []),
    ]
  }
  _accounts() {
    const w = this.whats, field = (label, props) => el('label', {}, el('span', { textContent: label }), el('input', props))
    return [
      ...(api.panels?.accounts() ?? []),
      el('h2', { textContent: 'WhatsApp' }), el('p', { textContent: w ? `As mensagens abrem prontas na conversa com ${w.name}. Você confere e envia.` : 'Sem destinatário padrão: a mensagem abre pronta e você escolhe a conversa.' }),
      el('form', { className: 'whats', onsubmit: (e) => { e.preventDefault(); this.act('whats-set') } },
        field('Nome', { value: w?.name ?? '', placeholder: 'Como você chama essa pessoa', maxLength: 40 }), field('Número com o código do país', { type: 'tel', value: w ? `+${w.phone}` : '', placeholder: '+55 11 91234-5678' }),
        button('Salvar', 'whats-set', { className: 'hot main' }), ...(w ? [button('Tirar o padrão', 'whats-clear')] : [])),
      ...(WEB ? [] : [el('h2', { textContent: 'YouTube' }), el('p', { textContent: 'Se você entrou na sua conta para ver um vídeo, o login fica guardado só neste app.' }), button('Sair da conta', 'youtube-out'),
      el('h2', { textContent: 'X, LinkedIn e Instagram' }), el('p', { textContent: 'Os logins que você fizer nas páginas dessas redes ficam só neste app.' }), button('Sair de todas', 'profiles-out')]),
    ]
  }
  /** Só no site, para quem o administra. */
  _users() { return api.panels.users(this) }
  _hands() {
    const row = (name, hint, act, now, less, more) => el('div', { className: 'row' }, el('div', {}, el('b', { textContent: name }), el('small', { textContent: hint })), el('div', { className: 'size' }, button('−', `${act}:-1`, { ariaLabel: `${name}: ${less}` }), el('b', { className: now }), button('+', `${act}:1`, { ariaLabel: `${name}: ${more}` })))
    return [
      row('Tamanho das mãos', '100% é o tamanho da sua imagem', 'size', 'size-now', 'diminuir', 'aumentar'),
      row('Pinça', 'Aumente se ela não pega', 'pinch', 'pinch-now', 'menos sensível', 'mais sensível'),
      el('div', { id: 'pinch-live' }, ...['Mão esquerda', 'Mão direita'].map((n) => el('div', { className: 'reading' }, el('span', { textContent: n }), el('div', { className: 'bar' }, el('i'), el('b')), el('em', { textContent: 'fora da imagem' })))),
      row('Arrastar e girar', 'Quanto o conteúdo anda com a mão', 'drag', 'drag-now', 'mais calmo', 'mais rápido'),
      row('Mudar de página', 'Aumente se varrer não muda', 'page', 'page-now', 'menos sensível', 'mais sensível'),
      el('div', { className: 'row' }, el('div', {}, el('b', { textContent: 'Som do vídeo' }), el('small', { textContent: 'A outra mão avança e volta' })), button(HANDS.find(([h]) => h === loud)[1], 'sound-hand', { ariaLabel: `Som do vídeo: ${HANDS.find(([h]) => h === loud)[1]}` })),
      el('div', { className: 'row' }, el('div', {}, el('b', { textContent: 'Olhos nos vídeos' }), el('small', { textContent: 'Também tocando nos olhos, no canto da tela' })), el('div', { className: 'pair' }, button(eyes.known ? 'Medir de novo' : 'Medir meus olhos', 'eyes-map'), button(eyes.on && eyes.armed ? 'Desligar' : 'Ligar', 'eyes', { ariaLabel: eyes.on && eyes.armed ? 'Desligar os olhos' : 'Ligar os olhos' }))),
      el('div', { className: 'row' }, el('div', {}, el('b', { textContent: 'Ligar o controle' }), el('small', { textContent: always ? 'Mostrando a palma a cada vez' : 'Fica ligado depois da primeira vez' })), button(always ? 'Manter ligado' : 'Pedir a palma sempre', 'hold')),
    ]
  }
  /** Enquanto o reconhecedor baixa, só a linha dele se refaz. */
  async #download() {
    if (this.waiting) return
    this.waiting = true
    while (this.active && this.ears?.getting) {
      await new Promise((go) => setTimeout(go, 700))
      this.ears = await api.voice()
      const old = this.root.querySelector('#ears')
      if (old && this.ears.getting) old.querySelector('small').textContent = this.#loaded(); else if (this.page === 'voice' && this.active) this.#draw()
    }
    this.waiting = false
  }
  #loaded() { const { got, total } = this.ears; return `Baixando: ${Math.floor((got / total) * 100)}% de ${Math.round(total / 1e6)} MB` }
  _voice() {
    const v = this.voice, e = this.ears, row = (name, hint, ...kids) => el('div', { className: 'row' }, el('div', {}, el('b', { textContent: name }), el('small', { textContent: hint })), ...kids)
    if (!e) return [el('p', { textContent: 'Lendo' })]
    const size = `${Math.round(e.total / 1e6)} MB`
    const ears = row('Reconhecedor de voz', e.ready ? `Guardado neste computador (${size})` : e.getting ? this.#loaded() : e.error || (e.got ? `Parado em ${Math.floor((e.got / e.total) * 100)}% de ${size}` : `${size}, uma vez só. Vem do site Hugging Face`),
      e.ready ? button(this.sure === 'voice-remove' ? 'Remover mesmo?' : 'Remover', 'voice-remove') : e.getting ? button('Pausar', 'voice-pause') : button(e.got ? 'Continuar' : 'Baixar', 'voice-get', { className: 'hot main' }))
    ears.id = 'ears'
    return [
      ears,
      row('Ouvir comandos', 'Português e inglês juntos. Nada é gravado nem sai do computador', button(v.state === 'off' ? 'Ligar' : v.on ? 'Desligar' : 'Ligando', 'voice', { disabled: !e.ready, ariaLabel: v.state === 'off' ? 'Ligar a voz' : 'Desligar a voz' })),
      row('Dizer “computador” antes', v.always ? 'Em todos os comandos' : 'Só com vídeo tocando ou apresentando', button(v.always ? 'Só quando há som' : 'Pedir sempre', 'voice-call')),
      el('dl', { translate: false }, ...EXAMPLES[mainLang()].flatMap(([name, ...says]) => [el('dt', { textContent: name }), el('dd', {}, ...says.map((s) => el('span', { textContent: s })))])),
    ]
  }
  /** A busca que veio pela voz: abre a parte certa, escreve no campo e procura. */
  async find(page, text) {
    if (!this.active) await this.open()
    else if (this.curating) this.#curate(false)
    if (!this.config) await this.refresh()
    this.page = this.last = page
    this.more = this.sure = null
    this.query = text
    this.#draw()
    return this.#search()
  }
  _tests() {
    const test = (name, hint, act) => el('div', { className: 'row' }, el('div', {}, el('b', { textContent: name }), el('small', { textContent: hint })), button('Abrir', act, { ariaLabel: name }))
    return [test('Medir gestos', 'Repita cada gesto 20 vezes', 'measure'), test('Teste de conversa', 'Fale por 10 minutos e veja se algo dispara sozinho', 'quiet'), test('Resultados', 'O que já foi medido', 'results')]
  }

  /** A lista desta parte. A prévia fica ao lado. */
  #content() {
    if (this.curating) return [this.curating.root]
    this.rows = {}
    return [{ files: () => this.#files(), feeds: () => this.#feeds(), people: () => this.#people() }[this.page]()]
  }
  /** A lista de uma parte: botões, o que vem antes da lista, a lista e as páginas. `rows` vazio mostra só o que vem antes. */
  #column(list, name, buttons, before, rows) {
    if (rows) this.rows[list] = rows
    const open = this.more === list
    return el('section', { className: `col ${list}` },
      ...(buttons ? [el('header', {}, ...buttons, button(open ? 'Voltar' : 'Mais', `more:${list}`, { className: `hot${open ? ' on' : ''}`, ariaLabel: `${open ? 'Voltar' : 'Mais'}: ${name}` }))] : []),
      ...before, ...(rows ? [el('div', { className: 'list' }), el('footer', {}, button('‹', `list:${list}:-1`, { ariaLabel: 'Página anterior' }), el('span'), button('›', `list:${list}:1`, { ariaLabel: 'Próxima página' }))] : []))
  }
  // ---- a busca: o mesmo campo nas três partes. Enquanto se escreve, filtra tudo o que está no app; Enter procura na internet.
  #form() {
    const [hint, label, go] = { files: ['Buscar nos conteúdos', 'Buscar nos conteúdos', 'Buscar'], feeds: ['Assunto, site ou @canal', 'Buscar conteúdos', 'Buscar'], people: ['Nome, @canal ou endereço do perfil', 'Buscar influenciadores', 'Buscar'] }[this.page]
    return el('form', { className: 'seek', onsubmit: (e) => { e.preventDefault(); this.act('search') } },
      el('input', { id: 'find', type: 'search', placeholder: hint, ariaLabel: label, maxLength: 200, value: this.query ?? '', oninput: (e) => { this.query = e.target.value; this.#filter() } }), button(go, 'search'))
  }
  #search() {
    this.query = this.root.querySelector('#find').value
    if (!this.query.trim()) return this.config.results || this.config.seek ? this.act('find-clear') : this.say({ files: 'Escreva parte do nome', feeds: 'Escreva um assunto, um site ou um canal', people: 'Escreva um nome ou cole o endereço de um perfil.' }[this.page])
    if (this.page === 'feeds') return this.act('find')
    if (this.page === 'people') { this.say('Buscando'); return this.#send('people-find', { text: this.query, lang: mainLang() }) }
    // Em Arquivos, tudo já está aqui: Enter escolhe o primeiro resultado.
    const first = this.rows.files.find((r) => r.dataset.act !== 'web')
    return first ? this.act(first.dataset.act, first) : this.say('Nada com esse nome no app')
  }
  /** Refaz só a lista: o campo continua com o cursor. */
  #filter() {
    if (!this.lists || !this.config || this.more || this.config[{ feeds: 'results', people: 'seek' }[this.page]]) return
    this.at[this.page] = 0
    this.rows[this.page] = this.#rows()
    this.#fill(this.page)
  }
  /** As linhas da parte aberta. Com algo escrito, só o que combina, e depois o que combina nas outras partes. */
  #rows() {
    const { feeds, pins, people } = this.config, q = plainText(this.query ?? '').split(/\s+/).filter(Boolean)
    const fits = (...text) => { const t = plainText(text.filter(Boolean).join(' ')); return q.every((w) => t.includes(w)) }
    const rank = (f) => f.taste.weight * 0.6 + f.taste.lean * 0.6, base = (p) => p.split('/').at(-2)
    const parts = {
      files: () => this.#all.filter((f) => fits(f.name, f.file, f.kind, tr(f.kind), base(f.path))).map((f) => this.#fileRow(f)),
      feeds: () => [...pins.filter((p) => fits(p.title, p.source)).map((p) => this.#pinRow(p)), ...[...feeds].sort((a, b) => b.on - a.on || rank(b) - rank(a)).filter((f) => fits(f.name, tr(f.name), kindOf(f), ...(f.words ?? []))).map((f) => this.#feedRow(f))],
      people: () => people.filter((p) => fits(p.name, ...Object.values(p.accounts), ...NETS.filter(([n]) => p.accounts[n]).map(([, n]) => n))).map((p) => this.#personRow(p)),
    }
    const mine = parts[this.page]()
    this.loose = []
    if (!q.length) return mine
    const others = Object.keys(parts).filter((k) => k !== this.page).flatMap((k) => parts[k]())
    const pinned = new Set(pins.map((p) => p.id))
    const pieces = [
      ...this.wallNews.filter(({ entry: e }) => !pinned.has(e.id) && fits(e.title, e.original, e.summary, e.source)).map(({ page, entry }) => [entry.title, page, { page, entry }, false]),
      ...[...MODELS, ...HOLOS].filter(([, name]) => fits(name, tr(name))).map(([id, name]) => { const page = MODELS.some(([m]) => m === id) ? 5 : 4; return [name, page, { page, item: id }, true] }),
    ].map(([name, page, pick, ours]) => {
      const b = button('', 'loose', { className: `hot file${this.pick?.loose && (pick.item ? pick.item === this.pick.item : pick.entry.id === this.pick.entry?.id) ? ' on' : ''}`, data: { id: this.loose.push(pick) - 1 } })
      b.append(el('span', { textContent: name, translate: ours }), el('small', { textContent: PAGES[page] }))
      return b
    })
    const web = button('', this.page === 'people' ? 'search' : 'web', { className: 'hot file web' })
    web.append(el('span', { textContent: this.page !== 'files' ? `Buscar “${this.query.trim()}” na internet` : `Buscar “${this.query.trim()}” em canais e notícias` }))
    return this.page === 'files' ? [...mine, ...others, ...pieces, web] : [...mine, web, ...others, ...pieces]
  }
  #line(name, note, act, data, props = {}) { const b = button('', act, { className: 'hot file', data, ...props }); b.append(el('span', { textContent: name, translate: !props.title }), el('small', { textContent: note })); return b }
  #fileRow(f) {
    const note = f.why ? 'não abre' : f.busy ? 'preparando' : f.opts.place === 'fora' ? 'escondido' : f.opts.place ? `${f.kind}, lugar ${f.opts.place}` : f.kind
    const b = this.#line(f.name, note, 'peek', { path: f.path }, { title: f.path, ariaLabel: `Prévia: ${f.name}` }), test = this.tests.get(f.path)
    b.classList.toggle('on', this.pick?.path === f.path)
    if (f.why) b.lastChild.className = 'bad'
    if (test) b.dataset.test = test.level
    return b
  }
  #pinRow(p) { const b = button('', 'pinned', { className: `hot file${this.pick?.pin === p.id ? ' on' : ''}`, data: { id: p.id } }); b.append(el('span', { textContent: p.title, translate: false }), el('small', { textContent: p.kind === 'video' ? 'Vídeo' : 'Página' })); return b }
  #feedRow(f) {
    const type = kindOf(f), bad = f.on && (f.failed || (f.found === 0 && !f.last)), t = f.taste.weight * 0.6 + f.taste.lean * 0.6, bar = el('u', { title: t > 0 ? 'Aparece mais' : t < 0 ? 'Aparece menos' : '' })
    const b = button('', 'feed', { className: `hot switch${f.on ? ' on' : ''}${this.pick?.source === f.url ? ' picked' : ''}`, data: { url: f.url } })
    bar.style.setProperty('--v', Math.min(1, Math.abs(t)))
    bar.className = t > 0.05 ? 'up' : t < -0.05 ? 'down' : ''
    b.append(el('i'), el('span', { textContent: f.name, translate: ours(f) }), bar, el('small', { className: bad ? 'bad' : '', textContent: !f.on ? 'desligada' : f.failed ? 'sem resposta' : f.found === 0 ? (f.last ? ago(f.last) : 'nada recente') : f.found ? `${type}, ${f.found}` : type }))
    return b
  }
  #personRow(p) {
    const nets = netsOf(p), b = button('', 'person', { className: `hot switch${p.on ? ' on' : ''}${this.pick?.person === p.id ? ' picked' : ''}`, data: { id: p.id } })
    b.append(el('i'), el('span', { textContent: p.name, translate: false }), el('small', { className: p.on && p.failed ? 'bad' : '', textContent: !p.on ? 'desligado' : p.failed ? 'sem resposta' : nets || 'sem contas', translate: !(p.on && !p.failed && nets) }))
    return b
  }
  #files() {
    const { folders, box } = this.config, base = (p) => p.split('/').pop(), all = this.#all, line = this.#line.bind(this)
    if (WEB && this.more === 'files') return this.#column('files', 'Arquivos', [], [el('p', { textContent: 'Arraste para a janela vídeos MP4, MOV ou WebM, PDF e legendas. PowerPoint, exporte em PDF antes.' })], all.length ? [line('Testar todos', '', 'test-all')] : [])
    if (this.more === 'files') return this.#column('files', 'Arquivos', [], [el('p', { textContent: `Copie vídeos, PDF, PowerPoint ou HTML para a pasta “${base(box.path)}”. A parede se atualiza sozinha.` })], [
      line('Abrir a pasta', '', 'box-show'), line('Acompanhar outra pasta', '', 'folder-add'),
      ...(all.length ? [line('Testar todos', '', 'test-all')] : []), ...(box.files.length ? [] : [line('Repor o acervo do app', '', 'pack-back')]),
      ...folders.map((f) => line(base(f.path), this.sure === f.path ? 'Deixar mesmo?' : 'Deixar de acompanhar', 'folder-remove', { path: f.path }, { title: f.path })),
    ])
    return this.#column('files', 'Arquivos', [button('Incluir', 'files-add', { className: 'hot main', ariaLabel: 'Escolher arquivos' })], [this.#form(), ...(all.length ? [] : [el('p', { textContent: 'Nenhum arquivo ainda' })])], this.#rows())
  }
  #feeds() {
    const { feeds, results } = this.config, name = 'Canais e notícias'
    const ideas = IDEAS.filter(([t, w]) => (w !== 'pt' || mainLang() === 'pt') && !feeds.some((f) => f.name === t && f.search === w)).slice(0, 4)
    if (this.more === 'feeds') return this.#column('feeds', name, [], [...this.#learned(),
      ...(ideas.length ? [el('p', { textContent: 'Sugestões de busca' }), el('div', { className: 'chips' }, ...ideas.map(([t, w]) => button(w === 'artigos' ? `${t} (${tr('artigos')})` : t, 'idea', { translate: false, data: { topic: t, where: w } })))] : [])])
    if (results) {
      const { topic, subject, sources } = results
      return this.#column('feeds', name, [], [this.#form(), el('div', { className: 'pair' }, button(WHERE.find(([w]) => w === this.where)[1], 'where', { ariaLabel: 'Trocar onde buscar' }), ...(topic && sources.length && !subject ? [button('Seguir o assunto em todas', 'follow-topic')] : []), button('Limpar busca', 'find-clear'))],
        sources.map((s) => { const b = button('', 'found', { className: `hot file${this.pick?.found === s.key ? ' on' : ''}`, data: { key: s.key } }); b.append(el('span', { textContent: s.name, translate: ours(s) }), el('small', { textContent: s.all || s.only ? 'seguindo' : plural(s.count, 'resultado', 'resultados') })); return b }))
    }
    return this.#column('feeds', name, feeds.length ? [button('Avaliar', 'curate', { className: 'hot main', ariaLabel: 'Avaliar notícias' })] : [], [this.#form(), ...(feeds.length ? [this.#days()] : [])], this.#rows())
  }

  /** Influenciadores: cada pessoa com as contas dela ou, depois de uma busca, quem foi achado. */
  #people() {
    const { people, seek } = this.config, name = 'Influenciadores'
    if (seek) return this.#column('people', name, null, [this.#form(), el('div', { className: 'pair' }, ...(seek.name ? [button('Incluir só o nome', 'people-add', { ariaLabel: `Incluir só o nome: ${seek.name}` })] : []), button('Limpar busca', 'find-clear'))],
      seek.list.map((c) => { const b = button('', 'seek', { className: `hot file${this.pick?.person === c.id ? ' on' : ''}`, data: { id: c.id } }); b.append(el('span', { textContent: c.name, translate: false }), el('small', { textContent: c.mine ? 'na lista' : netsOf(c), translate: !!c.mine })); return b }))
    return this.#column('people', name, null, [this.#form(), ...(people.length ? [] : [el('p', { textContent: 'Ninguém ainda. Busque um nome ou cole o endereço de um perfil no YouTube, X, LinkedIn ou Instagram.' })])], this.#rows())
  }
  #person(p) {
    const data = { id: p.id }, sure = this.sure === p.id, field = (label, name, value, props = {}) => el('label', {}, el('span', { textContent: label, translate: name === 'name' }), el('input', { name, value, ...props }))
    const linked = NETS.filter(([n]) => p.accounts[n]), at = ([n]) => { const h = p.accounts[n] ?? ''; return h && (n === 'x' || n === 'instagram') ? `@${h}` : n === 'linkedin' && h ? `linkedin.com/${h}` : h }
    return [
      el('form', { className: 'person', onsubmit: (e) => { e.preventDefault(); this.act('people-save', e.target.querySelector('[data-act=people-save]')) } },
        field('Nome', 'name', p.name, { maxLength: 60 }), ...NETS.map((n) => field(n[1], n[0], at(n), { placeholder: n[2], maxLength: 200 })), button('Salvar', 'people-save', { className: 'hot main', data })),
      el('p', { className: 'why', textContent: [p.feed ? (p.failed ? 'O YouTube não respondeu agora' : p.last ? `Último vídeo: ${ago(p.last)}` : 'Nenhum vídeo por enquanto') : '', p.texts ? `Notícias e textos: ${p.texts}` : p.press === false ? '' : 'Nenhuma notícia por enquanto', 'X e LinkedIn só mostram as publicações depois do seu login'].filter(Boolean).join('. ') + '.' }),
      ...(linked.length ? [el('div', { className: 'pair' }, el('span', { textContent: 'Abrir no navegador' }), ...linked.map(([n, label]) => button(label, 'people-open', { translate: false, data: { ...data, net: n }, ariaLabel: `Abrir no navegador: ${label}` })))] : []),
      el('div', { className: 'pair' }, button(p.on ? 'Desligar' : 'Ligar', 'people-toggle', { data }), button(p.press === false ? 'Trazer notícias' : 'Desligar notícias', 'people-press', { data }), button(sure ? 'Remover mesmo?' : 'Remover', 'people-remove', { className: `hot${sure ? ' main' : ''}`, data }))]
  }

  /** Uma fonte achada na busca: seguir ela inteira, só o assunto dentro dela, ou levar um item para a parede. */
  #found(s, now) {
    const done = (text) => el('span', { className: 'done', textContent: text }), { topic } = this.config.results, tube = s.type === 'Canal do YouTube'
    return [el('h2', { textContent: s.name, translate: ours(s) }), el('p', { textContent: `${s.type}, ${plural(s.count, 'resultado', 'resultados')}` }),
      el('div', { className: 'pair' }, ...(s.fixed ? [done('Este canal não publica uma lista para seguir')] : [
        s.all ? done(tube ? 'Seguindo o canal' : 'Seguindo a fonte') : button(tube ? 'Seguir o canal' : 'Seguir a fonte', 'follow', { className: 'hot main', data: { key: s.key }, ariaLabel: `Seguir ${s.name}` }),
        ...(!topic || !s.topical || s.all ? [] : [s.only ? done('Seguindo só este assunto') : button('Seguir só este assunto', 'follow', { data: { key: s.key, only: 1 }, ariaLabel: `Seguir ${topic} em ${s.name}` })]),
      ])),
      ...s.items.map((i) => el('div', { className: 'hit' }, button(i.title, 'peek', { className: `hot title${now?.id === i.id ? ' on' : ''}`, translate: false, data: { id: i.id }, ariaLabel: `Prévia: ${i.title}` }), i.pinned ? done('Na parede') : button('Pôr na parede', 'pin', { data: { id: i.id }, ariaLabel: `Pôr na parede: ${i.title}` })))]
  }
  #pin(p) {
    const sure = this.sure === p.id
    return [el('h2', { textContent: p.title, translate: false }), el('p', { textContent: 'Incluído por você. Fica sempre nas Novidades.' }), el('div', { className: 'pair' }, button(sure ? 'Remover mesmo?' : 'Remover', 'pin-remove', { className: `hot${sure ? ' main' : ''}`, data: { id: p.id } }))]
  }
}
