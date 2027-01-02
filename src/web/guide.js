// O assistente de primeiros passos: arquivos, novidades e câmera. Aparece na entrada, antes da parede, onde o mouse manda.
import { DEFAULTS } from '../../electron/feeds.cjs'
import { el, size } from './form.js'
import { ask, upload } from './server.js'

export const GOAL = 5
const TAKES = '.mp4,.m4v,.mov,.webm,.pdf,.srt,.vtt', PIECE = /\.(mp4|m4v|mov|webm|pdf)$/i
const pieces = (me) => me.arquivos.filter((f) => PIECE.test(f.nome)).length
const key = (me) => `web.${me.conta.id}.guia`
/** Abre sozinho para quem tem conta liberada e poucos arquivos, até a pessoa terminar ou deixar para depois. */
export const wanted = (me) => me.conta?.estado === 'ativa' && pieces(me) < GOAL && !localStorage.getItem(key(me))

/** `redraw` desenha a entrada de novo, `start` abre a parede e `leave` volta para o começo da entrada. */
export function createGuide(me, { redraw, start, leave }) {
  me.arquivos ??= []
  let step = 0, sending = false, trouble = ''
  const queue = [], feeds = structuredClone(me.ajustes?.fontes?.feeds ?? DEFAULTS), before = JSON.stringify(feeds)
  const button = (label, fn, cls = 'hot', props = {}) => el('button', { className: cls, type: 'button', textContent: label, onclick: fn, ...props })
  const end = (then) => { localStorage.setItem(key(me), '1'); then() }

  async function add(files) {
    for (const file of files) queue.push({ file, name: file.name, at: 0, state: 'espera' })
    redraw()
    if (sending) return
    sending = true
    for (let q; (q = queue.find((x) => x.state === 'espera')); ) {
      q.state = 'enviando'; redraw()
      try {
        const f = await upload(q.file, q.name, (v) => { q.at = v; q.bar?.style.setProperty('--v', v) })
        me.arquivos.unshift(f); me.conta.usado += f.tamanho
        queue.splice(queue.indexOf(q), 1)
      } catch (e) { q.state = 'falhou'; q.why = e.message }
      q.file = null
    }
    sending = false
    redraw()
  }
  function pick() {
    const input = el('input', { type: 'file', multiple: true, accept: TAKES })
    input.onchange = () => add([...input.files])
    input.click()
  }
  async function save() {
    if (JSON.stringify(feeds) === before) return
    const fontes = { ...me.ajustes?.fontes, feeds }
    await ask('ajustes', { fontes, gosto: me.ajustes?.gosto ?? null })
    me.ajustes = { ...me.ajustes, fontes }
  }
  function files() {
    const n = pieces(me)
    const row = (q) => { const bar = el('i'); bar.style.setProperty('--v', q.at); q.bar = bar; return el('li', { className: q.state }, el('b', { textContent: q.name, translate: false }), el('small', { textContent: q.state === 'falhou' ? q.why : q.state === 'espera' ? 'Na fila' : 'Enviando' }), ...(q.state === 'enviando' ? [bar] : [])) }
    return [
      el('p', { textContent: 'Escolha uns 5 arquivos para a parede já abrir cheia: vídeos curtos e apresentações em PDF. Só você os vê.' }),
      el('button', { className: 'hot drop', type: 'button', onclick: pick }, el('b', { textContent: 'Escolher arquivos' }), el('small', { textContent: 'ou arraste para esta janela' })),
      el('div', { className: 'goal' }, ...Array.from({ length: GOAL }, (_, i) => el('i', { className: i < n ? 'on' : '' })), el('span', { textContent: n < GOAL ? `${n} de 5 arquivos` : 'Pronto: a parede já tem conteúdo' })),
      ...(queue.length || me.arquivos.length ? [el('ol', { className: 'files' }, ...queue.map(row), ...me.arquivos.map((f) => el('li', { className: 'pronto' }, el('b', { textContent: f.nome, translate: false }), el('small', { textContent: size(f.tamanho), translate: false }))))] : []),
      el('small', { textContent: 'MP4, MOV, WebM ou PDF, com até 100 MB cada. PowerPoint, exporte em PDF antes.' }),
    ]
  }
  const news = () => [
    el('p', { textContent: 'Escolha o que aparece em Novidades. Dá para mudar e incluir outras fontes depois, em Conteúdos.' }),
    el('div', { className: 'feeds' }, ...feeds.map((f) => button(f.name, () => { f.on = !f.on; redraw() }, `hot${f.on ? ' on' : ''}`, { ariaPressed: String(!!f.on) }))),
  ]
  const camera = () => [
    el('p', { textContent: 'Falta só a câmera. A parede começa pedindo para você mostrar as duas mãos.' }),
    el('ol', { className: 'tips' }, ...['Quando o navegador perguntar, permita o uso da câmera.', 'Fique a um braço de distância da tela, com a luz vindo da frente.', 'Abra as duas mãos, com as palmas para a câmera.'].map((t) => el('li', { textContent: t }))),
  ]
  const STEPS = [['Seus arquivos', files], ['Novidades', news], ['Câmera e mãos', camera]]
  return {
    add,
    draw() {
      const [title, body] = STEPS[step], last = step === STEPS.length - 1
      const go = button(last ? (sending ? 'Terminando o envio' : 'Começar') : 'Continuar', async () => {
        trouble = ''
        if (step === 1) try { await save() } catch (e) { trouble = e.message; return redraw() }
        if (last) return end(start)
        step++; redraw()
      }, 'hot go main', { disabled: last && sending })
      return [el('h2', { textContent: title }), el('small', { className: 'step', textContent: `Passo ${step + 1} de 3` }), ...body(), ...(trouble ? [el('small', { className: 'why', textContent: trouble })] : []),
        el('div', { className: 'pair' }, go, ...(step ? [button('Voltar', () => { step--; redraw() })] : []), ...(last || sending ? [] : [button('Fazer depois', () => end(leave), 'hot quiet')]))]
    },
  }
}
