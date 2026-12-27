// Voz: o microfone, o reconhecedor e o sinal na tela. O áudio só existe enquanto é ouvido: nada é gravado nem enviado.
import { api } from './api.js'
import { ICONS } from './icons.js'
import { put, tr } from './i18n.js'

const ON = 'maestro.voz', CALL = 'maestro.voz.nome'
const stored = (k) => { try { return localStorage.getItem(k) ?? '' } catch { return '' } }
const store = (k, v) => { try { localStorage.setItem(k, v) } catch {} }

export class Voice {
  /** onText: uma fala inteira. onSpeech: alguém começou a falar. onNeed: falta baixar o reconhecedor. words: o que ele deve esperar. */
  constructor(root, { onText, onSpeech, onNeed, onState, words }) {
    Object.assign(this, { root, onText, onSpeech, onNeed, onState, words })
    this.state = 'off' // off, opening, on
    this.level = 0
    this.always = stored(CALL) === 'sempre' // chamar pelo nome em toda fala, e não só com som ou apresentando
    this.button = root.querySelector('button')
    this.text = root.querySelector('span')
    window.maestro?.onVoice?.((m) => this.#got(m))
    this.#show(true)
  }
  get on() { return this.state === 'on' }
  setAlways(v) { this.always = v; store(CALL, v ? 'sempre' : '') }
  /** Quem deixou a voz ligada a encontra ligada, desde que o reconhecedor esteja baixado. */
  async resume() { if (stored(ON) === 'sim' && (await api.voice()).ready) return this.set(true) }
  async set(on = this.state === 'off') {
    if (!on) { store(ON, ''); this.#close(); await api.send('voice-stop').catch(() => {}); return 'Voz desligada' }
    if (this.state !== 'off') return ''
    if (!(await api.voice()).ready) { this.onNeed(); return '' }
    this.state = 'opening'; this.#show()
    const mine = (this.turn = Symbol('vez'))
    try {
      const ready = new Promise((ok, no) => (this.waiting = { ok, no }))
      ready.catch(() => {})
      await api.send('voice-start', { words: this.words() })
      await ready
      // Sem a redução de ruído do navegador: ela corta sílabas, e o reconhecedor lida melhor com o ruído do que com os cortes.
      const mic = await navigator.mediaDevices.getUserMedia({ video: false, audio: { channelCount: 1, echoCancellation: true, noiseSuppression: false, autoGainControl: true } })
      if (this.turn !== mine) { mic.getTracks().forEach((t) => t.stop()); return '' }
      this.mic = mic
      this.audio = new AudioContext({ sampleRate: 16000 })
      await this.audio.audioWorklet.addModule('ouvido.js')
      const node = new AudioWorkletNode(this.audio, 'ouvido', { numberOfOutputs: 0 })
      node.port.onmessage = ({ data }) => this.hear(data)
      this.audio.createMediaStreamSource(mic).connect(node)
      mic.getAudioTracks()[0].onended = () => { this.set(false); this.#say('O microfone foi desconectado') }
      this.state = 'on'; store(ON, 'sim'); this.#show()
      return 'Voz ligada'
    } catch (e) {
      this.#close()
      api.send('voice-stop').catch(() => {})
      return e.name === 'NotAllowedError' ? 'Sem acesso ao microfone. Libere em Ajustes do Sistema, Privacidade e Segurança, Microfone, e reabra o app.' : e.name === 'NotFoundError' ? 'Nenhum microfone encontrado.' : `A voz não ligou: ${tr(e.message)}`
    }
  }
  /** Um pedaço de som, em 16 mil amostras por segundo. */
  hear(chunk) {
    let sum = 0
    for (const v of chunk) sum += v * v
    this.level = Math.max(Math.sqrt(sum / chunk.length), this.level * 0.7)
    window.maestro?.hear(chunk)
  }
  #got(m) {
    if (m.type === 'ready') return this.waiting?.ok()
    if (m.type === 'error') { this.waiting?.no(new Error(m.text)); if (this.on) { this.#close(); this.#say(m.text) } return }
    if (!this.on) return
    if (m.type === 'speech') { this.talking = m.on; if (m.on) this.onSpeech(); return }
    if (m.type === 'text') { this.heard = m; this.onText(m.text) }
  }
  #close() {
    this.turn = null
    this.state = 'off'; this.talking = false; this.level = 0; this.waiting = null
    this.mic?.getTracks().forEach((t) => t.stop())
    this.audio?.close().catch(() => {})
    this.mic = this.audio = null
    this.#show()
  }
  #say(text) { this.note(text) }
  /** O que foi ouvido, ao lado do microfone, por alguns segundos. ok: virou comando. */
  note(text, ok = true, own = false) {
    this.text.translate = !own
    put(this.text, text)
    this.text.className = ok ? '' : 'dim'
    this.until = performance.now() + 4500
  }
  #show(first) {
    const on = this.state !== 'off'
    this.root.className = this.state
    this.button.innerHTML = ICONS[on ? 'mic' : 'micOff']
    this.button.setAttribute('aria-label', on ? 'Desligar a voz' : 'Ligar a voz')
    this.button.title = this.button.getAttribute('aria-label')
    if (!on) put(this.text, '')
    if (!first) this.onState()
  }
  tick(now) {
    if (this.until && now > this.until) { this.until = 0; put(this.text, '') }
    const v = this.on ? Math.min(1, this.level * 9) : 0
    if (Math.abs(v - (this.drawn ?? -1)) > 0.02) { this.drawn = v; this.root.style.setProperty('--v', v.toFixed(2)) }
    this.level *= 0.94
  }
}
