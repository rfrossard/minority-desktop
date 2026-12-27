// Orientações por escrito ao lado do campus: os três trechos e o passo da vez.
import { LEGS } from './campus.js'

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n }
const tens = (m) => Math.round(m / 10) * 10

export class RoutePanel {
  constructor(root) { this.root = root; this.key = '' }
  show(where) {
    const key = where ? `${where.leg}.${where.step}` : ''
    if (key === this.key) return
    this.key = key
    this.root.hidden = !where
    if (!where) return
    const total = LEGS.reduce((s, l) => s + l.meters, 0), minutes = LEGS.reduce((s, l) => s + l.minutes, 0)
    this.root.replaceChildren(
      el('h2', { textContent: `Do Oval à loja: ${(total / 1000).toFixed(1).replace('.', ',')} km, ${minutes} min a pé` }),
      ...LEGS.map((leg, i) => el('section', { className: i === where.leg ? 'now' : '' },
        el('h3', {}, `${i + 2}. ${leg.to}`, el('span', { textContent: `${tens(leg.meters)} m · ${leg.minutes} min` })),
        // Só o trecho da vez abre os passos: a pessoa lê uma coisa de cada vez.
        ...(i === where.leg ? [el('ol', {}, ...leg.steps.map(([, text], j) => el('li', { className: j === where.step ? 'now' : '', textContent: text })))] : []))),
      el('small', { textContent: 'Mapa © colaboradores do OpenStreetMap, via Overture Maps. Tempos calculados a 80 m por minuto.' }),
    )
  }
}
