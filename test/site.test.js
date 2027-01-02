import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createServer } from '../server/app.js'
import { fetchPublic, isPublic } from '../server/busca.js'
import { folderStore } from '../server/guarda.js'
import { sha } from '../server/senha.js'

const HOST = 'http://site.teste', CODE = 'codigo-do-dono', PASS = 'uma senha comprida'
let dir, handle, time
beforeEach(() => { dir = mkdtempSync(path.join(tmpdir(), 'site-')); time = Date.now(); handle = createServer({ store: folderStore(dir), adminHash: sha(CODE), now: () => time, ask: async () => ({ status: 200, headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }), body: Buffer.from('<p>oi') }) }) })
afterEach(() => rmSync(dir, { recursive: true, force: true }))

/** Um navegador: guarda a própria sessão. */
function visitor() {
  let cookie = ''
  const go = async (name, body, { headers = {}, method } = {}) => {
    const post = body !== undefined
    const r = await handle(new Request(`${HOST}/api/${name}`, { method: method ?? (post ? 'POST' : 'GET'), headers: { cookie, host: 'site.teste', ...(post && { origin: HOST, 'content-type': 'application/json' }), ...headers }, ...(post && { body: method === 'PUT' ? body : JSON.stringify(body) }) }))
    const set = r.headers.get('set-cookie')
    if (set) cookie = set.split(';')[0]
    return { status: r.status, headers: r.headers, ...(/json/.test(r.headers.get('content-type')) ? await r.json() : { text: await r.text() }) }
  }
  return { go, get cookie() { return cookie }, set cookie(v) { cookie = v } }
}
const join = (v, nome, more = {}) => v.go('criar', { nome, email: `${nome}@exemplo.com`, senha: PASS, ...more })
async function crew() {
  const boss = visitor(), ana = visitor(), rui = visitor()
  await join(boss, 'dono', { codigo: CODE }); await join(ana, 'ana'); await join(rui, 'rui')
  for (const u of (await boss.go('usuarios')).usuarios.filter((u) => !u.admin)) await boss.go('usuario', { chave: u.chave, fazer: 'aprovar' })
  return { boss, ana, rui }
}
async function send(v, nome, text) {
  const { id } = await v.go('enviar', { nome, tamanho: text.length, data: 1 })
  await v.go(`receber?id=${id}`, text, { method: 'PUT' })
  return (await v.go('chegou', { id })).arquivo
}

describe('contas', () => {
  it('conta nova espera aprovação; o link de administrador vale uma vez', async () => {
    const boss = visitor(), ana = visitor()
    expect((await join(visitor(), 'falso', { codigo: 'outro' })).status).toBe(403)
    expect((await join(boss, 'dono', { codigo: CODE })).conta).toMatchObject({ admin: true, estado: 'ativa' })
    expect((await join(visitor(), 'outro', { codigo: CODE })).status).toBe(403)
    expect((await join(ana, 'ana')).conta).toMatchObject({ admin: false, estado: 'espera' })
    expect((await ana.go('enviar', { nome: 'a.pdf', tamanho: 3 })).status).toBe(403)
    expect((await ana.go('usuarios')).status).toBe(403)
    expect((await visitor().go('usuarios')).status).toBe(401)
    const list = (await boss.go('usuarios')).usuarios
    expect(list.map((u) => u.nome)).toEqual(['ana', 'dono'])
    expect(JSON.stringify(list)).not.toMatch(/senha|versao/)
  })
  it('entra só com a senha certa, e a sessão não pode ser forjada', async () => {
    const { ana } = await crew(), v = visitor()
    expect((await v.go('entrar', { email: 'ana@exemplo.com', senha: 'errada demais' })).status).toBe(401)
    expect((await v.go('entrar', { email: 'ninguem@exemplo.com', senha: PASS })).status).toBe(401)
    expect((await v.go('entrar', { email: ' ANA@exemplo.com', senha: PASS })).conta.nome).toBe('ana')
    const [t, mark] = ana.cookie.slice(7).split('.'), d = JSON.parse(Buffer.from(t, 'base64url'))
    v.cookie = `sessao=${Buffer.from(JSON.stringify({ ...d, chave: sha('dono@exemplo.com') })).toString('base64url')}.${mark}`
    expect((await v.go('eu')).conta).toBe(null)
    expect((await join(visitor(), 'ana')).status).toBe(409)
  })
  it('bloquear, trocar a senha e o link de senha nova encerram as sessões', async () => {
    const { boss, ana } = await crew(), key = sha('ana@exemplo.com'), other = visitor()
    await other.go('entrar', { email: 'ana@exemplo.com', senha: PASS })
    expect((await ana.go('senha', { atual: 'não é esta', nova: 'outra senha longa' })).status).toBe(401)
    expect((await ana.go('senha', { atual: PASS, nova: 'outra senha longa' })).status).toBe(200)
    expect((await ana.go('eu')).conta.nome).toBe('ana')
    expect((await other.go('eu')).conta).toBe(null)
    const { link } = await boss.go('usuario', { chave: key, fazer: 'link' })
    expect((await other.go('trocar', { link: `${key}.errado`, nova: 'terceira senha' })).status).toBe(403)
    expect((await other.go('trocar', { link, nova: 'terceira senha' })).conta.nome).toBe('ana')
    expect((await other.go('trocar', { link, nova: 'quarta senha x' })).status).toBe(403)
    await boss.go('usuario', { chave: key, fazer: 'bloquear' })
    expect((await other.go('eu')).conta).toBe(null)
    expect((await other.go('entrar', { email: 'ana@exemplo.com', senha: 'terceira senha' })).status).toBe(403)
  })
  it('recusa pedidos de outro site e muitas tentativas de senha', async () => {
    const { ana } = await crew(), v = visitor()
    expect((await ana.go('sair', {}, { headers: { origin: 'https://outro.site' } })).status).toBe(403)
    expect((await ana.go('apagar', { id: 'x' }, { headers: { 'content-type': 'text/plain' } })).status).toBe(403)
    let last
    for (let i = 0; i < 13; i++) last = await v.go('entrar', { email: 'ana@exemplo.com', senha: 'chute qualquer' })
    expect(last.status).toBe(429)
    time += 16 * 60000
    expect((await v.go('entrar', { email: 'ana@exemplo.com', senha: PASS })).status).toBe(200)
  })
})

describe('arquivos', () => {
  it('cada conta só vê e só alcança os seus', async () => {
    const { boss, ana, rui } = await crew(), f = await send(ana, 'plano.pdf', 'conteudo')
    expect((await ana.go('eu')).arquivos.map((x) => x.nome)).toEqual(['plano.pdf'])
    expect((await ana.go(`arquivo?id=${f.id}`)).text).toBe('conteudo')
    const part = await ana.go(`arquivo?id=${f.id}`, undefined, { headers: { range: 'bytes=0-2' } })
    expect([part.status, part.text, part.headers.get('content-type')]).toEqual([206, 'con', 'application/pdf'])
    for (const v of [boss, rui]) { expect((await v.go('eu')).arquivos).toEqual([]); expect((await v.go(`arquivo?id=${f.id}`)).status).toBe(404); await v.go('apagar', { id: f.id }) }
    expect((await visitor().go(`arquivo?id=${f.id}`)).status).toBe(401)
    expect((await ana.go(`arquivo?id=../../contas/${sha('dono@exemplo.com')}.json`)).status).toBe(404)
    expect((await ana.go(`arquivo?id=${f.id}`)).status).toBe(200)
  })
  it('respeita tipo, tamanho e espaço da conta', async () => {
    const { boss, ana } = await crew(), MB = 1048576
    expect((await ana.go('enviar', { nome: 'x.html', tamanho: 10 })).status).toBe(415)
    expect((await ana.go('enviar', { nome: 'x.mp4', tamanho: 101 * MB })).status).toBe(413)
    expect((await ana.go('enviar', { nome: 'a.mp4', tamanho: 90 * MB })).status).toBe(200)
    expect((await ana.go('enviar', { nome: 'b.mp4', tamanho: 90 * MB })).status).toBe(413)
    await boss.go('usuario', { chave: sha('ana@exemplo.com'), fazer: 'cota', cota: 200 })
    expect((await ana.go('enviar', { nome: 'b.mp4', tamanho: 90 * MB })).status).toBe(200)
    // O que foi reservado e nunca chegou libera o espaço depois de algumas horas.
    expect((await ana.go('eu')).arquivos).toEqual([])
    time += 4 * 36e5
    await ana.go('enviar', { nome: 'c.pdf', tamanho: 5 })
    expect((await ana.go('eu')).conta.usado).toBe(5)
  })
  it('dois envios ao mesmo tempo não se perdem; apagar a conta leva tudo', async () => {
    const { ana } = await crew()
    await Promise.all(['a.pdf', 'b.pdf', 'c.pdf'].map((n) => send(ana, n, n)))
    expect((await ana.go('eu')).arquivos.map((f) => f.nome).sort()).toEqual(['a.pdf', 'b.pdf', 'c.pdf'])
    await ana.go('ajustes', { fontes: { days: 3 } })
    expect((await ana.go('eu')).ajustes.fontes).toEqual({ days: 3 })
    const store = folderStore(dir), { id } = (await ana.go('eu')).conta
    expect((await ana.go('apagar-conta', { senha: 'errada mesmo' })).status).toBe(401)
    expect((await ana.go('apagar-conta', { senha: PASS })).status).toBe(200)
    expect((await store.names('')).filter((n) => n.includes(id) || n.includes(sha('ana@exemplo.com')))).toEqual([])
    expect((await ana.go('eu')).conta).toBe(null)
  })
})

describe('leitura de fontes', () => {
  it('visitante só lê as fontes do app; quem tem conta lê sites públicos, nunca a rede interna', async () => {
    const { ana } = await crew(), v = visitor(), at = (u) => `buscar?u=${encodeURIComponent(u)}`
    expect((await v.go(at('https://openai.com/news/rss.xml'))).headers.get('content-type')).toBe('text/plain; charset=utf-8')
    expect((await v.go(at('https://blog.exemplo.com/'))).status).toBe(403)
    expect((await ana.go(at('https://blog.exemplo.com/'))).text).toBe('<p>oi')
    for (const u of ['http://x.com:8080/', 'https://127.0.0.1/', 'https://[::1]/', 'https://localhost/', 'https://a.internal/', 'https://u:p@x.com/', 'file:///etc/passwd', 'https://x.com:8443/']) expect((await ana.go(at(u))).status, u).toBe(403)
  })
  it('imagens saem menores; só o que é de todos fica na rede da Vercel; sair limpa o navegador', async () => {
    const big = await sharp({ create: { width: 2400, height: 1200, channels: 3, background: '#135', noise: { type: 'gaussian', mean: 120, sigma: 40 } } }).png().toBuffer()
    handle = createServer({ store: folderStore(dir), adminHash: sha(CODE), now: () => time, ask: async () => ({ status: 200, headers: new Headers({ 'content-type': 'image/png' }), body: big }) })
    const { ana } = await crew(), at = (host) => `buscar?como=imagem&u=${encodeURIComponent(`https://${host}/a.png`)}`
    const r = await handle(new Request(`${HOST}/api/${at('the-decoder.com')}`)), size = await sharp(Buffer.from(await r.arrayBuffer())).metadata()
    expect([r.headers.get('content-type'), size.format, size.width, size.height]).toEqual(['image/webp', 'webp', 960, 480])
    expect((await ana.go(at('the-decoder.com'))).headers.get('cache-control')).toMatch(/^public, .*s-maxage/)
    expect((await ana.go(at('blog.exemplo.com'))).headers.get('cache-control')).toMatch(/^private, (?!.*s-maxage)/)
    expect((await ana.go(`arquivo?id=${(await send(ana, 'a.pdf', 'x')).id}`)).headers.get('cache-control')).toMatch(/^private/)
    expect((await ana.go('sair', {})).headers.get('clear-site-data')).toBe('"cache"')
  })
  it('confere também o destino de um desvio e o endereço de rede', async () => {
    const to = (location) => async (url) => (url.hostname === 'x.com' ? { status: 302, headers: new Headers({ location }) } : { status: 200, headers: new Headers({ 'content-type': 'text/xml' }), body: Buffer.from('a') })
    expect(await fetchPublic('https://x.com/', 'texto', true, to('https://169.254.169.254/latest'))).toBe(null)
    expect((await fetchPublic('https://x.com/', 'texto', true, to('https://y.com/'))).status).toBe(200)
    for (const ip of ['10.1.2.3', '127.0.0.1', '169.254.169.254', '192.168.0.1', '172.20.0.1', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1', '64:ff9b::a00:1', '2002:a00:1::', '0.0.0.0']) expect(isPublic(ip), ip).toBe(false)
    for (const ip of ['8.8.8.8', '2607:f8b0:4005:80a::200e']) expect(isPublic(ip), ip).toBe(true)
  })
})
