// Teste de ponta a ponta no servidor real (não faz parte de `npm test`).
// Uso: com o servidor no ar, rode `PORT=3000 node scripts/e2e.mjs`
// (o padrão é a porta 3000). Verifica /health, a página inicial, o relatório
// de simulação, uma sala de teste com bots + 1 humano de verdade, pausa e
// retomada durante a leitura, documento errado e documento-alvo, pontos,
// ranking, avanço de nível e ações do sandbox. Sai com código 1 se algo falhar.

import { io } from 'socket.io-client';

const BASE = `http://127.0.0.1:${process.env.PORT || 3000}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, extra = '') => { results.push([ok ? 'OK  ' : 'FALHOU', name, extra]); console.log(`${ok ? 'OK  ' : 'FALHOU'} ${name} ${extra}`); };
const ackable = (socket) => (ev, payload = {}) => new Promise((res) => socket.emit(ev, payload, (r) => res(r)));
function firstNonTarget(node, targetId) { for (const c of node.c || []) { if (c.id && c.id !== targetId) return c; if (!c.id) { const f = firstNonTarget(c, targetId); if (f) return f; } } return null; }
function findByName(node, name) { for (const c of node.c || []) { if (c.id && c.n === name) return c; if (!c.id) { const f = findByName(c, name); if (f) return f; } } return null; }

{
  const h = await fetch(`${BASE}/health`).then((r) => r.json());
  check('/health ok:true buildReady:true', h.ok === true && h.buildReady === true);
  const home = await fetch(`${BASE}/`).then((r) => r.text());
  check('página inicial serve o front', home.includes('Drive Hunt GED'));
  const sim = await fetch(`${BASE}/api/sandbox/simulacao?bots=4&seed=7&mix=turma`).then((r) => r.json());
  check('GET /api/sandbox/simulacao retorna 10 níveis', sim.ok === true && sim.levels?.length === 10);
}

const host = io(BASE, { transports: ['websocket'] });
await new Promise((r) => host.on('connect', r));
const call = ackable(host);
let lastState = null;
host.on('state', (v) => { lastState = v; });

const human = io(BASE, { transports: ['websocket'] });
await new Promise((r) => human.on('connect', r));
const hcall = ackable(human);
let humanTree = null;
human.on('tree', (t) => { humanTree = t; });

const created = await call('sandbox:create', { bots: 2, speed: 8, autoAdvance: false, mix: 'turma' });
check('sandbox:create ok', created.ok === true, created.error || `code=${created.code}`);
check('painel do sandbox na visão do professor', created.view?.sandbox?.bots?.length === 2);
const code = created.code;
const joined = await hcall('player:join', { code, nick: 'Humano' });
check('humano entra na sala de teste', joined.ok === true, joined.error || '');
check('jogador não pode usar sandbox:action', (await hcall('sandbox:action', { action: 'clear' })).code === 'auth');

await call('host:action', { action: 'start' });
await sleep(800);
const qAtPause = lastState?.timer?.questionRemainingMs;
check('inicia em fase de leitura', lastState?.phase === 'question' && qAtPause > 0, `phase=${lastState?.phase} q=${qAtPause}`);
const paused = await call('host:action', { action: 'pause' });
check('pausa funciona durante a leitura', paused.ok === true, paused.error || '');
await sleep(1500);
check('fase continua pausada', lastState?.phase === 'paused', `phase=${lastState?.phase}`);
const resumed = await call('host:action', { action: 'resume' });
check('retomada funciona', resumed.ok === true, resumed.error || '');
await sleep(400);
const qAfter = lastState?.timer?.questionRemainingMs;
check('leitura retoma de onde parou (congelada na pausa)', lastState?.phase === 'question' && Math.abs((qAfter ?? -1) - (qAtPause ?? -2)) < 1500, `antes=${qAtPause} depois=${qAfter}`);

// esperar a busca começar
let guard = 0;
while (lastState?.phase !== 'playing' && guard++ < 60) { await sleep(500); }
check('busca começa', lastState?.phase === 'playing', `phase=${lastState?.phase}`);
await sleep(500);
// humano abre um arquivo errado primeiro (qualquer arquivo que não seja o alvo)
const targetName = lastState?.challenge?.fileName;
const target = humanTree && targetName ? findByName(humanTree.root, targetName) : null;
const wrong = humanTree && target ? firstNonTarget(humanTree.root, target.id) : null;
check('professor vê o nome do documento-alvo', Boolean(targetName), targetName || '');
check('alvo existe na árvore do jogador', Boolean(target), target ? target.n : 'não achado');
if (wrong && target) {
  const r = await hcall('doc:open', { fileId: wrong.id });
  check('abrir documento errado não conclui e conta erro', r.ok === true && r.correct === false && r.errors === 1, `errors=${r.errors}`);
  const ok = await hcall('doc:open', { fileId: target.id });
  check('humano encontra o documento-alvo', ok.ok === true && ok.correct === true && ok.result?.points > 0, `pontos=${ok.result?.points} erros=${ok.result?.errors}`);
} else {
  check('abrir documento errado não conclui e conta erro', false, 'árvore/alvo indisponível');
  check('humano encontra o documento-alvo', false, '');
}

// esperar o fim da rodada
guard = 0;
while (lastState?.phase !== 'roundEnd' && guard++ < 120) { await sleep(500); }
check('rodada termina (bots + humano)', lastState?.phase === 'roundEnd', `phase=${lastState?.phase}`);
console.log('resultados da rodada:', JSON.stringify(lastState?.roundResults?.map((r) => ({ nick: r.nick, place: r.place, errors: r.errors, points: r.points }))));
check('todos os 3 participantes concluíram', (lastState?.roundResults?.length ?? 0) === 3, `n=${lastState?.roundResults?.length}`);
check('pontos coerentes com erros (1º lugar ≥ 400)', (lastState?.roundResults?.[0]?.points ?? 0) >= 400, `pontos=${lastState?.roundResults?.[0]?.points}`);
const st = lastState?.standings || [];
check('ranking ordenado por pontos', st.length === 3 && st[0].total >= st[1].total && st[1].total >= st[2].total, JSON.stringify(st.map((s) => [s.nick, s.total])));

await call('host:action', { action: 'next' });
await sleep(500);
check('avança para o nível 2', lastState?.level === 2, `level=${lastState?.level}`);

const added = await call('sandbox:action', { action: 'add', arg: { n: 1, skill: 'novice' } });
check('professor adiciona 1 bot', added.ok === true);
const sp = await call('sandbox:action', { action: 'speed', arg: { value: 99 } });
check('velocidade 99 é limitada a 16', sp.ok === true && sp.speed === 16, `speed=${sp.speed}`);
check("velocidade 'x' é recusada", (await call('sandbox:action', { action: 'speed', arg: { value: 'x' } })).ok === false);

// busca de imagens real (Openverse) e miniatura via proxy
const imgs = await fetch(`${BASE}/api/imagens?q=gato`).then((r) => r.json());
check('busca de imagens retorna resultados reais do Openverse', imgs.ok === true && (imgs.results?.length ?? 0) >= 1, `n=${imgs.results?.length}`);
if (imgs.results?.length) {
  const t = await fetch(`${BASE}${imgs.results[0].src}`);
  check('miniatura da imagem é servida pelo proxy', t.status === 200 && (t.headers.get('content-type') || '').startsWith('image/'), t.headers.get('content-type') || '');
}

// sair da sala: um jogador entra, sai e o apelido é liberado; fechar a sala avisa todos
const leaver = io(BASE, { transports: ['websocket'] });
await new Promise((r) => leaver.on('connect', r));
const lcall = ackable(leaver);
const lj = await lcall('player:join', { code, nick: 'Saindo' });
check('jogador extra entra para testar a saída', lj.ok === true, lj.error || '');
await sleep(300);
check('professor vê 5 participantes antes da saída', (lastState?.count?.total ?? 0) === 5, `total=${lastState?.count?.total}`);
const left = await lcall('player:leave');
check('player:leave ok', left.ok === true, left.error || '');
await sleep(300);
check('professor vê 4 participantes após a saída', (lastState?.count?.total ?? 0) === 4, `total=${lastState?.count?.total}`);
const rejoin = await lcall('player:join', { code, nick: 'Saindo' });
check('apelido liberado: pode entrar de novo', rejoin.ok === true, rejoin.error || '');
let closedCode = null;
human.on('closed', (c) => { closedCode = c; });
await sleep(200);
const closed = await call('host:action', { action: 'close' });
check('professor encerra a sala', closed.ok === true, closed.error || '');
await sleep(300);
check("jogador recebe 'closed' com o PIN da sala", closedCode === code, `closed=${closedCode}`);
check('reentrar na sala fechada é recusado', (await lcall('player:join', { code, nick: 'Outro' })).code === 'not_found');

console.log('\n--- resumo ---');
const failed = results.filter(([s]) => s.startsWith('FALHOU'));
console.log(`${results.length - failed.length}/${results.length} verificações passaram`);
if (failed.length) { console.log('FALHAS:'); failed.forEach(([_, n, e]) => console.log(' -', n, e)); }
host.disconnect(); human.disconnect(); leaver.disconnect();
process.exit(failed.length ? 1 : 0);
