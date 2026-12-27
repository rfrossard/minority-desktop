// A marca: cinco luzes, uma para cada ponta de dedo, formam o M. As duas diagonais se
// encontram como polegar e indicador na pinça, e os cantos são a moldura feita com as mãos.
const DOTS = [[36, 86, -34, 26], [36, 36, -20, -34], [60, 65, 4, 40], [84, 36, 26, -30], [84, 86, 36, 18]]

export const logo = () => `<svg class="logo" viewBox="0 0 120 120" aria-hidden="true">
<g class="corners" fill="none" stroke="#9fd8ee" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 38V16Q12 12 16 12H38"/><path d="M108 82V104Q108 108 104 108H82"/></g>
<g class="lines" fill="none" stroke="#e9f7fd" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="1" d="M60 65L36 36V86"/><path pathLength="1" d="M60 65L84 36V86"/></g>
${DOTS.map(([x, y, dx, dy], i) => `<g class="dot" style="--x:${dx}px;--y:${dy}px"><circle cx="${x}" cy="${y}" r="11" fill="${i === 2 ? '#ffc478' : '#9fd8ee'}" opacity=".22"/><circle cx="${x}" cy="${y}" r="6" fill="${i === 2 ? '#ffc478' : '#fff'}"/></g>`).join('')}
</svg>`

export const INTRO = 3000 // ms até as mãos aparecerem

/** Mostra a abertura com o logo grande e, depois, a marca pequena no canto durante a calibragem. */
export function intro(root) {
  root.innerHTML = `${logo()}<p>Minority Desktop</p>`
  root.hidden = false
}
