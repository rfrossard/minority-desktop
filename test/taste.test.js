import { expect, it } from 'vitest'
import tasteModule from '../electron/taste.cjs'
import feeds from '../electron/feeds.cjs'
import { digest } from '../src/digest.js'
import aiModule from '../electron/ai.cjs'

const now = Date.now(), H = 36e5
const item = (id, from, title, h = 1, kind = 'texto') => ({ id, url: `https://e/${id}`, from, source: from, title, date: now - h * H, kind })
const make = (saved = {}) => { let kept = saved; const t = tasteModule.createTaste(saved, (s) => (kept = JSON.parse(JSON.stringify(s)))); return { t, get kept() { return kept } } }
const TITLES = ['Robôs na fábrica', 'Agentes de IA no banco', 'Novo chip da Nvidia', 'Regulação na Europa', 'Modelos abertos em alta']
const pool = [...'ABCD'].flatMap((f) => TITLES.map((t, i) => item(f + i, f, `${t} ${f.repeat(4)}`, i * 5 + f.charCodeAt(0) - 64)))
const mix = (t, o) => feeds.mix(pool, { count: 8, each: 2, now, taste: t, ...o })

it('sem votos, nada muda na escolha', () => {
  expect(mix(make().t)).toEqual(feeds.mix(pool, { count: 8, each: 2, now }))
})
it('a fonte de que a pessoa gosta ocupa mais lugares e a recusada, menos, mas sem sumir', () => {
  const { t } = make(), n = (f) => mix(t).filter((i) => i.from === f).length, before = [n('D'), n('A')]
  for (let i = 0; i < 5; i++) { t.vote(item(`x${i}`, 'D', `Tema ${'abcde'[i]}lfa`), 1); t.vote(item(`y${i}`, 'A', `Outro ${'abcde'[i]}eta`), -1) }
  expect(before).toEqual([2, 2]); expect(n('D')).toBeGreaterThan(2); expect(n('A')).toBeLessThan(2); expect(n('A')).toBeGreaterThan(0)
  expect(mix(t)).toHaveLength(8)
})
it('o assunto vale em qualquer fonte, a notícia recusada sai e o motivo aparece', () => {
  const { t } = make()
  for (const f of ['X', 'Y', 'Z']) t.vote(item(`v${f}`, f, `Agentes de IA mudam ${f}`), 1)
  t.vote(pool.find((i) => i.id === 'B2'), -1)
  const r = mix(t)
  expect(r.slice(0, 3).every((i) => /Agentes/.test(i.title))).toBe(true); expect(r[0].why).toBe('Você gosta de Agentes de IA')
  expect(r.some((i) => i.id === 'B2')).toBe(false)
  expect(r.filter((i) => i.why === 'Para variar').length).toBeGreaterThanOrEqual(1)
  expect(t.topics().likes[0].label).toMatch(/Agentes/i)
  t.drop(t.topics().likes[0].key); expect(t.topics().likes.some((l) => /agentes/i.test(l.label))).toBe(false)
})
it('votar igual de novo desfaz, votos antigos perdem força e tudo fica guardado', () => {
  const m = make(), a = item('a', 'A', 'Robôs humanoides')
  expect(m.t.vote(a, 1)).toBe(1); expect(m.t.vote(a, 1)).toBe(0); expect(m.t.vote(a, -1)).toBe(-1)
  expect(make(m.kept).t.voteOf('a')).toBe(-1)
  const old = make({ votes: [{ ...a, v: 1, at: now - 120 * 864e5 }] }).t, fresh = make({ votes: [{ ...a, v: 1, at: now }] }).t
  expect(old.score(a).value).toBeLessThan(fresh.score(a).value / 2)
  m.t.reset(); expect(m.t.any).toBe(false)
})
it('a prioridade escolhida à mão vale mais que um voto, e abrir conta pouco', () => {
  const { t } = make()
  t.open(item('o', 'B', 'Qualquer coisa')); expect(t.score(item('p', 'B', 'Nada')).value).toBeLessThan(0.15)
  t.weigh('C', 1); expect(t.score(item('q', 'C', 'Nada'))).toMatchObject({ why: 'Fonte que você priorizou' }); expect(mix(t).filter((i) => i.from === 'C').length).toBe(3)
})
it('o jeito do resumo muda o tamanho e chega ao modelo', async () => {
  const text = ['Pesquisadores suecos treinaram robôs cirúrgicos durante quatro invernos seguidos.', 'Bancos asiáticos trocaram planilhas antigas por assistentes digitais mais baratos.', 'Escolas rurais receberam tablets solares capazes de funcionar longe da rede elétrica.', 'Uma frota de satélites pequenos mapeou queimadas amazônicas em tempo quase real.', 'Hospitais franceses reduziram filas noturnas usando triagem automática por voz.', 'Montadoras alemãs testaram caminhões autônomos entre portos movimentados do norte.', 'Agricultores indianos economizaram água com sensores enterrados perto das raízes.'].join('\n')
  const n = (style) => digest({ title: 'Estudos', text }, style).tldr.length
  expect([n(), n({ size: -2 }), n({ size: 2 })]).toEqual([3, 1, 5])
  expect(digest({ title: 'Estudos', text }, { size: -2, likes: ['satélites'] }).tldr[0]).toContain('satélites')
  let sent; const ai = aiModule.createAi(async (_u, o) => { sent = JSON.parse(o.body); return new Response('{"message":{"content":"{}"}}') })
  await ai.digest('m', 't', 'x', 'pt', { size: -1, level: 1, likes: ['robôs'], good: ['Um exemplo'] })
  expect(sent.messages[0].content).toMatch(/2 frases curtas[\s\S]*especialistas[\s\S]*robôs[\s\S]*«Um exemplo»/)
  const { t } = make(); for (let i = 0; i < 5; i++) t.setStyle({ size: t.style.size + 1 }); expect(t.style).toEqual({ size: 2, level: 0 })
})
it('gostar de um canal não prioriza o que só cita o nome dele', () => {
  const chan = 'https://www.youtube.com/feeds/videos.xml?channel_id=UCx', t = tasteModule.createTaste({}, () => {})
  for (let n = 0; n < 5; n++) t.vote({ id: `v${n}`, title: `Anthropic apresenta novidade ${n}`, source: 'Anthropic', from: chan }, 1)
  t.weigh(chan, 1)
  expect(t.score({ id: 'x', title: 'Outro vídeo', source: 'Anthropic', from: chan }).value).toBeGreaterThan(0.8)
  expect(t.score({ id: 'y', title: 'Anthropic na justiça', source: 'Jornal', from: 'https://j.com' }).value).toBeLessThan(0.1)
  expect(t.topics().likes.map((l) => l.label)).not.toContain('Anthropic')
})
