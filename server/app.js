// O servidor do site: contas, arquivos de cada pessoa e leitura das fontes. A imagem da câmera nunca passa por aqui.
import { createHash } from 'node:crypto'
import { Conflict } from './guarda.js'
import { equals, fresh, matches, readTicket, seal, sha, ticket } from './senha.js'
import { fetchPublic } from './busca.js'

const MB = 1024 * 1024, DAY = 864e5
export const LIMITS = { file: 100 * MB, quota: 150 * MB, files: 60, settings: 300 * 1024 }
const TYPES = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/mp4', webm: 'video/webm', pdf: 'application/pdf', srt: 'text/plain', vtt: 'text/plain' }
const typeOf = (name) => TYPES[/\.(\w+)$/.exec(name)?.[1].toLowerCase()]
const COOKIE = 'sessao', WAITING = 'espera', ACTIVE = 'ativa', BLOCKED = 'bloqueada'

class Refusal extends Error { constructor(message, status = 400) { super(message); this.status = status } }
const json = (v, status = 200, headers = {}) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } })
const clean = (s, most) => String(s ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, most)
const keyOf = (email) => sha(email)
const account = (key) => `contas/${key}.json`, shelf = (id) => `listas/${id}.json`, settings = (id) => `ajustes/${id}.json`, place = (id, file) => `arquivos/${id}/${file}`

/** As fontes publicam imagens de até 2 MB; a parede usa bem menos. Sem conseguir diminuir, vai a original. */
const smaller = async (body) => (await import('sharp')).default(body, { limitInputPixels: 5e7 }).rotate().resize({ width: 960, height: 960, fit: 'inside', withoutEnlargement: true }).webp({ quality: 78 }).toBuffer()
/**
 * `adminHash`: sha256 do código de administrador, mandado uma vez ao dono do site. Depois de usado, não vale mais.
 * O segredo das sessões nasce sozinho no primeiro uso e fica na guarda privada.
 */
export function createServer({ store, adminHash = '', now = Date.now, ask }) {
  let secret = null
  const general = async () => (await store.read('site/geral.json')) ?? { value: { aberto: false, cota: LIMITS.quota }, mark: null }
  async function key() {
    if (secret) return secret
    const old = await store.read('site/segredo.json')
    if (old) return (secret = old.value.segredo)
    try { await store.write('site/segredo.json', { segredo: fresh(48) }) } catch (e) { if (!(e instanceof Conflict)) throw e }
    return (secret = (await store.read('site/segredo.json')).value.segredo)
  }
  /** Lê, muda e grava. Se outra aba gravou no meio, lê de novo. */
  async function change(name, work, base) {
    for (let n = 0; n < 6; n++) {
      const old = await store.read(name)
      if (!old && base === undefined) throw new Refusal('Essa conta não existe mais.', 404)
      const value = old?.value ?? structuredClone(base), out = await work(value)
      if (out === false) return value
      try { await store.write(name, value, old?.mark); return value } catch (e) { if (!(e instanceof Conflict)) throw e; await new Promise((go) => setTimeout(go, 30 + Math.random() * 120)) }
    }
    throw new Refusal('Outra mudança estava em andamento. Tente de novo.', 409)
  }

  // Tentativas por endereço e por conta. Cada cópia do servidor conta as suas; o scrypt segura o resto.
  const tries = new Map()
  function limit(name, most, span) {
    const t = now()
    if (tries.size > 5000) for (const [k, v] of tries) if (v.until < t) tries.delete(k)
    const k = tries.get(name)
    if (!k || k.until < t) return void tries.set(name, { n: 1, until: t + span })
    if (++k.n > most) throw new Refusal('Muitas tentativas. Espere alguns minutos.', 429)
  }

  const recent = new Map() // contas lidas há pouco: uma conta bloqueada perde o acesso em até 30 segundos
  const forget = (k) => recent.delete(k)
  async function who(request, sure) {
    const raw = /(?:^|;\s*)sessao=([^;]+)/.exec(request.headers.get('cookie') ?? '')?.[1]
    if (!raw) return null
    const t = readTicket(raw, await key(), now())
    if (!t) return null
    let c = recent.get(t.chave)
    if (sure || !c || c.at < now() - 30000) { const r = await store.read(account(t.chave)); c = { at: now(), value: r?.value ?? null }; if (recent.size > 500) recent.clear(); recent.set(t.chave, c) }
    return c.value && c.value.versao === t.versao && c.value.estado !== BLOCKED ? { ...c.value, chave: t.chave } : null
  }
  const enter = async (request, a, k) => ({ 'set-cookie': `${COOKIE}=${ticket({ chave: k, versao: a.versao, ate: now() + 30 * DAY }, await key())}; Path=/; Max-Age=${30 * 86400}; HttpOnly; SameSite=Lax${new URL(request.url).protocol === 'https:' ? '; Secure' : ''}` })
  // Sair apaga também o que o navegador guardou: os arquivos de uma conta não ficam para a próxima pessoa.
  const LEAVE = { 'clear-site-data': JSON.stringify('cache'), 'set-cookie': `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax` }
  const member = (a) => { if (!a) throw new Refusal('Entre na sua conta.', 401); if (a.estado !== ACTIVE) throw new Refusal('Sua conta ainda espera aprovação.', 403); return a }
  const admin = (a) => { if (!member(a).admin) throw new Refusal('Só para quem administra o site.', 403); return a }
  const password = (s) => { const t = String(s ?? ''); if (t.length < 10) throw new Refusal('A senha precisa de pelo menos 10 letras ou números.'); if (t.length > 200) throw new Refusal('Senha longa demais.'); return t }
  const mail = (s) => { const t = String(s ?? '').trim().toLowerCase(); if (t.length > 200 || !/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/.test(t)) throw new Refusal('Esse e-mail não parece certo.'); return t }

  const quotaOf = (a, g) => a.cota ?? g.cota ?? LIMITS.quota
  const used = (list) => list.reduce((n, f) => n + f.tamanho, 0)
  const files = async (id) => (await store.read(shelf(id)))?.value.arquivos ?? []
  const view = (f) => ({ id: f.id, nome: f.nome, tamanho: f.tamanho, em: f.em, data: f.data })
  async function me(a) {
    const { value: g } = await general()
    if (!a) return { conta: null, aberto: g.aberto }
    const on = a.estado === ACTIVE, [list, own] = on ? await Promise.all([files(a.id), store.read(settings(a.id))]) : [[], null]
    return { conta: { id: a.id, nome: a.nome, email: a.email, estado: a.estado, admin: !!a.admin, usado: used(list), cota: quotaOf(a, g), arquivo: LIMITS.file }, aberto: g.aberto, arquivos: list.filter((f) => f.pronto).map(view), ajustes: own?.value ?? null }
  }
  /** Apaga tudo o que é de uma conta. Os arquivos saem antes: se algo falhar no meio, dá para repetir. */
  async function erase(k) {
    const a = (await store.read(account(k)))?.value
    if (!a) return
    await store.remove([...new Set([...(await files(a.id)).map((f) => place(a.id, f.id)), ...(await store.names(`arquivos/${a.id}/`))])])
    await store.remove([shelf(a.id), settings(a.id)])
    await store.remove([account(k)]); forget(k)
  }
  async function everyone() {
    const { value: g } = await general(), keys = (await store.names('contas/')).map((n) => n.slice(7, -5))
    const all = await Promise.all(keys.map(async (k) => { const a = (await store.read(account(k)))?.value; if (!a) return null; const l = await files(a.id); return { chave: k, nome: a.nome, email: a.email, estado: a.estado, admin: !!a.admin, desde: a.desde, visto: a.visto ?? null, arquivos: l.filter((f) => f.pronto).length, usado: used(l), cota: quotaOf(a, g) } }))
    return { aberto: g.aberto, cota: g.cota ?? LIMITS.quota, usuarios: all.filter(Boolean).sort((a, b) => (b.estado === WAITING) - (a.estado === WAITING) || b.desde - a.desde) }
  }
  const person = (k) => { if (!/^[\da-f]{64}$/.test(k)) throw new Refusal('Essa conta não existe mais.', 404); return String(k) }

  const ROUTES = {
    'GET eu': async ({ request }) => json(await me(await who(request))),
    'POST criar': async ({ request, body, ip }) => {
      limit(`criar ${ip}`, 6, 36e5)
      const nome = clean(body.nome, 60), email = mail(body.email), senha = await seal(password(body.senha))
      if (nome.length < 2) throw new Refusal('Escreva o seu nome.')
      // Com o código de administrador, a conta já nasce ativa e administra o site. Ele serve uma vez só.
      const boss = !!body.codigo
      if (boss) {
        if (!adminHash || !equals(sha(String(body.codigo)), adminHash)) throw new Refusal('Esse link de administrador não vale.', 403)
        if ((await general()).value.dono) throw new Refusal('Esse link já foi usado. Entre com a sua conta.', 403)
      }
      const { value: g } = await general(), k = keyOf(email)
      const a = { id: fresh(12), nome, email, senha, versao: 1, estado: boss || g.aberto ? ACTIVE : WAITING, ...(boss && { admin: true }), desde: now() }
      try { await store.write(account(k), a) } catch (e) { if (e instanceof Conflict) throw new Refusal('Já existe uma conta com esse e-mail.', 409); throw e }
      if (boss) try { await change('site/geral.json', (v) => { if (v.dono) throw new Refusal('Esse link já foi usado. Entre com a sua conta.', 403); v.dono = k }, { aberto: false, cota: LIMITS.quota }) } catch (e) { await store.remove([account(k)]); throw e }
      forget(k)
      return json(await me(a), 200, await enter(request, a, k))
    },
    'POST entrar': async ({ request, body, ip }) => {
      const email = String(body.email ?? '').trim().toLowerCase().slice(0, 200), k = keyOf(email)
      limit(`entrar ${ip}`, 40, 9e5); limit(`entrar ${k}`, 12, 9e5)
      const a = (await store.read(account(k)))?.value
      if (!(await matches(String(body.senha ?? '').slice(0, 200), a?.senha))) throw new Refusal('E-mail ou senha não conferem.', 401)
      if (a.estado === BLOCKED) throw new Refusal('Esta conta está bloqueada.', 403)
      tries.delete(`entrar ${k}`); forget(k)
      // Só para a tela de usuários; no máximo uma gravação por dia.
      if (!(a.visto > now() - DAY)) await change(account(k), (v) => { v.visto = now() }).catch(() => {})
      return json(await me(a), 200, await enter(request, a, k))
    },
    'POST sair': async () => json({}, 200, LEAVE),
    'POST senha': async ({ request, body, ip }) => {
      const a = await who(request, true)
      if (!a) throw new Refusal('Entre na sua conta.', 401)
      limit(`senha ${a.chave} ${ip}`, 12, 9e5)
      if (!(await matches(String(body.atual ?? '').slice(0, 200), a.senha))) throw new Refusal('A senha atual não confere.', 401)
      const senha = await seal(password(body.nova)), v = await change(account(a.chave), (v) => { v.senha = senha; v.versao++; delete v.troca })
      forget(a.chave)
      return json({}, 200, await enter(request, v, a.chave))
    },
    /** O link de nova senha, que o administrador manda: vale um dia e uma vez. */
    'POST trocar': async ({ request, body, ip }) => {
      limit(`trocar ${ip}`, 12, 9e5)
      const [k, code] = String(body.link ?? '').split('.'), bad = () => { throw new Refusal('Esse link não vale mais. Peça outro a quem administra o site.', 403) }
      if (!/^[\da-f]{64}$/.test(k) || !code) bad()
      const senha = await seal(password(body.nova))
      const v = await change(account(k), (v) => { if (!v.troca || v.troca.ate < now() || !equals(sha(code), v.troca.marca)) bad(); v.senha = senha; v.versao++; delete v.troca })
      forget(k)
      return json(await me(v.estado === BLOCKED ? null : v), 200, v.estado === BLOCKED ? {} : await enter(request, v, k))
    },
    'POST apagar-conta': async ({ request, body, ip }) => {
      const a = await who(request, true)
      if (!a) throw new Refusal('Entre na sua conta.', 401)
      limit(`senha ${a.chave} ${ip}`, 12, 9e5)
      if (!(await matches(String(body.senha ?? '').slice(0, 200), a.senha))) throw new Refusal('A senha não confere.', 401)
      if (a.admin) throw new Refusal('A conta que administra o site não pode ser apagada por aqui.', 403)
      await erase(a.chave)
      return json({}, 200, LEAVE)
    },

    // ---- arquivos: cada conta só alcança os seus
    'POST ajustes': async ({ request, body }) => {
      const a = member(await who(request)), text = JSON.stringify({ fontes: body.fontes ?? null, gosto: body.gosto ?? null })
      if (text.length > LIMITS.settings) throw new Refusal('Ajustes grandes demais.', 413)
      await change(settings(a.id), (v) => { Object.assign(v, JSON.parse(text)) }, {})
      return json({})
    },
    /** Reserva o lugar do arquivo. O envio em si pede a autorização logo depois. */
    'POST enviar': async ({ request, body }) => {
      const a = member(await who(request, true)), { value: g } = await general()
      const nome = clean(String(body.nome ?? '').replace(/[/\\]/g, ' '), 150), size = Number(body.tamanho), type = typeOf(nome)
      if (!type) throw new Refusal('Só entram vídeos (MP4, MOV, WebM), PDF e legendas (SRT, VTT).', 415)
      if (!Number.isInteger(size) || size < 1) throw new Refusal('Esse arquivo está vazio.')
      if (size > LIMITS.file) throw new Refusal(`Esse arquivo passa de ${LIMITS.file / MB} MB.`, 413)
      const id = `${fresh(12)}.${/\.(\w+)$/.exec(nome)[1].toLowerCase()}`, gone = []
      await change(shelf(a.id), (v) => {
        gone.length = 0
        v.arquivos = v.arquivos.filter((x) => { const late = !x.pronto && x.em < now() - 3 * 36e5; if (late) gone.push(place(a.id, x.id)); return !late })
        if (v.arquivos.length >= LIMITS.files) throw new Refusal(`Cada conta guarda até ${LIMITS.files} arquivos.`, 413)
        if (used(v.arquivos) + size > quotaOf(a, g)) throw new Refusal(`Não cabe: cada conta tem ${Math.round(quotaOf(a, g) / MB)} MB. Apague algum arquivo antes.`, 413)
        v.arquivos.unshift({ id, nome, tamanho: size, em: now(), data: Number(body.data) || now() })
      }, { arquivos: [] })
      if (gone.length) await store.remove(gone)
      return json({ id, caminho: place(a.id, id), tipo: type, ...(store.local && { local: true }) })
    },
    'POST autorizar': async ({ request, body }) => {
      const a = member(await who(request)), name = String(body.payload?.pathname), f = (await files(a.id)).find((x) => !x.pronto && place(a.id, x.id) === name)
      if (!f) throw new Refusal('Esse envio não foi pedido.', 403)
      return json(await store.permit(request, name, f.tamanho, typeOf(f.id)))
    },
    'POST chegou': async ({ request, body }) => {
      const a = member(await who(request)), id = String(body.id), f = (await files(a.id)).find((x) => x.id === id)
      if (!f) throw new Refusal('Esse arquivo não está mais na sua conta.', 404)
      const size = await store.size(place(a.id, id))
      if (size === null || size > f.tamanho) { await drop(a.id, id); throw new Refusal('O envio não terminou. Tente de novo.', 409) }
      const v = await change(shelf(a.id), (v) => { const x = v.arquivos.find((y) => y.id === id); if (x) { x.pronto = true; x.tamanho = size } }, { arquivos: [] })
      return json({ arquivo: view(v.arquivos.find((x) => x.id === id) ?? f), usado: used(v.arquivos) })
    },
    'POST apagar': async ({ request, body }) => { const a = member(await who(request)); return json({ usado: used(await drop(a.id, String(body.id))) }) },
    'GET arquivo': async ({ request, query }) => {
      const a = member(await who(request)), id = query.get('id') ?? '', type = typeOf(id)
      // O nome é sorteado e o caminho leva o código da própria conta: o de outra pessoa nunca é alcançado.
      if (!/^[\w-]{16}\.\w{3,4}$/.test(id) || !type) throw new Refusal('Esse arquivo não está mais na sua conta.', 404)
      const r = await store.open(place(a.id, id), /^bytes=\d+-\d*$/.test(request.headers.get('range') ?? '') ? request.headers.get('range') : null)
      if (!r) throw new Refusal('Esse arquivo não está mais na sua conta.', 404)
      return new Response(r.body, { status: r.part ? 206 : 200, headers: { 'content-type': type, 'accept-ranges': 'bytes', 'cache-control': 'private, max-age=2592000, immutable', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'cross-origin-resource-policy': 'same-origin', ...(r.length && { 'content-length': r.length }), ...(r.part && { 'content-range': r.part }) } })
    },

    // ---- fontes públicas
    'GET buscar': async ({ request, query, ip }) => {
      limit(`buscar ${ip}`, 400, 6e5)
      const kind = query.get('como') === 'imagem' ? 'imagem' : 'texto', read = (member) => fetchPublic(query.get('u'), kind, member, ask).catch(() => ({ status: 502 }))
      // O que qualquer visitante pode ler é igual para todos e fica guardado na rede da Vercel; o resto, só no navegador de quem pediu.
      let r = await read(false), on = false
      const open = !!r
      if (!r && (on = (await who(request))?.estado === ACTIVE)) r = await read(true)
      if (!r) throw new Refusal(on ? 'Esse endereço não pode ser lido.' : 'Para usar outras fontes, entre na sua conta.', 403)
      if (r.status !== 200) return new Response('', { status: r.status === 404 ? 404 : 502, headers: { 'cache-control': 'no-store' } })
      const small = kind === 'imagem' && (await smaller(r.body).catch(() => null)), pic = small && small.length < r.body.length ? small : null, body = pic ?? r.body
      const tag = `"${createHash('sha1').update(body).digest('hex')}"`
      const keep = kind === 'imagem' ? 'max-age=604800' + (open ? ', s-maxage=2592000' : '') : open ? 'max-age=300, s-maxage=900, stale-while-revalidate=3600' : 'max-age=600'
      return new Response(body, { headers: { 'content-type': pic ? 'image/webp' : r.type, etag: tag, 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'cache-control': `${open ? 'public' : 'private'}, ${keep}` } })
    },

    // ---- gestão de usuários
    'GET usuarios': async ({ request }) => { admin(await who(request, true)); return json(await everyone()) },
    'POST site': async ({ request, body }) => {
      admin(await who(request, true))
      await change('site/geral.json', (v) => { if (typeof body.aberto === 'boolean') v.aberto = body.aberto; if (body.cota) v.cota = Math.min(1000, Math.max(10, Math.round(Number(body.cota)) || 150)) * MB }, { aberto: false, cota: LIMITS.quota })
      return json(await everyone())
    },
    'POST usuario': async ({ request, body }) => {
      const a = admin(await who(request, true)), k = person(body.chave), act = body.fazer
      if (k === a.chave && act !== 'cota') throw new Refusal('Essa é a sua própria conta.')
      let link
      if (act === 'apagar') await erase(k)
      else if (act === 'link') { link = fresh(24); await change(account(k), (v) => { v.troca = { marca: sha(link), ate: now() + DAY } }) }
      else await change(account(k), (v) => {
        if (act === 'aprovar') v.estado = ACTIVE
        else if (act === 'bloquear') { v.estado = BLOCKED; v.versao++ }
        else if (act === 'cota') v.cota = Math.min(1000, Math.max(10, Math.round(Number(body.cota)) || 150)) * MB
        else throw new Refusal('Não conheço esse pedido.')
      })
      forget(k)
      return json({ ...(await everyone()), ...(link && { link: `${k}.${link}` }) })
    },
  }
  async function drop(id, file) {
    const v = await change(shelf(id), (v) => { const n = v.arquivos.length; v.arquivos = v.arquivos.filter((f) => f.id !== file); return n !== v.arquivos.length }, { arquivos: [] })
    if (/^[\w-]{16}\.\w{3,4}$/.test(file)) await store.remove([place(id, file)])
    return v.arquivos
  }

  // Só quando a guarda é uma pasta do computador: na Vercel, o arquivo vai direto para o Blob.
  if (store.local) ROUTES['PUT receber'] = async ({ request, query }) => {
    const a = member(await who(request)), f = (await files(a.id)).find((x) => !x.pronto && x.id === query.get('id')), body = await request.arrayBuffer()
    if (!f || body.byteLength > f.tamanho) throw new Refusal('Esse envio não foi pedido.', 403)
    await store.receive(place(a.id, f.id), body)
    return json({})
  }

  return async function handle(request) {
    try {
      const url = new URL(request.url), name = url.searchParams.get('rota') ?? url.pathname.split('/')[2], route = ROUTES[`${request.method} ${name}`]
      if (!route) return json({ error: 'Não encontrado.' }, 404)
      let body = null
      if (request.method === 'POST') {
        // Só a própria página pode pedir mudanças: outro site não consegue usar a sessão de quem está conectado.
        const from = request.headers.get('origin')
        if (!from || new URL(from).host !== (request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? url.host) || !/^application\/json/.test(request.headers.get('content-type') ?? '')) throw new Refusal('Pedido recusado.', 403)
        const text = await request.text()
        if (text.length > LIMITS.settings + 2000) throw new Refusal('Pedido grande demais.', 413)
        try { body = JSON.parse(text) } catch { throw new Refusal('Pedido recusado.') }
        if (!body || typeof body !== 'object') throw new Refusal('Pedido recusado.')
      }
      return await route({ request, query: url.searchParams, body, ip: request.headers.get('x-real-ip') ?? '' })
    } catch (e) {
      if (e instanceof Refusal) return json({ error: e.message }, e.status)
      console.error('Servidor:', e.name, e.message)
      return json({ error: 'O site não conseguiu responder agora. Tente de novo em alguns minutos.' }, 503)
    }
  }
}
