// Onde ficam contas e arquivos: na Vercel, um Blob privado; em teste e no computador, uma pasta ou a memória.
// Os dois têm as mesmas funções. `marca` é a versão do documento: gravar com uma marca antiga falha, e quem chamou lê de novo.
import { createReadStream, promises as fs } from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'
import { BlobNotFoundError, BlobPreconditionFailedError, del, get, head, issueSignedToken, list, put } from '@vercel/blob'
import { handleUploadPresigned } from '@vercel/blob/client'
import { sha } from './senha.js'

export class Conflict extends Error {}
const P = { access: 'private' }

export function blobStore() {
  return {
    async read(name) {
      const r = await get(name, { ...P, useCache: false }).catch((e) => { if (e instanceof BlobNotFoundError) return null; throw e })
      return r?.stream ? { value: JSON.parse(await new Response(r.stream).text()), mark: r.blob.etag.replace(/^W\//, '') } : null
    },
    async write(name, value, mark) {
      try { return (await put(name, JSON.stringify(value), { ...P, contentType: 'application/json', cacheControlMaxAge: 60, ...(mark ? { allowOverwrite: true, ifMatch: mark } : { allowOverwrite: false }) })).etag } catch (e) {
        if (e instanceof BlobPreconditionFailedError || /already exists/i.test(e.message)) throw new Conflict()
        throw e
      }
    },
    async names(prefix) { const out = []; let cursor; do { const r = await list({ prefix, cursor, limit: 1000 }); out.push(...r.blobs.map((b) => b.pathname)); cursor = r.hasMore ? r.cursor : null } while (cursor); return out },
    async remove(names) { if (names.length) await del(names) },
    async size(name) { return (await head(name).catch(() => null))?.size ?? null },
    /** O navegador manda o arquivo direto para o Blob, com uma autorização só para este nome e este tamanho. */
    permit: (request, name, size, type) => handleUploadPresigned({
      body: { type: 'blob.generate-presigned-url', payload: { pathname: name, clientPayload: null, multipart: false } }, request, webhookPublicKey: 'sem aviso de chegada',
      getSignedToken: async () => ({ token: await issueSignedToken({ pathname: name, operations: ['put'], validUntil: Date.now() + 2 * 36e5, maximumSizeInBytes: size, allowedContentTypes: [type] }), urlOptions: { allowOverwrite: false, addRandomSuffix: false } }),
    }),
    async open(name, range) {
      const r = await get(name, { ...P, ...(range && { headers: { range } }) }).catch((e) => { if (e instanceof BlobNotFoundError) return null; throw e })
      return r?.stream ? { body: r.stream, part: r.headers.get('content-range'), length: r.headers.get('content-length') } : null
    },
  }
}

/** A mesma coisa em uma pasta do computador, para os testes e para `npm run dev:web`. */
export function folderStore(dir) {
  const at = (name) => { const f = path.join(dir, name); if (!f.startsWith(dir + path.sep)) throw new Error('fora da pasta'); return f }
  let turn = Promise.resolve()
  const alone = (work) => { const r = turn.then(work); turn = r.catch(() => {}); return r }
  const read = async (name) => { const t = await fs.readFile(at(name), 'utf8').catch(() => null); return t === null ? null : { value: JSON.parse(t), mark: sha(t) } }
  return {
    read, local: true,
    write: (name, value, mark) => alone(async () => {
      const old = await read(name)
      if ((old?.mark ?? null) !== (mark ?? null)) throw new Conflict()
      const t = JSON.stringify(value)
      await fs.mkdir(path.dirname(at(name)), { recursive: true }); await fs.writeFile(`${at(name)}.parte`, t); await fs.rename(`${at(name)}.parte`, at(name))
      return sha(t)
    }),
    async names(prefix) { const all = await fs.readdir(dir, { recursive: true, withFileTypes: true }).catch(() => []); return all.filter((e) => e.isFile()).map((e) => path.relative(dir, path.join(e.parentPath, e.name))).filter((n) => n.startsWith(prefix)) },
    async remove(names) { for (const n of names) await fs.rm(at(n), { force: true }) },
    async size(name) { return (await fs.stat(at(name)).catch(() => null))?.size ?? null },
    async receive(name, body) { await fs.mkdir(path.dirname(at(name)), { recursive: true }); await fs.writeFile(at(name), Buffer.from(body)) },
    async open(name, range) {
      const size = await this.size(name)
      if (size === null) return null
      const m = /^bytes=(\d+)-(\d*)$/.exec(range ?? ''), start = m ? Number(m[1]) : 0, end = m?.[2] ? Math.min(size - 1, Number(m[2])) : size - 1
      return { body: Readable.toWeb(createReadStream(at(name), { start, end })), part: m ? `bytes ${start}-${end}/${size}` : null, length: String(end - start + 1) }
    },
  }
}
