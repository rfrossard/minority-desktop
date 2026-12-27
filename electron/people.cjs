// Influenciadores: uma pessoa e as contas dela.
// O YouTube publica uma lista aberta, e os vídeos chegam sozinhos. X, LinkedIn e Instagram não deixam
// um app ler publicações de outras pessoas sem contrato ou chave paga: deles só se abre a página oficial.
const { lookup } = require('./wikidata.cjs')
const slug = (s) => { try { return decodeURIComponent(s) } catch { return s } }
const NETS = {
  youtube: { name: 'YouTube', host: /(^|\.)youtube\.com$/, path: /^\/(@[^/]+|(?:channel|c|user)\/[^/]+)/, plain: /^@?([\p{L}\p{N}._-]{2,60})$/u, make: (m) => (m.startsWith('@') || m.includes('/') ? m : `@${m}`), url: (h) => `https://www.youtube.com/${h}` },
  x: { name: 'X', host: /(^|\.)(x|twitter)\.com$/, path: /^\/@?(?!(?:home|i|search|explore|intent|share|hashtag|settings|login)(?:\/|$))(\w{1,15})(?:\/|$)/, plain: /^@?(\w{1,15})$/, make: (m) => m, url: (h) => `https://x.com/${h}` },
  linkedin: { name: 'LinkedIn', host: /(^|\.)linkedin\.com$/, path: /^\/((?:in|company|school)\/[^/]+)/, plain: /^@?((?:in|company|school)\/[\p{L}\p{N}_-]{2,100}|[\p{L}\p{N}_-]{2,100})$/u, make: (m) => (m.includes('/') ? m : `in/${m}`), url: (h) => { const [kind, who] = h.split('/'); return `https://www.linkedin.com/${kind}/${encodeURIComponent(who)}/${kind === 'in' ? 'recent-activity/all/' : 'posts/'}` } },
  instagram: { name: 'Instagram', host: /(^|\.)instagram\.com$/, path: /^\/(?!(?:p|reel|reels|explore|stories|accounts|direct|tv)(?:\/|$))([\w.]{1,30})(?:\/|$)/, plain: /^@?([\w.]{1,30})$/, make: (m) => m, url: (h) => `https://www.instagram.com/${h}/` },
}
const address = (text) => { if (!/^https?:\/\//i.test(text) && !/^[\w-]+(\.[\w-]+)+\//.test(text)) return null; try { return new URL(/^https?:/i.test(text) ? text : `https://${text}`) } catch { return null } }
/** A conta escrita como endereço ou @nome, sempre na mesma forma. Vazio tira a conta. */
function account(net, text) {
  const n = NETS[net], t = String(text ?? '').trim()
  if (!t) return ''
  const u = address(t), m = u ? n.host.test(u.hostname) && n.path.exec(slug(u.pathname)) : n.plain.exec(t)
  if (!m) throw new Error(`Não reconheci essa conta do ${n.name}. Cole o endereço do perfil.`)
  return n.make(m[1])
}
/** O que foi escrito para incluir alguém: endereço de uma das redes, @canal do YouTube ou só o nome. */
function who(text) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim(), u = address(t)
  if (t.length < 2) throw new Error('Escreva um nome ou cole o endereço de um perfil.')
  if (u) {
    const net = Object.keys(NETS).find((k) => NETS[k].host.test(u.hostname))
    if (!net) throw new Error('Esse endereço não é do YouTube, X, LinkedIn nem Instagram.')
    return { net, handle: account(net, t) }
  }
  return t.startsWith('@') ? { net: 'youtube', handle: account('youtube', t) } : { name: t.slice(0, 60) }
}
const nice = (handle) => handle.split('/').pop().replace(/^@/, '').replace(/[-_.]+/g, ' ').replace(/ [\da-f]{6,}$/, '').replace(/(^| )\p{L}/gu, (c) => c.toUpperCase()).trim()
const OTHERS = ['x', 'linkedin', 'instagram']
/** Os cartões de perfil de uma pessoa: levam à página oficial. */
const profiles = (p) => OTHERS.filter((n) => p.accounts[n]).map((n) => ({ kind: 'texto', profile: n, id: `perfil:${n}:${p.accounts[n]}`, url: NETS[n].url(p.accounts[n]), title: p.name, summary: '', source: NETS[n].name, from: `pessoa:${p.id}`, image: '', date: Date.now() }))
/** Uma rodada por pessoa de cada vez: o vídeo mais novo, os perfis e mais dois vídeos. Ninguém some por causa de quem publica muito. */
function spread(lists) {
  const out = []
  for (let i = 0; lists.some((l) => i < l.length); i++) for (const l of lists) if (l[i]) out.push(l[i])
  return out
}

function createPeople({ config, store, find, pull, get: fetchText, named = async () => null, pause = 7000 }) {
  let mending = null
  let found = null // a última busca: { text, name, list }
  const cache = new Map() // o que cada canal publicou, por 20 minutos
  const list = () => (config.people ??= [])
  const seen = (id) => found?.list.find((x) => x.id === id)
  const get = (id) => { const p = list().find((x) => x.id === id); if (!p) throw new Error('Essa pessoa não está mais na lista.'); return p }
  async function videos(p, force) {
    if (!p.feed) return []
    const k = cache.get(p.feed)
    if (!force && k && Date.now() - k.at < 20 * 60000) return k.items
    try {
      const items = (await pull({ name: p.name, url: p.feed })).sort((a, b) => b.date - a.date).slice(0, 12)
      cache.set(p.feed, { at: Date.now(), items, failed: false })
      return items
    } catch { cache.set(p.feed, { at: Date.now() - 18 * 60000, items: k?.items ?? [], failed: true }); return k?.items ?? [] }
  }
  const own = (p, v) => { const mine = v.map((i) => ({ ...i, source: p.name, from: `pessoa:${p.id}` })); return [...mine.slice(0, 1), ...profiles(p), ...mine.slice(1, 3)] }
  /** A v33 podia guardar o canal errado de um @nome. Quem entrou por ela é conferido uma vez. */
  const mend = () => (mending ??= Promise.all(list().filter((p) => p.feed && !p.sure && p.accounts.youtube).map(async (p) => {
    const f = await channel(p.accounts.youtube).catch(() => null)
    if (f) { p.feed = f.url; p.sure = true; store() }
  })).finally(() => (mending = null)))
  /** O que a parede mostra: só de quem está ligado ou, com `id`, só dessa pessoa. */
  async function items(id, force) {
    await mend()
    const some = id ? [list().find((p) => p.id === id) ?? seen(id)].filter(Boolean) : list().filter((p) => p.on)
    return spread(await Promise.all(some.map(async (p) => own(p, await videos(p, force))))).slice(0, 12)
  }
  const known = (id) => { for (const p of [...list(), ...(found?.list ?? [])]) { const i = own(p, cache.get(p.feed)?.items ?? []).find((x) => x.id === id); if (i) return i } }
  async function channel(handle) {
    const f = await find(NETS.youtube.url(handle)).catch(() => null)
    if (!/youtube\.com\/feeds/.test(f?.url ?? '')) throw new Error('Não achei esse canal do YouTube, ou ele ainda não tem vídeos.')
    return f
  }
  const twin = (accounts, but) => list().find((p) => p !== but && Object.entries(accounts).some(([n, h]) => h && p.accounts[n]?.toLowerCase() === h.toLowerCase()))
  const fresh = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  const room = () => { if (list().length >= 60) throw new Error('A lista já tem 60 pessoas. Remova alguém para incluir outra.') }
  // O Wikidata limita pedidos seguidos: vale uma segunda tentativa, depois de alguns segundos.
  const wiki = (name, lang) => { const ask = () => lookup(name, { get: fetchText, account, lang }); return ask().catch(() => new Promise((go) => setTimeout(go, pause)).then(ask)) }
  /** Procura alguém para incluir: um endereço ou @canal traz aquela conta; um nome procura no Wikidata e nos canais do YouTube. */
  async function search(text, lang) {
    const w = who(text), make = (c) => ({ id: `achado-${fresh()}`, on: true, about: '', ...c })
    let out, partial = false
    if (w.net) {
      const f = w.net === 'youtube' ? await channel(w.handle) : null
      out = [make({ name: f?.name ?? nice(w.handle), accounts: { [w.net]: w.handle }, ...(f && { feed: f.url }) })]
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
      out = out.filter((c) => Object.keys(c.accounts).length)
    }
    await Promise.all(out.map((p) => videos(p)))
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
    const p = { id: fresh(), name: c.name, on: true, accounts: { ...c.accounts }, ...(c.feed && { feed: c.feed, sure: true }) }
    list().unshift(p); store(); found = null
    return p
  }
  const last = (p) => { const k = cache.get(p.feed); return { last: k?.items[0]?.date ?? null, failed: !!k?.failed } }
  async function add(text) {
    const w = who(text), accounts = w.net ? { [w.net]: w.handle } : {}
    room()
    const old = twin(accounts)
    if (old) throw new Error(`Essa conta já está em ${old.name}.`)
    const f = w.net === 'youtube' ? await channel(w.handle) : null
    const p = { id: fresh(), name: w.name ?? f?.name ?? nice(w.handle), on: true, accounts, ...(f && { feed: f.url, sure: true }) }
    list().unshift(p); store(); found = null
    await videos(p)
    return p
  }
  async function save(id, name, given = {}) {
    const p = get(id), accounts = {}
    for (const n of Object.keys(NETS)) { const h = account(n, given[n]); if (h) accounts[n] = h }
    const old = twin(accounts, p)
    if (old) throw new Error(`Essa conta já está em ${old.name}.`)
    // Só procura o canal de novo se ele mudou.
    const feed = !accounts.youtube ? null : accounts.youtube === p.accounts.youtube && p.feed ? p.feed : (await channel(accounts.youtube)).url
    p.name = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 60) || p.name
    p.accounts = accounts
    if (feed) Object.assign(p, { feed, sure: true }); else { delete p.feed; delete p.sure }
    store()
    await videos(p)
    return p
  }
  return {
    add, save, items, known, search, keep,
    clear() { found = null },
    get found() { return found && { ...found, list: found.list.map((p) => ({ ...p, ...last(p), mine: twin(p.accounts)?.id ?? null })) } },
    toggle(id) { const p = get(id); p.on = !p.on; store() },
    remove(id) { get(id); config.people = list().filter((p) => p.id !== id); store() },
    link(id, net) { const p = get(id); return NETS[net] && p.accounts[net] ? NETS[net].url(p.accounts[net]) : '' },
    async view() { await mend(); await Promise.all(list().map((p) => videos(p))); return list().map((p) => ({ ...p, ...last(p) })) },
  }
}
module.exports = { createPeople, account, who, spread, NETS }
