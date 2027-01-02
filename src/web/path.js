// O que o app usa de node:path, para endereços com barra.
export const sep = '/'
export const normalize = (p) => { const root = p.startsWith('/'), out = []; for (const s of p.split('/')) { if (!s || s === '.') continue; if (s === '..') out.pop(); else out.push(s) } return (root ? '/' : '') + out.join('/') }
export const join = (...parts) => normalize(parts.filter(Boolean).join('/'))
export const isAbsolute = (p) => p.startsWith('/')
export const dirname = (p) => p.slice(0, p.lastIndexOf('/')) || '/'
export const extname = (p) => /[^/](\.[^./]*)$/.exec(p)?.[1] ?? ''
export const basename = (p, end = '') => { const b = p.replace(/\/+$/, '').split('/').pop(); return end && b.endsWith(end) && b !== end ? b.slice(0, -end.length) : b }
export const relative = (from, to) => { const a = normalize(from).split('/'), b = normalize(to).split('/'); while (a.length && b.length && a[0] === b[0]) { a.shift(); b.shift() } return [...a.map(() => '..'), ...b].join('/') }
export default { sep, normalize, join, isAbsolute, dirname, extname, basename, relative }
