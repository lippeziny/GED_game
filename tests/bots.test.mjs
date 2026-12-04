import test from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine } from '../server/engine.js';
import { BotRunner, planRound, seededRand, SKILLS, MAX_BOTS } from '../server/bots.js';
import { simulateGame } from '../server/simulate.js';
import { registerSockets } from '../server/sockets.js';
import { buildLevel, pathNames, findById } from '../server/tree.js';
import { buildResultsCsv } from '../shared/csv.js';

const wait = (ms = 80) => new Promise((r) => setTimeout(r, ms));
class FakeSocket {
  constructor(io, ip = '2.2.2.2') { this.id = `s${Math.random().toString(36).slice(2)}`; this.io = io; this.handshake = { address: ip, headers: {} }; this.data = {}; this.h = {}; this.inbox = []; }
  on(ev, fn) { this.h[ev] = fn; }
  emit(ev, payload) { this.inbox.push([ev, payload]); }
  call(ev, payload) { return new Promise((res) => { this.h[ev](payload, res); }); }
  last(ev) { return [...this.inbox].reverse().find(([e]) => e === ev)?.[1]; }
}
class FakeIO { on(_e, cb) { this.cb = cb; } connect(ip) { const s = new FakeSocket(this, ip); this.cb(s); return s; } }

test('plano do bot: ações válidas e, sem desistir, termina abrindo o alvo', () => {
  for (const level of [1, 5, 10]) {
    const tree = buildLevel(level, 99);
    for (const skill of Object.keys(SKILLS)) {
      for (let s = 1; s <= 8; s += 1) {
        const plan = planRound({ tree, level, skill, rand: seededRand(level * 100 + s) });
        let last = -1;
        for (const ev of plan.events) { assert.ok(ev.at >= last, 'tempos crescentes'); last = ev.at; assert.equal(ev.path[0], 'Empresa'); if (ev.kind === 'open') assert.ok(findById(tree.root, ev.fileId), 'abre arquivo que existe'); }
        const opens = plan.events.filter((e) => e.kind === 'open');
        const final = opens[opens.length - 1];
        if (!plan.quits) { assert.equal(final.fileId, tree.targetId); assert.equal(final.correct, true); }
        else assert.ok(!opens.some((e) => e.fileId === tree.targetId));
        assert.equal(opens.filter((e) => e.fileId === tree.targetId).length, plan.quits ? 0 : 1);
      }
    }
  }
});

test('simulação completa: termina os 10 níveis, é reproduzível e respeita o limite de bots', () => {
  const a = simulateGame({ bots: 10, seed: 4, mix: 'experts' });
  assert.equal(a.ok, true); assert.equal(a.levels.length, 10);
  assert.ok(a.levels.every((l) => l.found === 10), 'especialistas sempre acham');
  assert.deepEqual(simulateGame({ bots: 10, seed: 4, mix: 'experts' }).standings, a.standings);
  assert.notDeepEqual(simulateGame({ bots: 10, seed: 5, mix: 'experts' }).levels.map((l) => l.avgSec), a.levels.map((l) => l.avgSec));
  assert.equal(simulateGame({ bots: 9999, seed: 1 }).bots, MAX_BOTS);
  const caos = simulateGame({ bots: 16, seed: 3, mix: 'caos' });
  assert.equal(caos.ok, true);
  assert.ok(caos.levels.some((l) => l.found < l.of), 'distraídos fazem a rodada ir até o tempo limite');
});

test('caminho do documento só aparece depois da rodada', () => {
  let t = 1_000_000; const e = new GameEngine({ now: () => t });
  const { room, hostToken } = e.createRoom();
  const p = e.joinRoom(room.code, 'Ana').player;
  e.host(room.code, hostToken, 'start'); t += 15_000; e.tick(); t += 3100; e.tick();
  assert.equal(room.phase, 'playing');
  assert.equal(e.playerView(room, p).challenge.path, null);
  const tree = e._tree(room, 1);
  assert.equal(e.openDoc(room.code, p.id, p.token, tree.targetId).correct, true);
  const v = e.playerView(room, p);
  assert.equal(room.phase, 'roundEnd');
  assert.deepEqual(v.challenge.path, pathNames(tree.root, tree.targetId));
  assert.equal(v.challenge.path[0], 'Empresa');
});

test('remover o único jogador que faltava encerra a rodada (não trava aguardando quem saiu)', () => {
  let t = 1_000_000; const e = new GameEngine({ now: () => t });
  const { room, hostToken } = e.createRoom();
  const a = e.joinRoom(room.code, 'Ana').player; const b = e.joinRoom(room.code, 'Beto').player;
  e.host(room.code, hostToken, 'start'); t += 15_000; e.tick(); t += 3100; e.tick();
  e.openDoc(room.code, a.id, a.token, e._tree(room, 1).targetId);
  assert.equal(room.phase, 'playing');
  assert.ok(e.host(room.code, hostToken, 'kick', b.id).ok);
  assert.equal(room.phase, 'roundEnd'); assert.equal(room.round.endReason, 'todos');
  assert.deepEqual(room.round.participants, [a.id]);
});

test('bots: entram, jogam sozinhos até o fim, não mantêm a sala viva e voltam após reinício', () => {
  let t = 1_000_000; const e = new GameEngine({ now: () => t });
  const runner = new BotRunner(e, { rand: seededRand(11), now: () => t });
  const { room, hostToken } = e.createRoom({ sandbox: true });
  const r = runner.addBots(room, 6, { mix: 'experts' });
  assert.equal(r.added.length, 6); assert.ok(room.players.every((p) => p.isBot && p.skill === 'expert'));
  assert.equal(new Set(room.players.map((p) => p.key)).size, 6, 'apelidos únicos');
  e.host(room.code, hostToken, 'start');
  let guard = 0;
  while (room.phase !== 'finished' && guard++ < 100000) { t += 200; e.tick(); runner.tick(); }
  assert.equal(room.phase, 'finished');
  assert.ok(e.standings(room).every((s) => s.bot && s.levelsDone === 10));
  // persistência: salvar, restaurar em outro motor, bots voltam online
  const e2 = new GameEngine({ now: () => t }); e2.restore(JSON.parse(JSON.stringify(e.serialize())));
  const room2 = e2.rooms.get(room.code);
  assert.ok(room2.players.every((p) => !p.online));
  new BotRunner(e2, { now: () => t }).tick();
  assert.ok(room2.players.every((p) => p.online));
  // sala só com bots expira por inatividade
  t += 3600 * 1000 + 5000; e.tick();
  assert.equal(e.rooms.has(room.code), false);
});

test('bots respeitam pausa e retomam de onde pararam; remover bots libera os apelidos', () => {
  let t = 1_000_000; const e = new GameEngine({ now: () => t });
  const runner = new BotRunner(e, { rand: seededRand(5), now: () => t });
  const { room, hostToken } = e.createRoom({ sandbox: true });
  runner.addBots(room, 3, { skill: 'average' });
  e.host(room.code, hostToken, 'start'); t += 3100; e.tick();
  for (let i = 0; i < 20; i += 1) { t += 200; e.tick(); runner.tick(); }
  e.host(room.code, hostToken, 'pause');
  const before = JSON.stringify(runner.info(room).bots.map((b) => [b.location, b.status]));
  for (let i = 0; i < 400; i += 1) { t += 200; e.tick(); runner.tick(); }
  assert.equal(JSON.stringify(runner.info(room).bots.map((b) => [b.location, b.status])), before, 'nada muda durante a pausa');
  e.host(room.code, hostToken, 'resume');
  assert.equal(runner.clear(room), 3);
  assert.equal(runner.bots(room).length, 0);
  assert.equal(runner.addBots(room, MAX_BOTS + 10).added.length, MAX_BOTS);
});

test('sockets do sandbox: criar, painel dos bots, ações só do professor e só em sala de teste', async () => {
  let t = Date.now(); const e = new GameEngine({ now: () => t });
  const runner = new BotRunner(e, { rand: seededRand(2), now: () => t });
  const io = new FakeIO(); registerSockets(io, e, { log: { error() {} }, bots: runner });
  const host = io.connect();
  const c = await host.call('sandbox:create', { bots: 5, speed: 4, autoAdvance: false, mix: 'turma' });
  assert.ok(c.ok, c.error);
  assert.equal(c.view.sandbox.bots.length, 5); assert.equal(c.view.sandbox.speed, 4); assert.equal(c.view.sandbox.autoAdvance, false);
  assert.ok(c.view.players.every((p) => p.bot));
  const code = c.code;
  // jogador de verdade entra na mesma sala e não recebe o painel
  const pl = io.connect(); const j = await pl.call('player:join', { code, nick: 'Humano' }); assert.ok(j.ok);
  assert.equal(j.view.sandbox, true);
  assert.equal((await pl.call('sandbox:action', { action: 'clear' })).code, 'auth');
  await wait(); assert.equal(pl.last('state').sandbox, true); assert.equal(pl.last('state').names.filter((n) => n.bot).length, 5);
  assert.ok((await host.call('sandbox:action', { action: 'add', arg: { n: 2, skill: 'novice' } })).ok);
  assert.equal(e.getRoom(code).players.filter((p) => p.isBot).length, 7);
  assert.ok((await host.call('sandbox:action', { action: 'speed', arg: { value: 99 } })).ok);
  assert.equal(runner.config(e.getRoom(code)).speed, 16);
  assert.equal((await host.call('sandbox:action', { action: 'speed', arg: { value: 'x' } })).ok, false);
  assert.ok((await host.call('sandbox:action', { action: 'auto', arg: { value: true } })).ok);
  assert.equal((await host.call('sandbox:action', { action: 'clear' })).removed, 7);
  await wait(); assert.equal(host.last('state').sandbox.bots.length, 0);
  // sala comum não aceita ações de sandbox
  const h2 = io.connect(); await h2.call('host:create', {});
  assert.equal((await h2.call('sandbox:action', { action: 'add', arg: { n: 1 } })).code, 'auth');
  // sem runner: modo desativado
  const io2 = new FakeIO(); registerSockets(io2, new GameEngine(), { log: { error() {} } });
  assert.equal((await io2.connect().call('sandbox:create', { bots: 3 })).code, 'disabled');
});

test('CSV de resultados: cabeçalho, separador ; , BOM e proteção contra fórmulas', () => {
  const standings = [{ pos: 1, id: 'a', nick: '=SOMA(1;2)', total: 1700, levelsDone: 2, errors: 1, totalMs: 21500 }, { pos: 2, id: 'b', nick: 'Beto "B"', total: 900, levelsDone: 1, errors: 0, totalMs: 9000 }];
  const history = { 1: [{ playerId: 'a', points: 1000, elapsedMs: 8000, errors: 0 }, { playerId: 'b', points: 900, elapsedMs: 9000, errors: 0 }], 2: [{ playerId: 'a', points: 700, elapsedMs: 13500, errors: 1 }] };
  const csv = buildResultsCsv({ standings, history, totalLevels: 2 });
  assert.ok(csv.startsWith('\uFEFFPosição;Apelido;Pontos'));
  const lines = csv.trim().split('\r\n');
  assert.equal(lines.length, 3);
  assert.ok(lines[1].startsWith("1;'=SOMA(1;2)".replace("'=SOMA(1;2)", "\"'=SOMA(1;2)\"")) || lines[1].includes("'=SOMA"));
  assert.ok(lines[2].includes('"Beto ""B"""'));
  assert.ok(lines[1].includes('1000;700'), 'pontos por nível');
  assert.ok(lines[2].includes('900;;'), 'nível não jogado fica vazio');
});

test('desistir da rodada libera quem falta (não trava aguardando quem saiu)', () => {
  let t = 1000000;
  const e = new GameEngine({ now: () => t });
  const { room, hostToken } = e.createRoom({});
  const { player: a, token: ta } = e.joinRoom(room.code, 'Ana');
  const { player: b } = e.joinRoom(room.code, 'Beto');
  e.host(room.code, hostToken, 'start');
  t += 20000; e.tick();
  t += 3100; e.tick();
  assert.equal(room.phase, 'playing');
  const tree = e.trees.get(`${room.code}:${room.level}`);
  e.openDoc(room.code, a.id, ta, tree.targetId);
  assert.equal(room.phase, 'playing', 'ainda falta o Beto');
  assert.equal(e.forfeit(room.code, b.id).ok, true);
  assert.equal(room.phase, 'roundEnd', 'a rodada termina sem esperar quem desistiu');
  assert.equal(room.round.results.length, 1);
  assert.equal(e.standings(room).find((s) => s.nick === 'Beto').total, 0, 'quem não conclui não pontua');
});

test('bot que desiste libera a rodada; continua na sala para o próximo nível', () => {
  let t = 1000000;
  const e = new GameEngine({ now: () => t });
  const runner = new BotRunner(e, { now: () => t });
  const { room, hostToken } = e.createRoom({ sandbox: true });
  runner.addBots(room, 1, { skill: 'average' });
  const { player: human, token: ht } = e.joinRoom(room.code, 'Humano');
  e.host(room.code, hostToken, 'start');
  t += 20000; e.tick(); runner.tick();
  t += 3100; e.tick(); runner.tick();
  assert.equal(room.phase, 'playing');
  // Força a desistência: plano esvaziado com quits (o plano real é sorteado).
  const bot = room.players.find((p) => p.isBot);
  const st = runner.state.get(`${room.code}:${bot.id}`);
  assert.ok(st, 'bot tem plano');
  st.plan = { events: [], quits: true };
  st.idx = 0;
  runner.tick();
  assert.equal(runner.info(room).bots[0].status, 'lost', 'painel mostra Desistiu');
  assert.ok(!room.round.participants.includes(bot.id), 'bot saiu da lista de esperados');
  const tree = e.trees.get(`${room.code}:${room.level}`);
  e.openDoc(room.code, human.id, ht, tree.targetId);
  assert.equal(room.phase, 'roundEnd', 'a rodada termina sem esperar o bot');
  e.host(room.code, hostToken, 'next');
  assert.equal(room.level, 2);
  assert.ok(room.round.participants.includes(bot.id), 'bot volta a jogar no próximo nível');
});
