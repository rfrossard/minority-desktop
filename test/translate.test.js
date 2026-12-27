import { expect, it } from 'vitest'
import { isName, langOf } from '../src/translate.js'
import apiModule from '../electron/api.cjs'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

it('reconhece o idioma de títulos e textos', () => {
  expect(langOf('Bancos testam agentes de IA para o atendimento ao cliente')).toBe('pt')
  expect(langOf('OpenAI releases a new model for computer use')).toBe('en')
  expect(langOf('Los bancos prueban agentes para la atención al cliente')).toBe('es')
  expect(langOf('Les banques testent des agents pour le service client')).toBe('fr')
  expect(langOf('GPT-6', 'en')).toBe('en')
})
it('nome próprio não é traduzido', () => {
  expect(['OpenAI', 'Meta Superintelligence Labs', 'safety testing', 'AI agents'].map(isName)).toEqual([true, true, false, false])
})
it('guarda o destinatário do WhatsApp só com número completo', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'md-')), sent = []
  const handle = apiModule.createApi({ dir, box: join(dir, 'b'), pack: dir, trash() {}, fetch: async () => new Response(''), pickFolder() {}, reader: {}, share: async (t, phone) => { sent.push(phone); return 'aba' } })
  const call = async (name, body) => (await handle(new Request(`https://local/api/${name}`, body ? { method: 'POST', body: JSON.stringify(body) } : {}))).json()
  await call('whatsapp', { text: 'oi' })
  expect((await call('whats-set', { name: 'Ana', phone: '91234-5678' })).error).toContain('código do país')
  expect((await call('whats-set', { name: 'Ana', phone: '+55 (11) 91234-5678' })).whats).toEqual({ name: 'Ana', phone: '5511912345678' })
  expect((await call('whatsapp', { text: 'oi' })).to).toBe('Ana')
  await call('whats-clear', {}); await call('whatsapp', { text: 'oi' })
  expect(sent).toEqual([undefined, '5511912345678', undefined])
})
