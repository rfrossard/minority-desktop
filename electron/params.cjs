// Os ajustes que cada arquivo tem no app. Ficam na configuração: o arquivo não muda.
// O que está fora destes limites é ignorado; o que é igual ao padrão não é guardado.
const SHARED = { scale: [0.5, 1.6, 1], angle: [-60, 60, 0] }
const RULES = {
  clip: { ...SHARED, start: [0, 86400, 0], volume: [0, 1], rate: [0.5, 2, 1], haze: [0, 0.8, 0], captions: ['sim', 'nao'], repeat: ['sim'] },
  deck: { ...SHARED, first: [1, 500, 1], pace: [2, 120], auto: ['nao'], show: ['sim'] },
}
const PLACES = { clip: 7, deck: 4 } // lugares que a parede tem para cada um

function clean(kind, input) {
  const out = {}
  for (const [key, rule] of Object.entries({ ...RULES[kind], place: null })) {
    const v = input?.[key]
    if (key === 'place') { if (v === 'fora' || (Number.isInteger(v) && v >= 1 && v <= PLACES[kind])) out.place = v } else if (typeof rule[0] === 'string') { if (rule.includes(v)) out[key] = v } else if (typeof v === 'number' && Number.isFinite(v)) {
      const n = Math.round(Math.min(rule[1], Math.max(rule[0], v)) * 100) / 100
      if (n !== rule[2]) out[key] = n
    }
  }
  return out
}
/** A ordem da parede: os escondidos saem, quem tem lugar marcado fica nele, os outros seguem por chegada. */
function arrange(list, items) {
  const place = (f) => items[f.root]?.place, free = list.filter((f) => place(f) === undefined)
  for (const f of list.filter((q) => place(q) >= 1).sort((a, b) => place(a) - place(b))) free.splice(place(f) - 1, 0, f)
  return free
}
module.exports = { RULES, PLACES, clean, arrange }
