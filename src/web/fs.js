// Uma pasta de mentira, para o mesmo código do Mac servir ao site: os arquivos da conta aparecem como arquivos comuns
// e os ajustes, como textos. Enviar e apagar de verdade é com `hooks`, ligados por backend.js.
import { basename, dirname, normalize } from './path.js'

const nodes = new Map(), watchers = new Set()
export const hooks = { save() {}, async upload() { throw new Error('sem conta') } }
const missing = () => Object.assign(new Error('não encontrado'), { code: 'ENOENT' })
const at = (p) => { const n = nodes.get(normalize(p)); if (!n) throw missing(); return n }
const told = () => { for (const fn of watchers) fn() }
const stats = (n) => ({ size: n.size ?? 0, mtimeMs: n.time ?? 0, mtime: new Date(n.time ?? 0), birthtimeMs: n.time ?? 0, isDirectory: () => !!n.dir, isFile: () => !n.dir })

export const constants = { COPYFILE_FICLONE: 0 }
export const existsSync = (p) => nodes.has(normalize(p))
export function mkdirSync(p) { for (let d = normalize(p); d !== '/'; d = dirname(d)) if (!nodes.has(d)) nodes.set(d, { dir: true }) }
export const readFileSync = (p) => { const n = at(p); if (n.text === undefined) throw missing(); return n.text }
export function writeFileSync(p, text) { const f = normalize(p), same = nodes.get(f)?.text === text; nodes.set(f, { text, size: text.length, time: Date.now() }); if (!same) hooks.save(f, text) }
export function statSync(p, { throwIfNoEntry = true } = {}) { const n = nodes.get(normalize(p)); if (n) return stats(n); if (throwIfNoEntry) throw missing() }
export function readdirSync(p, o) {
  const d = normalize(p)
  if (!at(d).dir) throw missing()
  return [...nodes].filter(([f]) => f !== d && dirname(f) === d).map(([f, n]) => (o?.withFileTypes ? { name: basename(f), isDirectory: () => !!n.dir, isFile: () => !n.dir } : basename(f)))
}
export function watch(_p, _o, fn) { watchers.add(fn); return { on() {}, close: () => watchers.delete(fn) } }
export const promises = {
  stat: async (p) => stats(at(p)),
  readdir: async (p, o) => readdirSync(p, o),
  async copyFile(from, to) { nodes.set(normalize(to), { ...at(from) }) },
  async utimes(p, _a, time) { at(p).time = new Date(time).getTime() },
  /** O arquivo ganha o nome definitivo: é aqui que ele sobe para a conta. */
  async rename(from, to) { const n = at(from); if (n.file) Object.assign(n, await hooks.upload(n.file, basename(to)), { file: null }); nodes.delete(normalize(from)); nodes.set(normalize(to), n); told() },
  async rm(p) { nodes.delete(normalize(p)) },
}
export const createReadStream = () => { throw missing() }
/** Põe um arquivo que já está na conta (`link`) ou que a pessoa acabou de escolher (`file`). */
export function place(p, node) { mkdirSync(dirname(p)); nodes.set(normalize(p), node) }
export const nodeAt = (p) => nodes.get(normalize(p))
export function take(p) { nodes.delete(normalize(p)); told() }
export default { constants, existsSync, mkdirSync, readFileSync, writeFileSync, statSync, readdirSync, watch, promises, createReadStream }
