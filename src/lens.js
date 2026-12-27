// Uma só transformação liga câmera, mão e tela: o cursor fica onde a mão aparece.
// Em 1, a mão tem na tela o tamanho que tem na imagem da câmera.
export const ZOOM = 1

/** Recorte da imagem (0 a 1, já espelhada) que preenche a tela. */
export function visibleZone(width, height, aspect, zoom = ZOOM) {
  const screen = width / height
  const w = (screen > aspect ? 1 : screen / aspect) / zoom
  const h = (screen > aspect ? aspect / screen : 1) / zoom
  return { x0: 0.5 - w / 2, x1: 0.5 + w / 2, y0: 0.5 - h / 2, y1: 0.5 + h / 2 }
}

/** Ponto do MediaPipe (sem espelhar) para pixels da tela. */
export function toScreen(p, z, width, height) {
  return [((1 - p.x - z.x0) / (z.x1 - z.x0)) * width, ((p.y - z.y0) / (z.y1 - z.y0)) * height]
}

/** O inverso de toScreen. */
export function fromScreen([x, y], z, width, height) {
  return { x: 1 - z.x0 - (x / width) * (z.x1 - z.x0), y: z.y0 + (y / height) * (z.y1 - z.y0) }
}

/** Perto da borda o cursor adianta um pouco: ele chega ao canto antes de a mão sair da câmera. */
export function edge(v) {
  const u = v - 0.5
  return 0.5 + u + Math.sign(u) * 3 * Math.max(0, Math.abs(u) - 0.3) ** 2
}
/** O inverso de edge, para as mãos simuladas. */
export function unedge(v) {
  const u = Math.abs(v - 0.5)
  if (u <= 0.3) return v
  return 0.5 + Math.sign(v - 0.5) * (0.3 + (Math.sqrt(1 + 12 * (u - 0.3)) - 1) / 6)
}

/** A mesma mão desenhada menor, em volta do cursor. A leitura dos gestos não muda. */
export function resize(hand, k, zone) {
  if (k === 1) return hand
  const ax = 1 - (zone.x0 + hand.x * (zone.x1 - zone.x0)), ay = zone.y0 + hand.y * (zone.y1 - zone.y0)
  return { ...hand, size: hand.size * k, landmarks: hand.landmarks.map((p) => ({ ...p, x: ax + (p.x - ax) * k, y: ay + (p.y - ay) * k })) }
}
