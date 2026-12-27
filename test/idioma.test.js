import { expect, it, vi } from 'vitest'
import { texts } from '../scripts/textos.mjs'

vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} })
const { english, tr } = await import('../src/i18n.js')

// O que não é texto de tela, ou aparece igual nos dois idiomas.
const CODE = /<|=>|\{[a-z]|^M\d|system-ui|px|rgba|^\[|^[#.+-]|^button|uniform|gl_Position|^vec4 |monospace|^\{\}_|^rh_|^(roda|freio)\{|https?:|hl=|^(GET|POST) |^on run argv|\bhot\b|^box |^(chips|list|show) |^Local Storage$|^[\w./*?=()-]*[/?:=(][^ ]*\{?|^(rgb|translate|inset|bytes|application|\(prefers)|^\{\}[.?]|^\{\} (slides$|when:14d$|site:)|^guia-|^ia-|^gente-|^achado-|^people\{\}|^meu-|^news/
const NAMES = /^(Blog|Instagram|Oval|Lagos|Mumbai|Gates Building|SRC|Left|Right|Enter|Escape|Slides?|Site|Keynote|Maestro|Safari|Google .*|Microsoft Edge|Brave Browser|Anthropic|OpenAI.*|English|Two Minute Papers|AI Explained|Latent Space|Hugging Face|MIT Technology Review|The Decoder|arXiv \{\})$/
// Pedaços de frases conferidas inteiras no outro teste, textos para o modelo e listas de palavras.
const PARTS = /^(, |\{\} MB$|Guardado neste computador|\{\}, uma vez só|e mais|Abre, \{\}$|\{\}: não|Mais sobre$|Menos sobre$|no novo lugar$|avançou$|em pausa$|Tradução:|Prévia:|Ajustes antigos|arquivos? (merece|copiado)|para a pasta|\{\} incluída|\{\} atenção|(mais|menos) (sensível|calmo|rápido)$|Voltou$|Avançou$|Vídeo: \{\}|WhatsApp para \{\}$)/
const FILES = /^(electron\/main\.cjs|electron\/(ai|whatsapp|render)\.cjs|src\/(digest|translate)\.js|src\/page\.js:5[1-4] |src\/settings\.js:52 |src\/commands\.js:|src\/orders\.js:(9|10) )/ // os comandos de voz, as janelas do sistema, os rótulos do verso e sugestões de busca já vêm em cada idioma

it('todo texto do app tem tradução para o inglês', () => {
  const missing = []
  for (const [t, where] of texts()) {
    if (FILES.test(`${where} `) || CODE.test(t) || NAMES.test(t) || PARTS.test(t)) continue
    if (/^[\w./:;#[\]=>()*-]+$/.test(t) && !/^[A-Z][a-z]+$/.test(t)) continue
    if (['7', 'Ana'].some((v) => english(t.replaceAll('{}', v)) !== null)) continue
    missing.push(`${where} ${t}`)
  }
  expect(missing).toEqual([])
})
it('frases montadas, números e nomes saem certos', () => {
  const cases = {
    'Vídeo: avançou 10 s': 'Video: forward 10 s',
    'Imagem 1920 × 1080, sobram faixas dos lados': 'Picture 1920 × 1080, bars on the sides',
    '3 arquivos merecem atenção. Toque nele para ver': '3 files need attention. Tap one to see',
    'Prioridade': 'Priority',
  }
  for (const [pt, en] of Object.entries(cases)) expect(english(pt)).toBe(en)
  // O que é da pessoa continua como está.
  expect(english('Relatório da Ana')).toBe(null)
  expect(english('Mais assim: Folha de S.Paulo')).toContain('Folha de S.Paulo')
  expect(tr('Prioridade')).toBe('Prioridade') // em português nada muda
})
