// Lista os textos em português que o app mostra, tirados do código. O teste do idioma usa a lista para não deixar nada sem tradução.
import { readFileSync, readdirSync } from 'node:fs'
import { parseAst } from 'vite'

const SKIP = /^(src\/(style|en|i18n|demo|synth)\.|electron\/(taste|digest))/
/** Chave de um texto com partes que mudam: cada parte vira {}. */
export function texts(root = new URL('..', import.meta.url).pathname) {
  const out = new Map()
  const add = (file, s, line) => { const t = s.replace(/\s+/g, ' ').trim(); if (/\p{L}{2}/u.test(t)) out.set(t, `${file}:${line}`) }
  for (const dir of ['src', 'src/objects', 'src/web', 'server', 'electron']) for (const f of readdirSync(`${root}/${dir}`)) {
    const name = `${dir}/${f}`
    if (!/\.c?js$/.test(f) || SKIP.test(name)) continue
    const code = readFileSync(`${root}/${name}`, 'utf8')
    const lineOf = (i) => code.slice(0, i).split('\n').length
    const walk = (n, parent) => {
      if (!n || typeof n !== 'object') return
      if (Array.isArray(n)) return n.forEach((x) => walk(x, parent))
      if (n.type === 'ImportDeclaration' || (n.type === 'CallExpression' && n.callee.name === 'require')) return
      if (n.type === 'Literal' && typeof n.value === 'string') add(name, n.value, lineOf(n.start))
      if (n.type === 'TemplateLiteral') add(name, n.quasis.map((q) => q.value.cooked).join('{}'), lineOf(n.start))
      for (const k in n) if (k !== 'type' && typeof n[k] === 'object') walk(n[k], n)
    }
    walk(parseAst(code, { sourceType: f.endsWith('.cjs') ? 'commonjs' : 'module' }))
  }
  return out
}
if (process.argv[1]?.endsWith('textos.mjs')) for (const [t, where] of texts()) console.log(`${where}\t${t}`)
