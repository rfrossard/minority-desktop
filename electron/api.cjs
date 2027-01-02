// Ponte entre a tela e o computador, por endereços locais (app://local/api/...).
// É o único caminho para a internet e para as pastas: a câmera nunca passa por aqui.
const fs = require('node:fs')
const path = require('node:path')
const { Readable } = require('node:stream')
const { about, keywords, read, mix, discover, search, sort, videoOf, recent, SPANS, spanOf, within, DEFAULTS } = require('./feeds.cjs')
const { createBox, SUBS, TYPES, inside } = require('./files.cjs')
const { arrange, clean } = require('./params.cjs')
const { createTaste } = require('./taste.cjs')
const { createDecks, isDeck, kindOf, HTML } = require('./decks.cjs')
const { createAi } = require('./ai.cjs')
const { createPeople } = require('./people.cjs')
const { createFinder, following } = require('./finder.cjs')

const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } })

// O nome padrão é o do arquivo, como está no Finder, sem a extensão. Uma pasta com index.html vale pelo nome dela.
const titleOf = (file, root = file) => (root === file ? path.basename(file, path.extname(file)) : path.basename(root))
const INDEX = /^index\.html?$/i
// O Finder marca com a data de 24/1/1984 o arquivo que ainda está copiando.
const copying = (s) => Math.abs(s.birthtimeMs - Date.UTC(1984, 0, 24)) < 2 * 864e5
/**
 * Vídeos e apresentações das pastas, dos que chegaram por último aos mais antigos.
 * `own` é a pasta do app: só nela um HTML é apresentação; nas outras pode ser qualquer página.
 * `seen` guarda quando cada arquivo apareceu, porque uma cópia mantém a data antiga do original.
 */
async function scan(folders, { own = '', seen = {}, fresh = 0, names = {} } = {}) {
  const found = new Map(), subs = []
  const note = async (file, root = file) => {
    const s = await fs.promises.stat(file).catch(() => null)
    if (s?.size && !copying(s)) found.set(file, { file, root, name: names[root] || titleOf(file, root), at: s.mtimeMs, size: s.size, since: seen[file] ?? (fresh || s.mtimeMs), deck: isDeck(file) || /\.pdf$/i.test(file) })
  }
  const walk = async (dir, depth, mine) => {
    let list = []
    try { list = await fs.promises.readdir(dir, { withFileTypes: true }) } catch { return }
    const index = mine && depth > 1 && list.find((e) => e.isFile() && INDEX.test(e.name))
    if (index) return note(path.join(dir, index.name), dir)
    const names = new Set(list.map((e) => e.name.toLowerCase()))
    for (const e of list) {
      if (found.size > 3000) return
      if (/^(\.|~\$)/.test(e.name) || e.name === 'node_modules') continue
      const file = path.join(dir, e.name), stem = path.basename(e.name, path.extname(e.name))
      // As imagens de uma página salva não são conteúdos.
      if (e.isDirectory()) { if (depth < 4 && !(mine && /_(files|arquivos)$/i.test(e.name))) await walk(file, depth + 1, mine) } else if (!e.isFile()) continue
      else if (SUBS.test(e.name)) subs.push(file)
      // Com o PDF ao lado, vale o PDF, que é como a pessoa exportou.
      else if (TYPES[path.extname(e.name).toLowerCase()] || (isDeck(e.name) && (mine || !HTML.test(e.name)) && !names.has(`${stem}.pdf`.toLowerCase()))) await note(file)
    }
  }
  for (const f of folders) await walk(f, 0, f === own)
  const all = [...found.values()].sort((a, b) => b.since - a.since || b.at - a.at)
  return { subs: [...new Set(subs)], all, videos: all.filter((f) => !f.deck), decks: all.filter((f) => f.deck) }
}

/** Devolve o arquivo inteiro ou só o trecho pedido: sem isto o vídeo não volta no tempo. */
async function serveFile(file, range) {
  const { size } = await fs.promises.stat(file)
  const headers = { 'content-type': TYPES[path.extname(file).toLowerCase()] ?? 'text/plain', 'accept-ranges': 'bytes' }
  const m = /^bytes=(\d*)-(\d*)$/.exec(range ?? '')
  let start = 0, end = size - 1
  if (m && (m[1] || m[2])) {
    start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]))
    if (m[1] && m[2]) end = Math.min(end, Number(m[2]))
    if (start > end) return new Response('', { status: 416, headers: { 'content-range': `bytes */${size}` } })
    headers['content-range'] = `bytes ${start}-${end}/${size}`
  }
  headers['content-length'] = String(end - start + 1)
  return new Response(Readable.toWeb(fs.createReadStream(file, { start, end })), { status: m ? 206 : 200, headers })
}

/** Confere o destinatário digitado. O WhatsApp pede o número com o código do país, só com algarismos. */
function recipient(name, phone) {
  const n = phone.replace(/\D/g, '').replace(/^00/, '')
  if (n.length < 10 || n.length > 15 || /[a-z]/i.test(phone)) throw new Error('Escreva o número com o código do país, como +55 11 91234-5678.')
  return { name: name.trim().slice(0, 40) || `+${n}`, phone: n }
}

function createApi({ voice, dir, box, pack, trash, show = () => {}, share = async () => 'nova', fetch, pickFolder, pickFiles = async () => [], fullscreen = () => {}, open = () => {}, setLang, reader, render, offices, link = (n) => `media/${n}` }) {
  const CONFIG = path.join(dir, 'fontes.json'), CACHE = path.join(dir, 'ia.json')
  const load = (file, base) => { try { return { ...base, ...JSON.parse(fs.readFileSync(file, 'utf8')) } } catch { return base } }
  const config = load(CONFIG, { feeds: DEFAULTS, folders: [], pins: [], installed: [], names: {}, items: {}, people: [] })
  const TASTE = path.join(dir, 'gosto.json')
  const taste = createTaste(load(TASTE, {}), (s) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(TASTE, JSON.stringify(s)) })
  const store = () => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(CONFIG, JSON.stringify(config, null, 2)) }
  // Cada arquivo guarda o seu número enquanto o app está aberto: um vídeo tocando não troca de fonte quando chega outro.
  const files = [], numbers = new Map()
  const numberOf = (f) => { if (!numbers.has(f)) numbers.set(f, files.push(f) - 1); return numbers.get(f) }
  const asked = new Map() // arquivos fora da parede abertos na prévia, com o PDF deles
  const decks = createDecks({ cache: path.join(dir, 'apresentacoes'), render, offices, changed: () => rev++ })
  // Sobe a cada mudança nas pastas: a tela pergunta por este número a toda hora e só então lê as pastas.
  let rev = 1
  const watchers = new Map()
  function watch() {
    const want = watched()
    for (const [f, w] of watchers) if (!want.includes(f)) { w.close(); watchers.delete(f) }
    for (const f of want) if (!watchers.has(f)) try {
      const w = fs.watch(f, { recursive: true }, () => rev++)
      w.on('error', () => { w.close(); watchers.delete(f) })
      watchers.set(f, w)
    } catch {} // sem aviso do sistema, vale a leitura de tempos em tempos
  }
  const SEEN = path.join(dir, 'vistos.json')
  let seen = null
  /** As pastas acompanhadas, com a ordem de chegada guardada entre uma abertura e outra. */
  async function look() {
    await setup
    watch()
    const first = !seen && !fs.existsSync(SEEN)
    seen ??= load(SEEN, {})
    const r = await scan(watched(), { own: box, seen, fresh: first ? 0 : Date.now(), names: config.names })
    const here = new Set(r.all.map((f) => f.file))
    let news = first
    for (const f of r.all) if (!(f.file in seen)) { seen[f.file] = f.since; news = true }
    // Um disco desligado volta com a mesma ordem: só esquece o que saiu de uma pasta que ainda existe.
    for (const f of Object.keys(seen)) if (!here.has(f) && fs.existsSync(path.dirname(f)) && !fs.existsSync(f)) { delete seen[f]; news = true }
    if (news) { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(SEEN, JSON.stringify(seen)) }
    // PowerPoint e HTML entram quando o PDF deles fica pronto; o que não abre não ocupa lugar.
    const ready = [], busy = [], failed = []
    for (const d of arrange(r.decks, config.items)) {
      if (ready.length + busy.length >= 8) break
      const s = isDeck(d.file) ? await decks.state(d.file) : { pdf: d.file }
      if (s.pdf) ready.push({ ...d, pdf: s.pdf }); else if (s.busy) busy.push(d); else if (s.why) failed.push({ ...d, why: s.why })
    }
    return { subs: r.subs, videos: arrange(r.videos, config.items).slice(0, 14), decks: arrange(ready, config.items), busy, failed }
  }
  let trouble = ''
  const ai = createAi(fetch)
  let shot = null, shots = 0
  const own = createBox({ box, pack, trash })
  const watched = () => [box, ...config.folders]
  /** Na abertura: cria a pasta própria e leva para ela o acervo do app e o que versões antigas liam solto. */
  const setup = (async () => {
    try {
      own.ready()
      if (config.pack !== false) await own.install(config.installed)
      for (const f of config.files ?? []) if (fs.existsSync(f)) await own.put(f)
      delete config.pack; delete config.files
    } catch (e) { trouble = `Não consegui preparar a pasta ${path.basename(box)}: ${e.code === 'ENOSPC' ? 'falta espaço no disco' : e.code ?? e.message}.` }
    store()
  })()
  let news = load(CACHE, { at: 0, items: [], failed: [], found: {} })
  let pending = null

  /** As novidades da parede, escolhidas de tudo o que chegou, na ordem que a pessoa prefere. */
  const blend = (pool) => {
    const list = timely(pool), from = new Set(list.map((i) => i.from)).size
    // Com poucas fontes no período, cada uma ocupa mais lugares: a seção não fica vazia.
    return mix(list, { each: Math.max(2, Math.ceil(12 / Math.max(1, from))), taste })
  }
  /** Só o que é das fontes ligadas e está no período: o de todas ou, se houver, o próprio da fonte. */
  const timely = (pool, now = Date.now()) => { const days = new Map(config.feeds.filter((f) => f.on).map((f) => [f.url, spanOf(f, config.days)])); return pool.filter((i) => days.has(i.from) && within(i, days.get(i.from), now)) }
  const get = async (url, as = 'text') => {
    const r = await fetch(url, { signal: AbortSignal.timeout(12000), credentials: 'omit', headers: { accept: as === 'text' ? 'application/rss+xml, application/atom+xml, text/xml, text/html, */*' : 'image/*' } })
    if (!r.ok) throw new Error(`O site respondeu ${r.status}.`)
    return as === 'text' ? r.text() : r
  }
  // O arXiv pede para não repetir a mesma busca toda hora: ela vale por seis horas.
  const kept = new Map()
  async function pull(f) {
    const k = kept.get(f.url)
    if (k && Date.now() - k.at < 6 * 36e5) return k.items
    const items = await read(f, get)
    if (f.search === 'artigos') kept.set(f.url, { at: Date.now(), items })
    // Um canal ou site pode trazer só o que fala de certas palavras.
    return f.words?.length && !f.search ? items.filter((i) => about(i, f.words)) : items
  }
  async function refresh() {
    const on = config.feeds.filter((f) => f.on), failed = []
    // O YouTube às vezes falha e responde em seguida: vale uma segunda tentativa.
    const again = (f) => new Promise((go) => setTimeout(go, 1500)).then(() => pull(f))
    const lists = await Promise.all(on.map((f) => pull(f).catch(() => again(f)).catch(() => { failed.push(f.url); return [] })))
    // Sem internet, vale o que chegou da última vez.
    if (on.length && failed.length === on.length) return { ...news, failed, offline: true }
    const pool = lists.flat().filter((x) => recent(x)).sort((a, b) => b.date - a.date).slice(0, 400)
    news = { at: Date.now(), items: blend(pool), pool, failed, found: Object.fromEntries(on.map((f, i) => [f.url, lists[i].filter((x) => recent(x)).length])) }
    fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(CACHE, JSON.stringify(news))
    return news
  }
  /** O que a tela de conteúdos mostra: cada fonte e cada pasta com o que rendeu. */
  const view = async (said = '') => ({
    said: said || trouble, results: results && listed(results), pins: config.pins,
    days: spanOf(null, config.days), spans: SPANS,
    feeds: config.feeds.map((f) => ({ ...f, found: news.found?.[f.url] === undefined ? null : timely((news.pool ?? news.items).filter((i) => i.from === f.url)).length, last: (news.pool ?? news.items).find((i) => i.from === f.url)?.date ?? null, failed: news.failed.includes(f.url), taste: taste.sourceOf(f.url) })),
    people: await people.view(), seek: people.found,
    learned: { ...taste.topics(), ...taste.counts, style: taste.style },
    ...(await (async () => {
      const { busy, failed } = await look()
      const list = (r) => [...r.videos, ...r.decks].slice(0, 200).map((f) => { const why = failed.find((x) => x.file === f.file)?.why; return { path: f.root, name: f.name, file: titleOf(f.file, f.root), opts: config.items[f.root] ?? {}, deck: f.deck, kind: !f.deck ? 'vídeo' : isDeck(f.file) ? kindOf(f.file) : 'PDF', ...(why ? { why } : busy.some((x) => x.file === f.file) ? { busy: true } : {}) } })
      const r = await scan([box], { own: box, seen, names: config.names })
      return {
        folders: await Promise.all(config.folders.map(async (f) => { const q = await scan([f], { seen, names: config.names }); return { path: f, missing: !fs.existsSync(f), ...count(q), files: list(q) } })),
        box: { path: box, ...count(r), files: list(r) },
      }
    })()),
  })
  const count = (r) => ({ videos: r.videos.length, decks: r.decks.length })
  const finder = createFinder({ get, pull })
  const people = createPeople({ config, store, pull, get, find: (u) => discover(u, get), named: async (n) => (await finder.named(n, config.feeds))?.feed, lang: () => config.lang })
  let results = null // a última busca: seguir e pôr na parede partem dela
  const listed = ({ topic, sources }) => ({
    topic, subject: !!topic && config.feeds.some((f) => f.on && f.search && !f.key && f.name === topic),
    sources: sources.slice(0, 24).map((s) => ({
      key: s.key, name: s.name, type: s.type, fixed: !!s.fixed, count: s.items.length,
      all: !!following(config.feeds, s.key), only: !!topic && !!following(config.feeds, s.key, topic), topical: !!(s.site || s.area || s.feed) && !s.whole,
      items: s.items.slice(0, 3).map((i) => ({ id: i.id, kind: i.kind, title: i.title, summary: i.summary, date: i.date, image: !!i.image, pinned: config.pins.some((p) => p.id === i.id) })),
    })),
  })
  const result = (id) => results?.sources.flatMap((s) => s.items).find((i) => i.id === id)
  /** Põe na lista, ou liga de novo o que estava desligado, e conta o que já trouxe. */
  async function enlist(f) {
    const old = config.feeds.find((x) => x.url === f.url), more = old?.on && old.words?.length
    if (old?.on && !more) throw new Error('Você já segue essa fonte.')
    // Do mesmo canal, um assunto novo se soma aos que já entram; seguir o canal inteiro tira o filtro.
    if (f.words && more) f = { ...f, words: keywords([...old.words, ...f.words].join(',')) }
    const items = (await pull(f).catch(() => [])).filter((x) => recent(x))
    if (old) { old.on = true; if (f.words) old.words = f.words; else delete old.words } else config.feeds.unshift(f)
    store()
    renew(f.url, f.url, items)
    return items.length
  }
  /** Troca o que uma fonte trouxe, sem ler de novo as outras. */
  function renew(before, url, items) {
    const pool = [...(news.pool ?? news.items).filter((i) => i.from !== before && i.from !== url), ...items].sort((a, b) => b.date - a.date)
    news = { ...news, pool, items: blend(pool), found: { ...news.found, [url]: items.length }, failed: news.failed.filter((u) => u !== before) }
  }
  /** Palavras-chave de uma fonte: em um canal ou site, filtram o que ele publica; em uma busca, são a própria busca. */
  async function reword(url, text) {
    const f = config.feeds.find((x) => x.url === url)
    if (!f) throw new Error('Essa fonte não está mais na lista.')
    const list = keywords(text), at = config.feeds.indexOf(f)
    let next
    if (!f.search) { const { words, ...rest } = f; next = { ...rest, ...(list.length && { words: list }) } } else {
      const topic = String(text ?? '').replace(/\s+/g, ' ').trim()
      if (!f.key && topic.length < 2) throw new Error('Escreva pelo menos uma palavra.')
      const name = f.topic ? f.name.slice(0, -f.topic.length - 2) : f.name, area = /^arxiv:(.+)/.exec(f.key ?? '')?.[1]
      next = { ...(!f.key ? search(topic, f.search) : await finder.follow({ key: f.key, name, ...(area ? { area } : { site: f.key, edition: f.search }) }, topic)), on: f.on, ...(f.days && { days: f.days }) }
      if (next.url !== url && config.feeds.some((x) => x.url === next.url)) throw new Error('Essa fonte já está na lista.')
    }
    const items = (await pull(next)).filter((x) => recent(x))
    config.feeds[at] = next; store()
    if (next.url !== url) { taste.weigh(next.url, taste.weightOf(url)); taste.forget(url) }
    renew(url, next.url, items)
    const n = items.length ? many(items.length, 'publicação recente', 'publicações recentes') : 'Nada recente por enquanto'
    return { ...(await view(next.search && !next.topic && next.key ? `Agora entra tudo o que a fonte publicar. ${n}.` : !next.search && !list.length ? 'Agora entra tudo o que a fonte publicar.' : next.search ? `Palavras-chave trocadas. ${n}.` : `Agora entra só o que tiver estas palavras. ${n}.`)), moved: next.url }
  }
  const shown = ({ pool, ...n }) => {
    const items = pool ? blend(pool) : n.items, pinned = new Set(config.pins.map((p) => p.id))
    return { ...n, items: [...config.pins, ...items.filter((i) => !pinned.has(i.id))].slice(0, 12).map((i) => ({ ...i, vote: taste.voteOf(i.id) })) }
  }
  const known = (id) => config.pins.find((x) => x.id === id) ?? news.items.find((x) => x.id === id) ?? news.pool?.find((x) => x.id === id) ?? people.known(id) ?? result(id)
  const many = (n, one, more) => `${n} ${n === 1 ? one : more}`

  function pin(p) {
    if (config.pins.some((x) => x.id === p.id)) throw new Error('Isso já está na parede.')
    config.pins.unshift({ ...p, date: Date.now(), pinned: true }); config.pins.length = Math.min(8, config.pins.length); store()
  }
  /** Um campo só: assunto vira busca, endereço vira fonte ou peça, vídeo do YouTube vira peça. */
  async function add(text, where) {
    const input = String(text ?? '').trim()
    if (!input) throw new Error('Escreva um assunto ou cole um endereço.')
    const kind = sort(input)
    if (kind === 'video') {
      pin((await finder.channel(videoOf(input))).video)
      return 'Vídeo incluído em Novidades.'
    }
    const f = kind === 'assunto' ? search(input, where) : await discover(input, get)
    if (f.page) { pin(f.page); return 'Esse site não tem uma lista de publicações. Incluí a página em Novidades.' }
    if (config.feeds.some((x) => x.url === f.url)) throw new Error('Essa fonte já está na lista.')
    const n = (await pull(f)).filter((x) => recent(x)).length
    if (!n && f.search) throw new Error(`A busca por “${f.name}” não trouxe nada recente. Tente outras palavras.`)
    config.feeds.unshift(f); store()
    news = { ...news, found: { ...news.found, [f.url]: n } }
    return `${f.search ? 'Busca' : 'Fonte'} incluída: ${n ? many(n, 'publicação recente', 'publicações recentes') : 'nada publicado nos últimos 45 dias'}.`
  }
  /** Arquivos são copiados para a pasta própria; pastas são acompanhadas onde estão. */
  async function take(paths) {
    await setup
    let folders = 0, files = 0, slides = 0, pages = 0, other = 0, old = 0
    for (const p of paths) {
      const s = fs.statSync(p, { throwIfNoEntry: false })
      if (!s) continue
      if (s.isDirectory()) {
        if (p === box || watched().some((f) => p === f || inside(p, f))) { old++; continue }
        if (fs.readdirSync(p).some((n) => INDEX.test(n))) { await own.putFolder(p); files++; slides++; continue }
        config.folders.unshift(p); store(); folders++
      } else if (!TYPES[path.extname(p).toLowerCase()] && !SUBS.test(p) && !isDeck(p)) other++
      else if (watched().some((f) => inside(p, f)) || (await own.put(p)).old) old++
      else { files++; if (isDeck(p)) slides++; if (HTML.test(p)) pages++ }
    }
    const said = []
    if (folders) said.push(many(folders, 'pasta incluída', 'pastas incluídas'))
    if (files) said.push(many(files, 'arquivo copiado', 'arquivos copiados') + ` para a pasta ${path.basename(box)}`)
    if (old) said.push('o que já estava na parede ficou como estava')
    if (slides) said.push(slides === 1 ? 'a apresentação aparece assim que ficar pronta' : 'as apresentações aparecem assim que ficarem prontas')
    if (pages) said.push('se o HTML usa imagens soltas, solte a pasta inteira dele')
    if (other) said.push('só entram vídeos (MP4, MOV, WebM), PDF, PowerPoint e HTML')
    const text = said.join('; ')
    return { said: text && `${text[0].toUpperCase()}${text.slice(1)}.`, library: folders + files > 0 }
  }

  const entry = (f) => { const n = numberOf(f.pdf ?? f.file); return { id: `meu-${n}`, name: f.name, path: f.root, src: link(n, f.pdf ?? f.file), opts: config.items[f.root] ?? {} } }
  // Legendas ao lado do vídeo: nome.srt, nome.pt.srt, nome.en.vtt.
  const TONGUES = { pt: 'Português', 'pt-br': 'Português', en: 'Inglês', es: 'Espanhol' }
  const withSubs = (f, subs) => { const stem = f.file.slice(0, -path.extname(f.file).length); return { ...entry(f), subs: subs.filter((s) => s.replace(SUBS, '') === stem || (s.startsWith(`${stem}.`) && /^\.[\w-]{2,8}$/.test(s.replace(SUBS, '').slice(stem.length)))).sort().map((s) => { const lang = s.replace(SUBS, '').slice(stem.length + 1).toLowerCase(); return { label: TONGUES[lang] ?? (lang || 'Ligada'), src: link(numberOf(s), s) } }) } }

  const ROUTES = {
    'GET config': async () => { await setup; return view() },
    'GET library': async () => {
      const { videos, decks: pdfs, subs } = await look()
      if (!decks.busy.length) decks.sweep([...pdfs.map((f) => f.pdf), ...asked.values()])
      return { videos: videos.map((f) => withSubs(f, subs)), decks: pdfs.map(entry) }
    },
    /** Um arquivo qualquer das pastas, para a prévia: a parede mostra só os mais novos. */
    'POST library-one': async (_q, { path: root }) => {
      await setup
      const r = await scan(watched(), { own: box, seen: seen ?? {}, names: config.names }), f = r.all.find((x) => x.root === root)
      if (!f) throw new Error('Esse arquivo não está mais na pasta.')
      if (!f.deck) return { video: withSubs(f, r.subs) }
      const s = isDeck(f.file) ? await decks.state(f.file) : { pdf: f.file }
      if (s.why) throw new Error(`Não abre: ${s.why}`)
      if (!s.pdf) return { busy: true }
      if (isDeck(f.file)) asked.set(f.file, s.pdf)
      return { deck: entry({ ...f, pdf: s.pdf }) }
    },
    /** O nome que aparece no app. O arquivo não muda; vazio ou igual ao do arquivo, volta ao padrão. */
    'POST file-name': async (_q, { file, name = '' }) => {
      await setup
      const f = (await scan(watched(), { own: box })).all.find((x) => x.root === file)
      if (!f) throw new Error('Esse arquivo não está mais na pasta.')
      const text = String(name).replace(/\s+/g, ' ').trim().slice(0, 90)
      if (text && text !== f.name) config.names[file] = text; else delete config.names[file]
      store(); rev++
      return view(config.names[file] ? 'Nome trocado só no app. O arquivo continua com o nome dele.' : 'Voltou ao nome do arquivo.')
    },
    /** Os ajustes de um arquivo no app, sempre inteiros. Um lugar da parede tem um dono só: quem estava nele volta ao automático. */
    'POST file-params': async (_q, { file, opts }) => {
      await setup
      const { all } = await scan(watched(), { own: box }), f = all.find((x) => x.root === file)
      if (!f) throw new Error('Esse arquivo não está mais na pasta.')
      const kind = f.deck ? 'deck' : 'clip', now = clean(kind, opts), before = config.items[file]?.place
      if (now.place >= 1 && now.place !== before) for (const x of all) if (x.root !== file && x.deck === f.deck && config.items[x.root]?.place === now.place) delete config.items[x.root].place
      if (Object.keys(now).length) config.items[file] = now; else delete config.items[file]
      store()
      if (now.place !== before) rev++
      return { opts: now }
    },
    'GET library-rev': () => ({ rev }),
    // Muda quando um arquivo entra, sai ou é trocado em qualquer das pastas, e quando uma apresentação fica pronta.
    'GET library-state': async () => {
      const { videos, decks: pdfs, subs, busy, failed } = await look(), row = (f) => ({ key: `${f.file}|${f.at}|${f.size}|${f.pdf ?? ''}|${f.name}`, file: f.file, name: f.name, deck: f.deck })
      return { items: [...videos, ...pdfs].map(row), subs, busy: busy.map((f) => f.name), failed: failed.map((f) => ({ name: f.name, why: f.why })) }
    },
    'GET news': (q) => {
      if (!q.get('force') && Date.now() - news.at < 20 * 60000 && news.items.length) return shown(news)
      return (pending ??= refresh().finally(() => (pending = null))).then(shown)
    },
    // O que uma fonte publicou por último, para a prévia dela.
    'GET news-from': (q) => ({ days: spanOf(config.feeds.find((f) => f.url === q.get('url')), config.days), items: (news.pool ?? news.items).filter((i) => i.from === q.get('url')).slice(0, 12) }),
    // ---- influenciadores
    'GET people': async (q) => ({ any: config.people.length > 0, items: (await people.items(q.get('id'), !!q.get('force'))).map((i) => ({ ...i, vote: taste.voteOf(i.id) })) }),
    'POST people-add': async (_q, { text }) => { const p = await people.add(text); return { ...(await view(Object.keys(p.accounts).length ? `${p.name} está na lista. Complete as outras contas ao lado.` : 'Agora escreva as contas dessa pessoa, ao lado.')), person: p.id } },
    'POST people-find': async (_q, { text, lang }) => { const { n, partial } = await people.search(text, lang === 'en' ? 'en' : 'pt'); return view(partial ? 'Só o YouTube respondeu agora. Tente de novo para ver as outras contas.' : n ? `${many(n, 'resultado', 'resultados')}. Confira na prévia antes de incluir.` : 'Não achei contas com esse nome. Cole o endereço do perfil ou inclua só o nome.') },
    'POST people-keep': async (_q, { id }) => { const p = people.keep(id); return { ...(await view(`${p.name} está na lista. Complete as outras contas ao lado.`)), person: p.id } },
    'POST people-save': async (_q, { id, name, accounts }) => { await people.save(id, name, accounts); return view('Contas salvas.') },
    'POST people-press': (_q, { id }) => { people.press(id); return view() },
    'POST people-toggle': (_q, { id }) => { people.toggle(id); return view() },
    'POST people-remove': (_q, { id }) => { people.remove(id); return view() },
    'POST people-open': (_q, { id, net }) => { const u = people.link(id, net); if (u) open(u); return {} },
    'POST profile-page': (_q, { id, rect }) => { const i = people.known(id); if (i?.profile) reader.open({ ...i, embed: '' }, rect); return {} },
    'POST profile-browser': (_q, { id }) => { const i = people.known(id); if (i?.profile) open(i.url); return {} },
    'POST profiles-out': async () => { await reader.leave(); return {} },
    // ---- voz: o áudio vai por outro caminho; aqui só se liga, desliga e baixa o reconhecedor
    'GET voice': () => voice.state(),
    'POST voice-get': () => voice.get(),
    'POST voice-pause': () => voice.pause(),
    'POST voice-remove': () => voice.remove(),
    'POST voice-start': (_q, { words = [] }) => voice.start(words),
    'POST voice-stop': () => voice.stop(),
    'POST add': async (_q, { text, where }) => view(await add(text, where)),
    'POST find': async (_q, { text = '', where = 'tudo' }) => {
      const input = String(text).trim()
      if (input.length < 2) throw new Error('Escreva um assunto ou cole um endereço.')
      results = await finder.find(input, ['pt', 'en', 'artigos'].includes(where) ? where : 'tudo', config.feeds)
      const items = results.sources.reduce((n, s) => n + s.items.length, 0)
      return view(!items ? 'Nada recente sobre isso. Tente outras palavras.' : results.topic ? `${many(items, 'resultado', 'resultados')} em ${many(results.sources.length, 'fonte', 'fontes')}.${results.missed ? ' Parte das buscas não respondeu.' : ''}` : '')
    },
    'POST find-clear': () => { results = null; people.clear(); return view() },
    'POST follow': async (_q, { key, only }) => {
      const s = results?.sources.find((x) => x.key === key)
      if (!s) throw new Error('Faça a busca de novo para seguir essa fonte.')
      const f = await finder.follow(s, only ? results.topic : ''), n = await enlist(f)
      return view(`Seguindo ${f.name}. ${n ? `Já trouxe ${many(n, 'publicação', 'publicações')}` : 'Nada recente por enquanto'}; o que sair de novo entra sozinho em Novidades.`)
    },
    'POST follow-topic': async (_q, { where }) => {
      if (!results?.topic) throw new Error('Busque um assunto primeiro.')
      const { topic } = results, asked = ['pt', 'en', 'artigos'].includes(where) ? [where] : ['pt', 'en', 'artigos']
      let n = 0
      for (const w of asked) if (results.sources.some((s) => (w === 'artigos' ? s.type === 'Artigos' : s.edition === w))) n += await enlist(search(topic, w)).catch(() => 0)
      return view(`Seguindo “${topic}” em todas as fontes. ${n ? `Já trouxe ${many(n, 'publicação', 'publicações')}` : 'Nada novo por enquanto'}.`)
    },
    'POST pin': (_q, { id }) => { const i = result(id) ?? known(id); if (!i) throw new Error('Faça a busca de novo.'); pin(i); return view('Está na parede, em Novidades.') },
    'POST drop': async (_q, { paths = [], text = '' }) => (paths.length ? await take(paths.map(String)) : { said: await add(text, 'pt'), news: true }),
    'POST pin-remove': (_q, { id }) => { config.pins = config.pins.filter((x) => x.id !== id); store(); return view() },
    'POST feed-toggle': (_q, { url }) => { const f = config.feeds.find((x) => x.url === url); if (f) f.on = !f.on; store(); return view() },
    'POST feed-words': (_q, { url, words }) => reword(String(url), words),
    'POST feed-open': (_q, { url }) => { const id = config.feeds.some((f) => f.url === url) && /channel_id=(UC[\w-]{22})/.exec(url)?.[1]; if (id) open(`https://www.youtube.com/channel/${id}`); return {} },
    'POST feed-remove': (_q, { url }) => { config.feeds = config.feeds.filter((x) => x.url !== url); taste.forget(url); store(); return view() },
    'POST folder-add': async () => { const f = await pickFolder(); return view(f ? (await take([f])).said : '') },
    'POST folder-remove': (_q, { folder }) => { config.folders = config.folders.filter((x) => x !== folder); store(); return view() },
    'POST files-add': async () => view((await take(await pickFiles())).said),
    'POST file-remove': async (_q, { file }) => { await own.remove(String(file)); delete config.names[file]; delete config.items[file]; store(); return view('Foi para o Lixo do Mac. Dá para trazer de volta por lá.') },
    'POST box-show': () => { own.ready(); show(box); return {} },
    'POST pack-back': async () => { config.installed = []; await own.install(config.installed); store(); return view('O acervo do app está de volta na pasta.') },
    // Só abre o que veio das fontes escolhidas.
    'POST read': (_q, { id, rect }) => { const n = known(id); if (n) { reader.open(n, rect); if (!n.profile) taste.open(n) } return { open: !!n } },
    'POST fullscreen': (_q, { on }) => { fullscreen(!!on); return {} },
    'POST youtube-login': async () => ({ said: await reader.login() }),
    'POST youtube-browser': () => { reader.browser(); return {} },
    'POST youtube-out': async () => { await reader.logout(); return {} },
    'POST read-close': () => { reader.close(); return {} },
    'POST read-shot': async () => { shot = await reader.shot(); return { shot: shot ? ++shots : 0 } },
    'POST read-show': (_q, { on }) => { reader.show(!!on); return {} },
    'POST read-text': () => reader.text(),
    // ---- o que a pessoa prefere
    'POST vote': (_q, { id, v }) => { const i = known(id); if (!i) throw new Error('Essa notícia não está mais aqui.'); return { vote: taste.vote(i, v === -1 ? -1 : 1), source: i.source } },
    'POST feed-weight': (_q, { url, weight }) => { taste.weigh(String(url), Number(weight)); return view() },
    /** De quantos dias para cá valem as notícias: de todas as fontes ou, com `url`, só de uma. Sem `days`, a fonte volta ao padrão. */
    'POST news-days': (_q, { url, days }) => {
      const ok = SPANS.includes(Number(days)), f = url && config.feeds.find((x) => x.url === url)
      if (url && !f) throw new Error('Essa fonte não está mais na lista.')
      if (days != null && !ok) throw new Error('Esse período não existe.')
      if (!f) config.days = ok ? Number(days) : SPANS[0]; else if (ok) f.days = Number(days); else delete f.days
      store()
      return view()
    },
    'POST taste-drop': (_q, { key }) => { taste.drop(String(key)); return view('Esquecido. Votos novos podem trazer de volta.') },
    'POST taste-reset': () => { taste.reset(); return view('Votos, prioridades e jeito dos resumos voltaram ao começo.') },
    'POST taste-style': (_q, s) => { taste.setStyle(s); return view() },
    'GET taste': () => taste.guide,
    /** O que a pessoa achou de um resumo muda os próximos. */
    'POST digest-vote': (_q, { kind, text }) => {
      const { size, level } = taste.style
      if (kind === 'bom') taste.praise(text)
      else taste.setStyle({ curto: { size: size - 1 }, longo: { size: size + 1 }, simples: { level: level - 1 }, tecnico: { level: level + 1 } }[kind] ?? {})
      return taste.guide
    },
    /** Notícias para avaliar: primeiro as que mais ensinam, que são as de que ainda não se sabe nada, uma fonte de cada vez. */
    'GET curate': () => {
      const turn = {}
      const list = timely(news.pool ?? news.items).filter((i) => !taste.voteOf(i.id)).map((i) => { const { value, why } = taste.score(i); return { ...i, why, sure: Math.abs(value) } }).sort((a, b) => b.date - a.date)
        .map((i) => ({ i, k: (turn[i.from] = (turn[i.from] ?? 0) + 1) + i.sure })).sort((a, b) => a.k - b.k)
      return { items: list.slice(0, 15).map(({ i }) => ({ ...i, pinned: config.pins.some((p) => p.id === i.id) })) }
    },
    /** O idioma do app, para o que é aberto fora da tela dele: janelas do sistema, YouTube e login. */
    'POST lang': (_q, { lang }) => { const now = lang === 'en' ? 'en' : 'pt'; if (config.lang !== now) { config.lang = now; store() } setLang?.(now); return {} },
    'POST ai': async () => ({ models: await ai.models() }),
    'POST ai-digest': async (_q, { model, title, text, lang }) => ({ answer: await ai.digest(String(model), String(title), String(text), String(lang), taste.guide) }),
    'POST whatsapp': async (_q, { text }) => ({ where: await share(String(text), config.whats?.phone), to: config.whats?.name ?? '' }),
    'GET whats': () => ({ whats: config.whats ?? null }),
    'POST whats-set': (_q, { name = '', phone = '' }) => { config.whats = recipient(String(name), String(phone)); store(); return { whats: config.whats } },
    'POST whats-clear': () => { delete config.whats; store(); return { whats: null } },
    'POST read-rect': (_q, { rect }) => { reader.rect(rect); return {} },
    'POST read-player': (_q, { cmd, value }) => reader.player(cmd, value),
    'POST read-zoom': (_q, { scale, done }) => { reader.zoom(Number(scale) || 1, !!done); return {} },
    'POST read-pause': (_q, { on }) => { reader.pause(!!on); return {} },
    'POST read-scroll': (_q, { dy }) => { reader.scroll(Number(dy) || 0); return {} },
  }

  return async function handle(request) {
    const url = new URL(request.url)
    const [, area, name] = url.pathname.split('/')
    try {
      if (area === 'media') return files[Number(name)] ? await serveFile(files[Number(name)], request.headers.get('range')) : new Response('', { status: 404 })
      if (area !== 'api') return null
      if (name === 'shot') return shot ? new Response(shot, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'no-store' } }) : new Response('', { status: 404 })
      if (name === 'deck-source') { const f = decks.source(Number(url.searchParams.get('n'))); return f ? await serveFile(f) : new Response('', { status: 404 }) }
      if (name === 'image') {
        const n = known(url.searchParams.get('id'))
        if (!n?.image) return new Response('', { status: 404 })
        const r = await get(n.image, 'image'), type = r.headers.get('content-type') ?? ''
        if (!/^image\/(jpeg|png|webp|gif|avif)/.test(type)) return new Response('', { status: 415 })
        return new Response(r.body, { headers: { 'content-type': type } })
      }
      const route = ROUTES[`${request.method} ${name}`]
      if (!route) return new Response('', { status: 404 })
      return json(await route(url.searchParams, request.method === 'POST' ? await request.json() : null))
    } catch (e) {
      return json({ error: e.name === 'TimeoutError' ? 'O site demorou demais para responder.' : /fetch|net::/i.test(e.message) ? 'Não consegui acessar esse endereço.' : e.message }, 502)
    }
  }
}
module.exports = { createApi, scan, serveFile }
