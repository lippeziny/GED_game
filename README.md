# Drive Hunt GED — v1.8

Jogo educacional multiplayer de Gestão Eletrônica de Documentos. O professor cria a partida (PIN + link + QR Code), os alunos entram pelo celular e disputam de **1 a 10 rodadas** na mesma sessão (10 por padrão), localizando um documento-alvo **navegando manualmente** pelas pastas de uma empresa fictícia (não existe busca). Cada partida sorteia um conjunto diferente de documentos e apresenta desafios em formato de **situação-problema**, com contexto de trabalho e pistas de classificação.

## Como funciona
- **Professor (apresentador):** não pontua nem aparece no ranking. Controla: quantidade de rodadas, tempo de leitura da situação, tempo de procura, iniciar, pausar/retomar, encerrar rodada, avançar, bloquear entradas, permitir entrada tardia, remover participante e encerrar sessão.
- **Jogadores:** entram por PIN, link ou QR Code com um apelido (único na sala, sem acento/caixa).
- **Rodada:** leitura sincronizada da situação-problema (15 s por padrão, configurável entre 5 e 60 s) → contagem regressiva de 3 s → cronômetro de procura sincronizado → o jogador abre o documento → o servidor valida, registra tempo, colocação e pontos. O tempo de procura pode ser definido pelo professor (15 a 600 s, igual em todas as rodadas) ou deixado no padrão progressivo original (90 s no nível 1 até 360 s no nível 10). A rodada termina quando todos acham, o tempo limite acaba ou o professor encerra.
- **Pontuação (tempo + erros):** a colocação da rodada vem do tempo (1000/900/800/700/600, depois −50 por colocação, mínimo 100) e cada documento errado aberto desconta 50 pontos (piso de 100 para quem concluiu). Reabrir o mesmo arquivo errado não conta de novo. Classificação final: mais pontos → menos erros → menor tempo total → ordem de entrada. Quem não conclui não pontua. Configurável em `PONTOS_POR_COLOCACAO` e `PENALIDADE_POR_ERRO`.
- **Níveis:** cada um gera sua própria árvore (de ~36 arquivos/2 setores no nível 1 a ~2.500 arquivos/10 setores/5 níveis de pasta no nível 10, ~500 KB enviados por rodada) com armadilhas: versões antigas, rascunhos, extensões diferentes, mesmo documento em outro setor e nomes fora do padrão. Segue padrões de GED: códigos do plano de classificação nas pastas (`01 - Recursos Humanos` › `01.1 - Admissões`), áreas comuns (Correspondências, Relatórios e Atas, Modelos e Formulários, Controle e Registros), fases do ciclo de vida (Corrente/Intermediária/Permanente), pastas por ano e nomes `TIPO_ASSUNTO_SETOR_ANO_Vnn[_STATUS].ext`. Os dez alvos são variados por partida, sem repetir o mesmo par de tipo/assunto no conjunto da sessão; cada combinação é reproduzível a partir da semente da sala. O alvo é único em cada árvore (verificado por teste).
- **Tela de leitura e busca:** o cartão do documento-alvo apresenta selo do formato, metadados e **situação-problema contextualizada** com pistas de classificação durante o intervalo de leitura. Quando o tempo termina, a situação sai da tela e o explorador é liberado; o aluno procura o arquivo pela árvore de pastas, sem campo de pesquisa. Durante a busca, vê o tempo restante, tempo decorrido e erros. A interface mantém cartões de arquivos/pastas, ordenação por nome/tamanho/extensão, lista ou grade, árvore lateral e painel de visualização.
- **Depois de cada rodada** todos veem obrigatoriamente o placar geral acumulado, junto do resultado da rodada e do caminho do documento (“Onde estava: …”). A tabela destaca com animação as posições ganhas (seta para cima), perdidas (seta para baixo) e mantidas.
- **Pódio final** inspirado no croqui do projeto: três quadros com a foto de cada jogador (1º ao centro, mais alto), apelido, pontos, níveis concluídos, erros e tempo total.
- **Foto do jogador (opcional):** na tela inicial o jogador busca uma imagem na web (Openverse, licenças Creative Commons, sem chave de API) ou envia/tira uma foto, e **recorta** em tela (arrastar, pinça/roda/controle de zoom, girar 90°, setas e +/− no teclado). A busca e as miniaturas passam pelo nosso servidor (`/api/imagens`, `/api/imagem`), o que permite o recorte no navegador e mantém a lista de hosts fixa. A foto vai com 256×256 px (JPEG, até ~45 KB) e é validada no servidor; só um selo viaja nas atualizações da sala e a imagem é servida em `/api/avatar/:sala/:jogador`.
- **Resultados em CSV:** na tela final o professor baixa a planilha (posição, pontos, erros, tempo e pontos/tempo/erros de cada nível; abre direto no Excel).
- **Temas:** AMOLED (preto verdadeiro, cores foscas — tema padrão), Fosco claro, Lavanda, Oceano, Menta, Pôr do sol e Noite (botão de tema no topo); funciona junto com alto contraste e tamanho de texto. A barra do topo é fixa, com vidro fosco.
- **Servidor é a autoridade:** tempo, validação do alvo, pontos e ranking. O cliente nunca recebe qual arquivo é o alvo; só envia o id do arquivo aberto.

## Modo teste com bots (sandbox)
Na tela inicial há o botão **Modo teste com bots**: ele cria uma sala de teste com jogadores simulados no próprio servidor. Você controla a partida como professor e acompanha o que cada bot está fazendo, sem precisar de ninguém de verdade. Dá para ajustar a quantidade de bots (0 a 40), a velocidade, o perfil (Equilibrada, Turma comum, Só especialistas, Só iniciantes ou Caótica) e o avanço automático de nível. Outras pessoas também podem entrar pelo PIN e jogar junto com os bots. O botão **Relatório de simulação** roda uma partida inteira de 10 níveis em segundos (relógio virtual) e mostra tempos, erros e dificuldade por nível. No terminal, o mesmo relatório sai com `npm run simular -- 20 7 turma`.

## Executar localmente
```bash
npm install
cp .env.example .env     # opcional
npm run dev              # front em http://localhost:5173, servidor em :3000
# produção local:
npm run build && npm start   # tudo em http://localhost:3000
npm test                 # testes do motor e do adaptador de sockets
```
Para testar com celulares na mesma rede, abra `http://IP-DO-COMPUTADOR:3000` (o QR Code usa o endereço aberto pelo professor).

## Estrutura
```
server/  engine.js (regras, rodadas, pontos) · tree.js (árvores por nível) · sockets.js (Socket.IO, autenticação, limites) · bots.js (modo teste com bots) · simulate.js (relatório de simulação) · parsePoints.js (tabela de pontos por variável de ambiente) · store.js (persistência) · index.js
shared/  constants.js (níveis, pontuação, dicas educativas) · csv.js (exportação)
src/     App.jsx · pages/ (Home, Host, Player) · components/ · hooks/useGame.js · services/socket.js
scripts/ simular.mjs (relatório de simulação no terminal) · e2e.mjs (teste de ponta a ponta no servidor real)
tests/   engine.test.mjs · sockets.test.mjs · bots.test.mjs · parsePoints.test.mjs · extras.test.mjs · images.test.mjs
```

## Hospedagem (Render / qualquer Node com WebSocket)
- Build: `npm install --include=dev && npm run build` · Start: `npm start` · Health: `/health`.
- Variáveis: veja `.env.example`. Não há segredos no código; as credenciais de professor/jogador são geradas por sala.
- **Persistência:** as sessões são gravadas em `DATA_DIR/rooms.json` (escrita atômica). Após reinício, as salas voltam, a rodada em andamento fica **pausada** e o tempo da queda não é descontado; jogadores e professor reconectam sozinhos.
- **Limitações do plano free do Render:** o serviço dorme após ~15 min sem tráfego e o disco é efêmero (as sessões se perdem ao dormir/redeploy). Para aulas, abra o site alguns minutos antes; para persistência real use plano pago com disco montado em `DATA_DIR`. Banco externo (Postgres/Redis) **não** está implementado: o `store.js` é o ponto de troca.
- Instância única: o estado vive em um processo. Para escalar horizontalmente seria necessário Redis adapter + banco.
- Front em outro domínio: defina `CLIENT_ORIGIN` e aponte o cliente ao servidor (hoje ele usa a mesma origem).

## Novidades da v1.8
- **Busca de foto de perfil corrigida:** a busca do Openverse sempre falhava porque pedia `page_size=24` e a API anônima só aceita até 20 (devolvia 401). Agora pede 20 por página e, se o Openverse falhar, o Wikimedia Commons entra como reserva.
- **Temas novos:** AMOLED (fundo preto de verdade, cores foscas e suaves) e Fosco claro (tons claros e suaves); o AMOLED é o tema padrão. Barra do topo fixa com vidro fosco.
- **Sair da sala:** jogador tem o botão “Sair da sala” no lobby, na leitura, na contagem, durante a busca, no resultado da rodada e no pódio. O professor tem “Encerrar sala” no lobby e “Criar nova partida” no pódio final. Quem sai é removido da rodada (ela não fica presa esperando) e pode voltar com o mesmo apelido; a sessão antiga não é restaurada.
- **Novidades úteis:** painel “Como jogar” na tela inicial; PIN e link da sala também para o jogador no lobby; “Copiar PIN” no lobby do professor.
- Testes: 54 testes (`npm test`), todos passando, e o `scripts/e2e.mjs` agora cobre sair/fechar sala e a busca real de imagens.

## Novidades da v1.7
- Modo teste com bots ligado de ponta a ponta: botão na tela inicial, painel do professor com o que cada bot está fazendo, relatório de simulação no navegador e no terminal (`npm run simular`), bots entram, jogam, desistem e voltam após reinício.
- **Correção de pontuação:** sem `PONTOS_POR_COLOCACAO` definida, todo mundo ganhava 100 pontos por rodada, não importando a colocação (a tabela virava `[0]`); agora o padrão 1000/900/800/700/600 vale de verdade.
- Pausar agora funciona também durante a leitura da situação e a contagem, congelando o cronômetro; antes só funcionava durante a busca.
- Bot que desiste no meio da rodada não trava mais a rodada até o tempo limite: ele sai da lista de esperados e continua na sala para o próximo nível.
- Testes: 48 testes (`npm test`), todos passando, mais o teste de ponta a ponta `scripts/e2e.mjs` no servidor real.

## Novidades da v1.6
- Configurações do anfitrião: de 1 a 10 rodadas, tempo de leitura ajustável (5–60 s) e tempo de busca fixo opcional (15–600 s), mantendo o tempo progressivo anterior quando o campo fica vazio.
- Nova etapa sincronizada de leitura: a situação-problema sai da tela antes de a busca começar.
- Placar geral redesenhado e sempre exibido após cada rodada, com indicação animada de subida e descida de posições.

## Histórico da v1.5
- **Correção:** remover um participante no meio da rodada deixava a rodada esperando por ele até o tempo acabar; agora ela encerra normalmente quando os demais acham.
- Caminho do documento revelado após a rodada; resultados em CSV.
- Dockerfile pronto para o Northflank. Bots em pacote separado (`ged-bots`).

## Segurança implementada
Identidade vinculada ao socket (token do professor/jogador nunca vem do payload após a autenticação), comparação de tokens em tempo constante, validação de tipo/tamanho de todo evento, limite de eventos por socket, limite de tentativas inválidas de PIN/retomada e de criação de salas por IP, isolamento por sala, uma conclusão por jogador por nível, bloqueio de pontos retroativos.

## O que foi testado
`npm test` (54 testes, todos passando, incluindo sair/fechar sala, a correção da busca de imagens, o modo teste com bots, a pausa durante a leitura e a desistência de bot no meio da rodada). `npm run simular` gera o relatório de 10 níveis no terminal. `scripts/e2e.mjs` testa o servidor de verdade (com o pacote real `socket.io`): cria uma sala de teste, entra um humano, pausa e retoma durante a leitura, abre documento errado e depois o alvo, confere pontos e ranking, avança de nível, testa sair/fechar sala e a busca real de imagens — rode com o servidor no ar (`PORT=3100 node scripts/e2e.mjs`). O build Vite (`npm run build`) e o `/health` com `buildReady: true` foram verificados em produção local.
**Ainda não verificado:** visual dos ícones reais e de QR Code legível por câmera de celular, teste em celular de verdade, publicação na internet (Render).
