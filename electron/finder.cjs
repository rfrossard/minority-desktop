// Buscador: procura um assunto em vários lugares, junta os resultados por fonte
// e transforma qualquer uma delas em uma fonte que se atualiza sozinha.
const { DEFAULTS, about, discover, fold, search, sort, videoOf, recent } = require('./feeds.cjs')

const AREAS = { 'cs.AI': 'Inteligência artificial', 'cs.CL': 'Linguagem', 'cs.LG': 'Aprendizado de máquina', 'cs.HC': 'Interação humano-computador', 'cs.CV': 'Visão computacional', 'cs.RO': 'Robótica', 'cs.MA': 'Multiagentes', 'cs.CY': 'Computação e sociedade', 'cs.SE': 'Engenharia de software', 'cs.CR': 'Segurança', 'cs.IR': 'Busca e recomendação' }
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^(www|m)\./, '') } catch { return '' } }
const CHANNEL = 'Canal do YouTube', isChannel = (f) => /youtube\.com\/feeds/.test(f?.url ?? '')
const watch = (id) => `https://www.youtube.com/watch?v=${id}`

/** Identidade de uma fonte: é a mesma vindo de uma busca, de um site ou da lista de quem já a segue. */
const keyOf = (f) => f.key ?? (f.search ? null : /youtube\.com\/feeds/.test(f.url) ? f.url : hostOf(f.url))
const same = (a = '', b = '') => fold(a) === fold(b)
/** Quem já é seguido: a fonte inteira ou, com `topic`, só o assunto dentro dela. */
const following = (feeds, key, topic) => feeds.find((f) => f.on && keyOf(f) === key && (f.words?.length ? !!topic && f.words.some((w) => same(w, topic)) : same(f.topic, topic)))

/** De onde o resultado veio de verdade: o jornal, a área do arXiv ou a fonte já seguida. */
function origin(item, feed) {
  if (feed.search === 'artigos') { const area = item.area || 'arXiv'; return { key: `arxiv:${area}`, name: AREAS[area] ? `arXiv: ${AREAS[area]}` : `arXiv ${area}`, type: 'Artigos', area: item.area } }
  if (feed.search) { const site = hostOf(item.site); return site && { key: site, name: item.source, type: 'Notícias', site, edition: feed.search } }
  return { key: keyOf(feed), name: feed.name, type: isChannel(feed) ? CHANNEL : 'Site', feed }
}

/** Junta por fonte, sem repetir. Vem antes quem mais publicou sobre o assunto e, no empate, o mais recente. */
function group(lists, now = Date.now()) {
  const by = new Map(), seen = new Set()
  for (const { feed, items } of lists) for (const i of items) {
    const title = fold(i.title)
    if (!recent(i, now)) continue
    const o = origin(i, feed)
    if (!o?.key || seen.has(i.url) || seen.has(o.key + title)) continue
    seen.add(i.url); seen.add(o.key + title)
    const g = by.get(o.key) ?? { ...o, items: [] }
    g.items.push({ ...i, source: o.name }); by.set(o.key, g)
  }
  const out = [...by.values()]
  for (const g of out) g.items.sort((a, b) => b.date - a.date)
  return out.sort((a, b) => b.items.length - a.items.length || b.items[0].date - a.items[0].date)
}

/** `pull(feed)` devolve os itens de uma fonte; `get(url)` devolve o texto de uma página. */
function createFinder({ get, pull }) {
  async function channel(id) {
    const v = JSON.parse(await get(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watch(id))}`))
    const video = { kind: 'video', id, url: watch(id), title: String(v.title ?? 'Vídeo'), source: String(v.author_name ?? 'YouTube'), summary: '', image: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, date: Date.now() }
    const feed = /^https:\/\/www\.youtube\.com\//.test(v.author_url ?? '') ? await discover(v.author_url, get).catch(() => null) : null
    return { video, feed: feed?.url ? feed : null }
  }

  async function find(text, where, feeds) {
    const kind = sort(text)
    if (kind === 'video') {
      const { video, feed } = await channel(videoOf(text))
      const more = feed ? (await pull(feed).catch(() => [])).filter((i) => i.id !== video.id && recent(i)) : []
      return { topic: '', sources: [{ key: feed?.url ?? video.id, name: video.source, type: CHANNEL, feed, fixed: !feed, items: [video, ...more] }] }
    }
    if (kind === 'endereco') {
      const f = await discover(text, get)
      if (f.page) { const site = hostOf(f.page.url); return { topic: '', sources: [{ key: site, name: f.page.source, type: 'Site', site, edition: 'pt', items: [{ ...f.page, date: Date.now() }] }] } }
      return { topic: '', sources: [{ key: keyOf(f), name: f.name, type: isChannel(f) ? CHANNEL : 'Site', feed: f, items: (await pull(f)).filter((i) => recent(i)).sort((a, b) => b.date - a.date) }] }
    }
    const topic = text.replace(/\s+/g, ' ').trim().slice(0, 120)
    const asked = where === 'tudo' ? ['pt', 'en', 'artigos'] : [where]
    // Quem já é seguido também responde, com o que fala do assunto.
    const mine = where === 'tudo' ? feeds.filter((f) => f.on && !f.search) : []
    let failed = 0
    const ask = async (feed, pick = () => true) => { try { return { feed, items: (await pull(feed)).filter(pick) } } catch { failed++; return { feed, items: [] } } }
    const [channel, ...lists] = await Promise.all([where === 'tudo' ? named(topic, feeds) : null, ...mine.map((f) => ask(f, (i) => about(i, [topic]))), ...asked.map((w) => ask(search(topic, w)))])
    if (failed === lists.length) throw new Error('Não consegui buscar agora. Confira a internet e tente de novo.')
    const sources = group(lists)
    return { topic, where, missed: failed, sources: channel ? [channel, ...sources.filter((s) => s.key !== channel.key)] : sources }
  }
  /** Um nome também pode ser o de um canal: seguir a Anthropic é diferente de seguir tudo o que fala dela. Só vale o nome igual. */
  async function named(topic, feeds) {
    const plain = (s) => fold(s).replace(/[^\p{L}\p{N}]/gu, ''), name = plain(topic)
    if (name.length < 3 || topic.split(' ').length > 4) return null
    const f = [...feeds, ...DEFAULTS].find((x) => isChannel(x) && plain(x.name) === name) ?? (await discover(`@${name}`, get).catch(() => null))
    if (!isChannel(f) || plain(f.name) !== name) return null
    const items = (await pull({ ...f, words: undefined }).catch(() => [])).filter((i) => recent(i)).sort((a, b) => b.date - a.date)
    return items.length ? { key: f.url, name: f.name, type: CHANNEL, feed: { name: f.name, url: f.url, on: true }, whole: true, items } : null
  }

  /** Vira uma fonte da lista. Com `topic`, traz só o que ela publica sobre o assunto. */
  async function follow(s, topic = '') {
    const tag = { key: s.key, ...(topic && { topic }), on: true }
    const label = topic ? `${s.name}: ${topic}` : s.name
    if (s.area) return { ...search(topic || s.area, 'artigos'), ...area(s.area, topic), ...tag, name: label }
    // De um canal ou site que publica uma lista, o assunto vira um filtro sobre ela.
    if (s.feed) { const { words, ...feed } = s.feed; return { ...feed, key: s.key, on: true, ...(topic && { words: [topic] }) } }
    if (!s.site) throw new Error('Essa fonte não publica uma lista que dê para seguir.')
    if (!topic) {
      // A lista do próprio site é a melhor; sem ela, uma busca de notícias só naquele endereço.
      const f = await discover(s.site, get).catch(() => null)
      if (f?.url && (await pull(f).catch(() => [])).some((i) => recent(i))) return { ...f, ...tag, name: s.name }
    }
    return { ...search(`${topic} site:${s.site}`, s.edition), ...tag, name: label }
  }
  return { find, follow, channel, named }
}
function area(cat, topic) {
  const words = topic.replace(/[^\p{L}\p{N}\s-]/gu, ' ').split(/\s+/).filter(Boolean).map((w) => `+AND+all:${encodeURIComponent(w)}`).join('')
  return { url: `https://export.arxiv.org/api/query?search_query=cat:${encodeURIComponent(cat)}${words}&sortBy=submittedDate&sortOrder=descending&max_results=12` }
}

module.exports = { createFinder, group, keyOf, following }
