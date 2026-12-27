// Ícones em traço fino, na mesma linha do HUD. O nome de cada botão fica no rótulo que aparece ao apontar.
const svg = (inside) => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" aria-hidden="true">${inside}</svg>`
const FORWARD = '<path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5"/><path d="M11.5 .8 14.6 3.5 11.5 6.4"/>'
const LID = '<path d="M2.5 12Q12 3.5 21.5 12 12 20.5 2.5 12Z"/><circle cx="12" cy="12" r="2.6"/>'
const THUMB = '<path d="M3.5 10.5H7v9H3.5Z"/><path d="M7 11.5 11 4c1.7 0 2.4 1.2 2.1 2.8L12.5 10h6.2c1.1 0 1.8 1 1.5 2l-1.8 6.2c-.2.8-.9 1.3-1.7 1.3H7"/>'

export const ICONS = {
  back: svg(`<g transform="matrix(-1 0 0 1 24 0)">${FORWARD}</g>`), forward: svg(FORWARD),
  previous: svg('<path d="M14.5 5 7.5 12l7 7"/>'), next: svg('<path d="M9.5 5l7 7-7 7"/>'),
  play: svg('<path d="M8 5v14l11-7Z" fill="currentColor" stroke="none"/>'), pause: svg('<path d="M8.5 5.5v13M15.5 5.5v13" stroke-width="3"/>'),
  full: svg('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'), small: svg('<path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/>'),
  volume: svg('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5Z"/><path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>'),
  mute: svg('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5Z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'),
  rate: svg('<path d="M4.5 17.5a9 9 0 1 1 15 0"/><path d="M12 13.5 16 8.5"/><circle cx="12" cy="13.5" r="1" fill="currentColor"/>'),
  captions: svg('<path d="M3 5.5h18v13H3Z"/><path d="M6.5 15h6M15.5 15h2M6.5 11.5h2.5M12 11.5h5.5"/>'),
  haze: svg('<path d="M12 3.5S5.5 10.5 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 10.5 12 3.5 12 3.5Z"/><path d="M12 4v17a6.5 6.5 0 0 0 6.5-6.5C18.5 10.5 12 4 12 4Z" fill="currentColor" stroke="none" opacity=".55"/>'),
  scale: svg('<path d="M13.5 4H20v6.5M10.5 20H4v-6.5M20 4l-6.5 6.5M4 20l6.5-6.5"/>'),
  angle: svg('<path d="M4 19h16M4 19 15.5 5"/><path d="M12.5 19a8.5 8.5 0 0 0-3-6.5"/>'),
  like: svg(THUMB), dislike: svg(`<g transform="matrix(1 0 0 -1 0 24)">${THUMB}</g>`),
  eyes: svg(LID), eyesOff: svg(`${LID}<path d="M4 20 20 4"/>`),
  mic: svg('<path d="M9 11V6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0Z"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>'), micOff: svg('<path d="M9 11V6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0Z"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M4 20 20 4"/>'),
  reset: svg('<path d="M5 5v5h5"/><path d="M5.5 9.5A7.5 7.5 0 1 1 4.5 13"/>'),
}
/** Troca o ícone, o número e o rótulo de um botão, só quando mudam. */
export function face(b, icon, value = '', label = '') {
  const key = `${icon}|${value}|${label}`
  if (b.face === key) return
  b.face = key
  b.innerHTML = ICONS[icon]
  // Nos saltos de tempo o número fica dentro da seta; nos outros, ao lado do ícone.
  if (value !== '') b.append(Object.assign(document.createElement('b'), { textContent: value }))
  b.classList.toggle('jump', icon === 'back' || icon === 'forward')
  b.setAttribute('aria-label', label)
}
