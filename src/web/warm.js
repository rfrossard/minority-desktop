// Os maiores arquivos do site baixam logo na entrada, com uma barra do andamento: primeiro o que lê as mãos, depois o resto.
// Da segunda visita em diante vêm do próprio navegador, e a barra nem chega a aparecer.
/* global __HEAVY__ */
import { el } from './form.js'

const HANDS = /wasm|hand_/
export async function warm(heavy = __HEAVY__) {
  if (navigator.connection?.saveData) return
  const total = heavy.reduce((n, [, size]) => n + size, 0), line = el('i'), text = el('span')
  const box = el('div', { id: 'loading', role: 'progressbar', ariaLabel: 'Baixando a parede' }, line, text)
  let got = 0, shown = -1
  const draw = () => {
    const p = Math.min(99, Math.floor((got / total) * 100))
    if (p === shown) return
    shown = p; line.style.setProperty('--v', p / 100); text.textContent = `Baixando a parede: ${p}%`; box.ariaValueNow = String(p)
  }
  const wait = setTimeout(() => { draw(); document.body.append(box) }, 600)
  const pull = async ([file, size]) => {
    let mine = 0
    const count = (n) => { const add = Math.min(size, mine + n) - mine; mine += add; got += add; draw() }
    try {
      const r = await fetch(file), reader = r.body.getReader()
      for (let s; !(s = await reader.read()).done; ) count(s.value.length)
    } catch {} // o app pede de novo quando precisar e avisa se não conseguir
    count(size)
  }
  await Promise.all(heavy.filter(([f]) => HANDS.test(f)).map(pull))
  await Promise.all(heavy.filter(([f]) => !HANDS.test(f)).map(pull))
  clearTimeout(wait); box.remove()
}
