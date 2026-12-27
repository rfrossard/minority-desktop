// Legendas em arquivo (.srt ou .vtt), com o mesmo nome do vídeo e ao lado dele.
const time = (s) => { const m = /(?:(\d+):)?(\d+):(\d+)[.,](\d+)/.exec(s); return m ? (Number(m[1] ?? 0) * 60 + Number(m[2])) * 60 + Number(m[3]) + Number(`0.${m[4]}`) : NaN }

export function parseSubs(text) {
  const out = []
  for (const block of text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split(/\n{2,}/)) {
    const lines = block.split('\n'), i = lines.findIndex((l) => l.includes('-->'))
    if (i < 0) continue
    const [from, to] = lines[i].split('-->').map(time)
    const words = lines.slice(i + 1).join('\n').replace(/<[^>]*>|\{\\[^}]*\}/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim()
    if (to > from && words) out.push({ from, to, text: words })
  }
  return out.sort((a, b) => a.from - b.from)
}
export const lineAt = (cues, t) => cues.filter((c) => t >= c.from && t < c.to).map((c) => c.text).join('\n')

export async function loadSubs(src) {
  const bytes = await (await fetch(src)).arrayBuffer()
  // Legendas antigas costumam vir na codificação do Windows.
  try { return parseSubs(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) } catch { return parseSubs(new TextDecoder('windows-1252').decode(bytes)) }
}
