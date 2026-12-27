// Liga a câmera ao rastreador. As imagens nunca saem deste computador nem são gravadas.
export class Tracker {
  constructor(video, onHands, onProblem, cpu = false) {
    this.cpu = cpu
    this.video = video
    this.onHands = onHands
    this.onProblem = onProblem
    this.busy = false
    this.stream = null
  }

  async start() {
    await Promise.all([this.#camera(), this.#model()])
    this.#next()
  }

  async #model() {
    if (this.worker) return
    this.worker = new Worker(new URL('./tracker.worker.js', import.meta.url), { type: 'module' })
    await new Promise((resolve, reject) => {
      this.worker.onmessage = ({ data }) => {
        if (data.type === 'ready') resolve((this.delegate = data.delegate))
        else if (data.type === 'eyes') { this.eyesReady = !data.message; this.asked?.(data.message) }
        else if (data.type === 'error') reject(new Error(data.message))
        else {
          this.busy = false
          if (this.stream) this.onHands(data.hands, data.t, this.video.videoWidth / this.video.videoHeight, data.ms, data.frame, data.look)
          data.frame?.close()
        }
      }
      this.worker.onerror = (e) => reject(new Error(e.message || 'O rastreador não abriu.'))
      const at = (p) => new URL(p, document.baseURI).href
      this.worker.postMessage({ type: 'start', wasm: at('wasm'), model: at('models/hand_landmarker.task'), cpu: this.cpu })
    })
  }

  /** Abre o rastreador do rosto, uma vez. Só é usado nos quadros em que `eyes` está ligado. */
  openEyes() {
    if (this.eyesReady) return Promise.resolve()
    if (!this.worker) return Promise.reject(new Error('A câmera está desligada.'))
    return new Promise((ok, no) => {
      this.asked = (message) => (message ? no(new Error(message)) : ok())
      this.worker.postMessage({ type: 'eyes', model: new URL('models/face_landmarker.task', document.baseURI).href, delegate: this.delegate })
    })
  }

  async #camera() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60, min: 24 } },
    }).catch((e) => {
      // Câmeras que não chegam a 24 quadros ainda servem.
      if (e.name !== 'OverconstrainedError') throw e
      return navigator.mediaDevices.getUserMedia({ audio: false, video: true })
    })
    this.stream.getVideoTracks()[0].onended = () => this.onProblem('A câmera foi desconectada.')
    this.video.srcObject = this.stream
    await this.video.play()
  }

  #next() {
    if (!this.stream) return
    this.video.requestVideoFrameCallback(async (now) => {
      this.#next()
      if (this.busy || !this.stream) return
      this.busy = true
      try {
        const frame = await createImageBitmap(this.video)
        this.worker.postMessage({ type: 'frame', frame, t: now, eyes: this.eyes }, [frame])
      } catch {
        this.busy = false
      }
    })
  }

  stop() {
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = null
    this.busy = false
    this.video.srcObject = null
  }
}
