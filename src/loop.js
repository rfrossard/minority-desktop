// Contas do carrossel: a posição cresce sem limite e as peças dão a volta por trás.
export const mod = (v, n) => ((v % n) + n) % n
/** Distância mais curta em uma volta de tamanho n, entre -n/2 e n/2. */
export const wrap = (v, n) => mod(v + n / 2, n) - n / 2
/** A volta equivalente a `slot` mais perto de onde se está: ninguém atravessa tudo para chegar ao vizinho. */
export const nearest = (slot, from, n) => Math.round(from + wrap(slot - from, n))
/** Some aos poucos junto da emenda, do lado em que sai, e aparece do outro. */
export const seam = (off, half, soft) => Math.min(1, Math.max(0, (half - Math.abs(off)) / soft))
