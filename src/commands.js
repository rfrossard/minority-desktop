// O que a pessoa disse vira um comando. Português e inglês valem juntos, qualquer que seja o idioma do app.
// Só vale a fala inteira: um comando no meio de uma conversa não conta.
const NUMBERS = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, cem: 100, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, hundred: 100 }
export const plain = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}%\s]/gu, ' ').replace(/\s+/g, ' ').trim()
const digits = (s) => { const w = s.split(' '); return w.map((x, i) => (NUMBERS[x] && !((x === 'um' || x === 'uma' || x === 'one') && i < w.length - 1) ? NUMBERS[x] : x)).join(' ').replace(/\b([2-9]0) e? ?([1-9])\b/g, (_, a, b) => Number(a) + Number(b)) }
const NAME = /^(?:(?:ok|ei|hey|oi) )?(?:o )?(?:computador|computer|minority(?: desktop)?) ?/

const THIS = '(?:isto|isso|este|esse|esta|essa|aquele|aquilo|aqui|ai|ali|this|that|it|this one|that one|here)'
const THING = '(?: (?:o |a |os |as |the )?(?:video|noticia|pagina|peca|janela|tela|objeto|apresentacao|perfil|slide|news|story|page|item|window|screen|object|presentation|profile))?'
const OPEN = '(?:abre|abrir|abra|open)', SHOW = '(?:mostra|mostrar|mostre|ver|veja|quero ver|ir para|vai para|va para|leva para|show|show me|go|go to|see)'
const SEEK = '(?:busca|buscar|busque|procura|procurar|procure|pesquisa|pesquisar|pesquise|search|search for|find|look for|look up)'
const G = [
  ['this', `${OPEN}(?: ${THIS})?${THING}|(?:clica|clicar|clique|toca|toque|click|tap|press|escolhe|escolher|select) ${THIS}`],
  ['present', `(?:a?presentar?|apresente|present)(?: ${THIS})?|modo (?:de )?apresentacao|presentation mode|start presenting`],
  ['leave', '(?:sair|sai|encerra|encerrar)(?: da apresentacao| do modo apresentacao)?|exit|exit presentation|stop presenting|end presentation'],
  ['close', `(?:fecha|fechar|feche|close)(?: ${THIS}| tudo| everything)?${THING}`],
  ['back', '(?:volta|voltar|volte|go back|back)(?: uma tela| (?:para )?a tela anterior| one screen)?|tela anterior|previous screen'],
  ['slide', '(?:(?:vai|ir|va|volta|voltar|go) )?(?:(?:para|pro|to) )?(?:o |a |the )?(?:slide|pagina|page)(?: numero| number)? (\\d+)'],
  ['jump', '(?:avanca|avancar|avance|adianta|adiantar|pula|pular|forward|go forward|skip|skip forward|fast forward) (\\d+)(?: segundos?| seconds?)?', 1],
  ['jump', '(?:volta|voltar|volte|retrocede|retroceder|rewind|go back|back|back up) (\\d+) (?:segundos?|seconds?)', -1],
  ['step', '(?:proximo|proxima|seguinte|next)(?: (?:slide|pagina|page|passo|step))?|(?:avanca|avancar|avance|passa|passar|forward)(?: (?:o |a |the )?(?:slide|pagina|page|video))?', 1],
  ['step', '(?:anterior|previous)(?: (?:slide|page|step))?|(?:slide|pagina|passo) anterior|(?:volta|voltar|volte) (?:um |o |a )?(?:slide|pagina)|go back (?:one|a) slide|(?:retrocede|retroceder|rewind)', -1],
  ['other', '(?:proximo|proxima|next|outro|outra|another) (?:video|noticia|peca|objeto|item|story|news|object|one)', 1],
  ['other', '(?:video|noticia|peca|objeto|item) anterior|previous (?:video|story|news|object|item|one)', -1],
  ['pause', '(?:pausa|pausar|pause|para|parar|pare|stop)(?: (?:o |the )?video)?'],
  ['play', '(?:toca|tocar|toque|continua|continuar|continue|play|resume|da play|dar play)(?: (?:o |the )?video)?'],
  ['volume', '(?:o )?(?:som|volume) (?:em |a |to |at )?(\\d+)(?: ?%| por cento| percent)?|(?:set )?volume (?:to )?(\\d+)(?: ?%| percent)?'],
  ['louder', 'mais alto|(?:aumenta|aumentar|aumente|sobe|subir) (?:o )?(?:som|volume)|louder|volume up|turn it up|turn up the volume', 1],
  ['louder', 'mais baixo|(?:diminui|diminuir|diminua|abaixa|abaixar|baixa|baixar) (?:o )?(?:som|volume)|quieter|softer|volume down|turn it down|turn down the volume', -1],
  ['mute', '(?:sem som|mudo|silencio|(?:tira|tirar|tire|corta|cortar) o som|mute)', 1],
  ['mute', '(?:com som|(?:volta|voltar|liga|ligar|devolve|devolver) o som|unmute|sound on)', -1],
  ['speed', 'mais (?:rapido|depressa)|faster|speed up', 1],
  ['speed', 'mais (?:devagar|lento)|slower|slow down', -1],
  ['speed', '(?:velocidade )?normal|velocidade normal|normal speed', 0],
  ['size', '(?:tamanho )?maior|(?:aumenta|aumentar|amplia|ampliar)(?: isto| isso)?|bigger|larger|zoom in', 1],
  ['size', '(?:tamanho )?menor|(?:diminui|diminuir|reduz|reduzir)(?: isto| isso)?|smaller|zoom out', -1],
  ['full', 'tela cheia|full ?screen'],
  ['captions', '(?:liga|ligar|desliga|desligar|mostra|mostrar|tira|tirar)?(?: ?as?)? ?legendas?|(?:captions|subtitles)(?: on| off)?|turn (?:on|off) (?:captions|subtitles)'],
  ['freeze', '(?:congela|congelar|congele)(?: a tela)?|freeze(?: the screen| it)?', 1],
  ['freeze', '(?:descongela|descongelar|solta a tela|soltar a tela|solta|soltar)(?: a tela)?|unfreeze(?: the screen)?', 0],
  ['tidy', '(?:arruma|arrumar|arrume|organiza|organizar|rearruma|rearrumar)(?: tudo| a tela| a parede)?|tidy up|clean up|reset|reset (?:everything|the screen|the wall)'],
  ['rows', `(?:${SHOW} |${OPEN} )?(?:em |as |in |the )?(?:fileir[ao]s|rows)`, 1],
  ['rows', `(?:${SHOW} |volta para |voltar para |back to )?(?:a |the )?(?:parede|wall)`, 0],
  ['digest', '(?:ver|ler|le|leia|mostra|mostrar|abre|abrir) (?:o )?(?:resumo|verso)|(?:o )?resumo|(?:vira|virar|vire)(?: a (?:pagina|noticia|folha))?|(?:read|show|see)(?: me)? the (?:summary|back)|summary|flip(?: it| the page)?|turn the page'],
  ['share', '(?:compartilha|compartilhar|compartilhe|manda|mandar|envia|enviar)(?: isto| isso)?(?: (?:no|pelo|por|com o) (?:whatsapp|zap))?|share(?: this| it)?(?: (?:on|via) whatsapp)?'],
  ['vote', 'gostei(?: d(?:isso|esta|essa|esta noticia|essa noticia))?|mais (?:assim|como essa|como esta)|i like (?:it|this)|more like this', 1],
  ['vote', 'nao gostei(?: d(?:isso|esta|essa|esta noticia|essa noticia))?|menos (?:assim|como essa|como esta)|i (?:don t|do not|dont) like (?:it|this)|less like this', -1],
  ['scroll', '(?:rola|rolar|desce|descer|mais)(?: (?:a pagina|para baixo))|desce|descer|para baixo|scroll down|scroll|page down', 1],
  ['scroll', '(?:rola|rolar|sobe|subir) (?:a pagina )?para cima|sobe|subir|para cima|scroll up|page up', -1],
  ['settings', `(?:${OPEN} |${SHOW} )?(?:os |the )?(?:ajustes|configuracoes|settings)`],
  ['content', `(?:${OPEN} |${SHOW} )?(?:os |the |my )?(?:conteudos|content|menu de conteudos?)`],
  ['lang', '(?:mudar? para |muda para |em )(?:o )?ingles|(?:switch to |in )english', 'en'],
  ['lang', '(?:mudar? para |muda para |em )(?:o )?portugues|(?:switch to |in )portuguese', 'pt'],
  ['eyes', '(?:liga|ligar) (?:os )?olhos|(?:turn on |start )(?:the )?(?:eyes|eye control)|eyes on', 1],
  ['eyes', '(?:desliga|desligar) (?:os )?olhos|(?:turn off |stop )(?:the )?(?:eyes|eye control)|eyes off', 0],
  ['quiet', '(?:desliga|desligar) (?:a voz|o microfone)|para de ouvir|parar de ouvir|pare de ouvir|stop listening|voice off|microphone off|turn off (?:the )?(?:voice|microphone)'],
  ['help', 'ajuda|(?:o )?que (?:eu )?posso (?:dizer|falar)|(?:quais (?:sao )?os )?comandos(?: de voz)?|help|what can i say|voice commands'],
  ['clear', '(?:limpa|limpar|limpe|apaga|apagar|apague)(?: (?:a )?busca| tudo)?|clear(?: search| the search| it)?'],
  ['submit', `${SEEK}|enviar busca|enter`],
  ['find', `${SEEK} (?:por |pelo |pela |sobre |o |a )?(?:influenciador|influenciadora|influenciadores|influencer|influencers|pessoa|person) (.+)`, 'people'],
  ['find', `${SEEK} (?:(?:por|sobre|about|for) )?(.+)`, 'feeds'],
  ['present', '(?:a?presentar?|apresente|present) (?:o |a |os |as |the |my )?(.+)'],
  ['go', `(?:${OPEN}|${SHOW}) (?:(?:o|a|os|as|the|my|meus|minhas|em) )?(.+)`],
].map(([id, re, arg]) => ({ id, re: new RegExp(`^(?:${re})$`), arg }))

/** Devolve { id, arg, words, named } ou null. `words` é o que veio depois do verbo; `named`, se a pessoa chamou o app pelo nome. */
export function parse(text) {
  const all = digits(plain(text)), named = NAME.test(all)
  const said = all.replace(NAME, '').replace(/^(?:por favor|please|agora|now) /, '').replace(/ (?:por favor|please|agora|now)$/, '').trim()
  if (named && !said) return { id: 'called', named }
  for (const { id, re, arg } of G) { const m = re.exec(said); if (m) return { id, arg, words: m.slice(1).find((x) => x !== undefined) ?? '', named } }
  // Uma letra trocada em um comando de duas palavras ou mais ainda vale: “ela cheia”, “pero resumo”.
  const near = said.length > 8 && said.includes(' ') && [...new Set([...Object.values(SAY).flat(), ...Object.values(EXAMPLES).flat(2)])].map((x) => plain(x)).find((x) => x.includes(' ') && !/\d|busca|search|apontando|pointing/.test(x) && Math.abs(x.length - said.length) < 3 && alike(x, said) > 0.85)
  return near && near !== said ? { ...parse(near), named } : null
}
/** O mesmo trecho com as maiúsculas e os acentos do que foi dito: a busca usa o texto original. */
export function spoken(text, words) {
  const list = String(text).replace(/[.,!?;:“”"]+(?=\s|$)/g, '').trim().split(/\s+/), n = words.split(' ').length
  return list.slice(-n).join(' ')
}
const pairs = (s) => { const t = s.replace(/ /g, ''), out = new Map(); for (let i = 0; i < t.length - 1; i++) { const p = t.slice(i, i + 2); out.set(p, (out.get(p) ?? 0) + 1) } return out }
/** Quanto dois nomes se parecem ao ouvido de quem escreve, de 0 a 1. */
export function alike(a, b) {
  const x = pairs(plain(a)), y = pairs(plain(b))
  let same = 0, n = 0
  for (const [k, v] of x) { same += Math.min(v, y.get(k) ?? 0); n += v }
  for (const v of y.values()) n += v
  return n ? (2 * same) / n : 0
}
/** O nome mais parecido com o que foi dito. Palavras inteiras do nome contam; parecido demais com dois, vale o primeiro da lista. */
export function closest(words, list) {
  const said = plain(words).split(' ').filter((w) => w.length > 1)
  let best = null
  for (const q of list) for (const name of [q.names].flat()) {
    const own = plain(name).split(' '), hits = said.filter((w) => own.some((o) => o === w || (w.length > 3 && alike(o, w) > 0.74))).length
    const score = Math.max(alike(words, name), said.length && hits === said.length && said.some((w) => w.length > 3) ? 0.7 + 0.2 * Math.min(1, said.length / own.length) : 0)
    if (score > 0.58 && score > (best?.score ?? 0) + 1e-6) best = { ...q, score }
  }
  return best
}

// Palavras que o reconhecedor deve esperar. Os nomes do que está na parede entram junto.
export const WORDS = ['Computador', 'Computer', 'Abrir', 'Abre', 'Abre isto', 'Abre isso', 'Fechar', 'Fecha', 'Próximo', 'Próxima', 'Anterior', 'Voltar', 'Volta', 'Pausar', 'Pausa', 'Tocar', 'Continuar', 'Avançar', 'Apresentar', 'Apresenta', 'Sair', 'Congelar', 'Descongelar', 'Mais alto', 'Mais baixo', 'Sem som', 'Slide', 'Tela cheia', 'Arrumar', 'Fileiras', 'Parede', 'Resumo', 'Compartilhar', 'Gostei', 'Ver o resumo', 'Tocar o vídeo', 'Pausar o vídeo', 'Desligar a voz', 'Fechar isto', 'Notícia', 'Ajustes', 'Conteúdos', 'Buscar', 'Mostrar', 'Ajuda', 'Legenda', 'Open', 'Open this', 'Close', 'Next', 'Previous', 'Go back', 'Pause', 'Play', 'Present', 'Louder', 'Quieter', 'Mute', 'Close this', 'Skip', 'Seconds', 'Full screen', 'Freeze', 'Search for', 'Show me', 'Settings', 'WhatsApp']
/** Os exemplos de Ajustes, por assunto, no idioma do app. */
export const EXAMPLES = {
  pt: [
    ['Abrir', '“abre isto”, apontando', '“abrir o cérebro”', '“mostrar novidades”', '“fechar isto”', '“voltar”'],
    ['Vídeo', '“pausar o vídeo”', '“avançar 30 segundos”', '“mais alto”', '“volume 40”', '“mais devagar”', '“tela cheia”'],
    ['Slides', '“apresentar”', '“próximo slide”', '“slide 7”', '“sair da apresentação”'],
    ['Notícias', '“ver o resumo”', '“próxima notícia”', '“gostei”', '“compartilhar no WhatsApp”'],
    ['Buscar', '“buscar agentes de IA”', '“buscar influenciador Andrej Karpathy”'],
    ['Tela', '“congelar a tela”', '“arrumar tudo”', '“mostrar fileiras”', '“em inglês”', '“desligar a voz”'],
  ],
  en: [
    ['Open', '“open this”, pointing', '“open the brain”', '“show the news”', '“close this”', '“go back”'],
    ['Video', '“pause the video”', '“skip 30 seconds”', '“louder”', '“volume 40”', '“slower”', '“full screen”'],
    ['Slides', '“present this”', '“next slide”', '“slide 7”', '“exit presentation”'],
    ['News', '“show the summary”', '“next story”', '“I like this”', '“share on WhatsApp”'],
    ['Search', '“search for AI agents”', '“search for influencer Andrej Karpathy”'],
    ['Screen', '“freeze the screen”', '“tidy up”', '“show rows”', '“in Portuguese”', '“stop listening”'],
  ],
}
/** O que dizer no lugar de cada gesto das dicas. */
export const SAY = {
  tap: ['abre isto', 'open this'], read: ['abre isto', 'open this'], close: ['fechar isto', 'close this'], leave: ['fechar isto', 'close this'], undo: ['voltar', 'go back'], freeze: ['congelar a tela', 'freeze the screen'], thaw: ['descongelar', 'unfreeze'], next: ['mostrar novidades', 'show the news'], nextItem: ['próxima notícia', 'next story'],
  present: ['apresentar', 'present this'], point: ['próximo slide', 'next slide'], thumb: ['próximo slide', 'next slide'], play: ['pausar o vídeo', 'pause the video'], sound: ['mais alto', 'louder'], mute: ['sem som', 'mute'], skip: ['avançar 10 segundos', 'skip 10 seconds'],
  turnPage: ['ver o resumo', 'show the summary'], share: ['compartilhar', 'share this'], like: ['gostei', 'I like this'], reset: ['arrumar tudo', 'tidy up'], rows: ['mostrar fileiras', 'show rows'], wall: ['mostrar a parede', 'show the wall'], scroll: ['rolar para baixo', 'scroll down'], window: ['tamanho maior', 'bigger'],
}
