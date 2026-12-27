// Quem é quem: o Wikidata é uma base aberta (CC0) que guarda as contas oficiais de pessoas e organizações.
// Uma busca pelo nome traz de uma vez o canal do YouTube e os perfis no X, LinkedIn e Instagram.
const API = 'https://www.wikidata.org/w/api.php?format=json&'
const PROPS = { handle: 'P11245', channel: 'P2397', x: 'P2002', instagram: 'P2003', person: 'P6634', company: 'P4264', site: 'P856' }
/** O valor em uso de uma propriedade: o preferido vem antes; contas encerradas (P582) e recusadas ficam de fora. */
function valueOf(entity, prop) {
  const good = (entity.claims?.[prop] ?? []).filter((c) => c.rank !== 'deprecated' && !c.qualifiers?.P582 && typeof c.mainsnak?.datavalue?.value === 'string')
  return (good.find((c) => c.rank === 'preferred') ?? good[0])?.mainsnak.datavalue.value ?? ''
}
/** As contas de uma entidade, já conferidas por `account(net, texto)`. */
function accountsOf(entity, account) {
  const v = Object.fromEntries(Object.entries(PROPS).map(([k, p]) => [k, valueOf(entity, p)])), out = {}
  const put = (net, text) => { try { const h = text && account(net, text); if (h) out[net] = h } catch { /* valor fora do formato: a conta fica de fora */ } }
  put('youtube', v.handle ? `@${v.handle.replace(/^@/, '')}` : v.channel && `channel/${v.channel}`)
  put('x', v.x); put('linkedin', v.person ? `in/${v.person}` : v.company && `company/${v.company}`); put('instagram', v.instagram); put('site', v.site)
  return { accounts: out, channel: /^UC[\w-]{22}$/.test(v.channel) ? v.channel : '' }
}
/** Até seis pessoas ou organizações com esse nome que tenham pelo menos uma conta. */
async function lookup(name, { get, account, lang = 'pt' }) {
  const ask = async (q) => JSON.parse(await get(API + new URLSearchParams(q)))
  const { search = [] } = await ask({ action: 'wbsearchentities', search: name, language: lang, uselang: lang, type: 'item', limit: '12' })
  if (!search.length) return []
  const { entities = {} } = await ask({ action: 'wbgetentities', ids: search.map((s) => s.id).join('|'), props: 'claims' })
  return search.map((s) => ({ name: String(s.label ?? name).slice(0, 60), about: String(s.description ?? '').slice(0, 120), ...accountsOf(entities[s.id] ?? {}, account) }))
    .filter((c) => Object.keys(c.accounts).length).slice(0, 6)
}
module.exports = { lookup, accountsOf }
