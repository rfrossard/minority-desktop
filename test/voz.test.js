import crypto from 'crypto'
import { EventEmitter } from 'events'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, expect, it, vi } from 'vitest'
import { createVoice } from '../electron/voice.cjs'

const dirs = []
const make = (over = {}) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'voz-')); dirs.push(dir)
  const data = { a: Buffer.from('palavras'), b: crypto.randomBytes(3e5) }
  const files = Object.entries(data).map(([n, d]) => [n, d.length, crypto.createHash('sha256').update(d).digest('hex')])
  const asked = [], sent = [], procs = []
  const fetch = async (url, { headers = {} }) => {
    const n = url.at(-1), from = Number(/bytes=(\d+)/.exec(headers.range ?? '')?.[1] ?? 0)
    asked.push([n, from])
    return new Response(data[n].subarray(from), { status: from ? 206 : 200 })
  }
  const fork = () => { const p = Object.assign(new EventEmitter(), { got: [], postMessage(m) { this.got.push(m) }, kill() { this.dead = true } }); procs.push(p); return p }
  return { dir, data, asked, sent, procs, voice: createVoice({ dir, files, from: 'https://x/', fetch, fork, send: (m) => sent.push(m), ...over }) }
}
const done = (v) => vi.waitFor(() => { if (v.state().getting) throw new Error('baixando') })
afterEach(() => { for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true }) })

it('baixa uma vez, continua de onde parou e confere o arquivo', async () => {
  const t = make()
  expect(t.voice.state()).toMatchObject({ ready: false, got: 0, on: false })
  fs.writeFileSync(path.join(t.dir, 'b.parte'), t.data.b.subarray(0, 1000))
  t.voice.get(); await done(t.voice)
  expect(t.voice.state()).toMatchObject({ ready: true, error: '' })
  expect(t.asked).toEqual([['a', 0], ['b', 1000]])
  expect(fs.readFileSync(path.join(t.dir, 'b')).equals(t.data.b)).toBe(true)
  t.voice.get(); expect(t.asked.length).toBe(2)
})
it('arquivo adulterado não fica', async () => {
  const t = make({ fetch: async () => new Response('trocado!') })
  t.voice.get(); await done(t.voice)
  expect(t.voice.state()).toMatchObject({ ready: false, got: 0 }); expect(t.voice.state().error).toContain('não confere')
})
it('só ouve com o reconhecedor baixado e o microfone permitido', async () => {
  const t = make()
  await expect(t.voice.start([])).rejects.toThrow('Baixe')
  t.voice.get(); await done(t.voice)
  t.voice.hear(new Float32Array(1)); expect(t.procs.length).toBe(0)
  await t.voice.start(['Abrir', 'IA: o "futuro"\n#x'])
  expect(t.voice.on).toBe(true)
  expect(fs.readFileSync(path.join(t.dir, 'comandos.txt'), 'utf8')).toBe('Abrir\nIA o futurox')
  t.voice.hear('som'); expect(t.procs[0].got[1]).toEqual({ audio: 'som' })
  t.procs[0].emit('exit'); expect(t.voice.on).toBe(false); expect(t.sent.at(-1).type).toBe('error')
  await t.voice.start([]); t.voice.stop(); t.procs[1].emit('exit')
  expect(t.sent.length).toBe(1) // desligar de propósito não é erro
  t.voice.remove(); expect(t.voice.state().ready).toBe(false)
})
it('sem permissão do sistema, avisa', async () => {
  const t = make({ ask: async () => false }); t.voice.get(); await done(t.voice)
  await expect(t.voice.start([])).rejects.toThrow('microfone')
})
