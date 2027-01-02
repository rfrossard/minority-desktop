// Campos e avisos usados na entrada e em Contas.
export const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n }
export const field = (label, name, props = {}) => el('label', {}, el('span', { textContent: label }), el('input', { name, required: true, ...props }))
/** Um formulário que mostra o que deu errado e não é enviado duas vezes. */
export function form(fields, label, send) {
  const note = el('p', { className: 'note', role: 'alert' }), go = el('button', { className: 'hot go main', textContent: label })
  const f = el('form', { className: 'account' }, ...fields, el('div', { className: 'pair' }, go), note)
  f.onsubmit = async (e) => {
    e.preventDefault()
    if (go.disabled) return
    go.disabled = true; note.textContent = ''; note.classList.remove('good')
    try { const said = await send(Object.fromEntries(new FormData(f))); if (said) { note.textContent = said; note.classList.add('good'); f.reset() } } catch (x) { note.textContent = x.message } finally { go.disabled = false }
  }
  return f
}
export const size = (n) => (n < 1048576 ? `${Math.max(n ? 1 : 0, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0).replace('.0', '')} MB`)
