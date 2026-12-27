// Teste de um arquivo, sem mexer no que está na parede: abre à parte, vai até o ponto escolhido e confere o que vai aparecer.
// Cada linha diz se está bem ('ok'), se merece atenção ('aviso') ou se não funciona ('erro').
import { loadOne } from './content.js'
import { loadSubs } from './subs.js'

const wait = (target, name, ms = 8000) => new Promise((ok, no) => {
  const late = setTimeout(() => no(new Error('demorou demais para responder')), ms)
  target.addEventListener(name, () => { clearTimeout(late); ok() }, { once: true })
  target.addEventListener('error', () => { clearTimeout(late); no(new Error('não abre aqui. Exporte em MP4 (H.264)')) }, { once: true })
})
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const shape = (w, h) => (Math.abs(w / h - 16 / 9) < 0.03 ? '' : w < h ? ', em pé: sobram faixas dos lados' : w / h < 16 / 9 ? ', sobram faixas dos lados' : ', sobram faixas em cima e embaixo')

/** Uma imagem toda da mesma cor costuma ser um quadro vazio. */
export function flat(data) {
  let lo = 255, hi = 0
  for (let i = 0; i < data.length; i += 4) { const v = (data[i] + data[i + 1] + data[i + 2]) / 3; if (v < lo) lo = v; if (v > hi) hi = v }
  return hi - lo < 6
}
const blank = (image) => { const c = Object.assign(document.createElement('canvas'), { width: 64, height: 36 }), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(image, 0, 0, 64, 36); return flat(g.getImageData(0, 0, 64, 36).data) }

async function clip({ src, subs }, opts) {
  const out = [], v = Object.assign(document.createElement('video'), { muted: true, preload: 'auto', src })
  try {
    await wait(v, 'loadeddata')
    out.push(['ok', `Abre, ${mmss(v.duration)} de duração`])
    out.push([v.videoHeight < 480 ? 'aviso' : 'ok', `Imagem ${v.videoWidth} × ${v.videoHeight}${v.videoHeight < 480 ? ', pequena para tela cheia' : ''}${shape(v.videoWidth, v.videoHeight)}`])
    const start = opts.start ?? 0
    if (start >= v.duration) out.push(['aviso', `Começaria em ${mmss(start)}, depois do fim: vai começar do início`])
    else {
      const at = wait(v, 'seeked'); v.currentTime = Math.min(v.duration, start + 0.5); await at // meio segundo depois: muitos vídeos começam no preto
      out.push(blank(v) ? ['aviso', `O quadro em ${mmss(start)} é todo de uma cor`] : ['ok', `Começa em ${mmss(start)} com imagem`])
    }
    const sound = v.captureStream?.().getAudioTracks().length
    if (sound !== undefined) out.push(sound ? ['ok', opts.volume === 0 ? 'Tem som, mas vai abrir mudo' : 'Tem som'] : ['aviso', 'O arquivo não tem som'])
    if (subs.length) { const n = (await loadSubs(subs[0].src).catch(() => [])).length; out.push(n ? ['ok', `Legenda com ${n} falas`] : ['aviso', 'A legenda não pôde ser lida']) } else if (opts.captions === 'sim') out.push(['aviso', 'Legenda ligada, mas falta o arquivo .srt ou .vtt ao lado do vídeo'])
  } finally { v.removeAttribute('src'); v.load() }
  return out
}
async function deck(p, opts) {
  const slides = await p.open(), out = [], n = slides.length, pages = `${n} ${n === 1 ? 'slide' : 'slides'}`
  if (!n) throw new Error('não tem nenhum slide')
  let empty = [], bad = []
  for (let i = 0; i < n; i++) try { if (blank(await slides[i].load(384))) empty.push(i + 1) } catch { bad.push(i + 1) }
  out.push(['ok', `Abre, ${pages}`])
  const which = (list) => `${list.length === 1 ? 'Slide' : 'Slides'} ${list.slice(0, 6).join(', ')}${list.length > 6 ? ` e mais ${list.length - 6}` : ''}`
  if (bad.length) out.push(['erro', `${which(bad)}: não ${bad.length === 1 ? 'desenha' : 'desenham'}`])
  if (empty.length) out.push(['aviso', `${which(empty)} em branco`])
  if (!bad.length && !empty.length) out.push(['ok', 'Todos os slides têm conteúdo'])
  const first = opts.first ?? 1
  out.push(first > n ? ['aviso', `Começaria no slide ${first}, que não existe: vai começar no ${n}`] : ['ok', `Começa no slide ${first}`])
  out.push(['ok', `Passa inteira em ${mmss(slides.reduce((s, q) => s + (opts.pace ?? q.ms / 1000), 0))}`])
  return out
}
/** Devolve { level, lines }. Nunca falha: o que não abre vira uma linha de erro. */
export async function check(path, opts = {}) {
  let lines
  try {
    const p = await loadOne(path)
    lines = !p ? [['aviso', 'Ainda está sendo preparada. Teste de novo em instantes']] : p.kind === 'clip' ? await clip(p.raw, opts) : await deck(p.raw, opts)
  } catch (e) { lines = [['erro', e?.name === 'PasswordException' ? 'Este PDF tem senha' : /^não abre/i.test(e.message) ? e.message.replace(/^n/, 'N') : `Não abre: ${e.message}`]] }
  if (opts.place === 'fora') lines.push(['aviso', 'Está escondido: não aparece na parede nem para apresentar'])
  return { level: ['erro', 'aviso', 'ok'].find((l) => lines.some(([q]) => q === l)), lines }
}
