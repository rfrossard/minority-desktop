// O que está na parede: os vídeos e as apresentações da pessoa, as novidades das fontes e buscas e os painéis.
// Cada parte tem lugares fixos em torno de quem olha: az (radianos), y e r (distância); w é a largura.
// O meio superior fica livre: é onde a própria pessoa aparece refletida.
import { Card, Clip, Deck } from './clips.js'
import { api } from './api.js'
import { Holo } from './holo.js'
import { Campus, Model } from './models.js'
import { openPdf } from './pdf.js'

export const PAGES = ['Seus vídeos', 'Apresentações', 'Novidades', 'Influenciadores', 'Painéis', 'Objetos 3D']
const PLACES = {
  0: [[-0.38, 1.6, 9.2, 4.6], [0.4, 1.55, 8.9, 4.4], [0.02, -1.55, 8.6, 4.2], [0.5, -1.35, 8.2, 3], [-0.24, -0.25, 12.6, 4], [0.24, 0.25, 12.8, 4], [-0.52, -0.9, 11, 3.2]],
  1: [[-0.37, 1.35, 8.6, 4.5], [0.38, 1.35, 8.6, 4.5], [0.4, -1.5, 8.4, 4], [-0.06, -1.65, 8.8, 3.9]],
  2: [[-0.42, 1.85, 8.8, 3.6], [0.42, 1.85, 8.8, 3.6], [-0.46, -0.2, 9.4, 3.3], [0.46, -0.25, 8.8, 3.5], [0.02, -1.95, 8.6, 3.5], [0.44, -2.25, 8.8, 3.1], [-0.16, 0.1, 13, 3.6], [0.16, 0.1, 13.4, 3.6]],
}
PLACES[3] = PLACES[2]
export const HOLOS = [
  ['relogio', 'Relógio', -0.42, 1.25, 8.6, 3.5], ['leitura', 'Leitura da câmera', 0.42, 1.25, 8.6, 3.5], ['maos', 'Suas mãos', 0, -1.55, 8, 3.7],
  ['sistema', 'Máquina', -0.45, -1.75, 8, 2.6], ['gestos', 'Gestos da sessão', 0.45, -1.75, 8, 2.6],
]
// Os objetos 3D ficam só na parte deles, em três linhas de quatro.
export const MODELS = [
  ['carro', 'Carro elétrico'], ['robo', 'Robô humanoide'], ['mao', 'Mão robótica'], ['quantico', 'Computador quântico'],
  ['cerebro', 'Cérebro'], ['rede', 'Rede neural'], ['chip', 'Chip de IA'], ['ideias', 'Mapa de ideias'],
  ['agentes', 'Agentes de IA'], ['terra', 'Terra e satélites'], ['pagamentos', 'Rede de pagamentos'], ['campus', 'Campus de Stanford'],
].map(([id, name], i) => [id, name, 5, ((i % 4) - 1.5) * 0.3, [2.05, -0.15, -2.35][Math.floor(i / 4)], 8.8, 1.8])
export const NEWS = 12
/** O que dizer quando as pastas mudam, e em que parte da parede está o que chegou. */
export function whatChanged(before, after) {
  const fresh = after.filter((a) => !before.some((b) => b.file === a.file)), other = after.filter((a) => !fresh.includes(a) && !before.some((b) => b.key === a.key))
  const say = (list, one, more) => `${list.length === 1 ? one : more}: ${list[0].name}${list.length > 1 ? ` e mais ${list.length - 1}` : ''}`
  const lead = fresh[0] ?? other[0], page = lead ? (lead.deck ? 1 : 0) : null
  if (!lead) return { text: 'Arquivos atualizados', page }
  const same = (fresh.length ? fresh : other).filter((f) => f.deck === lead.deck)
  return { text: fresh.length ? say(same, `Novo em ${PAGES[page]}`, `Novos em ${PAGES[page]}`) : say(same, 'Atualizado', 'Atualizados'), page }
}

const place = (page, i, p) => {
  // Sem lugar na parede, a peça aparece só nas fileiras.
  const [az, y, r, w] = PLACES[page][i] ?? [0, 0, 10, 3.6]
  return { ...p, page: PLACES[page][i] ? page : -9, az, y, r, w, flat: true }
}

// `raw` é o que o arquivo tem de próprio: a prévia troca os ajustes ali, e a peça montada depois já os segue.
const clip = (v, i) => place(0, i, { kind: 'clip', id: v.id, name: v.name, path: v.path, raw: v, make: (w) => new Clip(v, w) })
const deck = (d, i) => { const raw = { ...d, open: () => openPdf(d.src) }; return place(1, i, { kind: 'deck', id: d.id, name: d.name, path: d.path, raw, make: (w) => new Deck(raw, w) }) }
/** Uma peça só, de um arquivo que não coube na parede. Null enquanto a apresentação é preparada. */
export async function loadOne(path) {
  const { video, deck: pdf } = await api.send('library-one', { path })
  return video ? clip(video, 99) : pdf ? deck(pdf, 99) : null
}
/** Monta as peças e as fileiras com os arquivos da pasta do app e das pastas escolhidas. */
export async function loadContent() {
  const { videos, decks } = await api.library()
  return [
    ...videos.map(clip),
    ...decks.map(deck),
    ...Array.from({ length: NEWS }, (_, i) => place(2, i, { kind: 'news', feed: 'news', id: `ia-${i}`, name: 'Novidade', make: (w) => new Card(null, w) })),
    ...Array.from({ length: NEWS }, (_, i) => place(3, i, { kind: 'news', feed: 'people', id: `gente-${i}`, name: 'Influenciador', make: (w) => new Card(null, w) })),
    ...HOLOS.map(([id, name, az, y, r, w]) => ({ kind: 'holo', id, name, page: 4, az, y, r, w, make: () => new Holo(id) })),
    ...MODELS.map(([id, name, page, az, y, r, w]) => ({ kind: 'model', id, name, page, az, y, r, w, make: () => (id === 'campus' ? new Campus() : new Model(id, name)) })),
  ]
}
// A outra arrumação: fileiras por assunto, uma atrás da outra.
export const ROWS = [['Seus vídeos', 'clip'], ['Apresentações', 'deck'], ['Novidades', 'news', 'news'], ['Influenciadores', 'news', 'people'], ['Objetos 3D', 'model'], ['Painéis', 'holo']]
