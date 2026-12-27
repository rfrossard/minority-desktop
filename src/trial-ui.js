// Telas de medição. Durante um teste a parede fica de lado e só o alvo da vez responde.
import { mime } from './mime.js'
import { GESTURES, QUIET_MS, Quiet, REPS, Series } from './trial.js'

const KEY = 'parede.resultados'
const ORDER = Object.keys(GESTURES)
export const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {} } catch { return {} } }
const save = (patch) => localStorage.setItem(KEY, JSON.stringify({ ...load(), ...patch }))
const clock = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`
const NAMES = { tap: 'pinça', grabstart: 'agarrar', zoomstart: 'zoom', sweep: 'varrer', flip: 'virar página', freeze: 'congelar', back: 'voltar', open: 'abrir', close: 'fechar', scrubstart: 'avançar e voltar' }

export class TrialUI {
  constructor(root) {
    this.root = root
    this.mode = null
    root.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b) this.act(b.dataset.act) })
  }
  get active() { return this.mode !== null }

  #show(mode, html) {
    this.mode = mode
    this.root.hidden = false
    this.root.className = mode
    this.root.innerHTML = html
  }
  close() {
    if (this.mode === 'quiet' && this.quiet) return this.#endQuiet(performance.now())
    this.mode = this.series = this.quiet = null
    this.root.hidden = true
    this.root.innerHTML = ''
  }

  act(name) {
    if (name === 'measure') return this.#menu()
    if (name === 'results') return this.#results()
    if (name === 'quiet') return this.#startQuiet()
    if (name === 'close') return this.close()
    if (name.startsWith('run:')) this.#run(name.slice(4))
  }

  #menu() {
    const r = load().gestures ?? {}
    this.#show('menu', `<h1>Medir gestos</h1><p>${REPS} repetições por gesto. A meta é acertar 19.</p><div class="grid">${ORDER.map((k) => `<button class="hot" data-act="run:${k}"><b>${GESTURES[k].name}</b><span>${r[k] ? `${r[k].ok} de ${r[k].reps}` : 'Ainda não medido'}</span></button>`).join('')}</div><button class="hot quiet-btn" data-act="close">Fechar</button>`)
    const group = ORDER.map((k) => GESTURES[k].mime[0])
    this.root.querySelectorAll('[data-act^="run:"]').forEach((b, i) => b.append(mime(group[i], 92, 68, group, i)))
  }

  #run(kind) {
    this.series = new Series(kind)
    this.shown = null
    this.#show('run', `<div class="top"><span id="count"></span><button class="hot quiet-btn" data-act="close">Parar</button></div><h1 id="ask"></h1><div id="show"></div><div id="dots">${'<i></i>'.repeat(REPS)}</div>${kind === 'tap' ? '<div id="target"></div>' : ''}${kind === 'drag' ? '<div id="goal"></div><div id="card"></div>' : ''}${kind === 'scrub' ? '<div id="card"></div>' : ''}${kind === 'zoom' || kind === 'window' || kind === 'spread' ? '<div id="square"></div>' : ''}`)
    this.#place()
  }

  // O alvo muda de lugar a cada repetição, em posições fixas para comparar testes.
  #place() {
    const i = this.series.index
    const spots = [[0.35, 0.5], [0.65, 0.5], [0.5, 0.42], [0.3, 0.66], [0.7, 0.66]]
    this.spot = spots[i % 5]
    this.goal = [1 - this.spot[0] + (this.spot[0] === 0.5 ? 0.22 : 0), 0.56]
    this.card = [...this.spot]
    this.#sync()
  }
  #sync() {
    const put = (id, [x, y]) => { const el = this.root.querySelector(id); if (el) { el.style.left = `${x * 100}%`; el.style.top = `${y * 100}%` } }
    put('#target', this.spot); put('#card', this.card); put('#goal', this.goal)
  }

  hit(x, y) {
    if (this.mode === 'quiet') return { id: 'any', draggable: true }
    const near = ([a, b], r) => Math.hypot((x - a) * innerWidth, (y - b) * innerHeight) < r
    if (this.series?.kind === 'tap' && near(this.spot, 85)) return { id: 'trial-target' }
    if (/drag|scrub/.test(this.series?.kind) && near(this.card, 85)) return { id: 'trial-card', draggable: true, jog: this.series.kind === 'scrub' }
    return null
  }

  event(e, t) {
    if (this.quiet) return this.quiet.event(e, t)
    const s = this.series
    if (!s) return
    if (e.target?.id === 'trial-card') {
      if (e.type === 'grabmove' && s.kind === 'drag') { this.card = [this.spot[0] + e.dx, this.spot[1] + e.dy]; this.#sync() }
      if (e.type === 'grabend') e.inside = Math.hypot((this.card[0] - this.goal[0]) * innerWidth, (this.card[1] - this.goal[1]) * innerHeight) < 80
    }
    if (e.type === 'zoommove') { const q = this.root.querySelector('#square'); if (q) q.style.scale = Math.min(3, Math.max(0.3, e.scale)) }
    if (e.type === 'spreadmove') { const q = this.root.querySelector('#square'); if (q) q.style.scale = 1 + e.dir * e.k * 0.6 }
    const before = s.index
    s.event(e)
    if (s.index !== before) this.#advance()
  }

  #advance() {
    const s = this.series
    this.root.querySelectorAll('#dots i')[s.index - 1].className = s.outcomes.at(-1)
    if (s.done) {
      save({ gestures: { ...load().gestures, [s.kind]: { ...s.result(), when: new Date().toISOString() } } })
      this.series = null
      return this.#results()
    }
    this.#place()
  }

  tick(t, state) {
    if (this.quiet) {
      this.root.querySelector('#left').textContent = clock(this.quiet.left(t))
      this.root.querySelector('#false').textContent = this.quiet.false.length
      if (!this.quiet.left(t)) this.#endQuiet(t)
      return
    }
    const s = this.series
    if (!s) return
    const before = s.index
    s.tick(t, state)
    if (s.index !== before) { this.#advance(); if (!this.series) return }
    const wait = s.kind === 'arm' ? 'Baixe as mãos' : state.armed ? 'Prepare a mão' : 'Mostre a palma para ligar o controle'
    const text = s.phase === 'go' ? GESTURES[s.kind].ask(s.index) : wait
    const key = text + s.index
    if (key === this.shown) return
    this.shown = key
    this.root.querySelector('#ask').textContent = text
    const { mime: names } = GESTURES[s.kind], name = s.phase !== 'go' && !state.armed ? 'palm' : names[s.index % names.length]
    if (this.demo !== name || !this.root.querySelector('#show canvas')) { this.demo = name; this.root.querySelector('#show').replaceChildren(mime(name, 170, 124)) }
    this.root.querySelector('#count').textContent = `${GESTURES[s.kind].name}: ${s.index + 1} de ${s.reps}`
    this.root.classList.toggle('go', s.phase === 'go')
  }

  #startQuiet() {
    this.quiet = new Quiet(performance.now())
    this.series = null
    this.#show('quiet', `<h1 id="left">${clock(QUIET_MS)}</h1><p>Converse e gesticule normalmente. Pode ligar o controle: tudo o que disparar conta como erro.</p><p><b id="false">0</b> disparos falsos</p><button class="quiet-btn" data-act="close">Encerrar (mouse ou Esc)</button>`)
  }
  #endQuiet(t) {
    save({ quiet: { ...this.quiet.result(t), when: new Date().toISOString() } })
    this.quiet = null
    this.#results()
  }

  #results() {
    this.series = null
    const { gestures = {}, quiet } = load()
    const row = (n, v, pass) => `<tr><td>${n}</td><td>${v}</td><td class="${pass === null ? '' : pass ? 'ok' : 'bad'}">${pass === null ? 'Pendente' : pass ? 'Passou' : 'Não passou'}</td></tr>`
    const rows = ORDER.map((k) => { const g = gestures[k]; return g ? row(GESTURES[k].name, `${g.ok} de ${g.reps} (${g.wrong} trocados, ${g.miss} sem resposta)`, g.pass) : row(GESTURES[k].name, 'Ainda não medido', null) })
    const q = quiet && `${quiet.false.length} em ${String(quiet.minutes).replace('.', ',')} min${quiet.false.length ? `: ${quiet.false.map((f) => NAMES[f.type]).join(', ')}` : ''}`
    rows.push(row('Disparos falsos na conversa', q || 'Ainda não medido', quiet?.complete ? quiet.pass : null))
    this.#show('results', `<h1>Resultados</h1><table>${rows.join('')}</table><div class="row"><button class="hot quiet-btn" data-act="measure">Medir gestos</button><button class="hot quiet-btn" data-act="close">Fechar</button></div>`)
  }
}
