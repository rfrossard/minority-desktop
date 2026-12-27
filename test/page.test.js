import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import { centered, digest, fromModel, message, themes } from '../src/digest.js'
import { lines, settle } from '../src/page.js'
const { createAi } = createRequire(import.meta.url)('../electron/ai.cjs')
const { share } = createRequire(import.meta.url)('../electron/whatsapp.cjs')

const title = 'Orbita lança robô que organiza armazéns'
const text = `A Orbita apresentou nesta terça o robô Lume, que organiza armazéns sem ajuda de operadores humanos.
O robô Lume usa câmeras de profundidade para reconhecer caixas, e a Orbita diz que ele acerta 97% das tentativas.
Segundo a empresa, os primeiros armazéns a receber o Lume ficam em Recife e em Campinas, no começo do ano que vem.
Sindicatos pediram que a Orbita explique o que acontece com os operadores que hoje fazem esse trabalho nos armazéns.
As câmeras de profundidade vêm da fornecedora Prisma, que também atende montadoras de carros na região Sul.`

describe('verso da notícia', () => {
  it('escolhe frases do próprio texto, na ordem em que aparecem', () => {
    const { tldr, thin } = digest({ title, text })
    expect(tldr).toHaveLength(3)
    const at = tldr.map((t) => text.indexOf(t.replace(/…$/, '')))
    expect(at.every((v) => v >= 0)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    expect(thin).toBe(false)
  })
  it('acha os temas sem palavras vazias nem expressões que só estão no título', () => {
    const names = themes(title, text).map((t) => t.name)
    expect(names).toContain('Orbita')
    expect(names.join(' ')).toMatch(/Lume/)
    expect(names.some((n) => /^(que|para|como|Segundo)$/i.test(n))).toBe(false)
    expect(themes('Um título qualquer inventado', text).some((t) => /inventado/.test(t.name))).toBe(false)
  })
  it('liga só o que aparece junto e deixa o principal no meio', () => {
    const d = digest({ title, text })
    expect(d.nodes.length).toBeGreaterThan(2)
    expect(d.links.every((l) => d.nodes[l.from] && d.nodes[l.to])).toBe(true)
    expect(centered(['a', 'b', 'c', 'd'], [{ from: 1, to: 2 }, { from: 2, to: 0 }])).toEqual({ nodes: ['c', 'a', 'b'], links: [{ from: 2, to: 0 }, { from: 0, to: 1 }] })
  })
  it('sem texto, usa a chamada; sem nada, fica vazio', () => {
    expect(digest({ title, text: '', summary: 'Uma chamada.' }).tldr).toEqual(['Uma chamada.'])
    expect(digest({ title: '', text: '' })).toMatchObject({ tldr: [], nodes: [], links: [] })
  })
  it('para sempre de frente: volta se girou pouco, vira se girou bastante', () => {
    expect(settle(0, 30)).toBe(0)
    expect(settle(0, 70)).toBe(180)
    expect(settle(0, -70)).toBe(-180)
    expect(settle(180, 120)).toBe(0)
    expect(settle(180, 200)).toBe(180)
    expect(settle(0, 400) % 180).toBe(0)
  })
  it('quebra nomes longos em até duas linhas', () => {
    expect(lines('câmeras de profundidade')).toHaveLength(2)
    expect(lines('Lume')).toEqual(['Lume'])
  })
})

describe('resumo pelo modelo local', () => {
  it('só aceita o que tem a forma certa', () => {
    expect(fromModel({ tldr: ['Um.', 3], temas: ['x'], diagrama: { partes: ['A', 'B'], ligacoes: [{ de: 'A', acao: 'compra', para: 'B' }, { de: 'A', acao: 'x', para: 'Z' }] } })).toEqual({ title: '', tldr: ['Um.'], themes: ['x'], nodes: ['A', 'B'], links: [{ from: 0, to: 1, text: 'compra' }] })
    expect(fromModel({ tldr: 'não' })).toBeNull()
    expect(fromModel(null)).toBeNull()
  })
  it('fala só com este computador e ignora modelos da nuvem', async () => {
    const calls = []
    const ai = createAi(async (url, o) => { calls.push([url, o]); return { ok: true, json: async () => (url.endsWith('tags') ? { models: [{ name: 'qwen3:8b', size: 5e9 }, { name: 'x:cloud', size: 5e9 }, { name: 'nomic-embed-text', size: 5e8 }] } : { message: { content: '{"tldr":["a"]}' } }) } })
    expect(await ai.models()).toEqual(['qwen3:8b'])
    expect(await ai.digest('qwen3:8b', 't', 'texto')).toEqual({ tldr: ['a'] })
    expect(calls.every(([u]) => u.startsWith('http://127.0.0.1:11434/'))).toBe(true)
    expect(JSON.parse(calls[1][1].body)).toMatchObject({ model: 'qwen3:8b', stream: false, format: { type: 'object' } })
  })
  it('sem o Ollama aberto, segue sem modelo', async () => { expect(await createAi(async () => { throw new Error('fechado') }).models()).toEqual([]) })
})

describe('WhatsApp', () => {
  const at = 'https://web.whatsapp.com/send?text='
  it('usa a aba aberta, com o texto como argumento e nunca dentro do script', async () => {
    const calls = [], opened = []
    const exec = async (cmd, args) => { calls.push([cmd, args]); return /pgrep/.test(cmd) ? (args[1] === 'Google Chrome' ? '123' : null) : 'aba' }
    expect(await share('oi "x" & y', (u) => opened.push(u), '', 'darwin', exec)).toBe('aba')
    const script = calls.find(([c]) => /osascript/.test(c))[1]
    expect(script[2]).toBe(at + encodeURIComponent('oi "x" & y'))
    expect(script[1]).not.toContain('oi')
    expect(opened).toEqual([])
  })
  it('sem aba ou sem permissão, abre uma nova', async () => {
    const opened = []
    expect(await share('oi', (u) => opened.push(u), '', 'darwin', async (cmd) => (/pgrep/.test(cmd) ? '1' : null))).toBe('nova')
    expect(opened).toEqual([`${at}oi`])
  })
  it('com destinatário, abre a conversa dele', async () => {
    const opened = []
    await share('oi', (u) => opened.push(u), '5511912345678', 'linux')
    expect(opened).toEqual(['https://web.whatsapp.com/send?phone=5511912345678&text=oi'])
  })
  it('a mensagem tem título, resumo e link', () => { expect(message({ title: 'T*', url: 'https://a.b/c', tldr: ['um', 'dois'] })).toBe('*T*\n\n• um\n• dois\n\nhttps://a.b/c') })
})
