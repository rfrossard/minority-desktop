// Voz: baixa o modelo uma vez, com a permissão da pessoa, e cuida do processo que ouve.
const crypto = require('crypto'), fs = require('fs'), path = require('path')
// NVIDIA Parakeet TDT 0.6B v3 (CC BY 4.0), convertido pelo sherpa-onnx. A versão é fixa e cada arquivo é conferido.
const FROM = 'https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8/resolve/1b9656b62082e659d631466eedad15e7fa75b2e0/'
const FILES = [
  ['tokens.txt', 93939, 'd58544679ea4bc6ac563d1f545eb7d474bd6cfa467f0a6e2c1dc1c7d37e3c35d'],
  ['bpe.vocab', 117408, '41d5e71b3591642eff088151efd7acd4e750124cc0054c8ba9fa3245187a4804'],
  ['joiner.int8.onnx', 6355277, 'cbd02f3696e9944970111fb439d9c3fd365a80374565f13f2b9c7007d253fc98'],
  ['decoder.int8.onnx', 11845274, '0222a86147299d4dee90edf95b6d13827edb42ad8b7c9cf0b2582f030937c0b5'],
  ['encoder.int8.onnx', 653312901, '75746d7d8c3c386eb12e4a853f97bc821c577f2635aba078777ed3466c5dfd2f'],
]
const sizeOf = (f) => fs.statSync(f, { throwIfNoEntry: false })?.size ?? 0
const digest = (file) => new Promise((ok, no) => { const h = crypto.createHash('sha256'); fs.createReadStream(file).on('data', (d) => h.update(d)).on('end', () => ok(h.digest('hex'))).on('error', no) })

/** `fork()` abre o processo que ouve; `send` leva o que ele entendeu para a tela; `ask()` pede o microfone ao sistema. */
function createVoice({ dir, fetch, fork, send, ask = async () => true, files = FILES, from = FROM }) {
  const total = files.reduce((n, [, size]) => n + size, 0)
  const ready = () => files.every(([f, size]) => sizeOf(path.join(dir, f)) === size)
  let job = null, error = '', ears = null, on = false
  const state = () => ({ ready: ready(), total, got: files.reduce((n, [f, size]) => n + Math.min(size, sizeOf(path.join(dir, f)) || sizeOf(path.join(dir, `${f}.parte`))), 0), getting: !!job, on, error })

  /** Baixa o que falta. Interrompido, continua de onde parou. */
  async function run(signal) {
    fs.mkdirSync(dir, { recursive: true })
    for (const [f, size, sum] of files) {
      const file = path.join(dir, f), part = `${file}.parte`
      if (sizeOf(file) === size) continue
      let have = sizeOf(part)
      if (have > size) { fs.rmSync(part); have = 0 }
      if (have < size) {
        const r = await fetch(from + f, { signal, headers: have ? { range: `bytes=${have}-` } : {} })
        if (!r.ok) throw new Error(`O site respondeu ${r.status}.`)
        const out = fs.createWriteStream(part, { flags: have && r.status === 206 ? 'a' : 'w' })
        try { for await (const chunk of r.body) if (!out.write(chunk)) await new Promise((go, no) => { out.once('drain', go); out.once('error', no) }) } finally { await new Promise((go) => out.end(go)) }
      }
      if ((await digest(part)) !== sum) { fs.rmSync(part); throw new Error('O arquivo baixado não confere. Tente de novo.') }
      fs.renameSync(part, file)
    }
  }
  function get() {
    if (job || ready()) return state()
    error = ''
    const stop = new AbortController()
    job = { stop }
    run(stop.signal).catch((e) => { if (!stop.signal.aborted) error = /fetch|net::|network/i.test(e.message) ? 'A internet caiu. O download continua de onde parou.' : e.message }).finally(() => (job = null))
    return state()
  }
  async function start(words) {
    if (!ready()) throw new Error('Baixe o reconhecedor de voz antes.')
    if (!(await ask())) throw new Error('Sem acesso ao microfone. Libere em Ajustes do Sistema, Privacidade e Segurança, Microfone, e reabra o app.')
    if (ears) return state()
    const hot = path.join(dir, 'comandos.txt')
    fs.writeFileSync(hot, words.map((w) => String(w).replace(/[^\p{L}\p{N}' -]/gu, '').trim()).filter(Boolean).join('\n'))
    const p = (ears = fork())
    p.on('message', (m) => { if (ears === p) send(m) })
    p.on('exit', () => { if (ears !== p) return; ears = null; on = false; send({ type: 'error', text: 'O reconhecedor de voz parou.' }) })
    p.postMessage({ open: { dir, hot } })
    on = true
    return state()
  }
  function stop() { const p = ears; ears = null; on = false; p?.kill(); return state() }
  return {
    state, get, start, stop,
    pause() { job?.stop.abort(); return state() },
    remove() { job?.stop.abort(); stop(); fs.rmSync(dir, { recursive: true, force: true }); return state() },
    hear(audio) { ears?.postMessage({ audio }) },
    get on() { return on },
  }
}
module.exports = { createVoice }
