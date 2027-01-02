// A entrada do site: explica a câmera, recebe quem tem conta e quem só quer experimentar, e então abre o app.
import './web.css'
import { api } from '../api.js'
import { relabel } from '../i18n.js'
import { mainLang, setMain } from '../translate.js'
import { panels } from './account.js'
import { start } from './backend.js'
import { el, field, form } from './form.js'
import { createGuide, wanted } from './guide.js'
import { ask } from './server.js'
import { warm } from './warm.js'

const INSIDE = 'web.dentro' // recarregar a parede não volta para a entrada
const ASKED = 'web.guia' // Ajustes, Contas pediu o assistente
// Depois do # o código não chega a nenhum servidor nem a registros de acesso.
const link = new URLSearchParams(location.hash.slice(1)), reset = link.get('senha'), boss = link.get('admin')
if (reset || boss) history.replaceState(null, '', location.pathname + location.search)

let me = { conta: null }, offline = ''
const mail = (props) => field('E-mail', 'email', { type: 'email', autocomplete: 'username', maxLength: 200, ...props })
const secret = (fresh) => field(fresh ? 'Senha, com 10 letras ou mais' : 'Senha', 'senha', { type: 'password', autocomplete: fresh ? 'new-password' : 'current-password', ...(fresh && { minLength: 10 }) })

function enter() {
  sessionStorage.setItem(INSIDE, '1')
  const { flush } = start(me)
  api.panels = panels(me, flush)
  door.remove()
  document.body.classList.remove('outside')
  return import('../main.js')
}
const door = el('section', { id: 'door' })
let mode = boss ? 'boss' : reset ? 'reset' : 'home', guide = null
const go = (to) => { mode = to; draw() }
const button = (label, fn, cls = 'hot') => el('button', { className: cls, type: 'button', textContent: label, onclick: fn })
const back = () => el('div', { className: 'pair' }, button('Voltar', () => go('home'), 'hot quiet'))
const help = () => { guide = createGuide(me, { redraw: () => mode === 'guide' && draw(), start: enter, leave: () => go('home') }); go('guide') }
const done = (v) => { me = v; if (wanted(me)) help(); else go('home') }

function card() {
  if (mode === 'guide') return guide.draw()
  if (mode === 'login') return [el('h2', { textContent: 'Entrar' }), form([mail(), secret()], 'Entrar', async (v) => done(await ask('entrar', v))), el('small', { textContent: 'Esqueceu a senha? Peça um link novo a quem administra o site.' }), back()]
  if (mode === 'create' || mode === 'boss') {
    return [el('h2', { textContent: mode === 'boss' ? 'Criar a conta que administra o site' : 'Criar conta' }),
      form([field('Nome', 'nome', { autocomplete: 'name', maxLength: 60, minLength: 2 }), mail(), secret(true)], 'Criar conta', async (v) => done(await ask('criar', { ...v, ...(mode === 'boss' && { codigo: boss }) }))),
      ...(mode === 'boss' || me.aberto ? [] : [el('small', { textContent: 'Contas novas esperam a aprovação de quem administra o site. Enquanto isso, dá para usar tudo, menos guardar arquivos.' })]), back()]
  }
  if (mode === 'reset') return [el('h2', { textContent: 'Escolher uma senha nova' }), form([field('Senha, com 10 letras ou mais', 'nova', { type: 'password', autocomplete: 'new-password', minLength: 10 })], 'Salvar e entrar', async (v) => done(await ask('trocar', { ...v, link: reset }))), back()]
  const c = me.conta
  return [
    ...(c ? [el('p', { className: 'hello' }, el('span', { textContent: 'Conectado como' }), ' ', el('b', { textContent: c.nome, translate: false })), ...(c.estado === 'espera' ? [el('small', { textContent: 'Sua conta ainda espera aprovação. Até lá, dá para usar tudo, menos guardar arquivos.' })] : [])] : []),
    el('div', { className: 'pair' }, button(c ? 'Começar' : 'Experimentar sem conta', enter, `hot${c ? ' go main' : ''}`),
      ...(c?.estado === 'ativa' ? [button('Enviar arquivos', help)] : []),
      ...(c ? [button('Sair', async () => { await ask('sair', {}).catch(() => {}); done({ ...me, conta: null, arquivos: [], ajustes: null }) })] : [button('Entrar', () => go('login'), 'hot go main'), button('Criar conta', () => go('create'))])),
    ...(offline ? [el('small', { className: 'why', textContent: offline })] : []),
  ]
}
function draw() {
  const tongue = (lang, name) => { const on = lang === mainLang(), b = button(name, () => { setMain(lang); relabel(); draw() }, `hot${on ? ' on' : ''}`); b.translate = false; b.ariaPressed = String(on); return b }
  door.replaceChildren(
    el('nav', {}, tongue('pt', 'Português'), tongue('en', 'English')),
    el('div', { className: 'pane' }, el('h1', { textContent: document.title, translate: false }), ...(mode === 'guide' ? [] : [el('p', { className: 'lead', textContent: 'Uma parede de vidro que você comanda com as mãos, pela câmera do seu computador.' })]), ...card()),
    ...(mode === 'guide' ? [] : [el('ul', {}, ...['A imagem da câmera é lida no seu computador. Ela não é gravada nem enviada.', 'Os arquivos da sua conta só aparecem para você.', 'Feito para computador com câmera. Funciona melhor no Chrome ou no Edge.'].map((t) => el('li', { textContent: t })))]))
  relabel()
  door.querySelector('input')?.focus()
}

try { me = await ask('eu') } catch { offline = 'As contas não estão respondendo agora. Dá para experimentar sem entrar.' }
warm()
if (sessionStorage.getItem(INSIDE) && mode === 'home') await enter()
else {
  document.body.append(door)
  const asked = sessionStorage.getItem(ASKED) && me.conta?.estado === 'ativa'
  sessionStorage.removeItem(ASKED)
  if (mode === 'home' && (asked || wanted(me))) help(); else draw()
}
// Soltar arquivos na entrada vale como escolher: nunca abre o arquivo no lugar do site.
door.addEventListener('dragover', (e) => { e.preventDefault(); door.classList.toggle('over', mode === 'guide') })
door.addEventListener('dragleave', (e) => { if (!door.contains(e.relatedTarget)) door.classList.remove('over') })
door.addEventListener('drop', (e) => { e.preventDefault(); door.classList.remove('over'); if (mode === 'guide') guide.add([...e.dataTransfer.files]) })
