// Senhas, sessões e códigos. Nenhuma senha é guardada: só o resultado do scrypt, com sal próprio.
import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

const COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }
const derive = (text, salt) => new Promise((ok, no) => scrypt(text.normalize('NFKC'), salt, 32, COST, (e, k) => (e ? no(e) : ok(k))))
const same = (a, b) => a.length === b.length && timingSafeEqual(a, b)

export const sha = (text) => createHash('sha256').update(text).digest('hex')
export const fresh = (bytes = 32) => randomBytes(bytes).toString('base64url')
export async function seal(password) { const salt = randomBytes(16); return `${salt.toString('base64url')}.${(await derive(password, salt)).toString('base64url')}` }
const NOBODY = `${Buffer.alloc(16).toString('base64url')}.${Buffer.alloc(32).toString('base64url')}`
/** Sem conta, faz a mesma conta de senha: o tempo de resposta não diz se o e-mail existe. */
export async function matches(password, sealed) {
  const [salt, key] = (sealed ?? NOBODY).split('.').map((s) => Buffer.from(s, 'base64url'))
  return same(await derive(password, salt), key) && !!sealed
}
export const equals = (a, b) => same(Buffer.from(sha(String(a))), Buffer.from(sha(String(b))))

const sign = (text, secret) => createHmac('sha256', secret).update(text).digest('base64url')
export function ticket(data, secret) { const t = Buffer.from(JSON.stringify(data)).toString('base64url'); return `${t}.${sign(t, secret)}` }
export function readTicket(text, secret, now = Date.now()) {
  const [t, mark] = String(text ?? '').split('.')
  if (!t || !mark || !same(Buffer.from(mark), Buffer.from(sign(t, secret)))) return null
  try { const d = JSON.parse(Buffer.from(t, 'base64url')); return d.ate > now ? d : null } catch { return null }
}
