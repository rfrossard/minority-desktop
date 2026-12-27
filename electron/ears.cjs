// Ouvidos: um processo à parte, só para reconhecer fala no próprio computador. O áudio chega em pedaços,
// é separado em falas e vira texto; nada é gravado nem sai da máquina.
const path = require('path')
let S = null
for (const from of [path.join(__dirname, '..', 'voz', 'node_modules', 'sherpa-onnx-node'), 'sherpa-onnx-node']) { try { S = require(from); break } catch (e) { if (from === 'sherpa-onnx-node') setImmediate(() => send({ type: 'error', text: e.message.split('\n')[0] })) } }
const port = process.parentPort, send = (m) => port.postMessage(m)
const RATE = 16000, WINDOW = 512
let rec = null, vad = null, rest = new Float32Array(0), talking = false

function open({ dir, hot }) {
  const at = (f) => path.join(dir, f)
  rec = new S.OfflineRecognizer({
    featConfig: { sampleRate: RATE, featureDim: 80 },
    modelConfig: { transducer: { encoder: at('encoder.int8.onnx'), decoder: at('decoder.int8.onnx'), joiner: at('joiner.int8.onnx') }, tokens: at('tokens.txt'), modelType: 'nemo_transducer', modelingUnit: 'bpe', bpeVocab: at('bpe.vocab'), numThreads: 2, debug: 0 },
    // As palavras dos comandos ganham um empurrão: soltas, elas são curtas demais para o modelo saber o idioma.
    decodingMethod: 'modified_beam_search', maxActivePaths: 4, hotwordsFile: hot, hotwordsScore: 3,
  })
  vad = new S.Vad({ sileroVad: { model: path.join(__dirname, 'silero_vad.onnx'), threshold: 0.5, minSilenceDuration: 0.45, minSpeechDuration: 0.12, maxSpeechDuration: 14, windowSize: WINDOW }, sampleRate: RATE, debug: false, numThreads: 1 }, 30)
  send({ type: 'ready' })
}
function hear(chunk) {
  if (!vad) return
  const all = new Float32Array(rest.length + chunk.length)
  all.set(rest); all.set(chunk, rest.length)
  let i = 0
  for (; i + WINDOW <= all.length; i += WINDOW) vad.acceptWaveform(all.slice(i, i + WINDOW))
  rest = all.slice(i)
  const now = vad.isDetected()
  if (now !== talking) { talking = now; send({ type: 'speech', on: now }) }
  while (!vad.isEmpty()) {
    const { samples } = vad.front(false)
    vad.pop()
    // Um pouco de silêncio em volta: sem ele, a primeira sílaba de uma palavra solta se perde.
    const padded = new Float32Array(samples.length + RATE * 0.6)
    padded.set(samples, RATE * 0.3)
    const s = rec.createStream(), t = Date.now()
    s.acceptWaveform({ samples: padded, sampleRate: RATE })
    rec.decode(s)
    const text = String(rec.getResult(s).text ?? '').trim()
    if (text) send({ type: 'text', text, ms: Date.now() - t, seconds: samples.length / RATE })
  }
}
port.on('message', ({ data }) => { try { if (data.open) open(data.open); else if (data.audio) hear(new Float32Array(data.audio)) } catch (e) { send({ type: 'error', text: e.message }) } })
