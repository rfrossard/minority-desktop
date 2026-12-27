import { expect, it } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import apiModule from '../electron/api.cjs'
import decksModule from '../electron/decks.cjs'
import { whatChanged } from '../src/content.js'

const until = async (f) => { for (let i = 0; i < 100; i++) { const v = await f(); if (v) return v; await new Promise((go) => setTimeout(go, 100)) } throw new Error('não aconteceu') }
function start(render) {
  const dir = mkdtempSync(join(tmpdir(), 'md-')), own = join(dir, 'pasta'), other = join(dir, 'outra')
  mkdirSync(other)
  const make = () => apiModule.createApi({ dir, box: own, pack: join(dir, 'nada'), trash: async (f) => rmSync(f, { recursive: true }), fetch: async () => new Response(''), pickFolder: async () => other, reader: {}, render, offices: [] })
  let handle = make()
  const call = async (name, body) => (await handle(new Request(`https://local/api/${name}`, body ? { method: 'POST', body: JSON.stringify(body) } : {}))).json()
  return { own, other, call, again: () => (handle = make()), put: (f, text = 'x') => { mkdirSync(join(own, f, '..'), { recursive: true }); writeFileSync(join(own, f), text) } }
}
const names = (list) => list.map((x) => x.name)

it('o que acabou de chegar vem primeiro, mesmo com data antiga, e a ordem continua ao reabrir', async () => {
  const t = start({})
  await t.call('library')
  for (const [n, y] of [['a', 2024], ['b', 2025]]) { t.put(`Vídeos/${n}.mp4`); utimesSync(join(t.own, 'Vídeos', `${n}.mp4`), new Date(`${y}-01-01`), new Date(`${y}-01-01`)) }
  await t.call('library')
  await new Promise((go) => setTimeout(go, 20))
  t.put('Vídeos/copiado.mp4'); utimesSync(join(t.own, 'Vídeos', 'copiado.mp4'), new Date('2001-01-01'), new Date('2001-01-01'))
  expect(names((await t.call('library')).videos)).toEqual(['copiado', 'b', 'a'])
  t.again()
  expect(names((await t.call('library')).videos)).toEqual(['copiado', 'b', 'a'])
})

it('PowerPoint e HTML aparecem quando ficam prontos, e o que não abre diz por quê', async () => {
  let n = 0
  const t = start({ pptx: async () => { n++; return Buffer.from('%PDF') }, html: async (f) => { if (/ruim/.test(f)) throw new Error('não desenhou nada'); return Buffer.from('%PDF') } })
  await t.call('library')
  t.put('Apresentações/plano.pptx'); t.put('Apresentações/~$plano.pptx'); t.put('Apresentações/velho.ppt'); t.put('Apresentações/ruim.html')
  t.put('Apresentações/Site/index.html'); t.put('Apresentações/Site/video.mp4'); t.put('Apresentações/Site/outra.html')
  t.put('Apresentações/com pdf.pptx'); t.put('Apresentações/com pdf.pdf')
  writeFileSync(join(t.other, 'qualquer.html'), 'x'); await t.call('folder-add', {})
  expect(names((await t.call('library')).decks)).toEqual(['com pdf'])
  const s = await until(async () => { const s = await t.call('library-state'); return !s.busy.length && s })
  expect(names(s.items).sort()).toEqual(['Site', 'com pdf', 'plano'])
  expect(s.items.every((i) => i.deck)).toBe(true)
  expect(s.failed.sort((a, b) => a.name.localeCompare(b.name))).toEqual([{ name: 'ruim', why: 'não desenhou nada' }, { name: 'velho', why: 'exporte em PDF ou PPTX' }])
  expect(n).toBe(1)
  t.again(); await t.call('library'); await t.call('library-state')
  expect(n).toBe(1) // o PDF guardado vale para a próxima abertura
  const site = (await t.call('config')).box.files.find((f) => f.name === 'Site')
  expect(site).toMatchObject({ kind: 'HTML', path: join(t.own, 'Apresentações', 'Site') })
  await t.call('file-remove', { file: site.path })
  expect(existsSync(site.path)).toBe(false)
}, 20000)

it('refaz o PDF quando o arquivo muda', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'md-')), file = join(dir, 'x.pptx')
  let n = 0
  const d = decksModule.createDecks({ cache: join(dir, 'c'), offices: [], settle: 10, render: { pptx: async () => Buffer.from(String(++n)) } })
  const ready = () => until(async () => (await d.state(file)).pdf)
  writeFileSync(file, 'a'); const one = await ready()
  expect(await ready()).toBe(one)
  writeFileSync(file, 'ab'); expect(await ready()).not.toBe(one)
  expect(n).toBe(2)
})

it('conta o que mudou e em que parte da parede está', () => {
  const v = { key: '1', file: 'v', name: 'Vídeo', deck: false }, d = { key: '2', file: 'd', name: 'Plano', deck: true }
  expect(whatChanged([v], [d, v])).toEqual({ text: 'Novo em Apresentações: Plano', page: 1 })
  expect(whatChanged([d], [d, v])).toEqual({ text: 'Novo em Seus vídeos: Vídeo', page: 0 })
  expect(whatChanged([d, v], [{ ...d, key: '3' }, v])).toEqual({ text: 'Atualizado: Plano', page: 1 })
  expect(whatChanged([d, v], [v])).toEqual({ text: 'Arquivos atualizados', page: null })
})

it('cada arquivo guarda os seus ajustes sem mudar, e um lugar da parede tem um dono só', async () => {
  const t = start({})
  await t.call('library')
  for (const n of ['a', 'b', 'c']) t.put(`Vídeos/${n}.mp4`)
  const at = (n) => join(t.own, 'Vídeos', `${n}.mp4`), list = async () => (await t.call('library')).videos
  await list()
  expect(await t.call('file-params', { file: at('b'), opts: { place: 1, rate: 1.5, volume: 0, lixo: 1 } })).toEqual({ opts: { place: 1, rate: 1.5, volume: 0 } })
  expect((await list())[0]).toMatchObject({ name: 'b', opts: { rate: 1.5, volume: 0 } })
  await t.call('file-params', { file: at('c'), opts: { place: 1 } })
  expect((await list())[0].name).toBe('c')
  expect((await list()).find((v) => v.name === 'b').opts).toEqual({ rate: 1.5, volume: 0 })
  await t.call('file-params', { file: at('a'), opts: { place: 'fora' } })
  expect(names(await list()).sort()).toEqual(['b', 'c'])
  expect((await t.call('config')).box.files.find((f) => f.name === 'a').opts).toEqual({ place: 'fora' })
  expect(existsSync(at('a'))).toBe(true)
  t.again()
  expect(names(await list()).sort()).toEqual(['b', 'c'])
  expect((await t.call('file-params', { file: '/etc/hosts', opts: {} })).error).toBeTruthy()
  await t.call('file-remove', { file: at('c') }); t.put('Vídeos/c.mp4')
  expect((await list()).find((v) => v.name === 'c').opts).toEqual({})
})
