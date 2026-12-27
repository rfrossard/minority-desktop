// Animações de clique do PowerPoint: cada clique vira um passo. Lê o XML do slide e devolve o XML de cada passo.
const kids = (e, name) => [...e.getElementsByTagName(name)]
const inside = (e, ...names) => names.reduce((at, n) => at && [...at.children].find((c) => c.tagName === n), e)

/** Cliques em ordem. Cada um traz o que aparece ou some: { on, id, from, to }; from e to são parágrafos. */
function clicks(doc) {
  const main = kids(doc, 'p:cTn').find((e) => e.getAttribute('nodeType') === 'mainSeq')
  return [...(inside(main, 'p:childTnLst')?.children ?? [])].map((group) => ({
    // Sem espera por clique, o efeito começa junto com o slide.
    auto: inside(group, 'p:cTn', 'p:stCondLst', 'p:cond')?.getAttribute('delay') !== 'indefinite',
    acts: kids(group, 'p:cTn').filter((e) => /^(entr|exit)$/.test(e.getAttribute('presetClass'))).flatMap((e) => {
      const seen = new Set()
      return kids(e, 'p:spTgt').map((t) => { const r = kids(t, 'p:pRg')[0]; return { on: e.getAttribute('presetClass') === 'entr', id: t.getAttribute('spid'), from: r ? Number(r.getAttribute('st')) : null, to: r ? Number(r.getAttribute('end')) : null } })
        .filter((a) => { const k = `${a.id}|${a.from}`; return !seen.has(k) && seen.add(k) })
    }),
  })).filter((c) => c.acts.length)
}

/** Esconde sem mudar o lugar do resto: a forma inteira sai; o parágrafo fica transparente. */
function hide(doc, { id, from, to }) {
  const name = kids(doc, 'p:cNvPr').find((e) => e.getAttribute('id') === id)
  if (!name) return
  if (from === null) return name.setAttribute('hidden', '1')
  const A = 'http://schemas.openxmlformats.org/drawingml/2006/main', make = (n) => doc.createElementNS(A, n)
  kids(name.parentNode.parentNode, 'a:p').slice(from, to + 1).forEach((p) => {
    for (const run of [...kids(p, 'a:r'), ...kids(p, 'a:fld')]) {
      let pr = inside(run, 'a:rPr')
      if (!pr) run.prepend(pr = make('a:rPr'))
      for (const c of [...pr.children]) if (/Fill$/.test(c.tagName)) c.remove()
      const fill = make('a:solidFill'), color = make('a:srgbClr'), alpha = make('a:alpha')
      color.setAttribute('val', '000000'); alpha.setAttribute('val', '0')
      color.append(alpha); fill.append(color)
      const line = inside(pr, 'a:ln')
      if (line) line.after(fill); else pr.prepend(fill)
    }
    let pp = inside(p, 'a:pPr')
    if (!pp) p.prepend(pp = make('a:pPr'))
    for (const c of [...pp.children]) if (/^a:bu/.test(c.tagName)) c.remove()
    const none = make('a:buNone'), after = [...pp.children].find((c) => /^a:(tabLst|defRPr|extLst)$/.test(c.tagName))
    if (after) after.before(none); else pp.append(none)
  })
}

/** O XML do slide em cada passo, do primeiro ao último. Sem animação de clique, devolve só o original. */
export function builds(xml, most = 40) {
  if (!/nodeType="mainSeq"/.test(xml)) return [xml]
  const read = () => new DOMParser().parseFromString(xml, 'application/xml'), list = clicks(read())
  if (!list.length) return [xml]
  const key = (a) => `${a.id}|${a.from}`, state = new Map()
  // O que entra em algum momento começa escondido; o que só sai começa à vista.
  for (const a of list.flatMap((c) => c.acts)) if (!state.has(key(a))) state.set(key(a), { ...a, shown: !a.on })
  const apply = (c) => { for (const a of c.acts) state.get(key(a)).shown = a.on }
  const out = []
  const shoot = () => { const doc = read(); for (const a of state.values()) if (!a.shown) hide(doc, a); const text = new XMLSerializer().serializeToString(doc); if (text !== out.at(-1)) out.push(text) }
  let first = true
  for (const c of list) { if (!c.auto || !first) { shoot(); first = false } apply(c) }
  shoot()
  return out.slice(-most)
}
