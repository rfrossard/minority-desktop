// Avançar e voltar com uma mão: a distância até o ponto da pinça escolhe a velocidade, como em um joystick.
// Um movimento de menos de uma palma basta, e a mão nunca precisa chegar à borda da imagem.
export const DEAD = 0.25 // até aqui, para os dois lados, fica parado
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

/** Quanto a mão vale para cada lado, em partes da tela. Perto da borda o curso encolhe. */
export const reachFrom = (x, palm) => ({ left: Math.max(0.03, Math.min(palm, x * 0.8)), right: Math.max(0.03, Math.min(palm, (1 - x) * 0.8)) })
export const offsetOf = (dx, reach) => clamp(dx / (dx < 0 ? reach.left : reach.right), -1.2, 1.2)

/** Direção e força, de 0 a 1. */
export function push(offset) {
  const k = clamp((Math.abs(offset) - DEAD) / (1 - DEAD), 0, 1)
  return { dir: k ? Math.sign(offset) : 0, k }
}
/** Segundos de vídeo por segundo: devagar perto do meio, rápido longe. Vídeo longo corre mais. */
export const speed = (k, duration) => 1.5 + (clamp(duration / 8, 5, 60) - 1.5) * k * k
/** O contrário de speed: a força que dá estes segundos de vídeo por segundo. */
export const forceFor = (v, duration) => Math.sqrt(clamp((v - 1.5) / (speed(1, duration) - 1.5), 0, 1))
/** Espera até o próximo slide enquanto a mão continua de lado. */
export const pause = (k) => 1000 - 650 * k

/** Um quadro do avanço. s guarda { p, offset, dir, next }; p.kind diz se é vídeo ou slides. */
export function drive(s, t, dt) {
  const b = s.p.body, { dir, k } = push(s.offset)
  if (dir !== s.dir) { s.dir = dir; s.next = 0 }
  // No meio, o vídeo fica parado no quadro.
  if (!dir) return s.p.kind === 'clip' ? b.seek(b.at) : undefined
  s.moved = true
  if (s.p.kind === 'clip') return b.seek(b.at + dir * speed(k, b.duration) * dt)
  if (t < s.next) return
  b.go(b.slide + dir)
  // O primeiro slide passa na hora; os outros esperam, e esperam menos com a mão mais longe.
  s.next = t + (s.next ? pause(k) : 1000)
}
