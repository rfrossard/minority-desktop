import { expect, it } from 'vitest'
import feeds from '../electron/feeds.cjs'
import { edge, resize, toScreen, unedge, visibleZone } from '../src/lens.js'
import { profileFrom } from '../src/ritual.js'
const { parse, mix, discover, search, sort, videoOf } = feeds
import apiModule from '../electron/api.cjs'
import { existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const RSS = `<rss><channel><title>Blog &amp; Cia</title>
<item><title><![CDATA[Modelo <b>novo</b> &amp; r&#225;pido]]></title><link>https://ex.com/a</link><pubDate>Fri, 25 Dec 2026 10:00:00 GMT</pubDate><description>&lt;p&gt;Um &lt;i&gt;resumo&lt;/i&gt;&lt;/p&gt;</description><enclosure url="https://ex.com/a.jpg" type="image/jpeg"/></item>
<item><title>Perigoso</title><link>javascript:alert(1)</link><pubDate>Fri, 25 Dec 2026 10:00:00 GMT</pubDate></item>
<item><title>Sem data</title><link>https://ex.com/b</link></item></channel></rss>`
const YT = `<feed><title>Canal</title><link rel="alternate" href="https://www.youtube.com/channel/x"/>
<entry><yt:videoId>abcdefghijk</yt:videoId><title>Vídeo</title><link rel="alternate" href="https://www.youtube.com/watch?v=abcdefghijk"/><published>2026-12-24T10:00:00+00:00</published><media:group><media:description>Texto</media:description></media:group></entry>
<entry><yt:videoId>shortshorts</yt:videoId><title>Curto</title><link rel="alternate" href="https://www.youtube.com/shorts/shortshorts"/><published>2026-12-24T10:00:00+00:00</published></entry></feed>`

it('lê RSS, limpa o texto e recusa endereços que não são da web', () => {
  const r = parse(RSS, { name: 'Blog', url: 'https://ex.com/feed' })
  expect(r).toHaveLength(1)
  expect(r[0]).toMatchObject({ kind: 'texto', title: 'Modelo novo & rápido', summary: 'Um resumo', image: 'https://ex.com/a.jpg', source: 'Blog' })
})
it('lê canal do YouTube e deixa os curtos de fora', () => {
  const r = parse(YT, { name: 'Canal', url: 'https://www.youtube.com/feeds/videos.xml' })
  expect(r).toHaveLength(1)
  expect(r[0]).toMatchObject({ kind: 'video', id: 'abcdefghijk', summary: 'Texto' })
})
it('alterna vídeo e texto, limita por fonte e ignora o que é antigo', () => {
  const now = Date.parse('2026-12-25T12:00:00Z'), day = 864e5
  const make = (kind, source, d) => ({ kind, source, url: `https://e/${kind}${source}${d}`, date: now - d * day })
  const all = [...[1, 2, 3].map((d) => make('video', 'V', d)), ...[1, 2, 90].map((d) => make('texto', 'T', d)), make('texto', 'U', 5)]
  const r = mix(all, { now })
  expect(r.map((i) => i.kind[0]).join('')).toBe('vtvtt')
  expect(r.every((i) => now - i.date < 46 * day)).toBe(true)
})
it('acha a fonte a partir do canal ou da página', async () => {
  const id = 'UC' + 'a'.repeat(22)
  const get = async (u) => (u.includes('feeds/videos.xml') ? YT : u.includes('@canal') ? `"externalId":"${id}"` : u.endsWith('/feed.xml') ? RSS : '<link rel="alternate" type="application/rss+xml" href="/feed.xml">')
  expect(await discover('youtube.com/@canal', get)).toMatchObject({ name: 'Canal', url: `https://www.youtube.com/feeds/videos.xml?channel_id=${id}` })
  expect(await discover('ex.com', get)).toMatchObject({ name: 'Blog & Cia', url: 'https://ex.com/feed.xml' })
  await expect(discover('nada', get)).rejects.toThrow('não parece um site')
})
it('o cursor alcança a borda antes de a mão sair da imagem, sem salto', () => {
  expect(edge(0.5)).toBe(0.5)
  expect(edge(0.94)).toBeGreaterThan(0.99)
  for (const v of [0.03, 0.2, 0.5, 0.79, 0.81, 0.97]) expect(edge(unedge(v))).toBeCloseTo(v, 6)
})
it('em 100% a mão é a da câmera; menor, ela encolhe em volta do cursor', () => {
  const zone = visibleZone(1600, 900, 16 / 9)
  expect(zone).toEqual({ x0: 0, x1: 1, y0: 0, y1: 1 })
  const hand = { x: 0.4, y: 0.5, size: 0.2, landmarks: [{ x: 0.6, y: 0.5 }, { x: 0.6, y: 0.3 }] }
  expect(resize(hand, 1, zone)).toBe(hand)
  const small = resize(hand, 0.5, zone)
  expect(toScreen(small.landmarks[0], zone, 1, 1)[1]).toBeCloseTo(0.5)
  expect(toScreen(small.landmarks[1], zone, 1, 1)[1]).toBeCloseTo(0.4)
})
it('a calibragem aprende a distância em que a pessoa junta as mãos', () => {
  const base = { rest: [], shut: [], flex: [] }
  expect(profileFrom(base).pairNear).toBeUndefined()
  expect(profileFrom({ ...base, near: 2.5 }).pairNear).toBeCloseTo(2.95)
  expect(profileFrom({ ...base, near: 1.2 }).pairNear).toBe(2.4)
})

// ---- inclusão de conteúdos
const GOOGLE = `<rss><channel><title>"agentes" - Google Notícias</title>${[1, 2, 3].map((n) => `<item><title>Bancos testam agentes ${n} - Jornal X</title><link>https://news.google.com/rss/articles/A${n}?oc=5</link><guid isPermaLink="false">A${n}</guid><pubDate>${new Date().toUTCString()}</pubDate><description>&lt;a href="https://news.google.com/rss/articles/A${n}"&gt;Bancos testam agentes ${n}&lt;/a&gt;&amp;nbsp;&lt;font&gt;Jornal X&lt;/font&gt;</description><source url="https://x.com">Jornal X</source></item>`).join('')}</channel></rss>`
const ARXIV = `<feed xmlns="http://www.w3.org/2005/Atom"><title>arXiv Query</title><entry><id>http://arxiv.org/abs/2612.1</id><published>${new Date().toISOString()}</published><title>Shared
 control</title><summary>We study.</summary><link href="http://arxiv.org/abs/2612.1" rel="alternate" type="text/html"/><link title="pdf" href="http://arxiv.org/pdf/2612.1" rel="related"/></entry></feed>`

it('separa vídeo, endereço e assunto no mesmo campo', () => {
  for (const u of ['https://www.youtube.com/watch?v=abcdefghijk', 'youtu.be/abcdefghijk?t=3', 'https://www.youtube.com/watch?t=2&v=abcdefghijk']) { expect(sort(u)).toBe('video'); expect(videoOf(u)).toBe('abcdefghijk') }
  for (const u of ['the-decoder.com', '@canal', 'https://ex.com/a/b?x=1', 'www.itau.com.br']) expect(sort(u)).toBe('endereco')
  for (const u of ['agentes de IA', 'robótica', 'IA', 'GPT 5.5 preço']) expect(sort(u)).toBe('assunto')
})
it('busca de notícias assina com o jornal e não repete o título', () => {
  const f = search('agentes de IA', 'pt')
  expect(f.url).toContain('q=agentes%20de%20IA%20when%3A14d&hl=pt-BR')
  expect(parse(GOOGLE, f)[0]).toMatchObject({ title: 'Bancos testam agentes 1', source: 'Jornal X', summary: '', from: f.url })
})
it('busca de artigos lê o arXiv', () => {
  const f = search('human-AI "interaction"', 'artigos')
  expect(f.url).toContain('search_query=all:human-AI+AND+all:interaction&')
  expect(parse(ARXIV, f)[0]).toMatchObject({ title: 'Shared control', url: 'http://arxiv.org/abs/2612.1', source: f.name })
})
it('inclui busca, vídeo, página e arquivos, e guarda para a próxima vez', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'maestro-')), box = join(dir, 'meus')
  mkdirSync(box); for (const n of ['a.mp4', 'b.pdf', 'c.pptx']) writeFileSync(join(box, n), 'x')
  const alone = join(dir, 'solto.pdf'); writeFileSync(alone, 'x'); writeFileSync(join(dir, 'd.key'), 'x')
  const opened = [], own = join(dir, 'Minority Desktop'), pack = join(dir, 'acervo'), binned = []
  mkdirSync(pack); writeFileSync(join(pack, 'v.mp4'), 'vv'); writeFileSync(join(pack, 'd.pdf'), 'dd')
  writeFileSync(join(pack, 'acervo.json'), JSON.stringify([{ id: 'v', file: 'v.mp4', name: 'Vídeo de exemplo' }, { id: 'd', file: 'd.pdf', name: 'Visão' }]))
  const fetch = async (u) => new Response(u.includes('news.google') ? GOOGLE : u.includes('oembed') ? '{"title":"Um vídeo","author_name":"Canal"}' : '<title>Página</title><meta property="og:image" content="/i.png">')
  const make = () => apiModule.createApi({ dir, box: own, pack, trash: async (f) => { binned.push(f); rmSync(f) }, fetch, pickFolder: async () => box, pickFiles: async () => [alone], reader: { open: (n) => opened.push(n.id) } })
  let handle = make()
  const call = async (name, body) => (await handle(new Request(`https://local/api/${name}`, body ? { method: 'POST', body: JSON.stringify(body) } : {}))).json()
  for (const f of (await call('config')).feeds) await call('feed-remove', { url: f.url })
  expect((await call('add', { text: 'agentes', where: 'pt' })).said).toBe('Busca incluída: 3 publicações recentes.')
  expect((await call('add', { text: 'agentes', where: 'pt' })).error).toContain('já está')
  expect((await call('add', { text: 'https://youtu.be/abcdefghijk' })).said).toContain('Vídeo incluído')
  expect((await call('add', { text: 'ex.com/artigo' })).said).toContain('Incluí a página')
  const news = await call('news?force=1')
  expect(news.items.map((i) => i.title)).toEqual(['Página', 'Um vídeo', 'Bancos testam agentes 1', 'Bancos testam agentes 2', 'Bancos testam agentes 3'])
  expect((await call('read', { id: 'abcdefghijk' })).open).toBe(true)
  expect(await call('drop', { paths: [box, join(dir, 'd.key')] })).toEqual({ said: '1 pasta incluída; 1 arquivo copiado para a pasta Minority Desktop; a apresentação aparece assim que ficar pronta.', library: true })
  await call('files-add', {})
  handle = make() // o app reabre
  const c = await call('config')
  expect(c.folders[0]).toMatchObject({ videos: 1, decks: 2, missing: false })
  expect(c.feeds[0]).toMatchObject({ name: 'agentes', found: 3, failed: false })
  const lib = await call('library')
  expect(lib.decks.map((d) => d.name).sort()).toEqual(['Visão', 'b', 'solto'])
  expect(lib.videos.map((d) => d.name).sort()).toEqual(['Vídeo de exemplo', 'a'])
  // Tudo é arquivo na pasta própria: o acervo do app e o que foi escolhido um a um.
  expect(existsSync(join(own, 'Apresentações', 'solto.pdf')) && existsSync(join(own, 'Vídeos', 'Vídeo de exemplo.mp4')) && existsSync(alone)).toBe(true)
  expect((await call('files-add', {})).said).toContain('já estava')
  expect(c.box).toMatchObject({ path: own, videos: 1, decks: 3 })
  const state = JSON.stringify((await call('library-state')).items)
  await call('file-remove', { file: join(own, 'Vídeos', 'Vídeo de exemplo.mp4') })
  expect(binned).toHaveLength(1)
  expect(JSON.stringify((await call('library-state')).items)).not.toBe(state)
  expect((await call('file-remove', { file: join(box, 'a.mp4') })).error).toBeTruthy() // fora da pasta própria, nada é apagado
  handle = make()
  expect((await call('config')).box.videos).toBe(0) // o que a pessoa tirou não volta sozinho
  expect((await call('pack-back', {})).box.videos).toBe(1)
})

// ---- buscador
const NEWS = (list) => `<rss><channel><title>busca</title>${list.map(([t, name, site], n) => `<item><title>${t} - ${name}</title><link>https://news.google.com/rss/articles/${name[0]}${n}</link><pubDate>${new Date(Date.now() - n * 36e5).toUTCString()}</pubDate><source url="${site}">${name}</source></item>`).join('')}</channel></rss>`
const SITE = `<rss><channel><title>Jornal B</title><item><title>Outra pauta</title><link>https://b.com/1</link><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`
it('busca um assunto, junta por fonte e segue a fonte inteira, não só a notícia', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'maestro-')), asked = []
  const fetch = async (u) => {
    asked.push(u)
    if (u.includes('arxiv')) return new Response(ARXIV.replace('</summary>', '</summary><arxiv:primary_category term="cs.HC"/>'))
    if (u.includes('site%3Aa.com')) return new Response(NEWS([['Qualquer tema', 'Jornal A', 'https://www.a.com']]))
    if (u.includes('hl=pt-BR')) return new Response(NEWS([['Agentes um', 'Jornal B', 'https://b.com'], ['Agentes dois', 'Jornal A', 'https://www.a.com'], ['Agentes três', 'Jornal A', 'https://www.a.com']]))
    if (u === 'https://b.com/') return new Response('<link rel="alternate" type="application/rss+xml" href="/rss">')
    if (u === 'https://b.com/rss') return new Response(SITE)
    if (u === 'https://a.com/') return new Response('<title>A</title>')
    return new Response('', { status: 500 })
  }
  const handle = apiModule.createApi({ dir, box: join(dir, 'meus'), pack: dir, fetch, reader: {} })
  const call = async (name, body = {}) => (await handle(new Request(`https://local/api/${name}`, { method: 'POST', body: JSON.stringify(body) }))).json()
  const start = await call('find-clear')
  for (const f of start.feeds) await call('feed-remove', { url: f.url })
  let v = await call('find', { text: 'agentes' })
  expect(v.said).toBe('4 resultados em 3 fontes. Parte das buscas não respondeu.')
  expect(v.feeds).toHaveLength(0) // buscar não inclui nada
  expect(v.results.sources.map((s) => [s.key, s.name, s.count])).toEqual([['a.com', 'Jornal A', 2], expect.any(Array), expect.any(Array)])
  expect(v.results.sources.map((s) => s.name).sort()).toEqual(['Jornal A', 'Jornal B', 'arXiv: Interação humano-computador'])
  v = await call('follow', { key: 'b.com' }) // o site tem lista própria
  expect(v.feeds[0]).toMatchObject({ name: 'Jornal B', url: 'https://b.com/rss', key: 'b.com', found: 1 })
  v = await call('follow', { key: 'a.com' }) // sem lista, vira busca só naquele site
  expect(decodeURIComponent(v.feeds[0].url)).toContain('q=site:a.com when:14d')
  expect(v.results.sources.find((s) => s.key === 'a.com').all).toBe(true)
  expect((await call('follow', { key: 'a.com' })).error).toContain('já segue')
  v = await call('follow', { key: 'arxiv:cs.HC', only: true })
  expect(v.feeds[0].url).toContain('search_query=cat:cs.HC+AND+all:agentes&')
  v = await call('pin', { id: v.results.sources[0].items[0].id })
  expect(v.pins).toHaveLength(1)
  v = await call('follow-topic')
  expect(v.results.subject).toBe(true)
  expect(v.feeds.filter((f) => f.name === 'agentes').map((f) => f.search).sort()).toEqual(['artigos', 'pt'])
  const news = await (await handle(new Request('https://local/api/news?force=1'))).json()
  expect(news.items.map((i) => i.title)).toContain('Outra pauta')
})

it('ajustes de versões antigas: arquivos soltos entram na pasta e o acervo desligado continua fora', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'maestro-')), pack = join(dir, 'acervo'), own = join(dir, 'app'), old = join(dir, 'antigo.pdf')
  mkdirSync(pack); writeFileSync(join(pack, 'v.mp4'), 'v'); writeFileSync(join(pack, 'acervo.json'), '[{"id":"v","file":"v.mp4","name":"V"}]'); writeFileSync(old, 'x')
  writeFileSync(join(dir, 'fontes.json'), JSON.stringify({ feeds: [], folders: [], files: [old, join(dir, 'sumiu.pdf')], pack: false }))
  const handle = apiModule.createApi({ dir, box: own, pack, reader: {} })
  const c = await (await handle(new Request('https://local/api/config'))).json()
  expect(c.box).toMatchObject({ videos: 0, decks: 1 })
  mkdirSync(join(own, 'Vídeos', 'mais')); writeFileSync(join(own, 'Vídeos', 'mais', 'novo.mp4'), 'x') // posto pelo Finder
  expect((await (await handle(new Request('https://local/api/library'))).json()).videos).toHaveLength(1)
})

it('o nome é o do arquivo, pode mudar só no app, e todo arquivo tem prévia', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nomes-')), own = join(dir, 'Minority Desktop'), other = join(dir, 'outra')
  mkdirSync(join(own, 'Vídeos'), { recursive: true }); mkdirSync(join(own, 'Apresentações')); mkdirSync(other)
  for (let i = 1; i <= 16; i++) writeFileSync(join(own, 'Vídeos', `meu_video-final-${i}.mp4`), 'x')
  for (let i = 1; i <= 10; i++) writeFileSync(join(own, 'Apresentações', `plano_v${i}.pdf`), 'x')
  writeFileSync(join(other, 'fora.pdf'), 'x')
  const make = () => apiModule.createApi({ dir, box: own, pack: join(dir, 'nada'), trash: async (f) => rmSync(f), fetch: async () => new Response(''), pickFolder: async () => other, reader: {} })
  let handle = make()
  const call = async (name, body) => (await handle(new Request(`https://local/api/${name}`, body ? { method: 'POST', body: JSON.stringify(body) } : {}))).json()
  const c = await call('folder-add', {})
  expect(c.box.files.map((f) => f.name)).toContain('meu_video-final-3')
  expect(c.folders[0].files).toMatchObject([{ name: 'fora', file: 'fora', kind: 'PDF' }])
  const lib = await call('library'), shown = [...lib.videos, ...lib.decks].map((f) => f.path)
  expect(shown).toHaveLength(22)
  for (const f of [...c.box.files, ...c.folders[0].files]) {
    const one = await call('library-one', { path: f.path }), v = one.video ?? one.deck
    expect(v.name).toBe(f.name)
    expect((await handle(new Request(`https://local/${v.src}`))).status).toBe(200)
  }
  // Um arquivo já aberto continua no mesmo endereço quando outro chega.
  const first = lib.videos[0]
  writeFileSync(join(own, 'Vídeos', 'novo.mp4'), 'x')
  expect((await call('library')).videos.find((v) => v.path === first.path)?.src ?? first.src).toBe(first.src)
  const before = (await call('library-state')).items.map((i) => i.key).join()
  await call('file-name', { file: first.path, name: '  Abertura   do evento ' })
  expect((await call('library-state')).items.map((i) => i.key).join()).not.toBe(before)
  handle = make() // o app reabre
  expect((await call('config')).box.files.find((f) => f.path === first.path)).toMatchObject({ name: 'Abertura do evento', file: first.name })
  expect(existsSync(first.path)).toBe(true)
  await call('file-name', { file: first.path })
  expect((await call('config')).box.files.find((f) => f.path === first.path).name).toBe(first.name)
  expect((await call('library-one', { path: '/etc/passwd' })).error).toContain('não está')
})

it('um canal é diferente de uma palavra: traz só o que ele publica, inteiro ou só com certas palavras', async () => {
  const id = `UC${'a'.repeat(22)}`, chan = `https://www.youtube.com/feeds/videos.xml?channel_id=${id}`, opened = []
  const film = (v, title) => `<entry><yt:videoId>${v.padEnd(11, 'x')}</yt:videoId><title>${title}</title><link rel="alternate" href="https://www.youtube.com/watch?v=${v.padEnd(11, 'x')}"/><published>${new Date().toISOString()}</published></entry>`
  const fetch = async (u) => {
    if (u === 'https://www.youtube.com/@acmelabs') return new Response(`<html>"externalId":"${id}"</html>`)
    if (u === chan) return new Response(`<feed><title>Acme Labs</title>${film('a', 'Agents at work')}${film('b', 'A day at the office')}${film('c', 'Robôs na fábrica')}</feed>`)
    if (u.includes('hl=pt-BR')) return new Response(NEWS([['Acme Labs demite', 'Jornal B', 'https://b.com']]))
    return new Response('', { status: 500 })
  }
  const dir = mkdtempSync(join(tmpdir(), 'maestro-'))
  const handle = apiModule.createApi({ dir, box: join(dir, 'meus'), pack: dir, fetch, reader: {}, open: (u) => opened.push(u) })
  const call = async (name, body = {}) => (await handle(new Request(`https://local/api/${name}`, { method: 'POST', body: JSON.stringify(body) }))).json()
  for (const f of (await call('find-clear')).feeds) await call('feed-remove', { url: f.url })
  let v = await call('find', { text: 'Acme Labs' })
  // O canal com esse nome vem antes, e quem só cita o nome vem à parte.
  expect(v.results.sources.map((s) => [s.name, s.type, s.count, s.topical])).toEqual([['Acme Labs', 'Canal do YouTube', 3, false], ['Jornal B', 'Notícias', 1, true]])
  v = await call('follow', { key: chan })
  expect(v.feeds[0]).toMatchObject({ name: 'Acme Labs', url: chan, found: 3 })
  await call('feed-weight', { url: chan, weight: 1 })
  v = await call('feed-words', { url: chan, words: 'agents, robo' })
  expect(v.feeds[0]).toMatchObject({ words: ['agents', 'robo'], found: 2, taste: { weight: 1 } })
  expect((await (await handle(new Request('https://local/api/news'))).json()).items.map((i) => i.title).sort()).toEqual(['Agents at work', 'Robôs na fábrica'])
  await call('find', { text: 'Acme Labs' })
  v = await call('follow', { key: chan }) // seguir o canal tira o filtro
  expect(v.feeds[0].words).toBeUndefined()
  await call('feed-words', { url: chan, words: 'agents' })
  expect((await call('feed-words', { url: chan, words: '' })).feeds[0].words).toBeUndefined()
  await call('feed-open', { url: chan }); await call('feed-open', { url: 'https://outro.com' })
  expect(opened).toEqual([`https://www.youtube.com/channel/${id}`])
  // Uma busca troca de palavras no mesmo lugar, com a prioridade dela.
  await call('add', { text: 'Acme Labs', where: 'pt' })
  const busca = (await call('find-clear')).feeds[0]
  await call('feed-weight', { url: busca.url, weight: -1 })
  v = await call('feed-words', { url: busca.url, words: 'Acme robôs' })
  expect(v.feeds[0]).toMatchObject({ name: 'Acme robôs', search: 'pt', taste: { weight: -1 } })
  expect(v.moved).toBe(v.feeds[0].url)
  expect((await call('feed-words', { url: v.moved, words: ' ' })).error).toContain('pelo menos uma palavra')
})

it('o período vale para todas as fontes, e uma fonte pode ter o seu', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'maestro-')), day = 864e5, at = (d) => new Date(Date.now() - d * day).toUTCString()
  const rss = (n) => `<rss><channel><title>${n}</title>${[0.5, 1.5, 6, 20].map((d) => `<item><title>${n} ${d}</title><link>https://${n}.com/${d}</link><pubDate>${at(d)}</pubDate></item>`).join('')}</channel></rss>`
  const handle = apiModule.createApi({ dir, box: join(dir, 'x'), pack: join(dir, 'y'), trash: async () => {}, fetch: async (u) => new Response(rss(new URL(u).hostname.split('.')[0])), pickFolder: async () => null, pickFiles: async () => [], reader: { open() {} } })
  const call = async (name, body) => (await handle(new Request(`https://local/api/${name}`, body ? { method: 'POST', body: JSON.stringify(body) } : {}))).json()
  for (const f of (await call('config')).feeds) await call('feed-remove', { url: f.url })
  await call('add', { text: 'https://um.com/rss' }); await call('add', { text: 'https://dois.com/rss' })
  const titles = async () => (await call('news?force=1')).items.map((i) => i.title).sort()
  expect((await call('config')).days).toBe(1)
  expect(await titles()).toEqual(['dois 0.5', 'um 0.5'])
  const url = (await call('config')).feeds.find((f) => f.url.includes('dois')).url
  await call('news-days', { url, days: 7 })
  expect(await titles()).toEqual(['dois 0.5', 'dois 1.5', 'dois 6', 'um 0.5'])
  await call('news-days', { days: 2 })
  expect(await titles()).toEqual(['dois 0.5', 'dois 1.5', 'dois 6', 'um 0.5', 'um 1.5'])
  const { feeds } = await call('news-days', { url })
  expect(feeds.find((f) => f.url === url)).toMatchObject({ found: 2 })
  expect((await call('news-days', { days: 4 })).error).toContain('não existe')
})

it('o canal de um @nome é o da página, não o primeiro que ela cita', async () => {
  const mine = 'UCbbbbbbbbbbbbbbbbbbbbbb', other = 'UCcccccccccccccccccccccc', asked = []
  const get = async (u) => { asked.push(u); return u.includes('feeds/videos.xml') ? YT : `"channelId":"${other}" "channelId":"${mine}" "externalId":"${mine}"` }
  await discover('@ana', get)
  expect(asked.at(-1)).toContain(mine)
})
