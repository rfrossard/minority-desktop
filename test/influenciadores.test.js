import { expect, test } from 'vitest'
import { createPeople, account, who, spread } from '../electron/people.cjs'
const FEED = 'https://www.youtube.com/feeds/videos.xml?channel_id=UC1'
const make = () => {
  const config = {}
  let saved = 0, looked = 0
  const videos = [5, 9, 7, 8].map((d) => ({ kind: 'video', id: `v${d}`, title: `T${d}`, date: d, url: 'https://www.youtube.com/watch?v=a' }))
  const p = createPeople({ config, store: () => saved++, pull: async (f) => (f.url === FEED ? videos : []), find: async () => { looked++; return { url: FEED, name: 'Canal da Ana' } } })
  return { p, config, saved: () => saved, looked: () => looked }
}
test('a mesma conta escrita de vários jeitos vira uma só', () => {
  for (const t of ['karpathy', '@karpathy', 'x.com/karpathy', 'https://twitter.com/karpathy/status/1']) expect(account('x', t)).toBe('karpathy')
  for (const t of ['nasa', '@nasa', 'https://www.instagram.com/nasa/?hl=pt']) expect(account('instagram', t)).toBe('nasa')
  for (const t of ['ana-silva', 'in/ana-silva', 'linkedin.com/in/ana-silva', 'https://br.linkedin.com/in/ana-silva/recent-activity/all/']) expect(account('linkedin', t)).toBe('in/ana-silva')
  expect(account('linkedin', 'https://www.linkedin.com/company/anthropicresearch/')).toBe('company/anthropicresearch')
  for (const t of ['anthropic-ai', '@anthropic-ai', 'https://www.youtube.com/@anthropic-ai/videos']) expect(account('youtube', t)).toBe('@anthropic-ai')
  expect(account('youtube', 'https://www.youtube.com/channel/UC123')).toBe('channel/UC123')
  expect(account('x', ' ')).toBe('')
})
test('endereço de outra coisa não vira conta', () => {
  for (const [n, t] of [['x', 'https://x.com/home'], ['instagram', 'https://www.instagram.com/p/abc/'], ['x', 'https://instagram.com/nasa'], ['linkedin', 'https://www.linkedin.com/feed/'], ['youtube', 'https://www.youtube.com/watch?v=1'], ['x', 'https://x.com.golpe.com/ana'], ['x', 'nome longo demais para o X']]) expect(() => account(n, t), t).toThrow('Não reconheci')
  expect(who('https://exemplo.com/ana')).toEqual({ net: 'site', handle: 'https://exemplo.com/ana' })
  expect(who('ana.blog')).toEqual({ net: 'site', handle: 'https://ana.blog/' })
  expect(account('instagram', 'ana.silva')).toBe('ana.silva')
})
test('inclui por nome, por @canal e por endereço, e completa as contas depois', async () => {
  const { p, config, looked } = make()
  const ana = await p.add('Ana Silva')
  expect(ana).toMatchObject({ name: 'Ana Silva', on: true, accounts: {} })
  expect((await p.add('https://www.linkedin.com/in/bia-souza-1a2b3c4d/')).name).toBe('Bia Souza')
  await p.save(ana.id, 'Ana', { youtube: '@ana', x: '@ana', instagram: '', linkedin: '' })
  expect(config.people.find((x) => x.id === ana.id)).toMatchObject({ name: 'Ana', feed: FEED, accounts: { youtube: '@ana', x: 'ana' } })
  await p.save(ana.id, 'Ana', { youtube: '@ana' })
  expect(looked()).toBe(1)
  await expect(p.add('@ana')).rejects.toThrow('Essa conta já está em Ana.')
  await expect(p.save(ana.id, 'Ana', { x: 'https://exemplo.com/' })).rejects.toThrow('X')
  expect(ana.accounts).toEqual({ youtube: '@ana' }) // um erro não muda nada
})
test('na parede: vídeo mais novo, perfis e mais vídeos, uma pessoa por vez', async () => {
  const { p } = make()
  const ana = await p.add('@ana')
  await p.save(ana.id, 'Ana', { youtube: '@ana', x: 'ana', linkedin: 'ana' })
  const bia = await p.add('https://x.com/bia')
  const all = await p.items()
  expect(all.map((i) => i.id)).toEqual(['perfil:x:bia', 'v9', 'perfil:x:ana', 'perfil:linkedin:in/ana', 'v8', 'v7'])
  expect(p.known('perfil:linkedin:in/ana').url).toBe('https://www.linkedin.com/in/ana/recent-activity/all/')
  expect(p.known('v9')).toMatchObject({ source: 'Ana', from: `pessoa:${ana.id}` })
  p.toggle(ana.id)
  expect((await p.items()).map((i) => i.id)).toEqual(['perfil:x:bia'])
  expect((await p.items(ana.id)).length).toBe(5) // a prévia mostra mesmo desligado
  p.remove(bia.id)
  expect(await p.items()).toEqual([])
  expect(p.link(ana.id, 'x')).toBe('https://x.com/ana')
  expect(p.link(ana.id, 'instagram')).toBe('')
})
test('rodada por pessoa', () => expect(spread([[1, 2, 3], [4], []])).toEqual([1, 4, 2, 3]))

// ---- busca pelo nome
const claim = (value, extra = {}) => ({ rank: 'normal', mainsnak: { datavalue: { value } }, ...extra })
const WIKI = {
  search: [{ id: 'Q1', label: 'Ana Silva', description: 'cientista da computação' }, { id: 'Q2', label: 'Ana Silva', description: 'atleta' }],
  entities: {
    Q1: { claims: { P11245: [claim('anasilva')], P2397: [claim('UC1234567890123456789012')], P2002: [claim('antiga', { qualifiers: { P582: [{}] } }), claim('ana_nova')], P2003: [claim('errada', { rank: 'deprecated' })], P6634: [claim('ana-silva')] } },
    Q2: { claims: {} },
  },
}
const seek = (over = {}) => {
  const asked = [], config = {}
  const get = async (u) => { asked.push(new URL(u).searchParams.get('action')); if (over.down) throw new Error('429'); return JSON.stringify(u.includes('wbsearch') ? { search: WIKI.search } : { entities: WIKI.entities }) }
  const p = createPeople({ config, store() {}, pull: async (f) => (/news\.google/.test(f.url) ? [] : [{ kind: 'video', id: 'v1', title: 'T', date: 1 }]), find: async () => ({ url: FEED, name: 'Canal' }), get, named: over.named, pause: 1 })
  return { p, config, asked }
}
test('um nome traz as contas do Wikidata, sem as encerradas, e só entra na lista com Incluir', async () => {
  const { p, config } = seek()
  expect(await p.search('Ana Silva', 'pt')).toEqual({ n: 1, partial: false })
  const [c] = p.found.list
  expect(c).toMatchObject({ name: 'Ana Silva', about: 'cientista da computação', mine: null, accounts: { youtube: '@anasilva', x: 'ana_nova', linkedin: 'in/ana-silva' }, feed: 'https://www.youtube.com/feeds/videos.xml?channel_id=UC1234567890123456789012' })
  expect(c.accounts.instagram).toBeUndefined()
  expect(config.people ?? []).toEqual([])
  expect((await p.items(c.id)).map((i) => i.id)).toEqual(['v1', 'perfil:x:ana_nova', 'perfil:linkedin:in/ana-silva']) // a prévia já mostra
  expect(await p.items()).toEqual([])
  const kept = p.keep(c.id)
  expect(config.people).toEqual([kept]); expect(p.found).toBe(null)
  await p.search('Ana Silva', 'pt')
  expect(p.found.list[0].mine).toBe(kept.id)
  expect(() => p.keep(p.found.list[0].id)).toThrow('Essa conta já está em Ana Silva.')
})
test('sem o Wikidata, o canal com esse nome ainda aparece; sem nada, avisa', async () => {
  const id = 'UCaaaaaaaaaaaaaaaaaaaaaa', url = `https://www.youtube.com/feeds/videos.xml?channel_id=${id}`
  const { p, asked } = seek({ down: true, named: async () => ({ url, name: 'Ana Silva' }) })
  expect(await p.search('Ana Silva')).toEqual({ n: 1, partial: true })
  expect(asked.length).toBe(2)
  expect(p.found.list[0]).toMatchObject({ feed: url, accounts: { youtube: `channel/${id}` } })
  await expect(seek({ down: true }).p.search('Ana Silva')).rejects.toThrow('Não consegui buscar agora')
})
test('um endereço procura só aquela conta, sem perguntar ao Wikidata', async () => {
  const { p, asked } = seek()
  expect((await p.search('https://x.com/ana')).n).toBe(1)
  expect(asked).toEqual([])
  p.clear(); expect(p.found).toBe(null)
})
test('quem entrou pela v33 com o canal errado é corrigido uma vez', async () => {
  const { p, config, looked } = make()
  config.people = [{ id: 'a', name: 'Ana', on: true, accounts: { youtube: '@ana' }, feed: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCerrado' }]
  await p.items(); await p.items(); await p.view()
  expect(config.people[0].feed).toBe(FEED)
  expect(looked()).toBe(1)
})

// ---- o que chega de cada um
test('blog e notícias entram junto dos vídeos, sem repetir, e as notícias podem ser desligadas', async () => {
  const text = (id, title, date, source) => ({ kind: 'texto', id, title, date, source, url: `https://${id}.com` })
  const asked = []
  const pull = async (f) => {
    asked.push(f.url)
    if (f.url === 'https://ana.blog/rss') return [text('b1', 'Meu texto', 3, 'Blog')]
    if (/hl=pt/.test(f.url)) return [text('n1', 'Outra coisa', 9, 'Folha'), text('n2', 'Ana Silva fala de IA', 5, 'Globo')]
    return [text('n3', 'Ana Silva fala de IA', 4, 'Wire')]
  }
  const p = createPeople({ config: {}, store() {}, pull, find: async () => ({ url: 'https://ana.blog/rss', name: 'Blog da Ana' }), lang: () => 'pt' })
  const ana = await p.add('Ana Silva')
  await p.save(ana.id, 'Ana Silva', { site: 'ana.blog', instagram: 'ana' })
  const all = await p.items()
  expect(all.map((i) => i.id)).toEqual(['b1', 'n2', 'perfil:instagram:ana', 'n1'])
  expect(all[1]).toMatchObject({ source: 'Ana Silva · Globo', from: `pessoa:${ana.id}` })
  expect(all[2]).toMatchObject({ embed: 'https://www.instagram.com/ana/embed/', url: 'https://www.instagram.com/ana/' })
  expect(asked.filter((u) => /news\.google/.test(u)).length).toBe(2) // guardadas, não pedidas de novo
  expect(asked.find((u) => /hl=pt/.test(u))).toContain('%22Ana%20Silva%22')
  p.press(ana.id)
  expect((await p.items()).map((i) => i.id)).toEqual(['b1', 'perfil:instagram:ana'])
})
