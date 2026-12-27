// Cumpre o que a pessoa disse, com as mesmas ações dos gestos. `d` traz do app o que cada comando precisa.
import { api } from './api.js'
import { closest, parse, spoken } from './commands.js'
import { PAGES } from './content.js'
import { english } from './i18n.js'

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]
const both = (name) => [name, english(name)].filter(Boolean)
const TABS = [['files', ['Arquivos', 'Files']], ['feeds', ['Canais e notícias', 'Canais', 'Channels and news', 'Channels']], ['people', ['Influenciadores', 'Influencers']], ['accounts', ['Contas', 'Accounts']], ['voice', ['Voz', 'Comandos de voz', 'Voice']], ['hands', ['Gestos', 'Gestures']], ['tests', ['Testes', 'Tests']]]
const MORE = { 0: ['Vídeos', 'Meus vídeos', 'My videos', 'Videos'], 2: ['Notícias', 'The news'], 3: ['Influencers'], 4: ['Dashboards', 'Dashboard'], 5: ['Objetos', 'Três dê', 'Objects', '3D'] }

export class Orders {
  constructor(d) { this.d = d; this.until = 0; this.expect = null }

  /** Devolve { text, ok, silent }: o que mostrar e se virou comando. */
  hear(text, now = performance.now()) {
    const { d } = this, c = parse(text)
    // Depois de “buscar”, a fala seguinte é o que procurar.
    if (this.expect && now < this.expect.until && (!c || !['close', 'back', 'quiet', 'clear'].includes(c.id))) { const { page } = this.expect; this.expect = null; return this.#find(page, clean(text)) }
    this.expect = null
    if (c?.id === 'called') { this.until = now + 7000; return { text: 'Estou ouvindo', ok: true } }
    const called = c?.named || now < this.until
    // Com som tocando ou apresentando, só vale quem chama: o áudio do vídeo e a fala para a plateia não são comandos.
    if (d.strict() && !called) return c ? { text: 'Diga “computador” antes', ok: false, hint: true } : { silent: true }
    const field = document.activeElement
    if (!c) {
      if (d.settings.active && field?.tagName === 'INPUT') return this.#dictate(field, clean(text))
      return called ? { text: 'Não entendi. Diga “ajuda” para ver os comandos', ok: false } : { text, ok: false, own: true }
    }
    this.until = 0
    if (d.ritual.active) return c.id === 'lang' || c.id === 'quiet' ? this.#run(c, text, now) : { silent: true }
    if (d.trial.active && !['close', 'back', 'leave', 'quiet'].includes(c.id)) return { silent: true }
    if (d.frozen() && !['freeze', 'back', 'quiet', 'help'].includes(c.id)) d.freeze(false)
    return this.#run(c, text, now)
  }
  #run({ id, arg, words }, text, now) {
    const { d } = this, { settings, present, wall, player } = d
    const ok = (t = '') => ({ text: t, ok: true }), no = (t) => ({ text: t, ok: false })
    const s = d.sounding(), open = wall.open
    const say = (t) => (t ? ok(t) : no('Isso não vale nesta tela'))
    if (settings.active && !present.active) { const r = this.#inSettings({ id, arg, words }, text, now); if (r) return r }
    switch (id) {
      case 'this': return say(d.pick())
      case 'close':
        if (present.active) { present.close(); return ok('Fechado') }
        if (d.trial.active) { d.trial.close(); return ok('Fechado') }
        if (!open) return no('Nada aberto')
        { const { name } = open; d.event({ type: 'close' }); return ok(`${name}: fechado`) }
      case 'leave':
        if (!present.active) return no('Nenhuma apresentação aberta')
        present.close(); return ok('Fechado')
      case 'back':
        if (present.active) { present.close(); return ok('De volta') }
        if (d.trial.active) { d.trial.close(); return ok('De volta') }
        d.event({ type: 'back' }); return ok('De volta')
      case 'present': {
        if (words) { const hit = closest(words, wall.items.filter((p) => ['deck', 'clip'].includes(p.kind) && !p.body.broken).map((p) => ({ names: [p.name], p }))); if (!hit) return no(`Não achei “${words}”`); d.start(hit.p); return ok(`Apresentando ${hit.p.name}`) }
        const p = open ?? d.aimed()
        d.start(['deck', 'clip'].includes(p?.kind) && !p.body.broken ? p : null); return ok('Apresentar')
      }
      case 'slide': {
        const p = present.showing ? present.p : open
        if (p?.kind !== 'deck') return no('Nenhuma apresentação aberta')
        const b = p.body, n = Number(words)
        if (n < 1 || n > b.slides.length) return no(`Esta apresentação tem ${b.slides.length} slides`)
        b.go(n - 1); b.release()
        if (present.showing) { present.began = 0; present.stir(now, 900) } else b.paused = true
        return ok(`Slide ${n}`)
      }
      case 'step': {
        if (present.showing) { present.step(arg, now); return ok(arg > 0 ? 'Avançou' : 'Voltou') }
        if (d.stream() || wall.arrows) { d.step(arg); return ok(arg > 0 ? 'Avançou' : 'Voltou') }
        return this.#other(arg)
      }
      case 'other':
        // Nada aberto ainda: a primeira é a do meio da parede.
        if (!open && !present.active && wall.mode === 'wall') { d.event({ type: 'open', x: 0.5, y: 0.5 }); if (wall.open) return ok(`${wall.open.name}: aberto`) }
        return this.#other(arg)
      case 'jump': {
        if (!s) return no('Nenhum vídeo aberto')
        const by = Number(words) * arg
        const b = d.stream() ?? (present.showing ? s : open.body)
        b.seek(b.at + by)
        if (d.stream()) s.release(); else if (present.showing) present.settle = true; else wall.settle = b
        return ok(`${arg < 0 ? 'Voltou' : 'Avançou'} ${words} s`)
      }
      case 'pause': case 'play': {
        const want = id === 'pause'
        if (present.showing && !present.video) { present.still = want; return ok(want ? 'Pausa' : 'Passando sozinha') }
        const b = s ?? (['deck', 'clip'].includes(open?.kind) || open?.id === 'campus' ? open.body : null)
        if (!b) return no('Nada tocando')
        if (!!b.paused !== want) { if (b.toggle) b.toggle(); else b.paused = want }
        return ok(want ? 'Pausa' : 'Tocando')
      }
      case 'volume': case 'louder': case 'mute': {
        if (!s) return no('Nenhum vídeo aberto')
        if (id === 'mute') { if ((s.volume > 0.005) === (arg > 0)) return ok(d.mute(s)); return ok(arg > 0 ? 'Sem som' : `Som: ${Math.round(s.volume * 100)}%`) }
        d.setSound(s, id === 'volume' ? Number(words) / 100 : s.volume + arg * 0.2)
        return ok(`Som: ${Math.round(s.volume * 100)}%`)
      }
      case 'speed': {
        const v = d.watching()
        if (!v) return no('Nenhum vídeo aberto')
        const i = SPEEDS.reduce((a, x, k) => (Math.abs(x - v.rate) < Math.abs(SPEEDS[a] - v.rate) ? k : a), 0)
        v.rate = arg ? SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, i + arg))] : 1
        return ok(`Velocidade: ${String(v.rate).replace('.', ',')}×`)
      }
      case 'size': {
        if (d.reading() === 'texto') { api.send('read-zoom', { scale: arg > 0 ? 1.2 : 1 / 1.2, done: true }).catch(() => {}); return ok(arg > 0 ? 'Texto maior' : 'Texto menor') }
        const v = d.watching()
        if (v) { v.scale = Math.min(2, Math.max(0.5, v.scale + arg * 0.2)); return ok(`Tamanho: ${Math.round(v.scale * 100)}%`) }
        if (!open) return no('Nada aberto')
        open.s.k.to = Math.min(2, Math.max(0.5, open.s.k.to * (arg > 0 ? 1.25 : 0.8))); return ok(arg > 0 ? 'Maior' : 'Menor')
      }
      case 'full': return d.gazed() ? ok(d.full() ? 'Tela cheia' : 'Tamanho normal') : no('Nenhum vídeo aberto')
      case 'captions': return d.watching() ? ok(player.tap('captions')) : no('Nenhum vídeo aberto')
      case 'freeze': d.freeze(!!arg); return ok(arg ? 'Tela congelada' : 'Tela solta')
      case 'tidy': if (present.active) return no('Isso não vale nesta tela'); d.tidy(now); return ok('Tudo de volta ao lugar')
      case 'rows': if (present.active) return no('Isso não vale nesta tela'); if ((wall.mode === 'rows') !== !!arg || open) d.act('rows'); if ((wall.mode === 'rows') !== !!arg) d.act('rows'); return ok(arg ? 'Conteúdo em fileiras' : 'De volta à parede')
      case 'digest': if (!d.page.open) return no('Abra uma notícia antes'); d.turn(); return ok(d.page.back ? 'Resumo' : 'De volta à notícia')
      case 'share': if (!d.page.open) return no('Abra uma notícia antes'); d.act('share'); return ok('Abrindo o WhatsApp Web')
      case 'vote': if (!open?.body.entry || open.body.entry.profile || open.body.entry.id === 'vazio') return no('Abra uma notícia antes'); d.act(`vote:${arg}`); return ok(arg > 0 ? 'Mais assim' : 'Menos assim')
      case 'scroll': if (d.reading() !== 'texto' || d.page.back) return no('Isso não vale nesta tela'); api.send('read-scroll', { dy: Math.round(arg * innerHeight * 0.65) }).catch(() => {}); return ok(arg > 0 ? 'Mais abaixo' : 'Mais acima')
      case 'settings': case 'content': if (present.active) return no('Isso não vale nesta tela'); d.act(id); return ok(id === 'settings' ? 'Ajustes' : 'Conteúdos')
      case 'help': if (present.active) return no('Isso não vale nesta tela'); d.settingsAt('voice'); return ok('Comandos de voz')
      case 'lang': d.speak(arg); return ok(arg === 'en' ? 'English' : 'Português')
      case 'eyes': d.eyes(!!arg); return ok(arg ? 'Olhos ligados' : 'Olhos desligados')
      case 'quiet': d.quiet(); return ok('Voz desligada')
      case 'submit': this.expect = { page: 'feeds', until: now + 9000 }; return ok('Diga o que buscar')
      case 'find': if (present.active) return no('Isso não vale nesta tela'); return this.#find(arg, clean(spoken(text, words)))
      case 'go': return this.#go(words, text)
      default: return no('Isso não vale nesta tela')
    }
  }
  /** Em Conteúdos e Ajustes: as partes, a busca, as páginas da lista e o que a mão aponta. */
  #inSettings({ id, arg, words }, text, now) {
    const { d } = this, { settings } = d, ok = (t = '') => ({ text: t, ok: true })
    if (id === 'this') { const t = d.pick(); return t ? ok(t) : { text: 'Aponte para um botão e repita', ok: false } }
    if (id === 'close' || id === 'back' || id === 'leave') { settings.leave(); return ok('Fechado') }
    if (id === 'scroll') { settings.scroll({ type: 'grabstart' }); settings.scroll({ type: 'grabmove', dy: -0.2 * arg }); settings.scroll({ type: 'grabend' }); return ok(arg > 0 ? 'Mais abaixo' : 'Mais acima') }
    if (settings.curating && id === 'vote') { settings.curating.vote(arg); return ok(arg > 0 ? 'Mais assim' : 'Menos assim') }
    if (settings.curating && (id === 'step' || id === 'other')) { settings.curating.vote(0); return ok('Pulou') }
    if (id === 'clear' && settings.lists) { settings.act('find-clear'); return ok('Busca limpa') }
    if (id === 'submit') { this.expect = { page: settings.lists ? settings.page : 'feeds', until: now + 9000 }; return ok('Diga o que buscar') }
    if (id === 'find') return this.#find(arg === 'feeds' && settings.lists ? settings.page : arg, clean(spoken(text, words)))
    if (id === 'go') {
      const tab = closest(words, TABS.map(([page, names]) => ({ names, page })))
      if (tab) { settings.act(`tab:${tab.page}`); return ok(tab.names[0]) }
      const f = document.activeElement
      if (!this.#named(words)) return f?.tagName === 'INPUT' ? this.#dictate(f, clean(text)) : { text: `Não achei “${spoken(text, words)}”`, ok: false }
      settings.close()
      return this.#go(words, text)
    }
    if (['settings', 'content', 'help', 'lang', 'quiet', 'eyes'].includes(id)) { if (id === 'content' || id === 'settings') { settings.close() } return null }
    return { text: 'Isso não vale nesta tela', ok: false }
  }
  #find(page, text) {
    if (!text) return { text: 'Diga o que buscar', ok: false }
    this.d.find(page, text)
    return { text: `Buscando “${text}”`, ok: true }
  }
  #dictate(field, text) {
    field.value = field.value && field.selectionStart === field.selectionEnd && field.id !== 'find' ? `${field.value.trimEnd()} ${text}` : text
    field.dispatchEvent(new Event('input', { bubbles: true }))
    return { text, ok: true, own: true }
  }
  #other(dir) {
    const { d } = this
    if (d.present.active) return { text: 'Isso não vale nesta tela', ok: false }
    d.event({ type: 'sweep', dir: -dir })
    return { text: d.wall.open?.name ?? d.wall.name, ok: true }
  }
  /** Um nome dito: uma parte da parede, uma peça, uma notícia ou uma parte de Ajustes. */
  #named(words) {
    const { wall } = this.d
    const pages = PAGES.map((name, page) => ({ names: [...both(name), ...(MORE[page] ?? [])], page }))
    const items = wall.items.filter((p) => !p.off && (!p.feed || (p.body.entry && p.body.entry.id !== 'vazio'))).map((p) => { const e = p.body.entry; return { names: e ? [e.title, e.original].filter(Boolean) : both(p.name), p } })
    return closest(words, [...pages, ...items, ...TABS.slice(3).map(([tab, names]) => ({ names, tab }))])
  }
  #go(words, text) {
    const { d } = this
    if (d.present.active) return { text: 'Isso não vale nesta tela', ok: false }
    const hit = this.#named(words)
    if (!hit) return { text: `Não achei “${spoken(text, words)}”`, ok: false }
    if (hit.tab) { d.settingsAt(hit.tab); return { text: hit.names[0], ok: true } }
    if (hit.p) { d.show(hit.p); return { text: `${hit.names[0]}: aberto`, ok: true } }
    d.goPage(hit.page)
    return { text: `Agora em ${PAGES[hit.page]}`, ok: true }
  }
}
const clean = (s) => String(s).trim().replace(/[.!?,;]+$/, '')
