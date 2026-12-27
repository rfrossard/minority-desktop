// Resumo sem inteligência artificial: escolhe as frases que mais dizem sobre o assunto,
// os temas que mais aparecem e quais deles andam juntos. Tudo sai do próprio texto.
const STOP = new Set(('a o as os um uma uns umas de do da dos das em no na nos nas por pelo pela pelos pelas para pra com sem sob sobre entre até após desde contra e ou mas nem que se como quando onde porque pois já não sim mais menos muito muita muitos muitas pouco também só ainda ser é são foi foram era eram será seria sendo está estão estava ter tem têm tinha teve há haver isso isto esse essa esses essas este esta estes estas aquele aquela ele ela eles elas seu sua seus suas meu minha nosso nossa lhe nos me te vai vão pode podem deve devem fazer faz feito cada todo toda todos todas outro outra outros outras mesmo mesma então assim qual quais quem cujo disse diz segundo além ' +
  'the an and or but nor of to in on at by for with without from into onto over under about after before between through during against is are was were be been being am do does did done has have had having will would can could should may might must it its this that these those he she they them his her their our your my we you i us me who whom which what when where why how not no yes so than then there here also just only more most much many some any each every all other another such same own as if while because said says according new one two very out up down off again now like get make even still use used using').split(' '))
const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const FOLDED = new Set([...STOP].map(fold))
const words = (s) => s.match(/[\p{L}\p{N}][\p{L}\p{N}'’.-]*[\p{L}\p{N}]|[\p{L}\p{N}]/gu) ?? []
const dull = (w) => FOLDED.has(fold(w)) || w.length < 3 && !/^[A-Z]{2}$/.test(w) || /^\d+([.,]\d+)?$/.test(w)
const clip = (s, n) => (s.length <= n ? s : `${s.slice(0, n).replace(/\s+\S*$/, '')}…`)

export const sentences = (text) => text.split(/\n+/).flatMap((p) => p.match(/[^.!?]+(?:[.!?](?!\s+["“(]?\p{Lu}|\s*$)[^.!?]*)*[.!?]*["”)]*/gu) ?? []).map((s) => s.trim()).filter((s) => s.length > 45 && s.length < 420 && words(s).length > 6)

/** Temas: expressões de até três palavras que se repetem no texto. Estar no título e ser nome próprio pesa mais. */
export function themes(title, text, max = 6) {
  const count = new Map()
  const read = (part, inTitle) => {
    let run = []
    const end = () => {
      for (let n = 1; n <= 3; n++) for (let i = 0; i + n <= run.length; i++) {
        const name = run.slice(i, i + n).join(' '), k = fold(name), c = count.get(k) ?? { n: 0, size: n, titled: false, forms: {} }
        if (inTitle) c.titled = true; else { c.n++; c.forms[name] = (c.forms[name] ?? 0) + 1 }
        count.set(k, c)
      }
      run = []
    }
    for (const w of words(part)) { const bare = w.replace(/['’]s$/, ''); if (dull(bare)) end(); else { run.push(bare); if (bare !== w) end() } }
    end()
  }
  read(title, true)
  for (const p of text.split(/[.!?;:,()\n"“”]+/)) read(p, false)
  const list = [...count.entries()].filter(([, c]) => c.n >= (c.titled || c.size > 1 ? 2 : 3) || (c.titled && c.n)).map(([key, c]) => {
    const name = Object.entries(c.forms).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1))[0][0], proper = /\p{Lu}/u.test(name)
    return { key, name, n: c.n, score: (c.n + (c.titled ? 2 : 0)) * (1 + 0.6 * (c.size - 1)) * (proper ? 1.5 : c.size > 1 ? 1 : 0.6) }
  }).sort((a, b) => b.score - a.score || b.key.length - a.key.length)
  const out = [], root = (w) => (w.length > 5 ? w.slice(0, 5) : w)
  for (const c of list) {
    if (out.length === max) break
    const parts = c.key.split(' ').map(root)
    if (!out.some((o) => o.key.split(' ').some((w) => parts.includes(root(w))))) out.push(c)
  }
  return out
}

/** style: size, de -2 a 2, diz quantas frases; likes são assuntos de que a pessoa gosta e pesam na escolha delas. */
export function digest({ title, text, summary = '' }, { size = 0, likes = [] } = {}) {
  const most = 3 + size, liked = likes.map(fold)
  const all = sentences(text), key = themes(title, text)
  const freq = new Map()
  for (const w of words(`${title} ${title} ${text}`)) if (!dull(w)) freq.set(fold(w), (freq.get(fold(w)) ?? 0) + 1)
  const own = new Set(words(title).filter((w) => !dull(w)).map(fold))
  const scored = all.map((s, i) => {
    const w = [...new Set(words(s).filter((x) => !dull(x)).map(fold))]
    const value = w.reduce((n, x) => n + Math.log(1 + (freq.get(x) ?? 0)) + (own.has(x) ? 1 : 0), 0) / Math.sqrt(w.length + 4)
    return { s, i, w, value: value * (i < 3 ? 1.35 : 1) * (s.length > (size < 0 ? 180 : 280) ? 0.8 : 1) * (liked.some((l) => fold(s).includes(l)) ? 1.5 : 1) }
  }).sort((a, b) => b.value - a.value)
  const pick = []
  for (const c of scored) {
    if (pick.length === most) break
    if (!pick.some((p) => c.w.filter((x) => p.w.includes(x)).length > 0.5 * Math.min(c.w.length, p.w.length))) pick.push(c)
  }
  const tldr = pick.sort((a, b) => a.i - b.i).map((c) => clip(c.s, 240 + size * 40))
  // Dois temas no mesmo parágrafo estão ligados; quantas mais vezes, mais forte o traço.
  const parts = text.split('\n').map(fold), pairs = []
  for (let a = 0; a < key.length; a++) for (let b = a + 1; b < key.length; b++) {
    const n = parts.filter((p) => p.includes(key[a].key) && p.includes(key[b].key)).length
    if (n) pairs.push([a, b, n])
  }
  return { tldr: tldr.length ? tldr : summary ? [clip(summary, 320)] : [], themes: key.map((k) => k.name), ...centered(key.map((k) => k.name), pairs.map(([from, to, n]) => ({ from, to, n }))), thin: all.length < 4 }
}

/** A parte com mais ligações vai para o meio do diagrama; quem não se liga a nada fica fora dele. */
export function centered(names, links) {
  const weight = names.map((_, i) => links.reduce((s, l) => s + (l.from === i || l.to === i ? l.n ?? 1 : 0), 0))
  const order = names.map((_, i) => i).filter((i) => weight[i]).sort((a, b) => weight[b] - weight[a] || a - b)
  const moved = links.map((l) => ({ ...l, from: order.indexOf(l.from), to: order.indexOf(l.to) }))
  const hub = moved.filter((l) => !l.from || !l.to), rest = moved.filter((l) => l.from && l.to).sort((a, b) => (b.n ?? 1) - (a.n ?? 1))
  return { nodes: order.map((i) => names[i]), links: [...hub, ...rest.slice(0, 3)] }
}

/** O que veio do modelo local, conferido: só entra o que tem a forma certa e cabe no verso. */
export function fromModel(raw) {
  const list = (v, n, size) => (Array.isArray(v) ? v : []).filter((x) => typeof x === 'string' && x.trim()).slice(0, n).map((x) => clip(x.trim(), size))
  const tldr = list(raw?.tldr, 5, 320), nodes = list(raw?.diagrama?.partes, 6, 46)
  const at = (v) => nodes.findIndex((n) => fold(n) === fold(clip(String(v ?? '').trim(), 46)))
  const links = (Array.isArray(raw?.diagrama?.ligacoes) ? raw.diagrama.ligacoes : []).map((l) => ({ from: at(l?.de), to: at(l?.para), text: clip(String(l?.acao ?? '').trim(), 26) })).filter((l) => l.from >= 0 && l.to >= 0 && l.from !== l.to).slice(0, 8)
  return tldr.length ? { tldr, title: typeof raw.titulo === 'string' ? clip(raw.titulo.trim(), 200) : '', themes: list(raw?.temas, 6, 36), ...centered(nodes, links) } : null
}

/** A mensagem que chega pronta ao WhatsApp. Quem escolhe o contato e envia é a pessoa. */
export const message = ({ title, url, tldr }) => [`*${title.replace(/\*/g, '')}*`, tldr.map((t) => `• ${clip(t, 200)}`).join('\n'), url].filter(Boolean).join('\n\n')
