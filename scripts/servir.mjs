// O site neste computador, com contas e arquivos em uma pasta. Só para desenvolver e testar: atende apenas 127.0.0.1.
import { createServer as http } from 'node:http'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'
import { createServer } from '../server/app.js'
import { folderStore } from '../server/guarda.js'
import { sha } from '../server/senha.js'

const root = new URL('..', import.meta.url).pathname, dist = path.join(root, 'dist-web')
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', wasm: 'application/wasm', svg: 'image/svg+xml' }
export function serve({ dir = path.join(root, '.contas'), port = 5180, code = 'administrador-de-teste', ask } = {}) {
  const handle = createServer({ store: folderStore(path.resolve(dir)), adminHash: sha(code), ask })
  const s = http(async (q, a) => {
    const url = new URL(q.url, `http://${q.headers.host}`)
    if (url.pathname.startsWith('/api/')) {
      const r = await handle(new Request(url, { method: q.method, headers: q.headers, ...(q.method !== 'GET' && { body: Readable.toWeb(q), duplex: 'half' }) }))
      a.writeHead(r.status, Object.fromEntries(r.headers))
      if (r.body) Readable.fromWeb(r.body).on('error', () => a.destroy()).pipe(a); else a.end()
      return
    }
    const file = path.join(dist, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname))
    const body = file.startsWith(dist + path.sep) && (await readFile(file).catch(() => null))
    a.writeHead(body ? 200 : 404, { 'content-type': TYPES[file.split('.').pop()] ?? 'application/octet-stream', 'cache-control': /\/(assets|objetos|models|wasm)\//.test(file) ? 'public, max-age=3600' : 'no-cache' }); a.end(body || '')
  })
  return new Promise((ok) => s.listen(port, '127.0.0.1', () => ok(s)))
}
if (process.argv[1]?.endsWith('servir.mjs')) { await serve(); console.log('http://127.0.0.1:5180/  Administrador: http://127.0.0.1:5180/#admin=administrador-de-teste') }
