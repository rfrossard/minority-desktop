// O que a pessoa prefere, aprendido com os votos dela. Fica só no computador e tudo pode ser visto e desfeito.
// Um voto fala da fonte, do jornal e dos assuntos do título; votos antigos perdem força, metade a cada 30 dias.
const HALF = 30 * 864e5, OPENED = 0.25 // abrir uma notícia conta pouco
const STOP = new Set(('a o as os um uma uns umas de do da dos das em no na nos nas por pelo pela pelos pelas para pra com sem sob sobre entre ate apos desde contra e ou mas que se como quando onde porque nao sim mais menos muito tambem so ainda ser sao foi era sera esta estao tem ter ha isso isto esse essa este seu sua seus suas ele ela eles nos voce diz dizem novo nova novos novas veja vai vao pode podem faz fazer agora hoje ' +
  'the an and or but nor of to in on at by for with without from into over under about after before between through during against is are was were be been being am does did done has have had having will would can could should may might must its it this that these those he she they them his her their our your my we you us who which what when where why how not no yes so than then there here just more most less new now via using use get gets make makes says said say vs first why your out up one all people control today still inside first latest best part way world available extreme top year years day week pessoas ano anos dia parte mundo forma ' +
  'el los las una con para como fue son por mas al ya hasta nuevo le les des du et pour plus dans est sur avec par sont aux ces nouveau').split(' '))
const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Assuntos de uma notícia: palavras do título e pares delas, com as do resumo valendo metade. */
function terms({ title = '', summary = '' }) {
  const out = new Map()
  const read = (text, w) => {
    let last = null, link = ''
    for (const m of text.matchAll(/[\p{L}\p{N}][\p{L}\p{N}'’+-]*|[^\p{L}\p{N}\s]/gu)) {
      const name = m[0].replace(/['’]s$/, ''), k = fold(name)
      if (last && !link && /^(de|do|da|dos|das|of)$/.test(k)) { link = ` ${name}`; continue } // “agentes de IA” é um assunto só
      if (!/^[\p{L}\p{N}]/u.test(name) || STOP.has(k) || (k.length < 3 && !/^\p{Lu}{2}$/u.test(name)) || /^\d+$/.test(k)) { last = null; link = ''; continue }
      const add = (key, label, v) => { if (!out.has(key)) out.set(key, { label, w: v }) }
      add(k, name, w)
      if (last) add(`${last.k} ${k}`, `${last.name}${link} ${name}`, w * 1.3)
      last = { k, name }; link = ''
    }
  }
  read(title, 1); read(summary.slice(0, 280), 0.5)
  return out
}
const channel = (url) => /youtube\.com\/feeds/.test(url ?? '')
const EMPTY = () => ({ votes: [], opened: [], weights: {}, dropped: {}, style: { size: 0, level: 0 }, good: [] })
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

function createTaste(saved, store) {
  const s = { ...EMPTY(), ...saved }
  s.style = { ...EMPTY().style, ...s.style }
  let model = null
  const save = () => { model = null; store(s) }
  const facts = (i) => ({ id: i.id, title: i.title, summary: (i.summary ?? '').slice(0, 280), source: i.source, from: i.from ?? '' })
  /** Soma dos votos por fonte, jornal e assunto. */
  function learned(now = Date.now()) {
    if (model && now - model.at < 6e5) return model
    const m = { at: now, sources: new Map(), papers: new Map(), terms: new Map() }
    const add = (map, key, v, n, label) => { if (!key) return; const e = map.get(key) ?? { sum: 0, n: 0, times: 0, label }; e.sum += v; e.n += n; e.times++; map.set(key, e) }
    for (const x of [...s.votes, ...s.opened.filter((o) => !s.votes.some((v) => v.id === o.id)).map((o) => ({ ...o, v: OPENED }))]) {
      const age = 0.5 ** ((now - x.at) / HALF), v = x.v * age, n = Math.abs(v)
      add(m.sources, x.from, v, n)
      if (x.source && !channel(x.from)) add(m.papers, x.source, v, n, x.source)
      // Abrir por curiosidade não ensina assunto: só o voto ensina.
      // Gostar de um canal não é gostar de tudo o que cita o nome dele.
      const own = new Set(fold(x.source ?? '').split(/[^\p{L}\p{N}]+/u))
      if (Math.abs(x.v) === 1) for (const [k, t] of terms(x)) if (!(s.dropped[k] >= x.at) && !k.split(' ').every((w) => own.has(w))) add(m.terms, k, v * t.w, n * t.w, t.label)
    }
    return (model = m)
  }
  // Com poucos votos o valor fica perto de zero: um só não decide nada.
  const lean = (e, calm) => (e ? e.sum / (e.n + calm) : 0)
  /** Quanto a pessoa deve gostar, com o motivo principal. Zero é neutro. */
  function score(i, now = Date.now()) {
    const m = learned(now), weight = s.weights[i.from] ?? 0
    const source = lean(m.sources.get(i.from), 2), paper = channel(i.from) ? 0 : lean(m.papers.get(i.source), 2)
    const found = [...terms(i)].map(([k, t]) => ({ k, label: t.label, v: lean(m.terms.get(k), 1.5) * t.w })).filter((t) => Math.abs(t.v) > 0.12).sort((a, b) => Math.abs(b.v) - Math.abs(a.v))
    const top = []
    for (const t of found) if (top.length < 4 && !top.some((o) => o.k.includes(t.k) || t.k.includes(o.k))) top.push(t)
    const subject = Math.tanh(top.reduce((a, t) => a + t.v, 0))
    const value = weight * 0.8 + source * 0.6 + paper * 0.5 + subject * 1.2
    const best = top.find((t) => t.v > 0.2 && m.terms.get(t.k).times > 1)
    const why = weight > 0 ? 'Fonte que você priorizou' : best ? `Você gosta de ${best.label}` : source + paper > 0.4 ? `Você costuma gostar de ${i.source}` : ''
    return { value, source: weight * 0.5 + source, why }
  }
  const voteOf = (id) => s.votes.find((v) => v.id === id)?.v ?? 0
  return {
    score, voteOf,
    get any() { return !!(s.votes.length || s.opened.length || Object.values(s.weights).some(Boolean)) },
    get style() { return { ...s.style } },
    /** O que ajuda quem escreve o resumo: assuntos de interesse e exemplos aprovados. */
    get guide() { return { ...s.style, likes: this.topics().likes.slice(0, 6).map((t) => t.label), good: s.good.slice(0, 2) } },
    /** O mesmo voto de novo o desfaz. Devolve o voto que ficou. */
    vote(i, v) {
      const now = voteOf(i.id), next = v === now ? 0 : Math.sign(v)
      s.votes = s.votes.filter((x) => x.id !== i.id)
      if (next) s.votes.unshift({ ...facts(i), v: next, at: Date.now() })
      s.votes.length = Math.min(s.votes.length, 600)
      save()
      return next
    },
    open(i) { if (s.opened.some((o) => o.id === i.id)) return; s.opened.unshift({ ...facts(i), at: Date.now() }); s.opened.length = Math.min(s.opened.length, 300); save() },
    weigh(url, w) { if (w) s.weights[url] = Math.sign(w); else delete s.weights[url]; save() },
    weightOf: (url) => s.weights[url] ?? 0,
    forget(url) { delete s.weights[url]; save() },
    sourceOf(url) { const votes = s.votes.filter((v) => v.from === url); return { weight: s.weights[url] ?? 0, up: votes.filter((v) => v.v > 0).length, down: votes.filter((v) => v.v < 0).length, lean: Math.round(lean(learned().sources.get(url), 2) * 100) / 100 } },
    /** Os assuntos que mais pesam, para os dois lados. Só aparece o que se repetiu: em um voto só, qualquer palavra parece assunto. */
    topics() {
      const list = [...learned().terms].map(([key, e]) => ({ key, label: e.label, v: lean(e, 1.5), times: e.times })).filter((t) => t.times > 1 && Math.abs(t.v) > 0.25).sort((a, b) => Math.abs(b.v) - Math.abs(a.v))
      const top = (sign) => { const out = []; for (const t of list) if (out.length < 6 && Math.sign(t.v) === sign && !out.some((o) => o.key.includes(t.key) || t.key.includes(o.key))) out.push({ key: t.key, label: t.label }); return out }
      return { likes: top(1), dislikes: top(-1) }
    },
    drop(key) { for (const k of learned().terms.keys()) if (k === key || k.split(' ').includes(key) || key.split(' ').includes(k)) s.dropped[k] = Date.now(); save() },
    setStyle({ size, level }) { if (Number.isFinite(size)) s.style.size = clamp(Math.round(size), -2, 2); if (Number.isFinite(level)) s.style.level = clamp(Math.round(level), -1, 1); save(); return this.style },
    praise(text) { const t = String(text).slice(0, 700); if (t) s.good = [t, ...s.good.filter((g) => g !== t)].slice(0, 4); save() },
    reset() { Object.assign(s, EMPTY()); save() },
    get counts() { return { up: s.votes.filter((v) => v.v > 0).length, down: s.votes.filter((v) => v.v < 0).length } },
  }
}
module.exports = { createTaste, terms }
