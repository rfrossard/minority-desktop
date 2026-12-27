// Fontes sobre IA: lê RSS, Atom e canais do YouTube. Só texto, sem executar nada do que chega.
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', mdash: '—', ndash: '–', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' }
const decode = (s) => s.replace(/&(#x?[\da-f]+|\w+);/gi, (m, e) => {
  if (e[0] !== '#') return ENTITIES[e] ?? m
  const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))
  return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''
})
const raw = (s = '') => { const c = /^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/.exec(s); return c ? c[1] : decode(s) }
const plain = (s) => decode(raw(s).replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
const tag = (x, ...names) => { for (const n of names) { const m = new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, 'i').exec(x); if (m) return m[1] } return '' }
const attr = (t, name) => { const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(t); return m ? decode(m[1] ?? m[2]) : '' }
const web = (u, base) => { if (!u) return ''; try { const v = new URL(u, base); return /^https?:$/.test(v.protocol) ? v.href : '' } catch { return '' } }

function link(x) {
  const all = x.match(/<link\s[^>]*>/gi) ?? []
  const alt = all.find((l) => attr(l, 'href') && /^(|alternate)$/.test(attr(l, 'rel')))
  return raw(tag(x, 'link')).trim() || (alt ? attr(alt, 'href') : '') || (/^https?:/.test(plain(tag(x, 'guid'))) ? plain(tag(x, 'guid')) : '')
}
function image(x) {
  for (const t of x.match(/<(media:thumbnail|media:content|enclosure)\s[^>]*>/gi) ?? []) {
    const url = attr(t, 'url'), type = attr(t, 'type') + attr(t, 'medium')
    if (url && (/^<media:thumbnail/i.test(t) || /image/.test(type) || /\.(jpe?g|png|webp)(\?|$)/i.test(url))) return url
  }
  const m = /<img\s[^>]*>/i.exec(raw(tag(x, 'content:encoded', 'content', 'description', 'summary')))
  return m ? attr(m[0], 'src') : ''
}

/** Transforma o texto de uma fonte em itens. Itens sem título, endereço ou data ficam de fora. */
function parse(xml, source) {
  const out = []
  for (const x of xml.match(/<(item|entry)(\s[^>]*)?>[\s\S]*?<\/\1>/gi) ?? []) {
    const url = web(link(x), source.url), title = plain(tag(x, 'title'))
    const date = Date.parse(plain(tag(x, 'pubDate', 'published', 'dc:date', 'updated')))
    if (!url || !title || !Number.isFinite(date) || /youtube\.com\/shorts\//.test(url)) continue
    const video = /^[\w-]{11}$/.exec(plain(tag(x, 'yt:videoId')))?.[0]
    const text = plain(tag(x, 'media:description', 'description', 'summary', 'content:encoded', 'content')).slice(0, 420)
    // Em uma busca, quem assina é o jornal, que também vem repetido no fim do título.
    const paper = source.search ? plain(tag(x, 'source')) : ''
    const name = paper && title.endsWith(` - ${paper}`) ? title.slice(0, -paper.length - 3) : title
    const summary = text.startsWith(name.slice(0, 40)) ? '' : text
    const site = source.search ? web(attr(/<source\s[^>]*>/i.exec(x)?.[0] ?? '', 'url')) : ''
    const area = source.search === 'artigos' ? attr(/<arxiv:primary_category\s[^>]*>/i.exec(x)?.[0] ?? /<category\s[^>]*>/i.exec(x)?.[0] ?? '', 'term') : ''
    out.push({ ...(site && { site }), ...(area && { area }), kind: video ? 'video' : 'texto', id: video ?? url, title: name, url, date, source: paper || source.name, from: source.url, summary, image: video ? `https://i.ytimg.com/vi/${video}/hqdefault.jpg` : web(image(x), url) })
  }
  return out
}

const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const wordsIn = (s) => fold(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1)
/** O item fala de algum destes assuntos? De cada assunto, todas as palavras precisam aparecer, inteiras ou no começo de outra. */
function about(i, topics) {
  const all = ` ${fold(`${i.title} ${i.summary ?? ''}`).replace(/[^\p{L}\p{N}]+/gu, ' ')} `
  return topics.some((t) => { const words = wordsIn(t); return words.length > 0 && words.every((w) => all.includes(` ${w}`)) })
}
/** Palavras-chave escritas em um campo, separadas por vírgula. */
const keywords = (text) => [...new Map(String(text ?? '').split(/[,;\n]/).map((w) => w.replace(/\s+/g, ' ').trim().slice(0, 60)).filter((w) => w.length > 1).map((w) => [fold(w), w])).values()].slice(0, 8)

const DAYS = 45
const recent = (i, now = Date.now()) => i.date <= now + 864e5 && i.date > now - DAYS * 864e5
const DAY = 864e5
/** Os períodos que se pode escolher, em dias. O primeiro é o padrão: só o que saiu nas últimas 24 horas. */
const SPANS = [1, 2, 3, 5, 7, 10, 14, 21, 30, DAYS]
const spanOf = (feed, usual) => (SPANS.includes(feed?.days) ? feed.days : SPANS.includes(usual) ? usual : SPANS[0])
const within = (i, days, now = Date.now()) => i.date <= now + DAY && i.date > now - days * DAY
/** Junta as fontes: do mais novo ao mais antigo, com no máximo `each` por fonte, vídeos e textos meio a meio.
 *  Com `taste`, vale também o que a pessoa prefere: a ordem muda, a fonte de que ela gosta ocupa mais lugares,
 *  o que ela recusou sai, e dois lugares ficam para o que ela ainda não avaliou: sem isso, só chegaria mais do mesmo. */
function mix(items, { count = 12, each = 2, now = Date.now(), taste = null } = {}) {
  if (taste?.any) return prefer(items, { count, each, now, taste })
  const seen = new Set(), per = {}
  const fresh = items.filter((i) => recent(i, now)).sort((a, b) => b.date - a.date).filter((i) => {
    // A mesma notícia chega por mais de uma busca, com endereços diferentes.
    const same = i.title?.toLowerCase()
    if (seen.has(i.url) || (same && seen.has(same))) return false
    const from = i.from ?? i.source
    if ((per[from] ?? 0) >= each) return false
    per[from] = (per[from] ?? 0) + 1
    seen.add(i.url); if (same) seen.add(same)
    return true
  })
  const v = fresh.filter((i) => i.kind === 'video'), t = fresh.filter((i) => i.kind === 'texto'), out = []
  while (out.length < count && (v.length || t.length)) { if (v.length) out.push(v.shift()); if (t.length && out.length < count) out.push(t.shift()) }
  return out
}

function prefer(items, { count, each, now, taste }) {
  const seen = new Set(), per = {}
  const all = items.filter((i) => recent(i, now) && taste.voteOf(i.id) >= 0).map((i) => { const s = taste.score(i, now); return { i, ...s, rank: s.value + Math.exp((i.date - now) / (10 * DAY)) } }).sort((a, b) => b.rank - a.rank || b.i.date - a.i.date)
  const take = (list, max, mark) => {
    const out = []
    for (const c of list) {
      const from = c.i.from ?? c.i.source, same = c.i.title?.toLowerCase(), limit = Math.max(1, Math.round(each * (1 + c.source)))
      if (out.length >= max) break
      if (seen.has(c.i.url) || seen.has(same) || (per[from] ?? 0) >= limit) continue
      seen.add(c.i.url); seen.add(same); per[from] = (per[from] ?? 0) + 1
      out.push({ ...c.i, ...(mark ? { why: mark } : c.why ? { why: c.why } : {}) })
    }
    return out
  }
  const known = new Set(all.filter((c) => Math.abs(c.value) > 0.15).map((c) => c.i.url)), other = all.filter((c) => !known.has(c.i.url)).sort((a, b) => b.i.date - a.i.date)
  const more = other.length > 1 && known.size ? take(other, 2, 'Para variar') : [], picks = take(all, count - more.length)
  // Vídeos e textos se alternam enquanto houver dos dois, sem perder a ordem de preferência de cada um.
  const v = picks.filter((i) => i.kind === 'video'), t = picks.filter((i) => i.kind !== 'video'), out = []
  while (v.length || t.length) { if (v.length) out.push(v.shift()); if (t.length) out.push(t.shift()) }
  return [...out, ...more]
}

/** Acha a fonte por trás de um endereço comum: canal do YouTube, página de site ou o próprio RSS. */
/** O canal de uma página do YouTube. A página também cita outros canais: vale o que ela diz ser o dela. */
const channelIn = (text) => (/"externalId":"(UC[\w-]{22})"/.exec(text) ?? /<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/.exec(text) ?? /"channelId":"(UC[\w-]{22})"/.exec(text))?.[1]
// A lista pública do YouTube (RSS) passa horas fora do ar. Nessas horas, vale a página do canal, que traz os mesmos vídeos.
const AGO = { second: 1e3, minute: 6e4, hour: 36e5, day: 864e5, week: 7 * 864e5, month: 30 * 864e5, year: 365 * 864e5 }
const channelOf = (feed) => /^https:\/\/www\.youtube\.com\/feeds\/videos\.xml\?channel_id=(UC[\w-]{22})$/.exec(feed)?.[1]
/** Os vídeos da página de um canal, em inglês: { name, items }. A data é aproximada: a página só diz há quanto tempo saiu. */
function channelPage(html, src, now = Date.now()) {
  const raw = /var ytInitialData = (\{.*?\});<\/script>/s.exec(html)?.[1]
  if (!raw) return { name: '', items: [] }
  const data = JSON.parse(raw), found = new Map()
  const words = (o) => (o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? (/^(accessibilityLabel|content|simpleText|text)$/.test(k) ? [v] : []) : words(v))) : [])
  const walk = (o) => {
    if (!o || typeof o !== 'object') return
    const l = o.lockupViewModel, r = o.videoRenderer ?? o.gridVideoRenderer
    const id = l ? /VIDEO$/.test(l.contentType) && l.contentId : r?.videoId, title = l ? l.metadata?.lockupMetadataViewModel?.title?.content : r && (r.title?.runs?.[0]?.text ?? r.title?.simpleText)
    if (/^[\w-]{11}$/.test(id || '') && title && !found.has(id)) {
      const m = words(l ? l.metadata.lockupMetadataViewModel.metadata : r.publishedTimeText).map((t) => /(\d+) (second|minute|hour|day|week|month|year)s? ago/.exec(t)).find(Boolean)
      // Sem data é estreia marcada ou transmissão no ar: fica para quando a lista voltar.
      if (m) found.set(id, { kind: 'video', id, title, summary: '', url: `https://www.youtube.com/watch?v=${id}`, image: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, date: now - m[1] * AGO[m[2]], source: src.name, from: src.url })
      return
    }
    for (const v of Object.values(o)) walk(v)
  }
  walk(data.contents)
  return { name: String(data.metadata?.channelMetadataRenderer?.title ?? '').slice(0, 60), items: [...found.values()].slice(0, 15) }
}
const readChannel = async (id, get, src) => channelPage(await get(`https://www.youtube.com/channel/${id}/videos?hl=en`), src)
/** O que uma fonte publicou, pela lista dela ou, no YouTube, também pela página do canal. */
async function read(src, get) {
  const id = channelOf(src.url)
  try { return parse(await get(src.url), src) } catch (e) {
    if (!id) throw e
    const { items } = await readChannel(id, get, src).catch(() => { throw e })
    if (!items.length) throw e
    return items
  }
}
async function discover(input, get) {
  const url = web(/^https?:\/\//i.test(input) ? input : input.startsWith('@') ? `https://www.youtube.com/${input}` : `https://${input}`)
  if (!url || !new URL(url).hostname.includes('.')) throw new Error('Esse endereço não parece um site.')
  const channel = /\/channel\/(UC[\w-]{22})/.exec(url)?.[1]
  const viaPage = async (id) => { const { name, items } = await readChannel(id, get, { url: feedOf(id), name: '' }); if (!items.length) throw new Error('Essa fonte não tem publicações com data.'); return { name: name || 'YouTube', url: feedOf(id), on: true } }
  if (channel) return get(feedOf(channel)).then((t) => check(t, feedOf(channel))).catch(() => viaPage(channel))
  const text = await get(url)
  if (/<(rss|feed|rdf:RDF)[\s>]/i.test(text.slice(0, 3000))) return check(text, url)
  const yt = /(^|\.)youtube\.com$/.test(new URL(url).hostname) && channelIn(text)
  const alt = (text.match(/<link\s[^>]*>/gi) ?? []).find((l) => /application\/(rss|atom)\+xml/i.test(attr(l, 'type')))
  const found = yt ? feedOf(yt) : alt ? web(attr(alt, 'href'), url) : ''
  if (!found) return { page: pageOf(text, url) }
  return yt ? get(found).then((t) => check(t, found)).catch(() => viaPage(yt)) : check(await get(found), found)
}
/** Uma página sem lista de publicações ainda vale como peça: título, imagem e nome do site. */
function pageOf(text, url) {
  const meta = {}
  for (const m of text.match(/<meta\s[^>]*>/gi) ?? []) { const k = attr(m, 'property') || attr(m, 'name'); if (k) meta[k.toLowerCase()] ??= attr(m, 'content') }
  const host = new URL(url).hostname.replace(/^www\./, '')
  return { kind: 'texto', id: url, url, title: meta['og:title'] || plain(tag(text, 'title')) || host, summary: (meta['og:description'] || meta.description || '').slice(0, 420), image: web(meta['og:image'], url), source: meta['og:site_name'] || host }
}
/** Endereço de um vídeo do YouTube: devolve o código dele. */
const videoOf = (input) => /^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})(?![\w-])/i.exec(input)?.[1] ?? null
/** O que a pessoa escreveu: um vídeo, um endereço ou um assunto para buscar. */
function sort(input) {
  if (videoOf(input)) return 'video'
  if (/^https?:\/\/\S+$/i.test(input) || /^@[\w.-]+$/.test(input) || /^[\w-]+(\.[\w-]+)*\.[a-z]{2,}([/?#]\S*)?$/i.test(input)) return 'endereco'
  return 'assunto'
}
const EDITIONS = { pt: 'hl=pt-BR&gl=BR&ceid=BR:pt-419', en: 'hl=en-US&gl=US&ceid=US:en' }
/** Uma busca que se renova sozinha: notícias em português ou inglês, ou artigos científicos. */
function search(topic, where = 'pt') {
  const q = topic.replace(/\s+/g, ' ').trim().slice(0, 120)
  if (q.length < 2) throw new Error('Escreva um assunto com pelo menos duas letras.')
  if (where === 'artigos') {
    const words = q.replace(/[^\p{L}\p{N}\s-]/gu, ' ').split(/\s+/).filter(Boolean).map((w) => `all:${encodeURIComponent(w)}`).join('+AND+')
    return { name: q, url: `https://export.arxiv.org/api/query?search_query=${words}&sortBy=submittedDate&sortOrder=descending&max_results=12`, on: true, search: 'artigos' }
  }
  return { name: q, url: `https://news.google.com/rss/search?q=${encodeURIComponent(`${q} when:14d`)}&${EDITIONS[where] ?? EDITIONS.pt}`, on: true, search: EDITIONS[where] ? where : 'pt' }
}
const feedOf = (id) => `https://www.youtube.com/feeds/videos.xml?channel_id=${id}`
function check(text, url) {
  const head = text.split(/<(?:item|entry)[\s>]/i)[0]
  const name = plain(tag(head, 'title')).slice(0, 60) || new URL(url).hostname
  if (!parse(text, { url, name }).length) throw new Error('Essa fonte não tem publicações com data.')
  return { name, url, on: true }
}

const DEFAULTS = [
  ['Anthropic', feedOf('UCrDwWp7EBBv4NwvScIpBDOA'), 1], ['OpenAI', feedOf('UCXZCJLdBC09xxGZ6gcdrc6A'), 1], ['Google DeepMind', feedOf('UCP7jMXSY2xbc3KCAE0MHQ-A'), 1],
  ['Two Minute Papers', feedOf('UCbfYPyITQ-7l4upoX8nvctg'), 1], ['AI Explained', feedOf('UCNJ1Ymd5yFuUPtn21xtRbbw'), 1], ['Latent Space', feedOf('UCxBcwypKK-W3GHd_RZ9FZrQ'), 0],
  ['OpenAI News', 'https://openai.com/news/rss.xml', 1], ['Blog do DeepMind', 'https://deepmind.google/blog/rss.xml', 1], ['Hugging Face', 'https://huggingface.co/blog/feed.xml', 1],
  ['MIT Technology Review', 'https://www.technologyreview.com/topic/artificial-intelligence/feed', 1], ['The Decoder', 'https://the-decoder.com/feed/', 1], ['TechCrunch IA', 'https://techcrunch.com/category/artificial-intelligence/feed/', 0],
].map(([name, url, on]) => ({ name, url, on: !!on }))

module.exports = { about, keywords, fold, parse, read, channelPage, mix, discover, search, sort, videoOf, recent, SPANS, spanOf, within, DEFAULTS }
