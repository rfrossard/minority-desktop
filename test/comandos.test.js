import { expect, it } from 'vitest'
import { alike, closest, parse, spoken } from '../src/commands.js'
const id = (t) => { const c = parse(t); return c && [c.id, c.arg, c.words].filter((x) => x !== undefined && x !== '').join(' ') }
it('comandos em português', () => {
  const want = { 'Abre isto.': 'this', Abrir: 'this', 'Abre esse vídeo': 'this', 'Fechar.': 'close', 'Fecha a notícia': 'close', Voltar: 'back', 'Próximo slide.': 'step 1', 'Próxima.': 'step 1', Anterior: 'step -1', 'Volta um slide': 'step -1', 'Próxima notícia': 'other 1', 'Slide sete': 'slide 7', 'Vai para o slide vinte e três': 'slide 23', 'Avançar 10 segundos.': 'jump 1 10', 'Voltar trinta segundos': 'jump -1 30', 'Pausar o vídeo': 'pause', 'Tocar.': 'play', 'Mais alto.': 'louder 1', 'Volume quarenta por cento': 'volume 40', 'Sem som': 'mute 1', 'Congelar a tela.': 'freeze 1', 'Descongelar': 'freeze 0', 'Ler o resumo.': 'digest', 'Compartilhar no WhatsApp.': 'share', 'Não gostei': 'vote -1', 'Abrir ajustes.': 'settings', 'Buscar agentes de inteligência artificial.': 'find feeds agentes de inteligencia artificial', 'Buscar influenciador Andrej Karpathy': 'find people andrej karpathy', 'Abrir o cérebro.': 'go cerebro', 'Mostrar objetos 3D.': 'go objetos 3d', 'Apresentar': 'present', 'Apresenta o deck do board': 'present deck do board', 'Sair da apresentação': 'leave', 'Em inglês': 'lang en', 'Parar de ouvir': 'quiet', 'Arrumar tudo, por favor': 'tidy' }
  for (const [t, w] of Object.entries(want)) expect(id(t), t).toBe(w)
})
it('comandos em inglês, qualquer que seja o idioma do app', () => {
  const want = { 'Open this.': 'this', 'Close.': 'close', 'Go back.': 'back', 'Next slide.': 'step 1', Previous: 'step -1', 'Next story': 'other 1', 'Slide seven': 'slide 7', 'Skip 30 seconds': 'jump 1 30', 'Louder.': 'louder 1', 'Turn it down': 'louder -1', 'Show the news.': 'go news', 'Open the brain.': 'go brain', 'Search for humanoid robots.': 'find feeds humanoid robots', "I don't like it": 'vote -1', 'Full screen': 'full', 'Stop listening': 'quiet' }
  for (const [t, w] of Object.entries(want)) expect(id(t), t).toBe(w)
})
it('conversa não vira comando', () => {
  for (const t of ['A gente volta nesse assunto depois', 'E aí eu falei que o próximo passo é revisar', 'Então fechamos em março', 'I think we should close the deal next week', 'O vídeo ficou muito bom', 'Obrigado', 'Um', '']) expect(parse(t), t).toBe(null)
})
it('chamar pelo nome', () => {
  expect(parse('Computador, próximo slide.')).toMatchObject({ id: 'step', arg: 1, named: true })
  expect(parse('Computer, open this')).toMatchObject({ id: 'this', named: true })
  expect(parse('Computador')).toMatchObject({ id: 'called' })
  expect(parse('próximo slide').named).toBe(false)
})
it('acha o nome mesmo mal ouvido, e não inventa', () => {
  const list = [{ names: ['Cérebro', 'Brain'], id: 1 }, { names: ['Rede neural'], id: 2 }, { names: ['Rede de pagamentos'], id: 3 }, { names: ['Night-shift Robot'], id: 4 }, { names: ['Novidades', 'News'], id: 5 }]
  expect(closest('cerebro', list).id).toBe(1); expect(closest('brain', list).id).toBe(1)
  expect(closest('rede neural', list).id).toBe(2); expect(closest('pagamentos', list).id).toBe(3)
  expect(closest('nite shift robot', list).id).toBe(4); expect(closest('novidade', list).id).toBe(5)
  expect(closest('helicoptero', list)).toBe(null)
  expect(alike('abc', 'abc')).toBe(1)
})
it('a busca guarda acentos e maiúsculas', () => expect(spoken('Buscar agentes de inteligência artificial.', 'agentes de inteligencia artificial')).toBe('agentes de inteligência artificial'))
it('uma letra trocada ainda vale, uma frase parecida não', () => {
  expect(parse('Ela cheia.')?.id).toBe('full'); expect(parse('Pero resumo')?.id).toBe('digest'); expect(parse('Computador, ela cheia')).toMatchObject({ id: 'full', named: true })
  for (const t of ['Vamos ver o resumo do ano', 'A tela está cheia de coisa', 'Eu gostei muito dele', 'share this with the team']) expect(parse(t), t).toBe(null)
})
