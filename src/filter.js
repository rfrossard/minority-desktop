// Filtro One Euro: firme com a mão parada, rápido com a mão em movimento.
const alpha = (cutoff, dt) => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt))

export class OneEuro {
  constructor(minCutoff = 1.4, beta = 6) {
    this.minCutoff = minCutoff
    this.beta = beta
    this.value = null
    this.speed = 0
  }
  next(v, dt) {
    if (this.value === null) return (this.value = v)
    this.speed += alpha(1.5, dt) * ((v - this.value) / dt - this.speed)
    this.value += alpha(this.minCutoff + this.beta * Math.abs(this.speed), dt) * (v - this.value)
    return this.value
  }
}
