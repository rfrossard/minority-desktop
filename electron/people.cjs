// Influenciadores: uma pessoa e as contas dela.
// Chegam sozinhos: os vídeos do YouTube, o que ela publica no site ou blog e as notícias que citam o nome dela.
// X, LinkedIn e Instagram não deixam um app ler publicações de outras pessoas sem contrato ou chave paga. Do
// Instagram se mostra o quadro oficial, feito para outras páginas, com as publicações mais novas; o app não o lê. O do X
// traz publicações antigas e hoje não abre: dele, como do LinkedIn, vale a página do perfil, com o login da pessoa.
const { search: inNews } = require('./feeds.cjs')
const { lookup } = require('./wikidata.cjs')
const slug = (s) => { try { return decodeURIComponent(s) } catch { return s } }
const NETS = {
  youtube: { name: 'YouTube', host: /(^|\.)youtube\.com$/, path: /^\/(@[^/]+|(?:channel|c|user)\/[^/]+)/, plain: /^@?([\p{L}\p{N}._-]{2,60})$/u, make: (m) => (m.startsWith('@') || m.includes('/') ? m : `@${m}`), url: (h) => `https://www.youtube.com/${h}` },
  x: { name: 'X', host: /(^|\.)(x|twitter)\.com$/, path: /^\/@?(?!(?:home|i|search|explore|intent|share|hashtag|settings|login)(?:\/|$))(\w{1,15})(?:\/|$)/, plain: /^@?(\w{1,15})$/, make: (m) => m, url: (h) => `https://x.com/${h}` },
  linkedin: { name: 'LinkedIn', host: /(^|\.)linkedin\.com$/, path: /^\/((?:in|company|school)\/[^/]+)/, plain: /^@?((?:in|company|school)\/[\p{L}\p{N}_-]{2,100}|[\p{L}\p{N}_-]{2,100})$/u, make: (m) => (m.includes('/') ? m : `in/${m}`), url: (h) => { const [kind, who] = h.split('/'); return `https://www.linkedin.com/${kind}/${encodeURIComponent(who)}/${kind === 'in' ? 'recent-activity/all/' : 'posts/'}` } },
  instagram: { name: 'Instagram', host: /(^|\.)instagram\.com$/, path: /^\/(?!(?:p|reel|reels|explore|stories|accounts|direct|tv)(?:\/|$))([\w.]{1,30})(?:\/|$)/, plain: /^@?([\w.]{1,30})$/, make: (m) => m, url: (h) => `https://www.instagram.com/${h}/`, embed: (h) => `https://www.instagram.com/${h}/embed/` },
  site: { name: 'Blog', url: (h) => h },
}
const address = (text) => { if (!/^https?:\/\//i.test(text) && !/^[\w-]+(\.[\w-]+)+\//.test(text)) return null; try { return new URL(/^https?:/i.test(text) ? text : `https://${text}`) } catch { return null } }
const BARE = /^[\w-]+(\.[\w-]+)*\.[a-z]{2,}$/i // só o domínio, sem https nem barra
/** A conta escrita como endereço ou @nome, sempre na mesma forma. Vazio tira a conta. */
function account(net, text) {
  const n = NETS[net], t = String(text ?? '').trim()
  if (!t) return ''
  const u = address(net === 'site' && BARE.test(t) ? `${t}/` : t)
  if (net === 'site') { if (!u?.hostname.includes('.')) throw new Error('Esse endereço não parece um site.'); return u.href }
  const m = u ? n.host.test(u.hostname) && n.path.exec(slug(u.pathname)) : n.plain.exec(t)
  if (!m) throw new Error(`Não reconheci essa conta do ${n.name}. Cole o endereço do perfil.`)
  return n.make(m[1])
}
/** O que foi escrito para incluir alguém: endereço de uma das redes, @canal do YouTube ou só o nome. */
function who(text) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim(), u = address(BARE.test(t) ? `${t}/` : t)
  if (t.length < 2) throw new Error('Escreva um nome ou cole o endereço de um perfil.')
  if (u) {
    const net = Object.keys(NETS).find((k) => NETS[k].host?.test(u.hostname)) ?? 'site'
    return { net, handle: account(net, t) }
  }
  return t.startsWith('@') ? { net: 'youtube', handle: account('youtube', t) } : { name: t.slice(0, 60) }
}
const plain = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
const nice = (handle) => handle.split('/').pop().replace(/^@/, '').replace(/[-_.]+/g, ' ').replace(/ [\da-f]{6,}$/, '').replace(/(^| )\p{L}/gu, (c) => c.toUpperCase()).trim()
const OTHERS = ['x', 'linkedin', 'instagram']
/** Os cartões de perfil de uma pessoa: levam à página oficial. */
const profiles = (p) => OTHERS.filter((n) => p.accounts[n]).map((n) => ({ kind: 'texto', profile: n, id: `perfil:${n}:${p.accounts[n]}`, url: NETS[n].url(p.accounts[n]), embed: NETS[n].embed?.(p.accounts[n]) ?? '', title: p.name, summary: '', source: NETS[n].name, from: `pessoa:${p.id}`, image: '', date: Date.now() }))
/** Uma rodada por pessoa de cada vez: o vídeo mais novo, os perfis e mais dois vídeos. Ninguém some por causa de quem publica muito. */
function spread(lists) {
  const out = []
  for (let i = 0; lists.some((l) => i < l.length); i++) for (const l of lists) if (l[i]) out.push(l[i])
  return out
}

function createPeople({ config, store, find, pull, get: fetchText, named = async () => null, lang = () => 'pt', pause = 7000 }) {
  let mending = null
  let found = null // a última busca: { text, name, list }
  const cache = new Map() // o que cada endereço trouxe, por 20 minutos; as notícias, por duas horas
  const list = () => (config.people ??= [])
  const seen = (id) => found?.list.find((x) => x.id === id)
  const get = (id) => { const p = list().find((x) => x.id === id); if (!p) throw new Error('Essa pessoa não está mais na lista.'); return p }
  async function from(f, force, minutes = 20) {
    if (!f.url) return []
    const k = cache.get(f.url)
    if (!force && k && Date.now() - k.at < minutes * 60000) return k.items
    try {
      const items = (await pull(f)).sort((a, b) => b.date - a.date).slice(0, 12)
      cache.set(f.url, { at: Date.now(), items, failed: false })
      return items
    } catch { cache.set(f.url, { at: Date.now() - (minutes - 2) * 60000, items: k?.items ?? [], failed: true }); return k?.items ?? [] }
  }
  /** As buscas de notícias com o nome entre aspas, primeiro no idioma do app. */
  const news = (p) => (p.press === false ? [] : (lang() === 'en' ? ['en', 'pt'] : ['pt', 'en']).map((l) => inNews(`"${p.name.replace(/"/g, '')}"`, l)))
  const load = (p, force) => Promise.all([from({ name: p.name, url: p.feed }, force), from({ name: p.name, url: p.blog }, force), ...news(p).map((f) => from(f, force, 120))])
  /** O que se tem de alguém, sem repetir: um vídeo, um texto do blog e uma notícia; depois os perfis; depois mais um pouco de cada. */
  function own(p) {
    const at = (url) => cache.get(url)?.items ?? [], mine = (i) => ({ ...i, source: p.name, from: `pessoa:${p.id}` }), names = new Set()
    const last = plain(p.name).split(' ').at(-1)
    // O jornal que cita o nome só no meio do texto fala de outra coisa: quem está no título vem antes.
    const press = news(p).flatMap((f) => at(f.url)).sort((a, b) => plain(b.title).includes(last) - plain(a.title).includes(last) || b.date - a.date)
      .filter((i) => { const t = plain(i.title), again = names.has(t); names.add(t); return !again }).map((i) => ({ ...i, source: `${p.name} · ${i.source}`, from: `pessoa:${p.id}`, press: true }))
    const lists = [at(p.feed).map(mine), at(p.blog).map(mine), press], round = (n) => lists.map((l) => l[n]).filter(Boolean)
    return [...round(0), ...profiles(p), ...round(1), ...round(2)]
  }
  /** A v33 podia guardar o canal errado de um @nome. Quem entrou por ela é conferido uma vez. */
  const mend = () => (mending ??= Promise.all(list().filter((p) => p.feed && !p.sure && p.accounts.youtube).map(async (p) => {
    const f = await channel(p.accounts.youtube).catch(() => null)
    if (f) { p.feed = f.url; p.sure = true; store() }
  })).finally(() => (mending = null)))
  /** O que a parede mostra: só de quem está ligado ou, com `id`, só dessa pessoa. */
  async function items(id, force) {
    await mend()
    const some = id ? [list().find((p) => p.id === id) ?? seen(id)].filter(Boolean) : list().filter((p) => p.on)
    return spread(await Promise.all(some.map(async (p) => { await load(p, force); return own(p) }))).slice(0, 12)
  }
  const known = (id) => { for (const p of [...list(), ...(found?.list ?? [])]) { const i = own(p).find((x) => x.id === id); if (i) return i } }
  async function channel(handle) {
    const f = await find(NETS.youtube.url(handle)).catch(() => null)
    if (!/youtube\.com\/feeds/.test(f?.url ?? '')) throw new Error('Não achei esse canal do YouTube, ou ele ainda não tem vídeos.')
    return f
  }
  /** O endereço de publicações de um site ou blog. */
  async function blog(url) {
    const f = await find(url).catch(() => null)
    if (!f?.url) throw new Error('Esse site não tem uma lista de publicações que o app possa acompanhar.')
    return f
  }
  const twin = (accounts, but) => list().find((p) => p !== but && Object.entries(accounts).some(([n, h]) => h && p.accounts[n]?.toLowerCase() === h.toLowerCase()))
  const fresh = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  const room = () => { if (list().length >= 60) throw new Error('A lista já tem 60 pessoas. Remova alguém para incluir outra.') }
  // O Wikidata limita pedidos seguidos: vale uma segunda tentativa, depois de alguns segundos.
  const wiki = (name, lang) => { const ask = () => lookup(name, { get: fetchText, account, lang }); return ask().catch(() => new Promise((go) => setTimeout(go, pause)).then(ask)) }
  const feedFor = (w) => (w.net === 'youtube' ? channel(w.handle) : w.net === 'site' ? blog(w.handle) : null)
  /** Procura alguém para incluir: um endereço ou @canal traz aquela conta; um nome procura no Wikidata e nos canais do YouTube. */
  async function search(text, lang) {
    const w = who(text), make = (c) => ({ id: `achado-${fresh()}`, on: true, about: '', ...c })
    let out, partial = false
    if (w.net) {
      const f = await feedFor(w)
      out = [make({ name: f?.name ?? nice(w.handle), accounts: { [w.net]: w.handle }, ...(f && { [w.net === 'site' ? 'blog' : 'feed']: f.url }) })]
    } else {
      let failed = false
      const [known, tube] = await Promise.all([wiki(w.name, lang).catch(() => { failed = true; return [] }), named(w.name).catch(() => null)])
      out = known.map(({ channel: id, ...c }) => make({ ...c, wiki: true, ...(c.accounts.youtube && id && { feed: `https://www.youtube.com/feeds/videos.xml?channel_id=${id}` }) }))
      const id = /channel_id=(UC[\w-]{22})/.exec(tube?.url ?? '')?.[1]
      if (id && !out.some((c) => c.feed === tube.url)) out.push(make({ name: tube.name, accounts: { youtube: `channel/${id}` }, feed: tube.url }))
      if (failed && !out.length) throw new Error('Não consegui buscar agora. Confira a internet e tente de novo.')
      partial = failed
      // Sem o código do canal, o endereço dele diz qual é.
      await Promise.all(out.filter((c) => c.accounts.youtube && !c.feed).map((c) => channel(c.accounts.youtube).then((f) => { c.feed = f.url }).catch(() => { delete c.accounts.youtube })))
      // O site oficial só vale se tiver uma lista de publicações.
      await Promise.all(out.filter((c) => c.accounts.site).map((c) => blog(c.accounts.site).then((f) => { c.blog = f.url }).catch(() => { delete c.accounts.site })))
      out = out.filter((c) => Object.keys(c.accounts).length)
    }
    await Promise.all(out.map((p) => load(p)))
    found = { text: String(text).trim(), name: w.name ?? '', list: out }
    return { n: out.length, partial }
  }
  /** Uma pessoa achada na busca entra na lista. */
  function keep(id) {
    const c = seen(id)
    if (!c) throw new Error('Faça a busca de novo.')
    room()
    const old = twin(c.accounts)
    if (old) throw new Error(`Essa conta já está em ${old.name}.`)
    const p = { id: fresh(), name: c.name, on: true, accounts: { ...c.accounts }, ...(c.feed && { feed: c.feed, sure: true }), ...(c.blog && { blog: c.blog }) }
    list().unshift(p); store(); found = null
    return p
  }
  const last = (p) => { const k = cache.get(p.feed); return { last: k?.items[0]?.date ?? null, failed: !!k?.failed && !k.items.length, texts: own(p).filter((i) => i.press || (i.kind === 'texto' && !i.profile)).length } }
  async function add(text) {
    const w = who(text), accounts = w.net ? { [w.net]: w.handle } : {}
    room()
    const old = twin(accounts)
    if (old) throw new Error(`Essa conta já está em ${old.name}.`)
    const f = await feedFor(w)
    const p = { id: fresh(), name: w.name ?? f?.name ?? nice(w.handle), on: true, accounts, ...(f && (w.net === 'site' ? { blog: f.url } : { feed: f.url, sure: true })) }
    list().unshift(p); store(); found = null
    await load(p)
    return p
  }
  async function save(id, name, given = {}) {
    const p = get(id), accounts = {}
    for (const n of Object.keys(NETS)) { const h = account(n, given[n]); if (h) accounts[n] = h }
    const old = twin(accounts, p)
    if (old) throw new Error(`Essa conta já está em ${old.name}.`)
    // Só procura o canal de novo se ele mudou.
    const feed = !accounts.youtube ? null : accounts.youtube === p.accounts.youtube && p.feed ? p.feed : (await channel(accounts.youtube)).url
    const posts = !accounts.site ? null : accounts.site === p.accounts.site && p.blog ? p.blog : (await blog(accounts.site)).url
    p.name = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 60) || p.name
    p.accounts = accounts
    if (feed) Object.assign(p, { feed, sure: true }); else { delete p.feed; delete p.sure }
    if (posts) p.blog = posts; else delete p.blog
    store()
    await load(p)
    return p
  }
  return {
    add, save, items, known, search, keep,
    clear() { found = null },
    get found() { return found && { ...found, list: found.list.map((p) => ({ ...p, ...last(p), mine: twin(p.accounts)?.id ?? null })) } },
    press(id) { const p = get(id); p.press = p.press === false; store() },
    toggle(id) { const p = get(id); p.on = !p.on; store() },
    remove(id) { get(id); config.people = list().filter((p) => p.id !== id); store() },
    link(id, net) { const p = get(id); return NETS[net] && p.accounts[net] ? NETS[net].url(p.accounts[net]) : '' },
    async view() { await mend(); await Promise.all(list().map((p) => load(p))); return list().map((p) => ({ ...p, ...last(p) })) },
  }
}
module.exports = { createPeople, account, who, spread, NETS }
