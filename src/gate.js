// A fresta de luz da abertura: duas linhas partem do meio e a tela seguinte aparece entre elas.
const ease = (k) => 1 - (1 - k) ** 3
const still = matchMedia('(prefers-reduced-motion: reduce)')
export const OPENS = 620

/** Linhas de luz nas duas bordas do vão. */
export function slit(g, x, gap, y, h, glow) {
  const wide = 90 + 60 * glow
  g.save(); g.globalCompositeOperation = 'lighter'
  for (const s of gap ? [-1, 1] : [1]) {
    const at = x + s * gap, f = g.createLinearGradient(at - wide, 0, at + wide, 0)
    f.addColorStop(0, 'rgba(120,210,245,0)'); f.addColorStop(0.5, `rgba(205,242,255,${0.5 * glow})`); f.addColorStop(1, 'rgba(120,210,245,0)')
    g.fillStyle = f; g.fillRect(at - wide, y, wide * 2, h)
    g.fillStyle = `rgba(240,252,255,${0.8 * glow})`; g.fillRect(at - 0.75, y, 1.5, h)
  }
  g.restore()
}

export class Gate {
  /** el: o que aparece entre as linhas. rect: onde, em partes da tela; sem ele, a tela toda. */
  open(t, el, rect = { x: 0, y: 0, w: 1, h: 1 }) {
    this.stop()
    if (still.matches) return
    Object.assign(this, { t, el, rect, on: true })
    if (el) el.style.clipPath = 'inset(0 50%)'
  }
  stop() { if (this.el) this.el.style.clipPath = ''; this.el = null; this.on = false }
  draw(g, w, h, t) {
    if (!this.on) return
    const k = Math.min(1, (t - this.t) / OPENS), e = ease(k), { x, y, w: W, h: H } = this.rect
    if (k >= 1) return this.stop()
    if (this.el) this.el.style.clipPath = `inset(0 ${(1 - e) * 50}%)`
    slit(g, (x + W / 2) * w, (e * W * w) / 2, y * h, H * h, 1 - k * k)
  }
}
