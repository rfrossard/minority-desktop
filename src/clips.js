// Peças de vidro curvo: vídeo, apresentação que passa sozinha e notícia. De longe são translúcidas;
// abertas, ficam nítidas e com as cores originais, para dar para ler.
import { api } from './api.js'
import * as THREE from 'three'
import { locale, tr } from './i18n.js'

const VERT = `
uniform sampler2D map; uniform vec2 size; uniform float relief, bend; varying vec2 vUv;
float lum(vec2 u){ return dot(texture2D(map, u).rgb, vec3(.3, .55, .15)); }
void main(){
  vUv = uv; vec3 p = position; p.xy *= size;
  p.z += p.x * p.x * bend;
  if (relief > .001) { float l = 0.; for (int i = 0; i < 12; i++) { float a = float(i) * 2.39996; l += lum(uv + vec2(cos(a), sin(a) * 1.7) * sqrt(float(i) + .5) * .02); } l /= 12.; vec2 k = smoothstep(0., .12, uv) * smoothstep(1., .88, uv); p.z += (l - .3) * relief * k.x * k.y; }
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`
const FRAG = `
uniform sampler2D map, map2; uniform vec4 crop; uniform float blend, clear, alpha, lift, progress, reveal, soft, loaded, time; varying vec2 vUv;
float hash(float n){ return fract(sin(n) * 43758.5453); }
void main(){
  vec2 uv = mix(crop.xy, crop.zw, vUv);
  // A imagem seguinte entra da direita para a esquerda, com uma luz na passagem.
  float pass = smoothstep(1. - blend * 1.2, 1.2 - blend * 1.2, vUv.x) * step(.0001, blend);
  vec3 c = mix(texture2D(map, uv).rgb, texture2D(map2, uv).rgb, pass) * loaded;
  float l = dot(c, vec3(.3, .55, .15));
  l = pow(l, .74) * 1.45;                                  // película superexposta
  vec3 cold = mix(vec3(.1, .42, .62), vec3(.88, .98, 1.), smoothstep(.05, 1., l)) * (l + .09);
  vec3 col = mix(mix(cold, c * 1.35, .16 + .2 * lift), c + vec3(.5, .7, .8) * pass * (1. - pass), clear);
  // Na parede, fundos brancos ficam contidos: a peça continua sendo vidro.
  float open = smoothstep(.65, 1., clear); col *= mix(.68, 1., open);
  vec2 e = smoothstep(vec2(0.), vec2(soft, soft * 1.6), vUv) * smoothstep(vec2(0.), vec2(soft, soft * 1.6), 1. - vUv);
  float edge = e.x * e.y;
  float strip = hash(floor(vUv.y * 22.) + 3.);
  float show = smoothstep(strip * .6, strip * .6 + .4, reveal);  // a cena chega em faixas de luz
  float a = alpha * edge * show;
  vec2 px = fwidth(vUv);
  float line = step(vUv.y, px.y * 2.5) * step(vUv.x, progress) + step(vUv.y, px.y * 1.2) * .3;
  line += (step(1. - px.y * 1.2, vUv.y) + step(vUv.x, px.x * 1.2) + step(1. - px.x * 1.2, vUv.x)) * lift * .7;
  vec3 light = col * a * mix(.8 + .35 * lift, 1., open) + vec3(.75, .95, 1.) * line * alpha * show * .8;
  light += vec3(.7, .93, 1.) * (1. - show) * smoothstep(0., .05, reveal) * step(.55, fract(vUv.y * 11. + time)) * alpha * .2;
  gl_FragColor = vec4(light, a * mix(.3 + .34 * min(l, .9) + .14 * lift, 1., open));
}`
const plane = new THREE.PlaneGeometry(1, 1, 64, 32)

export const glass = (map, extra = {}) => new THREE.ShaderMaterial({
  vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  uniforms: Object.fromEntries(Object.entries({ map, map2: map, blend: 0, clear: 0, size: new THREE.Vector2(1, 1), crop: new THREE.Vector4(0, 0, 1, 1), relief: 0, bend: 0, alpha: 1, lift: 0, progress: 0, reveal: 1, soft: 0.05, loaded: 1, time: 0, ...extra }).map(([k, value]) => [k, { value }])),
})

/** Uma linha de texto na parede. own: é do app, e muda com o idioma; nomes de arquivos não. */
export function caption(textValue, own = false) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 48
  const g = c.getContext('2d')
  g.font = "400 26px 'Avenir Next Condensed','Avenir Next','Helvetica Neue',system-ui,sans-serif"; g.fillStyle = '#d8f3ff'; g.textBaseline = 'middle'
  const draw = () => { g.clearRect(0, 0, 512, 48); g.fillText(own ? tr(textValue) : textValue, 2, 24) }
  draw()
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.15), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending })), { relabel: () => { draw(); t.needsUpdate = true } })
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** O que as três peças têm em comum: o vidro, o eco atrás dele e a legenda. */
class Pane {
  constructor(name, width, map, haze) {
    this.width = width
    this.haze = haze // quanto da cor original aparece com a peça na parede
    this.group = new THREE.Group()
    this.mat = glass(map, { loaded: 0, soft: 0.02 })
    this.mesh = new THREE.Mesh(plane, this.mat)
    // Eco: um recorte ampliado da mesma imagem, solto atrás dela.
    this.echoMat = glass(map, { crop: new THREE.Vector4(0.25, 0.3, 0.75, 0.85), soft: 0.3, loaded: 0 })
    this.echo = new THREE.Mesh(plane, this.echoMat)
    this.label = caption(name)
    this.group.add(this.echo, this.mesh, this.label)
    this.size(16 / 9)
    this.paused = false
  }
  size(ratio) {
    this.height = this.width / ratio
    this.mat.uniforms.size.value.set(this.width, this.height)
    this.echoMat.uniforms.size.value.set(this.width * 0.62, this.height * 0.8)
    this.echo.position.set(this.width * 0.42, this.height * 0.3, -1.1)
    this.label.position.set(-this.width / 2 + 0.8, -this.height / 2 - 0.12, 0.02)
  }
  show(maps, blend, loaded = 1) {
    for (const m of [this.mat, this.echoMat]) Object.entries({ map: maps[0], map2: maps[1] ?? maps[0], blend, loaded }).forEach(([k, v]) => (m.uniforms[k].value = v))
  }
  /** Um arquivo que não abre diz o motivo, no lugar de um vidro vazio. */
  fail(title, line) {
    this.mesh.relabel = () => this.fail(title, line)
    const c = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 }), g = c.getContext('2d')
    g.fillStyle = '#0a1b26'; g.fillRect(0, 0, 1280, 720)
    g.font = `500 64px ${FONT}`; g.fillStyle = '#fff'; wrapText(g, title, 1130, 3).forEach((l, i) => g.fillText(l, 72, 300 + i * 76))
    g.font = `400 38px ${FONT}`; g.fillStyle = '#ffc478'; wrapText(g, tr(line), 1130, 2).forEach((l, i) => g.fillText(l, 72, 560 + i * 50))
    this.broken = true
    this.show([new THREE.CanvasTexture(c)], 0)
  }
  light(t, { alpha, lift, reveal, focus }, progress) {
    const u = this.mat.uniforms
    u.alpha.value = alpha; u.lift.value = lift; u.reveal.value = reveal; u.progress.value = progress
    u.clear.value = clamp(this.haze + 0.25 * lift + focus, 0, 1)
    u.time.value = (t / 4000) % 1; u.bend.value = 0.045 * (1 - focus)
    this.echoMat.uniforms.alpha.value = alpha * 0.22 * (1 - focus); this.echoMat.uniforms.reveal.value = reveal
    this.label.material.opacity = alpha * reveal * (1 - focus) * 0.9
  }
}

export class Clip extends Pane {
  constructor({ src, name, subs = [], opts = {}, frames = 12 }, width) {
    const video = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, preload: 'auto', src })
    const map = new THREE.VideoTexture(video)
    super(name, width, map, 0.4)
    this.video = video
    this.src = src
    this.subs = subs
    this.opts = opts // os ajustes deste arquivo, feitos em Ajustes
    this.volume = opts.volume ?? loudness()
    this.see = 0 // transparência escolhida
    // Aberto, o vídeo para no fim; tocar de novo recomeça.
    video.addEventListener('ended', () => (this.paused = true))
    this.frames = frames
    this.wanted = null
    video.addEventListener('error', () => this.fail(name, 'Este vídeo não abre aqui. Exporte em MP4 (H.264).'))
    video.addEventListener('loadeddata', () => { this.size(video.videoWidth / video.videoHeight); this.show([map], 0) })
  }
  setVolume(v) { this.volume = v; if (this.opts.volume === undefined) try { localStorage.setItem('maestro.volume', v) } catch {} }
  /** Aberto para assistir: com som, do ponto e do jeito escolhidos para este arquivo. Só repete se for pedido. */
  watch(on) {
    const { start = 0, rate = 1, haze = 0, volume, repeat } = this.opts, v = this.video
    v.loop = !on || !!repeat
    this.paused = false
    v.playbackRate = on ? rate : 1
    this.see = on ? haze : 0
    if (!on) return
    this.volume = volume ?? loudness()
    const go = () => { v.currentTime = start < v.duration ? start : 0 }
    if (v.readyState) go(); else v.addEventListener('loadedmetadata', go, { once: true })
  }
  /** Tira com os quadros do vídeo, feita à parte para não mexer no que está tocando. */
  async sheet(alive) {
    if (this.strip) return this.strip
    const v = Object.assign(document.createElement('video'), { muted: true, preload: 'auto', src: this.src })
    await once(v, 'loadeddata')
    const c = Object.assign(document.createElement('canvas'), { width: 256 * this.frames, height: 144 }), g = c.getContext('2d')
    for (let i = 0; i < this.frames && alive(); i++) { v.currentTime = Math.min(v.duration - 0.05, ((i + 0.5) / this.frames) * v.duration); await once(v, 'seeked'); cover(g, v, v.videoWidth, v.videoHeight, i) }
    v.removeAttribute('src'); v.load()
    return alive() ? (this.strip = c) : null
  }
  get duration() { return this.video.duration || 6 }
  get at() { return this.wanted ?? this.video.currentTime }
  /** Segundos de cada toque na seta: vídeo longo anda mais. */
  get hop() { return this.duration < 40 ? 5 : this.duration < 600 ? 10 : 30 }
  get clock() { return `${mmss(this.at)} de ${mmss(this.duration)}` }
  frameTime(i) { return ((i + 0.5) / this.frames) * this.duration }
  get frame() { return Math.floor((this.at / this.duration) * this.frames) }
  get settled() { return this.wanted === null || Math.abs(this.video.currentTime - this.wanted) < 0.05 }
  seek(s) { this.wanted = clamp(s, 0, this.duration - 0.05) }
  release() { this.wanted = null }
  /** Toca, para ou procura o quadro pedido. */
  run(o) {
    const v = this.video
    if (this.wanted !== null) {
      if (!v.paused) v.pause()
      if (!v.seeking && Math.abs(v.currentTime - this.wanted) > 0.03) v.currentTime = this.wanted
    } else if (o.awake && !this.paused) { if (v.paused && v.readyState > 1) v.play().catch(() => {}) } else if (!v.paused) v.pause()
  }
  step(t, dt, o) {
    const v = this.video
    this.run(o)
    // Só o vídeo aberto tem som, e ele entra aos poucos.
    const loud = o.sound ? this.volume : 0
    v.volume = clamp(v.volume + (loud - v.volume) * Math.min(1, dt * 3), 0, 1)
    if (v.muted !== !(o.sound || v.volume > 0.02)) v.muted = !v.muted
    if (!o.sound && v.muted) v.volume = 0
    this.light(t, this.see ? { ...o, alpha: o.alpha * (1 - this.see * clamp(o.focus, 0, 1)) } : o, o.focus > 0.5 ? 0 : this.at / this.duration)
  }
}
const loudness = () => { try { const v = parseFloat(localStorage.getItem('maestro.volume')); return v >= 0 && v <= 1 ? v : 0.85 } catch { return 0.85 } }
const once = (v, name) => new Promise((ok, no) => { v.addEventListener(name, ok, { once: true }); v.addEventListener('error', no, { once: true }) })
/** Desenha a imagem inteira no espaço i da tira, cortando o que sobra. */
function cover(g, image, w, h, i) {
  const k = Math.max(256 / w, 144 / h), sw = 256 / k, sh = 144 / k
  g.drawImage(image, (w - sw) / 2, (h - sh) / 2, sw, sh, i * 256, 0, 256, 144)
}

const PASS_S = 0.7 // passagem de um slide para o outro
/** Apresentação: cada slide fica na tela o tempo de ler o que ele tem. */
export class Deck extends Pane {
  constructor({ name, slides, open, opts = {}, frames = 12 }, width) {
    super(name, width, blank, 0.62)
    this.frames = frames
    this.opts = opts
    this.time = 0
    this.wanted = null
    this.maps = new Map()
    this.setSlides(slides ?? [])
    // PDF de uma pasta: as páginas são desenhadas quando chega a vez delas.
    this.opened = open?.().then((s) => this.setSlides(s)).catch((e) => this.fail(name, e?.name === 'PasswordException' ? 'Este PDF tem senha.' : 'Este PDF não abre. Exporte de novo e inclua outra vez.'))
  }
  /** Aberta: começa no slide escolhido e, se for pedido, fica parada nele. */
  watch(on) {
    if (!on) return
    this.paused = this.opts.auto === 'nao'
    const go = () => { this.go((this.opts.first ?? 1) - 1); this.release() }
    if (this.slides.length) go(); else this.opened?.then(go)
  }
  setSlides(slides) {
    this.slides = slides
    this.starts = []
    this.duration = slides.reduce((s, q) => (this.starts.push(s), s + (this.opts.pace ?? q.ms / 1000)), 0) || 1
    this.frames = Math.min(12, slides.length || 1)
  }
  async sheet(alive) {
    await this.opened
    if (this.strip || this.slides.length < 2) return this.strip
    const c = Object.assign(document.createElement('canvas'), { width: 256 * this.frames, height: 144 }), g = c.getContext('2d')
    for (let i = 0; i < this.frames && alive(); i++) { const image = await this.slides[this.#pick(i)].load(384); cover(g, image, image.width, image.height, i) }
    return alive() ? (this.strip = c) : null
  }
  get at() { return this.wanted ?? this.time }
  get slide() { let i = this.slides.length - 1; while (i > 0 && this.starts[i] > this.at) i--; return Math.max(0, i) }
  /** Vai para um slide, sem passar das pontas. */
  go(i) { if (this.slides.length) this.seek(this.starts[clamp(i, 0, this.slides.length - 1)] + 0.001) }
  get clock() { return `Slide ${this.slide + 1} de ${this.slides.length}` }
  #pick(i) { return Math.round((i * (this.slides.length - 1)) / Math.max(1, this.frames - 1)) }
  frameTime(i) { return this.starts[this.#pick(i)] ?? 0 }
  get frame() { let i = this.frames - 1; while (i > 0 && this.#pick(i) > this.slide) i--; return i }
  get settled() { return true }
  seek(s) { this.wanted = clamp(s, 0, this.duration - 0.05) }
  release() { if (this.wanted !== null) this.time = this.starts[this.slide] ?? 0; this.wanted = null }
  #map(i) {
    if (!this.slides[i]) return null
    if (!this.maps.has(i)) {
      const e = { tex: null }
      this.maps.set(i, e)
      this.slides[i].load().then((image) => {
        if (this.maps.get(i) !== e) return
        e.tex = new THREE.Texture(image); e.tex.anisotropy = 4; e.tex.generateMipmaps = true; e.tex.minFilter = THREE.LinearMipmapLinearFilter; e.tex.needsUpdate = true
      }).catch(() => this.maps.delete(i))
    }
    return this.maps.get(i).tex
  }
  step(t, dt, o) {
    if (o.awake && !this.paused && this.wanted === null && this.slides.length > 1) this.time = (this.time + dt) % this.duration
    if (o.alpha > 0 && !this.broken) {
      const i = this.slide, n = this.slides.length
      const tex = this.#map(i)
      if (n > 1) this.#map((i + 1) % n)
      // Só os slides vizinhos ficam na memória.
      for (const [k, e] of this.maps) if (k !== i && k !== (i + 1) % n && k !== (i + n - 1) % n && k !== this.shown) { e.tex?.dispose(); this.maps.delete(k) }
      if (tex && this.shown !== i) { this.from = this.shown === undefined ? null : this.maps.get(this.shown)?.tex; this.shown = i; this.pass = this.from ? 0 : 1 }
      this.pass = Math.min(1, (this.pass ?? 1) + dt / PASS_S)
      const now = this.maps.get(this.shown)?.tex
      if (now) this.show(this.from && this.pass < 1 ? [this.from, now] : [now], this.from && this.pass < 1 ? this.pass : 0)
    }
    this.light(t, o, o.focus > 0.5 ? 0 : this.at / this.duration)
  }
}
const blank = new THREE.DataTexture(new Uint8Array([20, 40, 52, 255]), 1, 1); blank.needsUpdate = true
export const loadImage = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i }

const FONT = "'Avenir Next Condensed','Avenir Next','Helvetica Neue',system-ui,sans-serif"
function wrapText(g, text, width, max) {
  const lines = []
  let line = ''
  for (const w of text.split(' ')) {
    if (line && g.measureText(`${line} ${w}`).width > width) { lines.push(line); line = w } else line = line ? `${line} ${w}` : w
    if (lines.length === max) { lines[max - 1] = lines[max - 1].replace(/\W*$/, '') + '…'; return lines }
  }
  return line ? [...lines, line] : lines
}
export function ago(date, now = Date.now()) {
  const h = (now - date) / 36e5
  if (h < 1) return 'agora há pouco'
  if (h < 24) return `há ${Math.floor(h)} h`
  const d = Math.floor(h / 24)
  return d === 1 ? 'ontem' : d < 30 ? `há ${d} dias` : new Date(date).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })
}

/** Notícia, artigo ou vídeo das fontes e buscas: imagem, título, fonte e data. */
export class Card extends Pane {
  constructor(entry, width) {
    super('', width, blank, 0.7)
    this.canvas = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 })
    this.tex = new THREE.CanvasTexture(this.canvas)
    this.tex.anisotropy = 4
    this.label.visible = false
    this.mesh.relabel = () => this.#draw(this.image)
    this.set(entry)
  }
  set(entry) {
    this.entry = entry
    this.image = null
    this.#draw()
    if (entry?.image) api.image(entry.id).then(loadImage).then((i) => this.entry === entry && this.#draw((this.image = i))).catch(() => {})
  }
  #draw(image) {
    const g = this.canvas.getContext('2d'), e = this.entry, W = 1280, H = 720
    g.fillStyle = '#0a1b26'; g.fillRect(0, 0, W, H)
    if (image) {
      const k = Math.max(W / image.width, H / image.height)
      g.drawImage(image, (W - image.width * k) / 2, (H - image.height * k) / 2, image.width * k, image.height * k)
    }
    const f = g.createLinearGradient(0, H * 0.1, 0, H)
    f.addColorStop(0, `rgba(6,20,29,${image ? 0.05 : 0})`); f.addColorStop(0.5, `rgba(6,20,29,${image ? 0.72 : 0})`); f.addColorStop(1, 'rgba(6,20,29,.96)')
    g.fillStyle = f; g.fillRect(0, 0, W, H)
    g.textBaseline = 'alphabetic'
    if (!e) { g.font = `300 52px ${FONT}`; g.fillStyle = '#8fc3d8'; g.fillText(tr('Buscando novidades'), 64, H - 70) } else {
      g.font = `500 64px ${FONT}`
      const lines = wrapText(g, e.title, W - 128, 3)
      let y = H - 72 - (lines.length - 1) * 74
      if (!image && e.summary) {
        g.font = `400 34px ${FONT}`; g.fillStyle = '#b9d3de'
        wrapText(g, e.summary, W - 128, 4).forEach((l, i) => g.fillText(l, 64, 96 + i * 48))
        g.font = `500 64px ${FONT}`
      }
      if (e.profile) { // sem capa: as iniciais num anel e a rede ao lado
        const ini = e.title.split(' ').filter(Boolean).map((p) => p[0]), x = 210, r = 118
        g.strokeStyle = 'rgba(126,214,240,.35)'; g.lineWidth = 3; g.beginPath(); g.arc(x, 216, r, 0, 7); g.stroke()
        g.strokeStyle = '#ffc478'; g.lineWidth = 8; g.beginPath(); g.arc(x, 216, r + 16, -2.2, -0.7); g.stroke()
        g.strokeStyle = '#7ed6f0'; g.beginPath(); g.arc(x, 216, r + 16, 0.6, 2.5); g.stroke()
        g.textAlign = 'center'; g.fillStyle = '#e8f7fc'; g.font = `300 104px ${FONT}`; g.fillText([ini[0], ini.length > 1 ? ini.at(-1) : ''].join('').toUpperCase(), x, 253); g.textAlign = 'left'
        g.font = `300 96px ${FONT}`; g.fillStyle = '#8fc3d8'; g.fillText(e.source, 400, 250); g.font = `500 64px ${FONT}`
      }
      g.fillStyle = '#fff'; lines.forEach((l, i) => g.fillText(l, 64, y + i * 74))
      g.font = `500 36px ${FONT}`; g.fillStyle = '#ffc478'; g.fillText([...(e.profile ? [] : [e.source]), ...[e.embed ? 'Últimas publicações' : e.profile ? 'Abrir o perfil' : e.pinned ? 'incluído por você' : ago(e.date), e.vote > 0 ? 'mais assim' : e.why].filter(Boolean).map(tr)].join('  ·  '), 64, y - 84)
      if (e.kind === 'video') {
        g.fillStyle = 'rgba(6,20,29,.66)'; g.beginPath(); g.arc(W - 120, 120, 58, 0, 7); g.fill()
        g.fillStyle = '#fff'; g.beginPath(); g.moveTo(W - 138, 88); g.lineTo(W - 88, 120); g.lineTo(W - 138, 152); g.fill()
      }
    }
    this.tex.needsUpdate = true
    this.show([this.tex], 0)
  }
  step(t, dt, o) { this.light(t, o, 0) }
}
