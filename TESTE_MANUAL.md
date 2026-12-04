# Testes manuais — Drive Hunt GED

## Deploy / diagnóstico
- [ ] A raiz do repositório contém `package.json`, `render.yaml`, `index.html`, `src/` e `server/`.
- [ ] O serviço é do tipo Web Service (não Static Site).
- [ ] `npm install && npm run build` termina sem erros.
- [ ] `npm start` inicia o servidor na porta recebida por `PORT`.
- [ ] `/health` responde `ok: true` e `buildReady: true`.
- [ ] `/` abre a tela inicial do jogo, não uma página 404.

## Salas e convite
- [ ] Criar uma sala gera um código de seis caracteres.
- [ ] O link compartilhado contém `#/entrar/CODIGO` (o formato `#/sala/CODIGO` também é aceito) e abre a tela de entrada.
- [ ] O botão **QR em tela cheia** abre um QR que pode ser lido pelo celular.
- [ ] Em computador, a apresentação ocupa a tela inteira e fecha por Esc ou pelo botão Fechar.
- [ ] Em celular, o QR e os controles cabem na tela sem rolagem horizontal.
- [ ] Pelo menos duas pessoas conseguem entrar e aguardar no lobby até o professor iniciar (não há botão "Pronto": entrar já é estar pronto).
- [ ] O anfitrião consegue escolher de 1 a 10 rodadas antes de iniciar.
- [ ] O anfitrião consegue configurar a leitura da situação entre 5 e 60 segundos.
- [ ] O anfitrião consegue definir um tempo de procura entre 15 e 600 segundos ou deixar o padrão progressivo.
- [ ] Todos veem a situação-problema pelo mesmo intervalo; quando ele termina, a situação sai da tela dos jogadores.
- [ ] A contagem de 3 segundos começa depois da leitura e é sincronizada.

## Partida
- [ ] A navegação de pastas funciona por toque e clique.
- [ ] Não existe campo ou botão de pesquisa de documentos.
- [ ] Ordenar por nome, tamanho e extensão funciona nos dois sentidos.
- [ ] Abrir um documento incorreto exibe seu conteúdo fictício e não registra conclusão.
- [ ] Abrir o documento correto registra tempo e posição e atualiza o ranking em tempo real.
- [ ] A partida respeita a quantidade de rodadas escolhida e avança quando todos terminam.

## Acessibilidade e dispositivos
- [ ] Aumentar/diminuir texto funciona.
- [ ] Alto contraste, redução de animações e botões maiores funcionam.
- [ ] A interface é utilizável em tela de celular e computador.

## Novidades v1.8
- [ ] Na tela inicial, o tema AMOLED (fundo preto) é o padrão e o tema Fosco claro está na lista de temas; trocar de tema muda as cores e a escolha é lembrada ao voltar.
- [ ] Buscar uma foto de perfil por palavra (ex.: "gato") mostra miniaturas de verdade; se o Openverse falhar, o Wikimedia aparece como reserva.
- [ ] O jogador vê o botão **Sair da sala** no lobby, na leitura, na busca e no resultado da rodada; ao sair, some da lista e a rodada não fica presa esperando por ele.
- [ ] O professor vê **Encerrar sala** no lobby e **Criar nova partida** no pódio final.
- [ ] O jogador vê o PIN e o botão **Copiar link da sala** no lobby; o professor tem **Copiar PIN** no lobby.
- [ ] O botão **Como jogar** na tela inicial abre o painel com as regras.

## Novidades v1.6
- [ ] Após cada rodada, anfitrião e jogadores veem sempre o placar geral acumulado, mesmo que o ranking não estivesse exibido durante a busca.
- [ ] O placar anima a entrada das linhas e mostra setas/quantidade de posições subidas ou descidas.
- [ ] Participantes que mantiveram a posição aparecem com indicador neutro; novos participantes aparecem identificados.

## Histórico v1.5
- [ ] Depois de cada rodada, o cartão do documento mostra “Onde estava: …”.
- [ ] Na tela final, **Baixar resultados (CSV)** gera um arquivo que abre no Excel com acentos corretos.
- [ ] Remover um jogador que ainda não achou, quando todos os outros já acharam, encerra a rodada.
- [ ] Com o **Modo teste com bots** (botão na tela inicial): os bots aparecem no lobby, jogam a rodada, o painel do professor mostra o que cada um está fazendo e o placar atualiza. O **Relatório de simulação** roda 10 níveis e mostra tempos, erros e dificuldade por nível.
