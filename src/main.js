import { GestureEngine } from './engine.js'
import { Cursor } from './cursor.js'
import { Present, SLIDE } from './present.js'
import { Guide, suggest, ACTIONS, handed, voicing } from './guide.js'
import { api } from './api.js'
import { WEB } from './where.js'
import { loadContent, NEWS, whatChanged } from './content.js'
import { resize, visibleZone } from './lens.js'
import * as mimes from './mime.js'
import { RoutePanel } from './route-panel.js'
import { KEYS, FileSource, Player, StreamSource } from './player.js'
import { DEAD, drive, forceFor, push } from './jog.js'
import { Gate } from './gate.js'
import { face } from './icons.js'
import { Page } from './page.js'
import { lineAt } from './subs.js'
import { WORDS } from './commands.js'
import { Orders } from './orders.js'
import { Voice } from './voice.js'
import { put, relabel, tr } from './i18n.js'
import { LANGS, mainLang, newsIn, setMain } from './translate.js'
import { EyesUI } from './eyes-ui.js'
import { dragGain, handSize, pageEffort, palmEveryTime, pinchBoost, Settings, showEyes, soundHand } from './settings.js'
import { Tracker } from './tracker.js'
import { RitualUI, saved } from './ritual-ui.js'
import { TrialUI } from './trial-ui.js'
import { Wall } from './wall.js'
import { XRay } from './xray.js'
import { demoHands, screenHand } from './demo.js'
import { synthHand } from './synth.js'

const $ = (s) => document.querySelector(s)
const flags = new URLSearchParams(location.search)
const demo = flags.has('demo')
const video = $('#cam')
const wall = new Wall($('#wall'), await loadContent())
const cursor = new Cursor($('#hands'))
const xray = new XRay($('#backdrop'), $('#xray'))
const trial = new TrialUI($('#trial'))
const guide = new Guide($('#guide'))
const settings = new Settings($('#settings'), { onNews: () => { loadNews(true); loadPeople() }, onFiles: () => checkFiles(true), onShow: showPiece, onTune: (path, opts) => wall.tune(path, opts) })
const ritual = new RitualUI($('#ritual'), (profile, finished) => {
  Object.assign(engine.o, { hands: {} }, profile)
  wall.reveal = finished ? wall.reveal : 1
  xray.power = 1
  // O movimento que abriu a parede não pode abrir também uma peça.
  engine.pair = null
  engine.pairRest = performance.now() + 1000
  if (finished) engine.arm(performance.now())
  guide.event({ type: finished ? 'ready' : 'none' }, {}, {}, performance.now())
})

// Modo apresentação: começa da peça aberta ou da escolha, e volta para onde estava.
const present = new Present($('#present'), { onExit: () => { document.body.classList.remove('presenting'); api.send('fullscreen', { on: false }).catch(() => {}) } })
function startPresent(p) {
  freeze(false)
  stopReading()
  if (!p) { const kinds = ['deck', 'clip'], list = wall.items.filter((q) => kinds.includes(q.kind) && !q.body.broken); present.choose(list) } else {
    // Ao sair, a peça apresentada está aberta, no slide em que parou.
    wall.focus(p)
    present.start(p, performance.now())
    api.send('fullscreen', { on: true }).catch(() => {})
  }
  document.body.classList.add('presenting')
}
addEventListener('mousemove', () => present.showing && present.stir(performance.now()))

let frozen = false
// Novidades: chegam pela internet, das fontes e buscas escolhidas em Conteúdos.
async function loadNews(force) {
  if (frozen) return
  const n = await api.news(force)
  const none = { kind: 'texto', id: 'vazio', date: Date.now(), source: document.title, title: n.offline ? 'Sem acesso às fontes' : 'Nenhuma novidade no período escolhido', summary: n.offline ? 'Confira a internet ou inclua fontes e buscas em Conteúdos.' : 'Aumente o período em Conteúdos, para todas as fontes ou só para algumas.' }
  const items = n.items.length ? n.items.slice(0, NEWS) : [none], lang = mainLang(), round = (loadNews.round = Symbol('leva'))
  // Títulos no idioma principal: o original aparece na hora e a tradução o substitui.
  if (!wall.items.some((p) => p.body.entry)) wall.setNews(items)
  const done = await newsIn(items, lang).catch((e) => { console.error('Tradução:', e.message); return items })
  if (round === loadNews.round && !frozen) wall.setNews(done)
}
// Influenciadores: os vídeos deles e os perfis nas outras redes.
async function loadPeople() {
  if (frozen) return
  const r = await api.people(), none = { kind: 'texto', id: 'vazio', date: Date.now(), source: document.title, title: r.any ? 'Nenhuma novidade dos influenciadores' : 'Inclua influenciadores', summary: r.any ? 'Ligue alguém ou inclua contas em Conteúdos, Influenciadores.' : 'Em Conteúdos, Influenciadores, junte o canal do YouTube e os perfis no X, LinkedIn e Instagram de quem você acompanha.' }
  const items = r.items.length ? r.items : [{ ...none, title: tr(none.title), summary: tr(none.summary) }], round = (loadPeople.round = Symbol('leva'))
  if (!wall.items.some((p) => p.feed === 'people' && p.body.entry)) wall.setNews(items, 'people')
  const done = await newsIn(items, mainLang()).catch(() => items)
  if (round === loadPeople.round && !frozen) wall.setNews(done, 'people')
}
setInterval(loadPeople, 20 * 60000)
setInterval(loadNews, 20 * 60000)
// As pastas mandam: o que entra ou sai pelo Finder muda a parede, montada de novo sem repetir a calibragem.
let known = null, seen = null, told = '', waits = '', rev = 0
async function checkFiles(sure) {
  const now = await api.state()
  if (now === null) return
  const key = JSON.stringify([now.items.map((i) => i.key), now.subs])
  const note = (text) => { if (text && text !== waits) guide.event({ type: 'note', text }, {}, {}, performance.now()); waits = text }
  known ??= { key, items: now.items, failed: now.failed }
  // Um arquivo ainda sendo copiado muda a cada leitura: espera duas iguais.
  const steady = sure || key === seen
  seen = key
  if (key === known.key) {
    const bad = now.failed.find((f) => !known.failed.some((g) => g.name === f.name && g.why === f.why))
    if (bad) { known.failed = now.failed; return note(`Não abri ${bad.name}: ${bad.why}`) }
    return note(now.busy.length ? `Preparando ${now.busy[0]}` : '')
  }
  if (!steady) return
  const { text, page } = whatChanged(known.items, now.items)
  if (wall.open || present.active || ritual.active || settings.active || trial.active || frozen || view.hands.some((h) => h.pinching)) {
    if (told !== key) { told = key; if (settings.active) settings.refresh(); else if (wall.open && !present.active && !frozen) note(`${text}. Entra quando você fechar`) }
    return
  }
  sessionStorage.setItem('maestro.segue', text)
  if (page !== null) sessionStorage.setItem('maestro.vai', page)
  location.reload()
}
checkFiles()
setInterval(() => checkFiles(), 15000)
// O aviso do sistema chega na hora; a leitura completa das pastas só acontece quando algo mudou.
setInterval(async () => { const r = await api.rev(); if (r !== rev || (known && seen !== known.key)) { rev = r; checkFiles() } }, 1500)
addEventListener('focus', () => checkFiles())

// O vídeo ou a página abre em uma janela própria no centro. Nada é desenhado por cima dela.
let reading = null
/** Uma peça achada em Conteúdos: a parede vai até ela e a abre; vídeo, notícia e perfil já abrem no leitor. */
function showPiece({ item, entry }) { showItem(wall.items.find((q) => !q.off && (item ? q.id === item : q.body.entry?.id === entry?.id))) }
function showItem(p) {
  if (!p) return say('Essa peça saiu da parede. Atualize as novidades')
  stopReading()
  wall.restore({ mode: p.page < 0 ? 'rows' : 'wall', page: Math.max(0, p.page), row: wall.rows.findIndex((r) => (p.feed ? r.feed === p.feed : r.kind === p.kind)), open: p })
  if (p.body.entry) read(p)
}
function read(p) {
  const e = p.body.entry
  if (!e || e.id === 'vazio') return
  // Embaixo do vídeo ficam os controles: nada pode cobrir o player.
  const wide = e.kind === 'video', w = wide ? Math.min(0.72, 1 - 232 / innerWidth, ((innerHeight - 270) * 16) / 9 / innerWidth) : Math.min(0.66, 1080 / innerWidth, 1 - 420 / innerWidth)
  const h = wide ? (w * innerWidth * 9) / 16 / innerHeight : (innerHeight - 160) / innerHeight
  // A página fica ao lado do painel de gestos, sem cobrir as sugestões.
  const rect = { x: wide ? (1 - w) / 2 : Math.max((1 - w) / 2, 396 / innerWidth), y: 72 / innerHeight, w, h }
  opening = true
  gate.open(performance.now(), null, rect)
  api.send('read', { id: e.id, rect }).then((r) => {
    if (!r.open) return
    if (wall.open !== p) return api.send('read-close')
    reading = e.kind
    if (wide) { stream = new StreamSource(p, rect); player.attach(stream) } else page.start(e, rect)
  }).catch(() => {}).finally(() => (opening = false))
}
// Trocar de tela abre a seguinte por uma fresta de luz, como na abertura do app.
const gate = new Gate()
let scene = null
function change(now) {
  const next = ritual.active ? 'ritual' : trial.active ? 'trial' : settings.active ? 'settings' : present.active ? 'present' : wall.mode
  if (next === scene) return
  const from = scene
  scene = next
  if (from && from !== 'ritual' && next !== 'ritual') gate.open(now, $({ trial: '#trial', settings: '#settings', present: '#present' }[next] ?? '#wall'))
}
const page = new Page($('#page'))
let opening = false, gesture = null
function stopReading() {
  if (!reading) return
  if (stream?.full) api.send('fullscreen', { on: false }).catch(() => {})
  page.stop()
  gesture = null
  reading = stream = null
  jog = null
  api.send('read-close').catch(() => {})
  wall.close()
  if (voted) { voted = false; setTimeout(() => loadNews(), 900) }
}
const player = new Player($('#player'))
let stream = null, jog = null
/** O vídeo que está aberto agora, em arquivo ou do YouTube, e os controles que valem para ele. */
let watched = null
function watching() {
  if (stream) return stream
  const p = wall.open?.kind === 'clip' && !wall.open.body.broken ? wall.open : null
  if (watched?.p !== p) watched = p && new FileSource(p)
  return watched
}
// O som pela mão esquerda: pinça para cima ou para baixo leva o valor junto; mão girada aumenta ou diminui aos poucos.
let tuning = null, lastTap = null
const meter = $('#sound')
const sounding = () => (present.showing ? (present.video ? present.p.body : null) : watching())
const setSound = (s, v) => { v = Math.min(1, Math.max(0, v)); if (s.setVolume) s.setVolume(v); else s.volume = v; showSound(v) }
function showSound(v) {
  meter.querySelector('b').textContent = v < 0.005 ? 'Mudo' : `${Math.round(v * 100)}%`
  meter.querySelector('i').style.height = `${v * 100}%`
  // O player do YouTube não pode ser coberto: ali o valor aparece ao lado, na coluna dos controles.
  meter.classList.toggle('on', !stream)
  meter.until = performance.now() + 900
}
function mute(s) { const v = s.volume > 0.005 ? ((s.before = s.volume), 0) : s.before || 0.8; setSound(s, v); return v ? `Som: ${Math.round(v * 100)}%` : 'Sem som' }
function soundEvent(e) {
  const s = sounding()
  if (!s) return
  if (e.type === 'soundstart') { tuning = { s, from: s.volume, offset: 0 }; showSound(s.volume) }
  if (!tuning) return
  if (e.type === 'soundmove') { if (e.by !== undefined) setSound(s, tuning.from + e.by); else tuning.offset = e.offset }
  if (e.type === 'soundend') { tuning = null; say(`Som: ${Math.round(s.volume * 100)}%`, 'sound') }
}
/** Duas pinças seguidas: a mão do som tira ou devolve o som; a outra avança. A pausa da primeira se desfaz na segunda. */
function doubleTap(e, s, t) {
  const twice = lastTap && lastTap.s === s && lastTap.hand === e.hand && t - lastTap.t < 700
  lastTap = twice ? null : { s, hand: e.hand, t }
  if (!twice) return
  if (e.hand === engine.o.soundHand) return say(mute(s), 'mute')
  if (present.showing) present.step(1, t); else step(1)
}
/** O que os olhos comandam: um vídeo ou uma apresentação, abertos ou em tela cheia. No resto do app os olhos não existem. */
function gazed() {
  if (frozen || settings.active || trial.active || ritual.active || (present.active && !present.showing)) return null
  const p = present.showing ? present.p : wall.open
  return stream ?? (['clip', 'deck'].includes(p?.kind) && !p.body.broken ? p : null)
}
const eyes = new EyesUI($('#eyes'), {
  onState: () => { showEyes(eyes); if (settings.active) settings.redraw() },
  onCommand: ({ type, side }) => {
    const s = gazed(), t = performance.now()
    if (type === 'holdend') return endGaze()
    if (!s) return ''
    if (type === 'hold') return startGaze(s, side === 'right' ? 1 : -1, t)
    if (type === 'double') return fullVideo() ? 'Tela cheia' : 'Tamanho normal'
    if (side !== 'right') return ''
    if (present.showing) present.toggle(t); else toggle()
    const b = s.body
    return (present.showing && !present.video ? present.still : b.paused) ? 'Pausa' : s.kind === 'deck' ? 'Passando sozinha' : 'Tocando'
  },
})
// Um olho fechado avança ou volta enquanto não abre, começando devagar. Usa o mesmo caminho da pinça mantida.
let gaze = null
function startGaze(p, dir, t) {
  endGaze()
  const { body } = p
  gaze = { p, body, sign: dir, t0: t, from: p.kind === 'deck' ? body.slide : body.at, offset: 0, dir: 0, next: 0 }
  if (stream) jog = gaze; else if (present.showing) { present.began = 0; present.settle = false; present.jog = gaze } else wall.scrub = gaze
  return p.kind === 'deck' ? (dir > 0 ? 'Próximo slide' : 'Slide anterior') : dir > 0 ? 'Avançando' : 'Voltando'
}
function endGaze() {
  if (!gaze) return ''
  const { p, body, from } = gaze, deck = p.kind === 'deck', moved = Math.round(Math.abs((deck ? body.slide : body.at) - from))
  body.release()
  // Quem passou um slide quer ficar nele.
  if (deck && !present.showing) body.paused = true
  if (jog === gaze) jog = null
  if (present.jog === gaze) present.jog = null
  if (wall.scrub === gaze) wall.scrub = null
  const back = gaze.sign < 0
  gaze = null
  return deck ? `Slide ${body.slide + 1}` : `${back ? 'Voltou' : 'Avançou'} ${moved} s`
}
let waking = false
/** Abre a leitura dos olhos, uma vez. Fica pronta desde o começo; o rosto só é lido quando há o que mostrar ou comandar. */
async function openEyes(quiet) {
  if (eyes.on || waking) return eyes.on
  if (!demo) {
    waking = true
    try { await tracker.openEyes() } catch (e) { if (!quiet) say(`Os olhos não ligaram: ${e.message}`); return false } finally { waking = false }
  }
  eyes.ready()
  return true
}
/** Liga ou desliga os comandos dos olhos. */
async function toggleEyes(on = !(eyes.on && eyes.armed)) {
  if (on && !(await openEyes())) return
  eyes.arm(on)
  say(`Comandos dos olhos ${on ? 'ligados' : 'desligados'}`, 'eyes')
  eyes.say(on ? 'Ligados' : 'Desligados', performance.now())
}
/** Alterna entre a tela cheia e o tamanho normal, sem parar nem recomeçar o vídeo. Devolve se ficou cheia. */
function fullVideo() {
  if (stream) {
    const on = !stream.full, s = stream
    s.fill(on)
    api.send('fullscreen', { on }).catch(() => {})
    // A janela muda de tamanho aos poucos: o player se ajusta de novo quando ela assenta.
    for (const ms of [250, 900]) setTimeout(() => stream === s && s.fill(s.full), ms)
    return on
  }
  const p = present.showing ? present.p : wall.open, was = p.body.paused
  if (present.showing) present.close(); else { startPresent(p); present.began = 0 }
  if (p.kind === 'clip') p.body.paused = was
  return present.showing
}
/** Dois punhos: a peça aberta volta ao jeito original; sem nada aberto, a parede ou a fileira se arruma. */
function rearrange(t) {
  const s = watching(), p = wall.open
  wall.counts.reset = (wall.counts.reset ?? 0) + 1
  if (page.open) page.reset()
  else { s?.straighten(); if (!stream) wall.reset() }
  if (!p) gate.open(t, null)
  say(page.open ? 'Notícia de frente' : p ? `${p.name}: no jeito original` : 'Tudo de volta ao lugar', 'reset')
}
/** Mais ou menos notícias como a que está aberta. A parede se rearruma quando ela fecha, não na frente da pessoa. */
async function vote(v) {
  const p = wall.open, e = p?.body.entry
  if (!e || e.id === 'vazio') return
  const r = await api.send('vote', { id: e.id, v }).catch((x) => (say(x.message), null))
  if (!r) return
  e.vote = r.vote
  voted = true
  say(!r.vote ? 'Voto desfeito' : v > 0 ? `Mais notícias assim, de ${r.source}` : `Menos notícias assim, de ${r.source}`, 'like')
}
let voted = false
for (const [act, icon, name] of [['vote:1', 'like', 'Mais assim'], ['vote:-1', 'dislike', 'Menos assim']]) face($(`#leaf [data-act="${act}"]`), icon, '', name)
function turnPage(dir = 1) { page.flip(dir); const who = page.entry?.profile; say(page.back ? (who ? 'Verso do perfil' : 'Verso da notícia') : who ? 'De volta ao perfil' : 'De volta à notícia', 'turnPage') }
const say = (text, uses) => text && guide.event({ type: 'step', text, uses }, {}, {}, performance.now())
function toggle() {
  const s = watching() ?? wall.open?.body
  if (!s) return
  if (s.toggle) s.toggle(); else s.paused = !s.paused
  say(`${wall.open.name}: ${s.paused ? 'em pausa' : 'tocando'}`, 'play')
}
wall.onread = read
let scrollFrom = 0
// Caminho percorrido: cada tela nova entra na lista e o punho puxado volta uma.
const past = []
let here = null
const same = (a, b) => a.mode === b.mode && a.page === b.page && a.row === b.row && a.open === b.open && a.reading === b.reading
function track() {
  // Uma peça de Novidades abre direto no vídeo ou na página: a capa não é uma tela do caminho.
  if (opening) return
  const now = { ...wall.spot, reading }
  if (here && same(here, now)) return
  // Quem fecha uma peça já voltou: a lista encolhe em vez de crescer.
  if (past.length && same(past.at(-1), now)) past.pop()
  else if (here) { past.push(here); if (past.length > 40) past.shift() }
  here = now
}
/** Volta uma tela. Devolve false quando não há para onde voltar. */
function goBack() {
  freeze(false)
  track()
  if (reading) { stopReading(); track(); return true }
  let to
  do to = past.pop(); while (to && same({ ...to, reading: null }, here))
  if (!to) return false
  wall.restore(to)
  here = { ...wall.spot, reading: null }
  return true
}
function freeze(on) {
  if (on === frozen) return
  frozen = on
  wall.freeze(on)
  document.body.classList.toggle('frozen', on)
  if (reading) api.send('read-pause', { on }).catch(() => {})
}
/** Com uma página aberta, os gestos valem para ela. Devolve true quando o gesto já foi atendido. */
function readerEvent(e) {
  if (!reading) return false
  if (e.type === 'close') { stopReading(); return true }
  // Virar a mão vira a folha. Varrer passa para a novidade seguinte.
  if (e.type === 'flip' && page.open) { turnPage(-e.dir); return true }
  if (e.type === 'sweep' || e.type === 'flip') {
    const p = wall.open
    stopReading()
    wall.focus(p); wall.event(e)
    // Passa pelas outras peças até a próxima novidade.
    for (let i = 0; i < wall.items.length && !wall.open?.body.entry; i++) wall.event(e)
    read(wall.open)
    guide.event(e, { open: p }, situation(), performance.now())
    return true
  }
  if (stream) {
    if (e.type === 'tap') toggle()
    if (e.type === 'scrubstart') jog = { p: stream, from: stream.at, offset: 0, dir: 0, next: 0 }
    if (e.type === 'scrubmove' && jog) jog.offset = e.offset
    if (e.type === 'scrubend' && jog) { const moved = stream.at - jog.from; stream.release(); jog = null; say(moved ? `Vídeo: ${moved < 0 ? 'voltou' : 'avançou'} ${Math.round(Math.abs(moved))} s` : '', 'scrub') }
    if (e.type === 'zoomstart') stream.from = stream.scale
    if (e.type === 'zoommove') stream.scale = stream.from * e.scale
    return true
  }
  if (e.type === 'grabstart') { scrollFrom = 0; gesture = null }
  // O primeiro movimento decide: para o lado gira a folha, para cima ou para baixo rola a página.
  if (e.type === 'grabmove' && !gesture && Math.max(Math.abs(e.dx), Math.abs(e.dy)) > 0.035) { gesture = Math.abs(e.dx) > Math.abs(e.dy) ? 'turn' : 'scroll'; if (gesture === 'turn') { gesture = { dx: e.dx }; page.grab() } }
  if (e.type === 'grabmove' && gesture?.dx) page.move(e.dx - gesture.dx)
  if (/^grab(end|cancel)$/.test(e.type)) { if (gesture?.dx) { page.release(); say(page.back ? 'Verso da notícia' : 'De volta à notícia', 'turnPage') } gesture = null }
  if (page.back || page.turning) return true
  // A moldura amplia o texto da página; o player do YouTube fica do tamanho dele.
  if (reading === 'texto' && /^zoom(move|end)$/.test(e.type)) api.send('read-zoom', { scale: e.scale, done: e.type === 'zoomend' }).catch(() => {})
  if (e.type === 'grabmove' && gesture === 'scroll') { const y = Math.round(-e.dy * innerHeight * 2.6); if (Math.abs(y - scrollFrom) > 3) { api.send('read-scroll', { dy: y - scrollFrom }).catch(() => {}); scrollFrom = y } }
  return true
}

let view = { armed: false, zooming: false, hands: [] }
let aspect = 16 / 9
let problem = ''
let paused = false
let lastHands = 0
let lit = 0
let frames = 0
let drawn = 0
const rate = { n: 0, since: performance.now(), fps: 0, ms: 0 }

// Botões têm prioridade e um raio de atração: a mão treme mais que o mouse.
function buttonAt(x, y) {
  const px = x * innerWidth, py = y * innerHeight
  let best = null
  let reach = 1
  const lids = eyes.on && gazed() ? [eyes.face] : []
  const view = settings.active && $('#settings main')?.getBoundingClientRect()
  const scope = present.active ? $('#present') : ritual.active ? $('#ritual') : settings.active ? $('#settings') : trial.active ? $('#trial') : null
  const tongues = present.active || trial.active ? [] : document.querySelectorAll('#tongue button')
  for (const el of [...lids, ...tongues, ...(scope ? scope.querySelectorAll('button.hot') : document.querySelectorAll('#voice button.hot, #dock button.hot, #signin:not([hidden]) button.hot, #steps:not([hidden]) button.hot, #player:not([hidden]) button.hot:not(:disabled), #leaf:not([hidden]) button.hot, #page.back:not([hidden]) button.hot'))]) {
    const r = el.getBoundingClientRect()
    if (!r.width) continue // escondido: não pode receber a pinça no canto da tela
    // Na lista que rola, o que está fora da vista não recebe a pinça.
    if (view && (r.top + r.bottom < 2 * view.top || r.top + r.bottom > 2 * view.bottom) && el.closest('main')) continue
    const d = Math.hypot(Math.max(r.left - px, 0, px - r.right), Math.max(r.top - py, 0, py - r.bottom))
    // Um botão sozinho no canto da folha atrai de mais longe. A folga conta em partes do raio de cada um.
    const near = d / (el.dataset.act === 'share' ? 60 : 30)
    if (near < reach) { reach = near; best = el }
  }
  return best && { id: 'button', el: best, act: best.dataset.act, draggable: !!best.dataset.knob }
}
const hit = (x, y) => buttonAt(x, y) ?? (present.active ? (present.showing ? SLIDE : null) : settings.active ? { id: 'page', draggable: true } : trial.active ? trial.hit(x, y) : wall.hit(x, y))

const USES = { sound: 'som', jog: 'tempo', move: 'mover' }
/** O que a mira desenha: o contorno do alvo, o nome dele e o que a mão controla agora. */
function aimOf({ over, held }) {
  if (!over) return null
  // Em volta do vídeo aberto a pinça também mexe nele: o contorno é o do vídeo.
  const o = over.id === 'space' && over.jog && wall.open ? wall.open : over
  const button = o.id === 'button', b = (button ? o.el : o.el instanceof Element ? o.el : null)?.getBoundingClientRect()
  const box = b ? { x: b.left, y: b.top, w: b.width, h: b.height } : stream && o.jog ? { x: stream.rect.x * innerWidth, y: stream.rect.y * innerHeight, w: stream.rect.w * innerWidth, h: stream.rect.h * innerHeight } : settings.active || trial.active ? null : wall.rect(o)
  if (!box) return held ? { box: null, use: held.use, text: USES[held.use] ?? '' } : null
  const name = button ? o.el.getAttribute('aria-label') || o.el.textContent.trim() : o.name ?? ''
  return { box, button, key: o.el ?? o, use: held?.use ?? null, text: button ? '' : held ? `${name} · ${USES[held.use] ?? 'solte para abrir'}` : name }
}

function act(name, el) {
  freeze(false)
  if (name === 'camera') return togglePause()
  if (name === 'present-exit') return present.close()
  if (name.startsWith('present:')) return startPresent(present.items[Number(name.slice(8))])
  if (name.startsWith('step:')) return present.active ? present.step(Number(name.slice(5)), performance.now()) : step(Number(name.slice(5)))
  if (name === 'toggle') return toggle()
  if (name === 'turn') return turnPage()
  if (name === 'leave') return stopReading()
  if (name === 'profile-page') { const { rect, entry } = page; page.flip(1); api.send(name, { id: entry.id, rect }).catch(() => {}); return say('Abrindo o perfil completo') }
  if (name === 'profile-browser') { api.send(name, { id: page.entry.id }).catch(() => {}); return say('Perfil aberto no navegador') }
  if (name.startsWith('lang:')) { const l = name.slice(5); say(`Resumo em ${LANGS[l].toLowerCase()}`); return page.speak(l) }
  if (name === 'share') { say('Abrindo o WhatsApp Web'); return page.share().then((t) => say(t, 'share')).catch((e) => say(e.message)) }
  if (name.startsWith('vote:')) return vote(Number(name.slice(5)))
  if (name.startsWith('digest:')) return page.rate(name.slice(7)).then((t) => t && say(t)).catch((e) => say(e.message))
  if (name === 'voice') return toggleVoice()
  if (name === 'eyes') return toggleEyes()
  if (name === 'eyes-map') return openEyes().then((ok) => ok && eyes.map(performance.now()))
  if (name.startsWith('knob:')) return say(player.tap(name.slice(5)), 'knob')
  if (name === 'present' && stream && el?.closest('#steps')) return fullVideo()
  if (name === 'present') return startPresent(['deck', 'clip'].includes(wall.open?.kind) && !wall.open.body.broken ? wall.open : null)
  if (name === 'yt-login') return api.send('youtube-login').then((r) => { if (r.said) say(r.said); if (stream) stream.login = !/^Login feito/.test(r.said) }).catch(() => {})
  if (name === 'yt-browser') { api.send('youtube-browser').catch(() => {}); return say('Vídeo aberto no navegador') }
  if (name === 'camera-again') return startCamera()
  if (name === 'mouse') return ritual.stop(false)
  if (name.startsWith('main:')) return speak(name.slice(5))
  if (name.startsWith('pinch:')) { settings.pinch(Number(name.slice(6))); engine.o.pinchBoost = pinchBoost(); return }
  if (/^(drag|page):/.test(name)) return settings.choose(name.slice(0, 4), Number(name.slice(5)))
  if (name.startsWith('size:')) return settings.resize(Number(name.slice(5)))
  if (name === 'settings' || name === 'content') { stopReading(); wall.close(); return settings.open(name) }
  if (settings.active && /^(measure|quiet|results|ritual)$/.test(name)) settings.close()
  if (settings.active) return settings.act(name, el)
  if (name === 'ritual') return startRitual(false)
  if (/^(rows|measure|quiet)$/.test(name)) stopReading()
  if (name === 'rows') { wall.close(); return wall.arrange(wall.mode === 'rows' ? 'wall' : 'rows') }
  trial.act(name)
}

// Setas na tela, ao lado do relógio da peça aberta. O teclado e o passador de slides usam o mesmo caminho.
const signin = $('#signin'), steps = $('#steps'), subs = $('#subs')
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
function step(dir, by) {
  if (stream) { const n = stream.hop; stream.seek(stream.at + dir * n); stream.release(); return say(`Vídeo: ${dir < 0 ? 'voltou' : 'avançou'} ${n} s`, 'scrub') }
  const uses = { deck: 'slides', clip: 'scrub', model: 'walk' }[wall.open?.kind]
  guide.event({ type: 'step', text: wall.nudge(dir), uses: by ?? uses }, {}, {}, performance.now())
}
function placeSteps(clock) {
  const names = !clock || frozen || ritual.active ? null : stream ? [`Voltar ${stream.hop} s`, `Avançar ${stream.hop} s`] : reading ? null : wall.arrows
  steps.hidden = !names
  if (!names) return
  steps.style.transform = `translate(${Math.round(clock.x)}px, ${Math.round(clock.y)}px)`
  steps.classList.toggle('busy', view.scrubbing)
  const p = wall.open, body = stream ?? p.body, [back, on, play, full] = steps.children
  // Vídeo: segundos do salto. Slides: o número do slide para onde vai.
  if (stream || p.kind === 'clip') { face(back, 'back', body.hop, names[0]); face(on, 'forward', body.hop, names[1]) } else {
    const n = p.kind === 'deck' ? p.body.slide + 1 : 0
    face(back, 'previous', n > 1 ? n - 1 : '', names[0]); face(on, 'next', n && n < p.body.slides.length ? n + 1 : '', names[1])
  }
  face(play, body.paused ? 'play' : 'pause', '', body.paused ? 'Tocar' : 'Pausar')
  full.hidden = p.id === 'campus'
  face(full, 'full', '', stream || p.kind === 'clip' ? 'Tela cheia' : 'Apresentar')
}
addEventListener('keydown', (e) => {
  const plain = e.target.tagName !== 'INPUT' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat, letter = e.key.toLowerCase()
  if (plain && letter === 'z' && !WEB) return toggleVoice()
  if (plain && !ritual.active && letter === 'o' && gazed()) return toggleEyes()
  if (plain && !frozen && letter === 'f' && gazed()) return fullVideo()
  if (present.showing) {
    const now = performance.now(), dir = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key]
    if (dir) present.step(dir, now)
    else if (e.key === ' ' || e.key === 'Enter') { if (present.video) present.toggle(now); else present.step(1, now) } else return
    return e.preventDefault()
  }
  if (settings.curating) {
    const v = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 0 }[e.key]
    if (v !== undefined) { e.preventDefault(); settings.curating.vote(v) }
    return
  }
  if (page.open && !frozen && /^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); return turnPage(e.key === 'ArrowLeft' ? -1 : 1) }
  if (e.target.tagName === 'INPUT' || !wall.open || (reading && !stream) || ritual.active || settings.active || trial.active) return
  const dir = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[e.key]
  if (dir) { e.preventDefault(); freeze(false); return step(dir) }
  const s = watching(), key = e.key.toLowerCase()
  if (s && !e.metaKey && !e.ctrlKey && !e.altKey) {
    if (key === 'j' || key === 'l') { e.preventDefault(); return step(key === 'l' ? 1 : -1) }
    if (key === 'm') return say(mute(s), 'mute')
    if (KEYS[key] && (KEYS[key] === 'reset' || s.knobs.includes(KEYS[key]))) return say(player.tap(KEYS[key]), 'knob')
    if (/^[+=-]$/.test(key)) { s.scale = Math.min(2, Math.max(0.5, s.scale + (key === '-' ? -0.1 : 0.1))); return say(`Tamanho: ${Math.round(s.scale * 100)}%`, 'knob') }
  }
  const loud = { ArrowUp: 0.1, ArrowDown: -0.1 }[e.key]
  if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); freeze(false); toggle() }
  if (loud && s) { e.preventDefault(); s.volume = Math.min(1, Math.max(0, s.volume + loud)); say(`Som: ${Math.round(s.volume * 100)}%`, 'knob') }
})

const routePanel = new RoutePanel($('#route'))
function startRitual(opening) {
  freeze(false)
  stopReading()
  wall.close()
  wall.reveal = 0
  ritual.start(opening)
}
// Arrastar para a janela ou colar: arquivos, pastas, um endereço ou um assunto.
async function take(paths, text) {
  if (ritual.active || trial.active || present.active || (!paths.length && !text.trim())) return
  const say = (m) => (settings.active ? settings.say(m) : guide.event({ type: 'note', text: m }, {}, {}, performance.now()))
  if (!paths.length) say('Procurando')
  try {
    const r = await api.send('drop', { paths, text })
    if (r.library) { sessionStorage.setItem('maestro.segue', r.said); return location.reload() }
    if (r.news) { loadNews(true); loadPeople() }
    if (settings.active) await settings.refresh()
    say(r.said)
  } catch (e) { say(e.message) }
}
addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('dropping') })
addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('dropping') })
addEventListener('drop', (e) => {
  e.preventDefault()
  document.body.classList.remove('dropping')
  const d = e.dataTransfer
  take([...d.files].map((f) => window.maestro?.pathOf(f)).filter(Boolean), d.getData('text/uri-list') || d.getData('text/plain'))
})
addEventListener('paste', (e) => { if (e.target.tagName !== 'INPUT') take([], e.clipboardData.getData('text/plain')) })
addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (present.active) present.close(); else if (ritual.active) { if (!ritual.first) ritual.stop(false) } else if (trial.active) trial.close(); else if (settings.active) settings.leave(); else if (frozen) freeze(false); else if (stream?.full) fullVideo(); else if (reading) stopReading(); else goBack() })

/** O app inteiro em português ou inglês: telas, títulos e resumos. */
function speak(lang) {
  setMain(lang)
  relabel()
  for (const b of document.querySelectorAll('#tongue button')) { const on = b.dataset.act === `main:${mainLang()}`; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on) }
  wall.relabel()
  api.send('lang', { lang: mainLang() }).catch(() => {})
  if (settings.active) settings.relabel()
  if (page.open) page.speak(mainLang())
  loadNews()
  loadPeople()
}
const situation = () => ({ open: wall.open, mode: wall.mode, page: wall.name, front: wall.front, paused: wall.open?.body.paused, frozen })
function onEvent(e) {
  // Durante o ritual as mãos só são medidas: nada na parede responde. Só o idioma e o tamanho das mãos aceitam a pinça.
  if (ritual.active) return e.type === 'tap' && /^(main:|size:|mouse$|camera-again$)/.test(e.target?.act ?? '') ? act(e.target.act, e.target.el) : undefined
  const t = performance.now()
  if (/^sound/.test(e.type)) return soundEvent(e)
  if (e.type === 'vote') return settings.active ? settings.curating?.vote(e.v) : vote(e.v)
  if (e.type === 'vee') return gazed() ? toggleEyes() : undefined
  const film = e.type === 'tap' && e.target.id !== 'button' && !frozen && !settings.active && !trial.active ? sounding() : null
  if (film) queueMicrotask(() => sounding() === film && doubleTap(e, film, t))
  if (present.active && !(e.type === 'tap' && e.target.id === 'button')) return present.event(e, t)
  if (!trial.active && !settings.active) {
    if (e.type === 'freeze' || e.type === 'back') wall.counts[e.type] = (wall.counts[e.type] ?? 0) + 1
    if (e.type === 'freeze' && (frozen || wall.open?.id !== 'mao')) { freeze(!frozen); return guide.event(e, {}, situation(), t) }
    if (e.type === 'back') { e.first = !goBack(); return guide.event(e, {}, situation(), t) }
    // Congelada, a tela não responde a mais nada: dá para falar e gesticular.
    if (frozen && e.type === 'close') freeze(false)
    if (frozen) return
  }
  // Com a mão robótica aberta, a mão da pessoa existe para ser copiada: só as duas pinças e o que fecha valem.
  if (!trial.active && !settings.active && wall.open?.id === 'mao' && e.target?.id !== 'button' && /^(freeze|sweep|flip|tap|grab|open|spread)/.test(e.type)) return
  if (e.type === 'tap' && e.target.id === 'button') {
    e.target.el.classList.add('fired')
    setTimeout(() => e.target.el.classList.remove('fired'), 220)
    return act(e.target.el.dataset.act, e.target.el)
  }
  // Se um teste abre no meio de um gesto, a parede ainda recebe o fim dele.
  if (trial.active && !(e.target?.el?.classList.contains('panel') && /^(grabend|grabcancel)$/.test(e.type))) {
    if ((e.type === 'back' || e.type === 'close') && !trial.series && !trial.quiet) return trial.close()
    return trial.event(e, t)
  }
  if (e.type === 'point') return frozen ? undefined : step(e.dir, e.thumb ? 'thumb' : 'point')
  if (e.type === 'reset') return settings.active ? undefined : rearrange(t)
  if (e.target?.id === 'button') { const text = player.drag(e); return e.still ? undefined : say(text, 'knob') }
  if (settings.active) return e.type === 'back' || e.type === 'close' ? settings.leave() : settings.scroll(e)
  const before = situation()
  if (e.type === 'scrubend') {
    const s = wall.scrub
    if (s?.p.kind === 'deck') e.slide = `${s.p.body.slide + 1} de ${s.p.body.slides.length}`
    else if (s) e.seconds = s.p.body.at - s.from
  }
  if (readerEvent(e)) return
  wall.event(e)
  guide.event(e, before, situation(), t)
}

const engine = new GestureEngine(onEvent, hit)

function onHands(hands, t, ratio, ms, image, look) {
  aspect = ratio
  if (image) { if (t - lit > 1000) { lit = t; lightCheck(image) } xray.frame(image) }
  view = engine.update(t, hands, ratio)
  eyes.update(t, look, !!gazed() && !view.hands.some((h) => h.active && (h.pinching || h.fisted)))
  // Apresentando, os olhos são lidos sempre, com ou sem comandos.
  tracker.eyes = eyes.on && (eyes.mapping || present.showing || (eyes.armed && !!gazed()))
  lastHands = performance.now()
  rate.n++
  rate.ms += ms
}

const tracker = new Tracker(video, onHands, (m) => (problem = m), flags.has('cpu'))

async function startCamera() {
  problem = ''
  try {
    await tracker.start()
    openEyes(true)
  } catch (e) {
    tracker.stop()
    problem = {
      NotAllowedError: 'Sem acesso à câmera. Libere em Ajustes do Sistema, Privacidade e Segurança, Câmera, e reabra o app.',
      NotFoundError: 'Nenhuma câmera encontrada.',
      NotReadableError: 'A câmera está em uso por outro app.',
    }[e.name] ?? `Não foi possível iniciar o rastreamento: ${e.message}`
  }
}

function togglePause() {
  paused = !paused
  $('#dock [data-act=camera]').textContent = paused ? 'Ligar câmera (mouse)' : 'Pausar câmera'
  if (!paused) return demo || startCamera()
  tracker.stop()
}

for (const id of ['#voice', '#present', '#dock', '#steps', '#player', '#leaf', '#signin', '#page', '#ritual', '#settings', '#eyes', '#tongue']) $(id).addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b) act(b.dataset.act, b) })

// Com o mouse, arrastar um controle ajusta como a pinça.
let dragged = false
$('#player').addEventListener('pointerdown', (e) => {
  const el = e.target.closest('[data-knob]')
  if (!el) return
  const target = { el }, x0 = e.clientX, y0 = e.clientY
  dragged = false
  const move = (m) => { if (!dragged && Math.hypot(m.clientX - x0, m.clientY - y0) < 6) return; if (!dragged) { dragged = true; player.drag({ type: 'grabstart', target }) } player.drag({ type: 'grabmove', target, dx: (m.clientX - x0) / innerWidth, dy: (m.clientY - y0) / innerHeight }) }
  const up = () => { removeEventListener('pointermove', move); if (dragged) say(player.drag({ type: 'grabend', target }), 'knob') }
  addEventListener('pointermove', move)
  addEventListener('pointerup', up, { once: true })
})
$('#player').addEventListener('click', (e) => { if (dragged) { dragged = false; e.stopImmediatePropagation() } }, true)

// Luz do ambiente: uma média da imagem, uma vez por segundo.
const probe = Object.assign(document.createElement('canvas'), { width: 16, height: 9 }).getContext('2d', { willReadFrequently: true })
let dark = false
function lightCheck(image) {
  probe.drawImage(image, 0, 0, 16, 9)
  const d = probe.getImageData(0, 0, 16, 9).data
  let sum = 0
  for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2]
  dark = sum / (d.length * 0.75) < 32
}
let battery = null
navigator.getBattery?.().then((b) => (battery = b)).catch(() => {})

function status() {
  const el = $('#status')
  const kind = problem ? 'problem' : paused ? 'off' : frozen ? 'ice' : view.armed ? 'armed' : 'idle'
  const text = { problem, off: 'Câmera desligada', ice: 'Tela congelada', armed: view.hands.some((h) => h.active) ? 'Controle ligado' : 'Controle ligado, levante a mão', idle: rate.fps || demo ? 'Mostre a palma para ligar o controle' : 'Abrindo a câmera' }[kind]
  if (el.className !== kind) el.className = kind
  put($('#state'), text)
}

// Onde ligar o controle é necessário. Só na parede solta há risco: ali os gestos mexem em tudo.
function control() {
  const o = engine.o, list = trial.active && !trial.series && !trial.quiet
  const every = palmEveryTime()
  o.calm = present.showing
  // O indicador passa os slides na tela cheia e com a apresentação aberta na parede.
  o.point = !frozen && !ritual.active && !settings.active && !trial.active && (present.showing || (!present.active && wall.open?.kind === 'deck'))
  o.vote = settings.active ? !!settings.curating : !frozen && !ritual.active && !trial.active && !present.active && !!wall.open?.body.entry && wall.open.body.entry.id !== 'vazio' && !wall.open.body.entry.profile
  o.drag = trial.active ? 1 : dragGain()
  o.page = pageEffort()
  o.turns = !page.back && !page.turning
  o.soundHand = soundHand()
  o.loud = !!o.soundHand && !frozen && !settings.active && !trial.active && !ritual.active && !!sounding()
  handed(o.soundHand)
  o.dial = !present.active && !trial.active && !settings.active && !ritual.active && !frozen && wall.open?.jog ? wall.open : null
  // Telas só com botões, e a apresentação: levantar a mão basta.
  o.auto = settings.active || present.active || list
  if (o.auto) o.keepMs = Infinity
  else if (trial.series?.kind === 'arm' || every) o.keepMs = 0
  else o.keepMs = wall.open || reading || frozen ? Infinity : 120000
}

// Voz e mão juntas: “abre isto” vale para o que a mão aponta agora ou apontava quando a fala começou.
let aimNow = null, aimThen = null
function voiceState() { if (settings.active && settings.page === 'voice') settings.redraw() }
const aimed = () => { const o = aimNow ?? (aimThen && performance.now() - aimThen.t < 6000 ? aimThen.o : null); return o && (o.id !== 'button' || o.el.isConnected) ? o : null }
const orders = new Orders({
  settings, present, wall, player, page, ritual, trial, sounding, watching, gazed, freeze, step, speak, mute, setSound, act,
  frozen: () => frozen, reading: () => reading, stream: () => stream, event: onEvent, aimed, full: fullVideo, tidy: rearrange, turn: turnPage, eyes: toggleEyes, start: startPresent, show: showItem,
  quiet: () => toggleVoice(false),
  strict: () => { const s = sounding(); return voice.always || present.showing || (!!s && !s.paused && s.volume > 0.005) },
  goPage: (n) => { stopReading(); wall.restore({ mode: 'wall', page: n, row: 0 }) },
  settingsAt: (tab) => { if (!settings.active) act('settings'); settings.act(`tab:${tab}`) },
  find: async (tab, text) => { if (!settings.active) { stopReading(); wall.close() } await settings.find(tab, text) },
  /** O alvo da mão: um botão é apertado; uma peça abre. Sem alvo, abre a peça do meio. */
  pick: () => {
    const o = aimed()
    if (o?.id === 'button') { const name = o.el.getAttribute('aria-label') || o.el.textContent.trim(); onEvent({ type: 'tap', target: o }); return name }
    if (settings.active || present.active) return ''
    if (o && o !== wall.open) { onEvent({ type: 'tap', target: o }); return `${o.name}: aberto` }
    if (wall.open) { if (wall.open.kind === 'news' && !reading) read(wall.open); return wall.open.name }
    onEvent({ type: 'open', x: 0.5, y: 0.5 })
    return wall.open ? `${wall.open.name}: aberto` : ''
  },
})
const voice = new Voice($('#voice'), {
  words: () => [...WORDS, ...wall.items.filter((p) => !p.feed).flatMap((p) => [p.name, tr(p.name)]).filter((n, i, all) => n.length < 40 && all.indexOf(n) === i)],
  onSpeech: () => (aimThen = { o: aimNow, t: performance.now() }),
  onNeed: () => { if (ritual.active || present.active) return; if (!settings.active) act('settings'); settings.act('tab:voice') },
  onState: voiceState,
  onText: (text) => {
    const r = orders.hear(text)
    if (r.silent || (present.showing && !r.ok && !r.hint)) return
    if (r.text) voice.note(r.text, r.ok, !!r.own)
  },
})
settings.voice = voice
async function toggleVoice(on) { const text = await voice.set(on); if (text) { voice.note(text); if (settings.active) settings.say(text) } }

let last = performance.now()
let slow = 0
let demoAt = 0
function frame(now) {
  requestAnimationFrame(frame)
  const dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000))
  // Se a fluidez cair, o desfoque sai antes do rastreamento sofrer.
  slow = now - last > 26 ? slow + 1 : Math.max(0, slow - 0.5)
  if (slow > 90 && xray.quality > 0.5) { xray.quality -= 0.25; slow = 0 }
  last = now

  const zone = visibleZone(innerWidth, innerHeight, aspect)
  engine.o.zone = zone
  control()
  if (demo && !paused && now - demoAt > 32) { demoAt = now; onHands(ritual.waiting(now) ? [] : (window.demoHands ?? demoHands)(now, zone), now, 16 / 9, 0, null, window.demoEyes?.(now)) }
  // Sem quadros novos (pausa ou câmera travada), o motor precisa soltar tudo.
  if (!demo && now - lastHands > 200) view = engine.update(now, [], aspect)
  else if (demo && paused) view = engine.update(now, [], aspect)

  const busy = view.hands.some((h) => h.pinching || h.fist > 0 || h.pull > 0 || h.turn > 0) || view.zooming
  view.aspect = aspect
  view.frozen = frozen
  if (ritual.active) wall.reveal = Math.max(wall.reveal, ritual.tick(now, view, problem || (lastHands || demo ? '' : 'Abrindo a câmera'), dark, !!problem || paused))
  else wall.reveal = Math.min(1, wall.reveal + dt * 1.2)
  xray.power += ((ritual.active ? 2.2 : 1) - xray.power) * Math.min(1, dt * 3)
  if (settings.active) { settings.tick(view.hands); settings.preview.tick(now, dt) }
  if (trial.active) trial.tick(now, { armed: view.armed, busy })
  const cursors = view.hands.filter((h) => h.active)
  // Com a mira presa vale o alvo dela, mesmo que os dedos saiam do lugar ao fechar.
  for (const q of cursors) q.over = frozen ? null : q.held ? q.held.target : hit(q.lock?.x ?? q.x, q.lock?.y ?? q.y)
  const over = cursors.map((q) => q.over).filter(Boolean)
  aimNow = over.find((o) => o.id === 'button' || o.s) ?? null
  voice.tick(now)
  voicing(voice.on, voice.on && orders.d.strict())
  for (const b of document.querySelectorAll('button.hot')) b.classList.toggle('hover', over.some((o) => o.el === b))
  // Durante um teste a parede está invisível: não gasta tempo com ela.
  if (present.active || trial.active || settings.active) wall.rest(present.showing ? present.p : null)
  if (present.active) {
    if (view.hands.some((h) => h.active)) present.stir(now, 600)
    present.tick(now, dt)
  } else if (!trial.active && !settings.active) {
    const live = { fps: rate.fps, ms: rate.last ?? 0, frames, battery, memory: performance.memory && Math.round(performance.memory.usedJSHeapSize / 1048576), hands: view.hands.map((h) => ({ ...h, aspect })) }
    wall.quiet = !!reading
    if (stream && wall.open) wall.open.jog = true
    if (!ritual.active && !frozen) track()
    wall.step(now, dt, ritual.active ? [] : over, view, live, xray.quality)
    const held = wall.items.find((p) => p.held)
    routePanel.show(!ritual.active && wall.open?.id === 'campus' ? wall.open.body.where : null)
    const kind = (p) => (p?.id === 'campus' ? 'route' : p?.id === 'mao' ? 'hand' : p?.kind)
    guide.step(now, { armed: view.armed, mode: wall.mode, open: kind(wall.open), reading, frozen, held: kind(held), idle: !view.hands.some((h) => h.active), back: page.back, scrubbing: view.scrubbing, dialing: !!engine.dial, messy: wall.messy, eyes: eyes.on && eyes.armed, zooming: view.zooming, framing: view.framing })
  }
  // O tamanho escolhido muda só o desenho da mão, em volta do cursor.
  const size = handSize(), shown = size === 1 ? { ...view } : { ...view, hands: view.hands.map((h) => resize(h, size, zone)) }
  if (ritual.active) shown.hands = [...ritual.guides(now, view, zone, innerWidth, innerHeight), ...shown.hands]
  if (!present.showing) xray.draw(shown, zone, now, dt)
  document.body.classList.toggle('testing', trial.active || settings.active)
  document.body.classList.toggle('ritual', ritual.active)
  put($('#dock [data-act=rows]'), wall.mode === 'rows' ? 'Parede' : 'Fileiras')
  const [g, w, h] = cursor.begin()
  ritual.draw(g, w, h, now, view, zone)
  const off = present.active || trial.active || ritual.active || settings.active
  const at = stream?.rect
  const clock = off || frozen ? null : !stream ? wall.clock() : !stream.ready ? null
    : { x: Math.max(Math.min(690, innerWidth / 2), innerWidth / 2), y: (at.y + at.h) * innerHeight + 42, text: `${mmss(stream.at)} de ${mmss(stream.duration)}`, at: stream.at, total: stream.duration, dir: jog?.dir ?? 0, paused: stream.paused }
  if (gaze) gaze.offset = gaze.sign * (gaze.p.kind === 'deck' ? 0.3 : DEAD + (1 - DEAD) * forceFor(4 + (now - gaze.t0) / 400, gaze.body.duration))
  if (jog && !frozen) drive(jog, now, dt)
  const showing = present.active ? present.p : null, film = off && !showing ? null : watching()
  player.attach(off ? null : film)
  if (stream && !frozen) { stream.tick(now); if (stream.trouble && stream.trouble !== stream.told) say(stream.told = stream.trouble) }
  if (tuning && tuning.offset && !frozen) { const { dir, k } = push(tuning.offset); if (dir) setSound(tuning.s, tuning.s.volume + dir * (0.1 + 0.5 * k) * dt) }
  if (meter.until && now > meter.until && !tuning) { meter.until = 0; meter.classList.remove('on') }
  player.root.classList.toggle('near', !!tuning || !!player.held || view.hands.some((h) => h.active && h.x > 0.8))
  player.tick(eyes.on && eyes.armed)
  eyes.tick(now, gazed(), present.showing, tracker.eyes)
  // O YouTube pediu login: os botões ocupam o lugar do vídeo e valem para a pinça e para o mouse.
  const wanted = !!stream?.login && !off
  if (signin.hidden === wanted) { signin.hidden = !wanted; document.body.classList.toggle('gated', wanted) }
  if (wanted) Object.assign(signin.style, { left: `${at.x * innerWidth}px`, top: `${at.y * innerHeight}px`, width: `${at.w * innerWidth}px`, height: `${at.h * innerHeight}px` })
  if (!frozen) page.tick(dt)
  const leaf = $('#leaf')
  leaf.hidden = !page.open || frozen
  if (page.open) { leaf.style.top = `${innerHeight - 76}px`; leaf.style.left = page.root.style.left; leaf.style.width = page.root.style.width; put(leaf.firstChild, page.back ? (page.entry.profile ? 'Ver o perfil' : 'Ver a notícia') : 'Ver o verso')
    for (const b of leaf.querySelectorAll('.vote')) { b.hidden = !!page.entry.profile; const on = wall.open?.body.entry?.vote === Number(b.dataset.act.slice(5)); if (b.classList.contains('on') !== on) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on) } }
  }
  // A legenda acompanha a base do vídeo, na parede ou em tela cheia.
  const words = film?.cues?.length ? lineAt(film.cues, film.at) : ''
  put(subs, words)
  if (words) subs.style.bottom = `${showing ? 90 : clock ? Math.round(innerHeight - clock.y + 48) : 200}px`
  placeSteps(clock)
  for (const q of shown.hands) q.aim = ritual.active || present.showing || frozen ? null : aimOf(q)
  if (present.showing) cursor.drawQuiet(shown, zone, w, h)
  else cursor.draw(shown, zone, clock, ritual.active ? ritual.state.lit : null)
  change(now)
  gate.draw(g, w, h, now)
  mimes.stepMimes(now)
  drawn++

  if (now - rate.since > 1000) {
    rate.fps = Math.round((rate.n * 1000) / (now - rate.since))
    put($('#meter'), paused || demo ? (demo ? 'Demonstração com mãos simuladas' : '') : `${rate.fps} leituras/s, ${rate.n ? Math.round(rate.ms / rate.n) : 0} ms`)
    rate.last = rate.n ? Math.round(rate.ms / rate.n) : 0
    frames = Math.min(120, Math.round((drawn * 1000) / (now - rate.since)))
    drawn = 0
    rate.n = rate.ms = 0
    rate.since = now
  }
  status()
}
Object.assign(engine.o, saved(), { pinchBoost: pinchBoost() })
// Conteúdo novo remonta a parede; quem já calibrou continua de onde estava.
const resumed = sessionStorage.getItem('maestro.segue')
sessionStorage.removeItem('maestro.segue')
const towards = sessionStorage.getItem('maestro.vai')
sessionStorage.removeItem('maestro.vai')
if (resumed !== null) { if (towards !== null) wall.restore({ mode: 'wall', page: Number(towards), row: 0 }); wall.reveal = 0; engine.arm(performance.now()); guide.event({ type: 'note', text: resumed }, {}, {}, performance.now()) } else if (!flags.has('semritual')) startRitual(true)
speak(mainLang())
requestAnimationFrame(frame)
if (demo) Object.assign(window, { voice, orders, eyes, tracker, toggleEyes, page, steps, player, watching, onEvent, buttonAt, present, guideMod: { suggest, ACTIONS }, mimes, goBack, freeze, past, settings, read, loadNews, synthHand, screenHand, xray, wall, ritual, engine, guide })
else startCamera()
if (!WEB) voice.resume().then((t) => t && voice.note(t))
if (demo) openEyes(true)
