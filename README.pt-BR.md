# Minority Desktop, fase 1: prova dos gestos

[English](README.md)

Parede com os seus vídeos, as suas apresentações, novidades de IA, painéis e objetos 3D, controlada pelas mãos vistas pela webcam. Nenhuma conta é ligada nesta fase.
As imagens da câmera são processadas no próprio computador: não são gravadas nem enviadas.
O app só usa a internet para buscar as fontes sobre IA que você escolher e abrir o que você tocar nelas.

## Conteúdo

- **Seus vídeos**: tocam sem som na parede. Aberto, o vídeo tem som.
- **Apresentações**: passam sozinhas, de 4 a 9 segundos por slide conforme o texto.
- **Campus de Stanford** (em Objetos 3D): o campus em 3D com o caminho a pé do Oval ao Gates, ao SRC (no subsolo do Packard) e à loja (Stanford Bookstore, 519 Lasuen Mall). Abra para ver as orientações; a pinça curta pausa, e as setas na tela vão de passo em passo. As alturas dos prédios estão exageradas em 1,8 vez.
- **Objetos 3D**, todos na última parte da parede e em nenhuma outra: carro elétrico, robô humanoide, mão robótica, computador quântico, cérebro, rede neural, chip de IA, mapa de ideias, agentes de IA, Terra e satélites, rede de pagamentos e o campus de Stanford. Abertos, mostram os nomes das partes ligados a elas, um de cada vez em destaque. Uma pinça curta separa ou junta as partes; duas pinças que se afastam separam e ampliam. A **mão robótica** copia a sua mão: com ela aberta, a pinça e o punho parado não comandam nada, e o punho girado fecha. São ilustrações: temperaturas e altitudes são aproximadas, e as cidades e transações da rede de pagamentos são exemplos.
- **Novidades**: até 12 vídeos, notícias e artigos das últimas 24 horas, ou do período que você escolher, das fontes e buscas ligadas, e o que você incluir à mão. Uma pinça abre o vídeo já tocando; em notícias e artigos, abre a página, que tem um resumo no verso. Punho puxado para o lado volta.
- **Painéis**: dados desta máquina e desta sessão.

### Incluir conteúdos

Todos os arquivos ficam em uma pasta comum, `~/Minority Desktop`, com `Vídeos` e `Apresentações`.

- O que você puser, trocar ou apagar pelo Finder muda a parede em alguns segundos, e ela vira para a parte certa. Com algo aberto, o app avisa e espera você fechar.
- Vídeos aparecem em Seus vídeos; PDF, PowerPoint e HTML, em Apresentações. O que chegou por último vem primeiro.
- PowerPoint (PPTX) e HTML levam alguns segundos para ficar prontos: o app prepara uma cópia em PDF e não altera o original. Cada clique de animação do PowerPoint (o que aparece ou some) e cada passo do HTML vira um passo próprio, sem o movimento; por isso o contador pode mostrar mais slides que o arquivo. Com o LibreOffice instalado, ele desenha os PowerPoints sem animação de clique e também abre PPT, ODP e KEY. Para ficar idêntico ao PowerPoint, exporte em PDF com o mesmo nome, na mesma pasta: ele tem preferência.
- Um HTML com imagens soltas vai dentro de uma pasta com `index.html`; a pasta inteira vira uma apresentação.
- Arquivos (MP4, MOV, WebM, PDF, PowerPoint e HTML) arrastados para a janela são copiados para essa pasta. O original fica onde estava.
- Pastas arrastadas ou escolhidas em **Acompanhar outra pasta** são lidas onde estão, sem copiar nada.
- **Remover** manda o arquivo da pasta própria para o Lixo do Mac, depois de uma segunda pinça para confirmar. Em outras pastas, só deixa de acompanhar.

Também dá para colar (Cmd+V) um assunto ou um endereço na parede.

Em **Conteúdos**, a parte **Canais e notícias** tem um buscador. Escreva um assunto e aparecem as fontes que publicaram sobre ele; toque em uma para ver a prévia e escolher:

| Botão | O que acontece |
| --- | --- |
| Seguir a fonte, ou o canal | Tudo o que ela publicar daqui em diante entra sozinho em Novidades, não só aquela notícia |
| Seguir só este assunto | Segue a mesma fonte, mas apenas quando ela falar do assunto |
| Seguir o assunto em todas | A busca se repete sozinha, em qualquer fonte |
| Pôr na parede | Leva só aquele item |

Também dá para colar um site, um canal (`@canal`) ou um vídeo do YouTube: o buscador mostra a fonte por trás dele, pronta para seguir.
Cada fonte seguida é consultada a cada 20 minutos e mostra quantas publicações trouxe no período, há quanto tempo foi a última ou o que deu errado.

**Período**: acima da lista fica o de todas as fontes, de 24 horas (o padrão) a 45 dias. Toque em uma fonte para dar a ela um período próprio; **Usar o padrão** desfaz. Canais que publicam uma vez por semana pedem um período maior. O que você incluiu à mão fica sempre na parede.
Para seguir um jornal, o app usa a lista de publicações do próprio site; se não houver, repete uma busca de notícias só naquele endereço.
As notícias vêm do Google Notícias (uso pessoal) e os artigos, do arXiv. O YouTube não oferece busca por assunto sem chave de acesso: cole o canal ou um vídeo dele.
Conteúdos e Ajustes abrem a mesma tela, com seis partes: Arquivos, Canais e notícias, Influenciadores, Contas, Gestos e Testes; embaixo delas fica o **Idioma**. O botão Conteúdos abre a última usada entre **Arquivos**, **Canais e notícias** e **Influenciadores**. As duas cabem inteiras na janela, sem rolar: a lista e, à direita, a prévia do que você tocou com tudo o que dá para mudar nele. Listas compridas viram páginas: use as setas embaixo delas, ou a pinça em um espaço livre e a mão para cima ou para baixo. **Mais** guarda o resto: abrir a pasta, acompanhar outra, testar todos, e, nas notícias, o que o app aprendeu com os seus votos e o jeito dos resumos. Para tirar um arquivo ou uma fonte, toque nele e use **Remover**. Tocar em um arquivo já o mostra na prévia, inclusive os que ficam fora da parede, que mostra os 14 vídeos e as 8 apresentações que chegaram por último. O nome de cada item é o do arquivo, sem a extensão; o campo **Nome no app** troca só o que aparece na tela, sem mudar o arquivo.
As escolhas ficam em `~/Library/Application Support/Minority Desktop/fontes.json`.

### Buscar

As três partes de Conteúdos têm o mesmo campo no alto da lista.

- **Enquanto você escreve**, a lista mostra o que combina em tudo o que está no app: arquivos, canais, influenciadores, notícias na parede, objetos 3D e painéis. Primeiro vem a parte aberta, depois as outras. Toque em um resultado para ver a prévia; notícias, objetos e painéis têm **Abrir na parede**.
- **Buscar** procura na internet: assuntos, sites e canais em **Canais e notícias**, e pessoas em **Influenciadores**.
- **Uma pessoa pelo nome**: o app pergunta ao Wikidata, uma base aberta, quais são as contas dela, e ao YouTube se há um canal com esse nome. A prévia aparece antes de incluir. Só o nome buscado é enviado. Quem não está no Wikidata entra com o endereço do perfil ou com **Incluir só o nome**.

### Influenciadores

Em **Conteúdos**, a parte **Influenciadores** junta as contas de cada pessoa: YouTube, X, LinkedIn e Instagram, uma ou todas. Busque um nome, um @canal do YouTube ou cole o endereço de um perfil, confira a prévia, toque em **Incluir** e complete as outras contas ao lado.

- **YouTube**: os três vídeos mais novos de cada pessoa chegam sozinhos, qualquer que seja o período das notícias. Quando a lista pública do YouTube sai do ar, o app lê a página do canal; nela a data é aproximada.
- **Notícias**: o que saiu nos últimos 14 dias com o nome da pessoa, pelo Google Notícias. Em **Desligar notícias** elas param de vir, por exemplo quando outra pessoa tem o mesmo nome.
- **Blog**: o endereço de um site, blog ou newsletter traz os textos mais novos dali.
- **Instagram**: o cartão abre as últimas publicações no quadro oficial, sem login. O dono do perfil pode desligar esse quadro; no verso, **Perfil completo** abre a página inteira.
- **X e LinkedIn**: o cartão abre o perfil na página oficial, e as publicações só aparecem depois do seu login. O app não lê, resume nem guarda o que aparece nas redes.
- Cabem 12 peças na parede, uma pessoa por vez.
- Se a rede pedir login, digite na própria página ou vire a página e toque em **Abrir no navegador**. Para sair, **Contas**, **Sair de todas**.

### Canal ou palavras-chave

A lista diz de onde vem cada fonte: **YouTube** e **Site** trazem só o que aquele canal ou site publica; **Palavras-chave** traz notícias ou artigos de qualquer lugar que usem aquelas palavras. Toque em uma fonte para ver isso por extenso.

- Para achar um canal do YouTube, escreva `@nome`, cole o endereço dele ou busque pelo nome. Se houver um canal com esse nome, ele aparece antes dos outros resultados.
- **Só com estas palavras** filtra um canal ou site. Vazio, entra tudo. Em uma busca, o campo troca as próprias palavras.
- A **prioridade** vale só para aquela fonte. Priorizar o canal da Anthropic não puxa para cima tudo o que cita a Anthropic.
- O YouTube não oferece busca de vídeos por palavra sem chave de acesso. Por palavras, os vídeos vêm dos canais que você segue.

## Comandar vídeos e apresentações com os olhos

Os olhos já vêm ligados, e só funcionam com um vídeo ou uma apresentação abertos, em qualquer tamanho. No resto do app eles não aparecem nem são lidos. O app aprende sozinho como eles aparecem, pelas suas piscadas comuns. Se algum comando falhar, meça de propósito: Ajustes, Gestos, **Medir meus olhos**.

Para ligar ou desligar os comandos, toque nos olhos desenhados no canto direito, com a pinça ou o mouse. A tecla **O**, dois dedos em V parados e o botão **Olhos** do vídeo fazem o mesmo. A escolha fica guardada.

| Olhos | Vídeo | Apresentação |
| --- | --- | --- |
| Piscar o direito | Pausa ou toca | Passa sozinha ou para |
| Manter o direito fechado | Avança até abrir, cada vez mais rápido | Próximo slide; fechado, continua passando |
| Manter o esquerdo fechado | Volta até abrir, cada vez mais rápido | Slide anterior; fechado, continua voltando |
| Piscar os dois olhos, duas vezes | Tela cheia, ou tamanho normal | Tela cheia, ou tamanho normal |

Os comandos ficam escritos no canto direito, ao lado do quadro dos olhos, e o que está valendo acende. A leitura do momento aparece acima do quadro. O quadro é a imagem da câmera em miniatura: mostra onde seus olhos estão, para onde olham e quanto estão fechados. No modo apresentação ele aparece sempre, com slides ou vídeo, mesmo com os comandos desligados. Em tela cheia, a lista dos comandos some depois de alguns segundos e volta a cada comando. Sobre um vídeo do YouTube em tela cheia nada pode ser desenhado.

Uma piscada comum, ou descansar os olhos, não faz nada: a tela cheia pede duas piscadas seguidas dos dois olhos, depois de um instante sem piscar. O rosto só é lido no modo apresentação ou com um vídeo ou apresentação abertos e os comandos ligados, e nada dele é gravado nem sai do computador. A tecla **F** também alterna a tela cheia.

## Comandar com a voz

A voz começa desligada. Em Ajustes, Voz, o botão Baixar traz o reconhecedor (672 MB, uma vez só, do site Hugging Face); depois, ligue ali, no microfone abaixo do estado ou com a tecla Z. Tudo é reconhecido no próprio computador: o som não é gravado nem enviado. Ligada, a voz usa cerca de 700 MB de memória.

- Português e inglês valem juntos, em qualquer idioma do app. O que foi ouvido aparece ao lado do microfone.
- Aponte para uma peça ou um botão e diga “abre isto”.
- Pelo nome: “abrir o cérebro”, “mostrar novidades”, “abrir ajustes”.
- Vídeos: “pausar o vídeo”, “avançar 30 segundos”, “volume 40”, “mais devagar”, “tela cheia”.
- Slides: “apresentar”, “próximo slide”, “slide 7”, “sair da apresentação”.
- Notícias: “ver o resumo”, “próxima notícia”, “gostei”, “compartilhar no WhatsApp”. A mensagem só é enviada por você.
- Buscas: “buscar agentes de IA”, “buscar influenciador” e o nome. Com um campo aberto, o que você disser é escrito nele.
- Apresentando, ou com um vídeo com som tocando, comece por “computador” (ou “computer”): assim o vídeo e a sua fala não viram comandos. Em Ajustes, Voz, dá para pedir a palavra sempre.
- Comandos de duas palavras são entendidos melhor do que palavras soltas: “fechar isto” em vez de “fechar”.

## Prévia, ajustes e teste de cada arquivo

Em Conteúdos, **Arquivos**, toque em um arquivo: ao lado aparece a prévia dele, **Na parede**, **Aberto** ou em **Tela cheia**, e embaixo o que dá para ajustar. Cada mudança aparece na hora na prévia e fica guardada no app; o arquivo não muda.

- **Vídeos:** nome, lugar na parede, ponto de início, som ao abrir, velocidade, tamanho, ângulo, transparência, legenda e o que fazer ao terminar.
- **Apresentações:** nome, lugar na parede, slide inicial, tempo por slide, passar sozinha na parede ou ao apresentar, tamanho e ângulo.
- **Teste** abre o arquivo à parte e confere imagem, som, legenda, ponto de início e slides em branco. **Testar todos** faz isso com a lista inteira e marca cada um.
- **Remover** pede confirmação e manda o arquivo para o Lixo. Nas outras pastas o arquivo não é apagado: ele só deixa de aparecer no app, e **Mostrar no app** o traz de volta.

Um resultado de busca em Novidades também mostra como ficaria na parede.

## Abrir no Mac

É preciso ter o Node 22 ou mais novo (`node -v` mostra a versão).

```bash
npm install
bash scripts/baixar-traducao.sh   # opcional: tradução no próprio computador
npm start
```

Na primeira vez, autorize a câmera. Se nada aparecer, veja Ajustes do Sistema, Privacidade e Segurança, Câmera.
Para ver o app sem câmera, com mãos simuladas: `npm run build && npx electron . --demo`.

O raio-x segue as articulações vistas pela câmera. Os ossos do punho e do antebraço são estimados.

## Ritual das mãos

Toda sessão começa medindo suas mãos: mostre as duas palmas, encoste polegar e indicador, aproxime as mãos e abra.
Funciona com uma mão só: segure a palma por alguns segundos. A abertura não pode ser pulada, para as mãos serem medidas em toda sessão. Só se a câmera não abrir aparecem **Tentar de novo** e **Continuar com o mouse**. Em **Calibrar mãos**, no meio da sessão, Esc desiste e mantém a medida anterior.
As medidas ficam só no seu computador. "Calibrar mãos" repete o ritual.
No alto à direita, as bandeiras **English** e **Português** trocam o idioma do aplicativo inteiro: telas, dicas, avisos, títulos das notícias e resumos. Elas aparecem só na abertura e aceitam a pinça e o mouse; depois, o idioma se troca no menu de Ajustes, à esquerda. Nomes de arquivos e de fontes não são traduzidos.

## Gestos

No app, mãos animadas mostram cada gesto: no painel de sugestões, na calibragem e em Medir gestos.

| Gesto | O que faz |
| --- | --- |
| Palma aberta e parada, polegar afastado | Liga o controle |
| Mãos abertas e juntas: separe | Abre a peça do meio |
| Punho fechado e girado, como uma chave | Fecha a peça. Sem nada aberto, organiza tudo em fileiras ou volta à parede |
| Pinça mantida com um vídeo ou uma apresentação aberta: leve a mão um pouco para o lado | Volta ou avança. Mais longe do ponto da pinça, mais rápido; de volta ao meio, para. Menos de uma palma basta. As setas na tela e do teclado fazem o mesmo |
| Moldura: polegar e indicador das duas mãos esticados, os outros dedos recolhidos | Afastar as mãos amplia, aproximar reduz. Uma mão pode ficar de cabeça para baixo, como no filme |
| Duas pinças em volta de um objeto 3D ou de uma peça aberta: leve as duas juntas para o lado, para cima ou para baixo | Gira como se você segurasse uma caixa |
| Duas pinças: afaste, junte, gire como um volante ou ponha uma mão à frente | Amplia, reduz, inclina e vira de lado |
| Pinça que não pega | Em Ajustes, na parte Gestos, aumente a "Pinça"; o seletor entre os dedos se fecha conforme eles se aproximam |
| Seletor entre o polegar e o indicador | Escolhe o alvo. Sobre uma peça ou botão, cantoneiras o contornam. Quando os dedos começam a fechar, a mira prende e fica dourada: o alvo não muda mais, e o seletor mostra para onde a mão pode ir. Abrir os dedos ou levar a mão para outro lugar solta |
| Só o polegar esticado, com as costas da mão para a tela, com uma apresentação aberta ou em tela cheia | Mão direita: próximo slide. Mão esquerda: anterior. Segure por um instante; para repetir, recolha o polegar e estique de novo. Com a palma para a tela não vale |
| Só o polegar esticado, para cima ou para baixo, com uma notícia aberta ou ao avaliar notícias | Mais ou menos notícias assim |
| Só o indicador, apontado para um lado, com uma apresentação aberta ou em tela cheia | Direita: próximo slide. Esquerda: anterior. Vale uma vez; para repetir, recolha ou erga o dedo e aponte de novo. Serve qualquer uma das mãos, e basta inclinar o dedo: não é preciso virar a mão inteira |
| Pinça e mão para o lado, na parede (em cima de uma peça ou não) | Passa para a parte seguinte ou anterior; pouco mais de 6% da largura da tela basta |
| Pinça parada por 0,6 s em uma peça, depois mova | Arrasta a peça; girar o pulso, virar a palma, aproximar e afastar a mão também movem a peça |
| Pinça mantida com um objeto 3D aberto | Gira; soltar em movimento deixa girando |
| Pinça curta | Abre a peça, pausa o vídeo aberto, escolhe um quadro ou aperta um botão |
| Varrer rápido, ou mão de lado e deixar o punho cair | Muda de parte da parede; com algo aberto, vai para a peça seguinte |
| Os dois punhos fechados por meio segundo | Rearruma: as peças voltam ao lugar; com algo aberto, ele volta ao ângulo e ao tamanho originais |
| Punho fechado e parado | Congela a tela: vídeos, slides e peças param e os outros gestos não valem. Outro punho parado solta |
| Punho fechado e puxado para o lado | Volta à tela anterior |
| Baixar a mão | Pausa. Levantar a mão de novo basta: o controle continua ligado |

Nas fileiras: pinça mantida de lado percorre a fileira; empurrar ou puxar a mão troca de fileira; virar a mão de lado e deixar cair vai para a de trás.
No canto de baixo, à esquerda, o app mostra o que acabou de acontecer e o que dá para fazer em seguida.

O painel "Leitura da câmera", o relógio, a bateria e a contagem de gestos são dados reais desta máquina e desta sessão.

## Quando mostrar a palma para ligar

| Tela | Precisa mostrar a palma? |
| --- | --- |
| Depois da calibragem | Não, já começa ligado |
| Conteúdos, Ajustes, listas de testes e escolha do que apresentar | Não, basta levantar a mão |
| Vídeo, apresentação, página ou objeto aberto, e tela congelada | Não, continua ligado sem prazo |
| Modo apresentação | Não. Só vale a pinça de uma mão de frente e quieta |
| Parede e fileiras | Só se você pulou a calibragem ou ficou 2 minutos sem mãos na imagem |

Em Ajustes dá para voltar a pedir a palma sempre.

## Ler uma notícia

Uma pinça na notícia abre a página do site. Pinça mantida e mão para cima ou para baixo rola; para o lado, gira a folha. Ao soltar, ela se alinha sozinha, de frente ou de costas. "Ver o verso" e as setas do teclado fazem o mesmo.

No verso ficam o TL;DR, um diagrama, os temas mais relevantes e **Compartilhar no WhatsApp**.

- Títulos e resumos aparecem no idioma do aplicativo. Os botões no alto do verso trocam só aquele resumo para o outro idioma. A tradução é automática e feita no seu Mac; a página do site continua no idioma dela.
- Sem nada instalado, o TL;DR são frases escolhidas do próprio texto. Com o Ollama aberto e um modelo local instalado, o resumo e o diagrama são escritos por ele.
- Compartilhar escreve a mensagem na aba do WhatsApp Web que já está aberta no Chrome, Edge, Brave ou Safari. Na primeira vez, o Mac pede permissão para o app controlar o navegador; sem ela, uma aba nova é aberta. Em **Contas** dá para guardar um destinatário padrão: a conversa dele já abre com a mensagem. Enviar é sempre com você.

## Avaliar notícias

O app aprende com os seus votos e põe na frente o que você costuma querer ler.

- Com uma notícia ou um vídeo de Novidades aberto, segure só o polegar esticado para cima (mais assim) ou para baixo (menos assim), com qualquer mão. Os dois botões de polegar fazem o mesmo. O mesmo voto de novo o desfaz.
- **Canais e notícias**, **Avaliar** mostra uma de cada vez, até 15. Vote com o polegar, com pinça mantida e a mão para o lado, com os botões ou com as setas do teclado (para baixo pula).
- Cada voto vale para a fonte e para os assuntos do título e perde metade da força a cada 30 dias. Abrir uma notícia também conta, bem menos. Dois lugares da parede ficam para notícias fora do seu costume, com a marca "Para variar".
- Tocar em uma fonte mostra os votos dela e a **Prioridade**: Menos, Pelos votos ou Mais. É ali também que se desliga ou remove a fonte.
- No verso da notícia, diga se o resumo ficou bom, se quer mais curto ou mais completo. Quando o Ollama escreve o resumo, dá para pedir linguagem mais simples ou mais técnica, e os aprovados servem de exemplo para os próximos.
- **O que aprendi com você**, no fim de Novidades, lista os assuntos que se repetiram nos votos. Um toque esquece um assunto; **Esquecer tudo** apaga votos, prioridades e o jeito dos resumos.

Tudo fica no seu Mac, em `~/Library/Application Support/Minority Desktop/gosto.json`.

## Assistir a um vídeo

Com um vídeo aberto, cada mão tem a sua função:

| Mão | Pinça mantida | Mão aberta girada | Duas pinças seguidas |
| --- | --- | --- | --- |
| Esquerda | Para cima ou para baixo: som | Som, aos poucos | Tira ou devolve o som |
| Direita | Para o lado: avança ou volta | Avança ou volta | Avança 10 s |

Em Ajustes, Gestos, dá para trocar a mão do som ou desligar a divisão. O app reconhece a mão pelo lado do polegar, com a palma para a tela.

Gire a mão aberta, como um botão, para avançar (direita) ou voltar (esquerda): mais girada, mais rápido; de volta ao meio, o vídeo toca dali. Vale para seus vídeos, YouTube e slides. A pinça mantida continua valendo.

Uma pinça no vídeo abre e já toca com som, dos seus arquivos ou de Novidades. A pinça pode ser rápida ou sem pressa, desde que a mão fique parada.
Os controles ficam em uma coluna à direita, que clareia quando a mão ou o mouse chega perto. Pinça curta em um controle passa para o próximo valor. Pinça mantida e mão para cima ou para o lado ajusta aos poucos.

Atalhos do teclado: espaço (pausar), setas para os lados ou J e L (voltar e avançar), setas para cima e para baixo (som), M (mudo), V (velocidade), C (legenda), T (transparência), G (ângulo), + e − (tamanho), 0 (restaurar).

| Controle | Seus arquivos | YouTube |
| --- | --- | --- |
| Tocar, pausar, voltar e avançar | Sim | Sim |
| Som e velocidade (0,5× a 2×) | Sim | Sim |
| Legenda | Arquivo `.srt` ou `.vtt` com o mesmo nome do vídeo, na mesma pasta (`video.srt`, `video.pt.srt`, `video.en.srt`) | A do YouTube, se houver |
| Tamanho | Sim, também com duas pinças | Sim, sem cobrir os controles |
| Transparência e ângulo | Sim | Não, as regras do YouTube não permitem alterar a imagem do player |

Se o YouTube pedir login, o app mostra dois caminhos: entrar em uma janela do Google ou abrir o vídeo no navegador. O Google pode recusar o login em aplicativos; nesse caso, use o navegador. **Sair da conta** fica em Contas.

Punho parado congela o vídeo. Punho fechado e girado fecha.

## Apresentar

"Apresentar" fica no alto da tela. Ao lado de cada vídeo ou apresentação aberta, é o botão com os quatro cantos. A janela vai para tela cheia, só com o conteúdo.
O polegar, com as costas da mão para a tela, passa os slides: mão direita avança, esquerda volta. O indicador apontado para um lado também. Pinça curta passa o slide (ou pausa o vídeo), pinça mantida com a mão para o lado volta ou avança, punho girado ou Esc sai. Setas, espaço e passadores de slides também funcionam.
Os botões aparecem quando a mão sobe ou o mouse anda.

## Medir

1. **Medir gestos**: 20 repetições de cada um. A meta é acertar 19.
2. **Teste de conversa**: 10 minutos conversando e gesticulando. A meta é no máximo 1 disparo falso.
3. **Resultados**: mostra o que passou. Fica salvo só no seu computador.

Esc fecha qualquer teste. Os limites de cada gesto estão no começo de `src/engine.js`.

## Site

O mesmo app também roda como site, com a câmera de cada visitante. As imagens da câmera não saem do computador da pessoa. Cada um cria uma conta para guardar os próprios arquivos, e quem administra aprova as contas e define o espaço de cada uma.

- `npm run dev:web` monta e abre no seu computador. `npm run build:web` só monta.
- Na Vercel: publique este ramo, ligue um Blob **privado** e defina `ADMIN_CODIGO_SHA256` com o SHA-256 (hex) de um código secreto. Abra `https://seu-site/#admin=<código>` uma vez para criar a conta de administrador.
- Ficam de fora a voz, os modelos locais e arquivos do PowerPoint (exporte em PDF).

## Desenvolvimento

`npm test` roda os testes do motor de gestos. O nome do app é o `productName` em `package.json`.

Este repositório não traz vídeos nem apresentações. Se existir uma pasta `acervo/` (MP4, PDF e `acervo.json`), que fica fora do git, o app a copia para a pasta dele na primeira abertura.

## Licença

O código próprio do projeto usa a [licença MIT](LICENSE). Código, modelos, mapa e objetos 3D de terceiros mantêm as licenças deles, listadas em [NOTICE.md](NOTICE.md).
