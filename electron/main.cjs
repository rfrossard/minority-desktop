const { app, BrowserWindow, shell, powerSaveBlocker, WebContentsView, dialog, protocol, net, session, systemPreferences, ipcMain, utilityProcess } = require('electron')
const { createVoice } = require('./voice.cjs')
let voice = null
const path = require('node:path')
const fs = require('node:fs')
const { pathToFileURL } = require('node:url')
const { productName } = require('../package.json')
const { createApi } = require('./api.cjs')
const render = require('./render.cjs')
const { share } = require('./whatsapp.cjs')

// O idioma do app vale também nas janelas do sistema e do YouTube.
let lang = 'pt'
const say = (pt, en) => (lang === 'en' ? en : pt)

const DIST = path.join(__dirname, '..', 'dist')
const ORIGIN = 'app://local'

// Origem própria e segura: file:// não permite câmera, módulos e wasm juntos.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
])

let win = null
let api = null

async function serve(request) {
  const url = new URL(request.url)
  const answer = url.host === 'local' && (await api(request))
  if (answer) return answer
  // Os modelos do tradutor ficam ao lado do app; o resto vem da pasta montada.
  const model = /^\/traducao\/[a-z]{4}\/(model|lex|vocab)$/.test(url.pathname)
  const file = path.normalize(path.join(model ? path.join(DIST, '..') : DIST, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)))
  if (url.host !== 'local' || (!model && !file.startsWith(DIST + path.sep))) return new Response('', { status: 404 })
  return net.fetch(pathToFileURL(file).toString())
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    backgroundColor: '#05090d',
    title: productName,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, spellcheck: false },
  })
  // A janela só pode recarregar a si mesma, para montar a parede com conteúdos novos.
  win.webContents.on('will-navigate', (e) => { if (e.url !== win.webContents.getURL()) e.preventDefault() })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  const query = ['demo', 'cpu'].filter((f) => process.argv.includes('--' + f)).join('&')
  win.loadURL(`${ORIGIN}/?${query}`)
  win.on('closed', () => { reader.view = null; win = null })
}

// Apresentando, a janela ocupa a tela toda e o computador não apaga a tela.
let awake = null
function fullscreen(on) {
  if (!win) return
  if (process.platform === 'darwin') win.setSimpleFullScreen(on); else win.setFullScreen(on)
  if (on) awake ??= powerSaveBlocker.start('prevent-display-sleep')
  else if (awake !== null) { powerSaveBlocker.stop(awake); awake = null }
}

// Vídeos do YouTube e páginas abrem em uma janela própria dentro do app, sem nada por cima
// e sem acesso à câmera, aos arquivos ou aos endereços locais.
const PLAYER = (cmd, value) => {
  const p = document.getElementById('movie_player')
  const error = document.querySelector('.ytp-error, yt-playability-error-supported-renderers:not([hidden])')
  if (error && !(p?.getPlayerState?.() > 0)) return { blocked: true, login: /sign in|log ?in|fa[çc]a login|fazer login|inicie sess|rob[ôo]|not a bot/i.test(error.innerText) }
  if (!p?.getPlayerState) return {}
  if (cmd === 'play') p.playVideo()
  if (cmd === 'pause') p.pauseVideo()
  if (cmd === 'seek') p.seekTo(value, true)
  if (cmd === 'volume') { if (value > 0) p.unMute(); p.setVolume(Math.round(value * 100)) }
  if (cmd === 'rate') p.setPlaybackRate(value)
  const button = document.querySelector('.ytp-subtitles-button')
  if (cmd === 'captions') { if (p.toggleSubtitles) p.toggleSubtitles(); else button?.click() }
  const on = button?.getAttribute('aria-pressed') === 'true', none = !button || button.style.display === 'none' || /unavailable|indispon/i.test(button.title + button.getAttribute('aria-label'))
  return { at: p.getCurrentTime(), duration: p.getDuration(), paused: ![1, 3].includes(p.getPlayerState()), volume: p.isMuted() ? 0 : p.getVolume() / 100, rate: p.getPlaybackRate(), captions: on ? 'Ligada' : none ? 'Não tem' : 'Desligada' }
}
const ARTICLE = () => {
  const meta = (n) => document.querySelector(`meta[property="${n}"],meta[name="${n}"]`)?.content?.trim() || ''
  const skip = 'nav,aside,footer,header,figure,form,[role=dialog],[aria-hidden=true]'
  const paragraphs = (box) => [...box.querySelectorAll('p,blockquote.abstract,li')].filter((p) => { const o = p.closest(skip); return (!o || !box.contains(o)) && (p.tagName !== 'LI' || !p.querySelector('a')) }).map((p) => p.innerText.replace(/^Abstract:\s*/, '').replace(/\s+/g, ' ').trim()).filter((t) => t.length > 40)
  const boxes = [...document.querySelectorAll('article,main,[role=main]')]
  const texts = (boxes.length ? boxes : [document.body]).map((b) => [...new Set(paragraphs(b))].join('\n'))
  const text = texts.reduce((a, b) => (b.length > a.length ? b : a), '') || paragraphs(document.body).join('\n')
  const url = new URL(document.querySelector('link[rel=canonical]')?.href || location.href)
  for (const k of [...url.searchParams.keys()]) if (/^(utm_|fbclid|gclid|oc$)/.test(k)) url.searchParams.delete(k)
  const google = /(^|\.)google\.com$/.test(location.hostname)
  return { title: google ? '' : meta('og:title') || document.title, url: /^https?:$/.test(url.protocol) ? url.href : location.href, text: google ? '' : text.slice(0, 16000) }
}
const GOOGLE = /^https:\/\/([\w-]+\.)*(google\.com(\.\w\w)?|youtube\.com|gstatic\.com)\//
const youtube = () => session.fromPartition('persist:youtube') // guarda o login do YouTube entre uma abertura e outra
const profiles = () => session.fromPartition('persist:perfis') // o login de cada rede, feito pela pessoa na página oficial
// Sem barra de endereço, a janela de um perfil só anda dentro das próprias redes: ninguém digita senha em outro site por engano.
const SOCIAL = /^https:\/\/([\w-]+\.)*(x|twitter|linkedin|instagram|facebook)\.com(\/|$)/
const reader = {
  view: null,
  size: 1,
  open(item, rect) {
    this.close()
    this.size = 1
    const video = item.kind === 'video', s = video ? youtube() : item.profile ? profiles() : session.fromPartition('leitor')
    this.social = !!item.profile
    s.setPermissionRequestHandler((_wc, _p, done) => done(false))
    s.setPermissionCheckHandler(() => false)
    s.removeAllListeners('will-download'); s.on('will-download', (e) => e.preventDefault())
    const v = (this.view = new WebContentsView({ webPreferences: { session: s, sandbox: true, contextIsolation: true, nodeIntegration: false } }))
    v.setBackgroundColor('#071017')
    // O login do Google não cabe na janela do vídeo: vira um pedido, que a tela mostra com os próprios botões.
    const asks = (url) => video && /^https:\/\/accounts\.(google|youtube)\.com\//.test(url) && (this.wall = true)
    v.webContents.setWindowOpenHandler(({ url }) => {
      asks(url)
      // No quadro do Instagram, uma publicação tocada abre ali mesmo.
      if (item.profile && SOCIAL.test(url)) setImmediate(() => v.webContents.isDestroyed() || v.webContents.loadURL(url).catch(() => {}))
      return { action: 'deny' } })
    v.webContents.on('will-navigate', (e) => { if (!/^https:/.test(e.url) || asks(e.url) || (item.profile && !SOCIAL.test(e.url))) e.preventDefault() })
    // Se a rede recusar o quadro, vale a página do perfil.
    if (item.embed) v.webContents.once('did-navigate', (_e, _url, code) => { if (code >= 400) v.webContents.loadURL(item.url).catch(() => {}) })
    win.contentView.addChildView(v)
    const [w, h] = win.getContentSize(), n = (x, max) => Math.round(Math.min(1, Math.max(0, Number(x) || 0)) * max)
    v.setBounds({ x: n(rect?.x, w), y: n(rect?.y, h), width: n(rect?.w, w), height: n(rect?.h, h) })
    v.setBorderRadius?.(6)
    this.video = video ? item.id : null
    if (video) this.play(); else v.webContents.loadURL(item.embed || item.url).catch(() => {})
    win.webContents.focus()
  },
  play() {
    this.site = this.wall = false
    this.view.setVisible(true)
    this.view.webContents.loadURL(`https://www.youtube.com/embed/${this.video}?autoplay=1&rel=0&hl=${say('pt-BR', 'en')}`, { httpReferrer: 'https://minority-desktop.local/' }).catch(() => {})
  },
  /** A página oficial do Google, em janela comum: a senha é digitada lá e o app não a vê. Devolve o que dizer. */
  login() {
    if (this.door) { this.door.focus(); return '' }
    const w = (this.door = new BrowserWindow({ parent: win, width: 520, height: 720, title: say('Entrar no YouTube', 'Sign in to YouTube'), webPreferences: { session: youtube(), sandbox: true, contextIsolation: true, nodeIntegration: false } }))
    const wc = w.webContents
    wc.setWindowOpenHandler(({ url }) => { if (GOOGLE.test(url)) wc.loadURL(url).catch(() => {}); return { action: 'deny' } })
    wc.on('will-navigate', (e) => { if (!GOOGLE.test(e.url)) e.preventDefault() })
    // Sem barra de endereço, o título diz em que site a pessoa está digitando.
    w.on('page-title-updated', (e) => { e.preventDefault(); try { w.setTitle(`${say('Entrar no YouTube', 'Sign in to YouTube')} (${new URL(wc.getURL()).host})`) } catch {} })
    return new Promise((done) => {
      let said = 'Login não concluído'
      const went = (_e, url) => {
        if (/^https:\/\/(www|m)\.youtube\.com\//.test(url)) said = 'Login feito. Abrindo o vídeo'
        else if (/\/signin\/(v\d\/)?rejected|deniedsigninrejected|disallowed_useragent/.test(url)) said = 'O Google não aceitou o login por aqui. Abra o vídeo no navegador'
        else return
        setImmediate(() => !w.isDestroyed() && w.close())
      }
      wc.on('did-navigate', went); wc.on('did-navigate-in-page', went)
      w.on('closed', () => { this.door = null; if (this.view && this.video && /^Login feito/.test(said)) this.play(); win?.webContents.focus(); done(said) })
      wc.loadURL(`https://accounts.google.com/ServiceLogin?service=youtube&hl=${say('pt-BR', 'en')}&continue=https%3A%2F%2Fwww.youtube.com%2F`).catch(() => {})
    })
  },
  browser() { if (this.video) shell.openExternal(`https://www.youtube.com/watch?v=${this.video}`) },
  async leave() { await profiles().clearStorageData() },
  async logout() { await youtube().clearStorageData() },
  close() {
    this.door?.close()
    if (!this.view) return
    win?.contentView.removeChildView(this.view)
    this.view.webContents.close()
    this.view = null
  },
  /** A imagem do que está na tela, para a folha girar com ela. */
  async shot() { const im = await this.view?.webContents.capturePage().catch(() => null); return im && !im.isEmpty() ? im.toJPEG(82) : null },
  show(on) { this.view?.setVisible(on); if (on) win.webContents.focus() },
  /** O texto da notícia: o bloco com mais parágrafos, sem menus, legendas nem rodapés. Espera a página chegar. */
  async text() {
    // Das redes sociais nada é lido: a página é só mostrada.
    if (this.social) return {}
    const v = this.view
    let best = null
    for (let i = 0; i < 12 && v && this.view === v; i++) {
      const a = await v.webContents.executeJavaScript(`(${ARTICLE})()`).catch(() => null)
      if (a && a.text.length > (best?.text.length ?? -1)) best = a
      else if (best?.text.length > 600) break
      await new Promise((go) => setTimeout(go, 700))
    }
    return best ?? {}
  },
  rect(rect) {
    const [w, h] = win.getContentSize(), n = (x, max) => Math.round(Math.min(1, Math.max(0, Number(x) || 0)) * max)
    this.view?.setBounds({ x: n(rect?.x, w), y: n(rect?.y, h), width: n(rect?.w, w), height: n(rect?.h, h) })
  },
  /** Comandos do player do YouTube, pelos mesmos métodos que ele oferece a quem o incorpora. */
  async player(cmd, value) {
    const wc = this.view?.webContents
    if (!wc || !this.video) return {}
    if (this.wall) { this.view.setVisible(false); return { login: true } }
    const s = await wc.executeJavaScript(`(${PLAYER})(${JSON.stringify(String(cmd))}, ${Number(value) || 0})`, true).catch(() => null)
    // O YouTube pediu login: o vídeo sai da frente e a tela mostra as saídas.
    if (s?.login) this.wall = true
    if (this.wall) { this.view?.setVisible(false); return { login: true } }
    // Alguns canais não deixam tocar fora do site: aí abre a página do próprio vídeo.
    if (s?.blocked && !this.site) { this.site = true; wc.loadURL(`https://www.youtube.com/watch?v=${this.video}`).catch(() => {}); return { trouble: 'Este canal só toca na página do YouTube. Abrindo por lá' } }
    return s ?? {}
  },
  // Ao soltar a tela, só volta a tocar o que o congelamento parou.
  pause(on) { this.view?.webContents.executeJavaScript(`for (const v of document.querySelectorAll('video')) { if (${on}) { v.dataset.gelo = v.paused ? '' : '1'; v.pause() } else if (v.dataset.gelo) v.play() }`, true).catch(() => {}) },
  zoom(scale, done) {
    const size = Math.min(3, Math.max(0.6, this.size * scale))
    this.view?.webContents.setZoomFactor(size)
    if (done) this.size = size
  },
  scroll(dy) { this.view?.webContents.executeJavaScript(`(() => { const y = scrollY; window.scrollBy(0, ${Math.round(dy)}); if (scrollY === y) [...document.querySelectorAll('main,[role=main],section,div')].find((n) => n.scrollHeight > n.clientHeight + 200 && n.clientHeight > innerHeight * 0.6 && /auto|scroll/.test(getComputedStyle(n).overflowY))?.scrollBy(0, ${Math.round(dy)}) })()`).catch(() => {}) },
}

// A rede serve só para as fontes e buscas escolhidas: sem atualização de componentes do Chromium.
app.commandLine.appendSwitch('disable-component-update')
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')
app.setName(productName)
// Até a versão 12 o app se chamava Maestro: calibragem, ajustes e fontes vêm junto, uma única vez.
if (!app.commandLine.hasSwitch('user-data-dir')) {
  const now = path.join(app.getPath('appData'), productName), old = path.join(app.getPath('appData'), 'Maestro')
  app.setPath('userData', now)
  if (fs.existsSync(path.join(old, 'fontes.json')) || fs.existsSync(path.join(old, 'Local Storage'))) if (!fs.existsSync(path.join(now, 'Local Storage')))
    try { fs.cpSync(old, now, { recursive: true, force: true, filter: (f) => !/(Cache|Singleton|\.lock$|LOCK$)/.test(path.basename(f)) }) } catch (e) { console.error('Ajustes antigos não copiados:', e.message) }
}
app.whenReady().then(async () => {
  try { app.dock?.setIcon(path.join(__dirname, 'icone.png')) } catch {}
  voice = createVoice({
    dir: path.join(app.getPath('userData'), 'voz'), fetch: (u, o) => net.fetch(u, o),
    fork: () => utilityProcess.fork(path.join(__dirname, 'ears.cjs'), [], { serviceName: 'Voz' }),
    send: (m) => { if (win && !win.isDestroyed()) win.webContents.send('voz', m) },
    ask: async () => process.platform !== 'darwin' || systemPreferences.askForMediaAccess('microphone'),
  })
  api = createApi({
    voice,
    dir: app.getPath('userData'), reader, fullscreen, render, open: (u) => shell.openExternal(u), setLang: (l) => (lang = l),
    offices: app.commandLine.hasSwitch('sem-office') ? [] : undefined,
    share: (text, phone) => share(text, (u) => shell.openExternal(u), phone),
    box: app.commandLine.getSwitchValue('pasta') || path.join(app.getPath('home'), productName), pack: path.join(__dirname, '..', 'acervo'),
    trash: (file) => shell.trashItem(file), show: (folder) => shell.openPath(folder),
    fetch: (u, o) => session.fromPartition('fontes').fetch(u, o),
    pickFolder: async () => (await dialog.showOpenDialog(win, { properties: ['openDirectory'], buttonLabel: say('Usar esta pasta', 'Use this folder') })).filePaths[0],
    pickFiles: async () => (await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'], buttonLabel: say('Incluir', 'Add'), filters: [{ name: say('Vídeos e apresentações', 'Videos and presentations'), extensions: ['mp4', 'm4v', 'mov', 'webm', 'pdf', 'pptx', 'ppsx', 'ppt', 'odp', 'key', 'html', 'htm'] }] })).filePaths,
  })
  protocol.handle('app', serve)
  ipcMain.on('voz', (e, audio) => { if (e.senderFrame?.url.startsWith(ORIGIN)) voice.hear(audio) })
  // Só a câmera e, com a voz ligada, o microfone, só para o próprio app. Nenhuma outra permissão.
  const allowed = (permission, origin, types) =>
    (permission === 'media' && origin.startsWith(ORIGIN) && (voice.on || !types?.includes('audio'))) || permission === 'fullscreen'
  session.defaultSession.setPermissionRequestHandler((wc, permission, done, d) => done(allowed(permission, wc.getURL(), d.mediaTypes)))
  session.defaultSession.setPermissionCheckHandler((_wc, permission, origin, d) => allowed(permission, origin, d.mediaType === 'audio' ? ['audio'] : []))
  if (process.platform === 'darwin' && systemPreferences.getMediaAccessStatus('camera') === 'not-determined')
    await systemPreferences.askForMediaAccess('camera')
  createWindow()
  app.on('activate', () => BrowserWindow.getAllWindows().length || createWindow())
})

app.on('window-all-closed', () => app.quit())
