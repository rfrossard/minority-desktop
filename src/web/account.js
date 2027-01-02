// Em Ajustes: a conta de quem está conectado e, para quem administra o site, os usuários.
import { mainLang } from '../translate.js'
import { ask } from './server.js'
import { el, field, form, size } from './form.js'

const button = (label, act, data = {}, cls = 'hot') => { const b = el('button', { className: cls, type: 'button', textContent: label }); Object.assign(b.dataset, { act: `web:${act}`, ...data }); return b }
const day = (t) => new Date(t).toLocaleDateString(mainLang() === 'en' ? 'en-US' : 'pt-BR', { day: 'numeric', month: 'short', year: 'numeric' })
const STATES = { espera: 'espera aprovação', ativa: 'ativa', bloqueada: 'bloqueada' }

export function panels(me, leave) {
  const { conta } = me
  let people = null, sure = null, link = null, changing = false, failed = ''
  const out = async (s) => { await leave(); await ask('sair', {}); sessionStorage.removeItem('web.dentro'); location.reload() }
  const load = (s) => ask('usuarios').then((r) => { people = r; failed = '' }).catch((e) => { failed = e.message }).then(() => s.active && s.page === 'users' && s.redraw())
  const password = () => [
    form([field('Senha atual', 'atual', { type: 'password', autocomplete: 'current-password' }), field('Senha nova, com 10 letras ou mais', 'nova', { type: 'password', autocomplete: 'new-password', minLength: 10 })], 'Trocar a senha', async (v) => { await ask('senha', v); return 'Senha trocada. As outras sessões foram encerradas.' }),
    ...(conta.admin ? [] : [form([field('Para apagar a conta e todos os arquivos, escreva a senha', 'senha', { type: 'password', autocomplete: 'current-password' })], 'Apagar minha conta', async (v) => { await ask('apagar-conta', v); sessionStorage.clear(); location.reload() })]),
  ]
  return {
    admin: !!conta?.admin,
    accounts() {
      if (!conta) return [el('h2', { textContent: 'Sua conta' }), el('p', { textContent: 'Você está experimentando sem conta. Com uma, dá para guardar os seus vídeos e apresentações, só para você.' }), el('div', { className: 'pair' }, button('Entrar ou criar conta', 'door', {}, 'hot main'))]
      return [
        el('h2', { textContent: 'Sua conta' }),
        el('p', {}, el('b', { textContent: conta.nome, translate: false }), el('br'), el('span', { textContent: conta.email, translate: false })),
        ...(conta.estado === 'ativa' ? [el('p', { textContent: `Arquivos: ${size(conta.usado)} de ${size(conta.cota)}` }), el('p', { textContent: 'Só você vê os seus arquivos na parede. Quem administra o site vê o seu nome, o e-mail e quanto espaço você usa.' })] : [el('p', { className: 'why', textContent: 'Sua conta ainda espera aprovação. Até lá, dá para usar tudo, menos guardar arquivos.' })]),
        el('div', { className: 'pair' }, button('Sair', 'out'), ...(conta.estado === 'ativa' ? [button('Primeiros passos', 'guide')] : []), button(changing ? 'Fechar' : 'Senha e exclusão', 'password')),
        ...(changing ? password() : []),
      ]
    },
    users(s) {
      if (!people) { if (!failed) load(s); return [el('p', { textContent: failed || 'Lendo' }), ...(failed ? [button('Tentar de novo', 'again')] : [])] }
      const row = (u) => {
        const mine = u.chave === people.usuarios.find((x) => x.email === conta.email)?.chave, k = { key: u.chave }
        return el('div', { className: 'row user' },
          el('div', {}, el('b', { textContent: u.nome, translate: false }), el('small', { textContent: u.email, translate: false }), el('small', { className: u.estado, textContent: [u.admin ? 'administra o site' : STATES[u.estado], `desde ${day(u.desde)}`, `${u.arquivos} ${u.arquivos === 1 ? 'arquivo' : 'arquivos'}, ${size(u.usado)} de ${size(u.cota)}`].join(' · ') })),
          el('div', { className: 'pair' }, ...(mine ? [] : [u.estado === 'ativa' ? button('Bloquear', 'user', { ...k, todo: 'bloquear' }) : button(u.estado === 'espera' ? 'Aprovar' : 'Desbloquear', 'user', { ...k, todo: 'aprovar' }, 'hot main'),
            button('Nova senha', 'user', { ...k, todo: 'link' }), button(sure === u.chave ? 'Apagar mesmo?' : 'Apagar', 'user', { ...k, todo: 'apagar' }, `hot${sure === u.chave ? ' main' : ''}`)]),
          el('span', { textContent: 'Espaço' }), button('−', 'user', { ...k, todo: 'cota', cota: Math.round(u.cota / 1048576) - 50 }), button('+', 'user', { ...k, todo: 'cota', cota: Math.round(u.cota / 1048576) + 50 })))
      }
      const waiting = people.usuarios.filter((u) => u.estado === 'espera').length, total = people.usuarios.reduce((n, u) => n + u.usado, 0)
      const list = people.usuarios.map(row)
      for (const r of list) { const [less, more] = [...r.querySelectorAll('[data-todo=cota]')]; less.ariaLabel = 'Menos espaço'; more.ariaLabel = 'Mais espaço' }
      return [
        el('p', { textContent: [`Contas: ${people.usuarios.length}`, waiting ? `Esperando aprovação: ${waiting}` : '', `Espaço usado: ${size(total)} de 1 GB do plano gratuito`].filter(Boolean).join('. ') + '.' }),
        el('div', { className: 'row' }, el('div', {}, el('b', { textContent: 'Contas novas' }), el('small', { textContent: people.aberto ? 'Entram na hora, sem aprovação' : 'Esperam a sua aprovação' })), button(people.aberto ? 'Pedir aprovação' : 'Liberar para todos', 'open')),
        ...(link ? [el('div', { className: 'row user link' }, el('div', {}, el('b', { textContent: 'Link para a senha nova' }), el('small', { textContent: 'Mande só para essa pessoa. Vale um dia e uma vez.' }), el('input', { value: link, readOnly: true, onfocus: (e) => e.target.select() })), button('Copiar', 'copy'))] : []),
        ...list,
      ]
    },
    async act(name, b, s) {
      if (name === 'door') { sessionStorage.removeItem('web.dentro'); return location.reload() }
      if (name === 'out') return out(s)
      if (name === 'guide') { await leave(); sessionStorage.setItem('web.guia', '1'); sessionStorage.removeItem('web.dentro'); return location.reload() }
      if (name === 'password') { changing = !changing; return s.redraw() }
      if (name === 'again') { failed = ''; return s.redraw() }
      if (name === 'copy') return navigator.clipboard.writeText(link).then(() => s.say('Link copiado')).catch(() => s.say('Selecione o link e copie'))
      const { key, todo, cota } = b.dataset
      if (todo === 'apagar' && sure !== key) { sure = key; return s.redraw() }
      sure = null
      try {
        people = name === 'open' ? await ask('site', { aberto: !people.aberto }) : await ask('usuario', { chave: key, fazer: todo, ...(cota && { cota: Number(cota) }) })
        link = people.link ? `${location.origin}/#senha=${people.link}` : null
        s.redraw()
        s.say({ aprovar: 'Conta liberada', bloquear: 'Conta bloqueada', apagar: 'Conta e arquivos apagados', link: 'Link pronto', cota: 'Espaço alterado' }[todo] ?? 'Salvo')
      } catch (e) { s.redraw(); s.say(e.message) }
    },
  }
}
