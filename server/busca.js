// Leitura de fontes públicas a pedido da tela. Não é uma porta aberta: só https, só texto e imagem, nunca um endereço de rede interna.
import { lookup } from 'node:dns'
import https from 'node:https'
import { BlockList, isIP } from 'node:net'
import { brotliDecompressSync, gunzipSync, inflateSync } from 'node:zlib'

// Sem conta, só os lugares das fontes que já vêm no app e das buscas dele.
const OPEN = ['www.youtube.com', 'openai.com', 'deepmind.google', 'huggingface.co', 'www.technologyreview.com', 'the-decoder.com', 'techcrunch.com', 'news.google.com', 'export.arxiv.org', 'www.wikidata.org']
const MOST = { texto: 3e6, imagem: 4e6 }, TYPES = { texto: /^(text\/|application\/([\w.+-]*xml|json))/, imagem: /^image\/(jpeg|png|webp|gif|avif)/ }

const inner = new BlockList()
for (const [ip, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]]) inner.addSubnet(ip, n)
/** Em IPv6 vale só o que é público (2000::/3), sem os trechos que embutem um IPv4. */
const global6 = new BlockList(), hidden6 = new BlockList()
global6.addSubnet('2000::', 3, 'ipv6')
for (const [ip, n] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16]]) hidden6.addSubnet(ip, n, 'ipv6')
export const isPublic = (ip) => (isIP(ip) === 4 ? !inner.check(ip) : isIP(ip) === 6 ? global6.check(ip, 'ipv6') && !hidden6.check(ip, 'ipv6') : false)
// A conferência é feita na própria ligação: o nome não pode apontar para um lugar agora e para outro depois.
const guarded = (host, options, done) => lookup(host, { ...options, all: true }, (e, list) => {
  if (e) return done(e)
  if (!list.length || !list.every((a) => isPublic(a.address))) return done(new Error('endereço interno'))
  return options.all ? done(null, list) : done(null, list[0].address, list[0].family)
})
const once = (url, most, accept) => new Promise((ok, no) => {
  const r = https.get(url, { lookup: guarded, signal: AbortSignal.timeout(10000), headers: { accept, 'accept-encoding': 'gzip, br', 'accept-language': 'pt-BR,pt;q=0.9,en;q=0.8', 'user-agent': 'Mozilla/5.0 (compatible; MinorityDesktop/1.0)', cookie: /(^|\.)youtube\.com$/.test(url.hostname) ? 'SOCS=CAI' : '' } }, (a) => {
    const parts = []
    let size = 0
    a.on('data', (d) => { size += d.length; if (size > most) { r.destroy(); no(new Error('grande demais')) } else parts.push(d) })
    a.on('error', no)
    a.on('end', () => {
      try {
        const raw = Buffer.concat(parts), limit = { maxOutputLength: most }, open = { gzip: gunzipSync, br: brotliDecompressSync, deflate: inflateSync }[a.headers['content-encoding']]
        ok({ status: a.statusCode, headers: new Headers(Object.entries(a.headers).filter(([, v]) => typeof v === 'string')), body: open ? open(raw, limit) : raw })
      } catch (e) { no(e) }
    })
  })
  r.on('error', no)
})
function allowed(text, member) {
  let u
  try { u = new URL(text) } catch { return null }
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443') || !u.hostname.includes('.')) return null
  if (isIP(u.hostname.replace(/^\[|\]$/g, '')) || /\.(local|internal|localhost|arpa)$/i.test(u.hostname)) return null
  return member || OPEN.includes(u.hostname) ? u : null
}
/** Devolve { status, type, body } ou null quando o endereço não pode ser lido por quem pediu. */
export async function fetchPublic(text, kind, member, ask = once) {
  let url = allowed(text, member)
  if (!url) return null
  for (let hop = 0; hop < 5; hop++) {
    const r = await ask(url, MOST[kind], kind === 'imagem' ? 'image/*' : 'application/rss+xml, application/atom+xml, text/xml, text/html, application/json')
    if ([301, 302, 303, 307, 308].includes(r.status)) {
      url = allowed(new URL(r.headers.get('location') ?? '', url).href.replace(/^http:/, 'https:'), member)
      if (!url) return null
      continue
    }
    const type = r.headers.get('content-type') ?? ''
    if (r.status !== 200) return { status: r.status }
    if (!TYPES[kind].test(type)) return { status: 415 }
    // O texto volta sempre como texto puro: nada de fora é executado neste endereço.
    return { status: 200, url: url.href, type: kind === 'imagem' ? type : `text/plain; charset=${/charset=["']?([\w-]+)/i.exec(type)?.[1] ?? 'utf-8'}`, body: r.body }
  }
  return null
}
