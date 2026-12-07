import test from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine, normalizeNick } from '../server/engine.js';
import { buildLevel, countNodes, findById, locate, pathNames, SECTOR_VOICE, SECTORS, slugify } from '../server/tree.js';
import { pointsForPlace, scoreFor } from '../shared/constants.js';

function setup(opts = {}) {
  const clock = { t: 1_000_000 };
  const eng = new GameEngine({ now: () => clock.t, ...opts });
  const { room, hostToken } = eng.createRoom();
  const join = (nick) => { const r = eng.joinRoom(room.code, nick); assert.ok(r.ok, r.error); return r; };
  const advance = (ms) => { clock.t += ms; eng.tick(); };
  const go = () => { assert.ok(eng.host(room.code, hostToken, 'start').ok); advance(room.settings.questionSeconds * 1000); advance(3000); };
  const target = (lvl = room.level) => eng._tree(room, lvl).targetId;
  const wrong = (lvl = room.level) => {
    const t = eng._tree(room, lvl); let id = null;
    const w = (n) => (n.c || []).forEach((c) => { if (!id && c.id && c.id !== t.targetId) id = c.id; else if (!c.id) w(c); });
    w(t.root); return id;
  };
  return { eng, clock, room, hostToken, join, advance, go, target, wrong };
}

test('1-3. sessão com PIN de 6 dígitos únicos e credencial de apresentador', () => {
  const eng = new GameEngine();
  const pins = new Set();
  for (let i = 0; i < 50; i += 1) { const r = eng.createRoom(); assert.match(r.room.code, /^\d{6}$/); assert.ok(r.hostToken.length >= 32); pins.add(r.room.code); }
  assert.equal(pins.size, 50);
});

test('5-6. entrada de vários jogadores; apelidos validados e duplicados recusados', () => {
  const s = setup();
  for (let i = 0; i < 30; i += 1) s.join(`Aluno ${i}`);
  assert.equal(s.eng.joinRoom(s.room.code, 'aluno 3').code, 'duplicate');
  assert.equal(s.eng.joinRoom(s.room.code, 'ALUNO 3 ').code, 'duplicate');
  assert.equal(s.eng.joinRoom(s.room.code, 'Álvaro').ok, true);
  assert.equal(s.eng.joinRoom(s.room.code, 'alvaro').code, 'duplicate'); // sem acento
  for (const bad of ['', ' ', 'a', 'x'.repeat(21), '<script>', null]) assert.equal(s.eng.joinRoom(s.room.code, bad).code, 'nick');
  assert.equal(s.eng.joinRoom('000000', 'Fulano').code, 'not_found');
  assert.equal(normalizeNick('  Ana   Paula ').nick, 'Ana Paula');
});

test('segurança: jogador não controla a sessão; token errado é recusado', () => {
  const s = setup(); const p = s.join('Ana');
  for (const a of ['start', 'pause', 'resume', 'endRound', 'next', 'lock', 'close', 'kick', 'showRanking']) {
    assert.equal(s.eng.host(s.room.code, p.token, a, p.player.id).code, 'auth', a);
    assert.equal(s.eng.host(s.room.code, 'x', a).code, 'auth');
  }
  assert.equal(s.room.phase, 'lobby');
  assert.equal(s.eng.openDoc(s.room.code, p.player.id, 'errado', 'f1a').code, 'auth');
});

test('7-8. leitura sincronizada, contagem de 3 s e cronômetro único do servidor', () => {
  const s = setup(); s.join('Ana'); s.join('Beto');
  assert.ok(s.eng.host(s.room.code, s.hostToken, 'start').ok);
  assert.equal(s.room.phase, 'question');
  assert.equal(s.eng.timer(s.room).questionRemainingMs, 15_000);
  s.advance(14_999); assert.equal(s.room.phase, 'question');
  s.advance(1); assert.equal(s.room.phase, 'countdown');
  assert.equal(s.room.phase, 'countdown');
  assert.equal(s.eng.timer(s.room).countdownMs, 3000);
  s.advance(2999); assert.equal(s.room.phase, 'countdown');
  s.advance(1); assert.equal(s.room.phase, 'playing');
  assert.equal(s.eng.timer(s.room).elapsedMs, 0);
  s.advance(5000); assert.equal(s.eng.timer(s.room).elapsedMs, 5000);
});

test('10-14. documento correto/incorreto, tempo, pontuação e ranking', () => {
  const s = setup(); const a = s.join('Ana'); const b = s.join('Beto'); const c = s.join('Caio');
  s.go();
  const w = s.eng.openDoc(s.room.code, a.player.id, a.token, s.wrong());
  assert.deepEqual([w.ok, w.correct], [true, false]);
  assert.equal(a.player.total, 0);
  s.advance(18420);
  const ra = s.eng.openDoc(s.room.code, a.player.id, a.token, s.target());
  assert.equal(ra.result.elapsedMs, 18420); assert.equal(ra.result.place, 1); assert.equal(ra.result.errors, 1); assert.equal(ra.result.points, 950); // 1000 − 50 por erro
  s.advance(1000);
  const rb = s.eng.openDoc(s.room.code, b.player.id, b.token, s.target());
  assert.equal(rb.result.place, 2); assert.equal(rb.result.points, 900);
  const st = s.eng.standings(s.room);
  assert.deepEqual(st.map((x) => [x.nick, x.total]), [['Ana', 950], ['Beto', 900], ['Caio', 0]]);
  assert.equal(s.room.phase, 'playing'); // Caio ainda procura
  assert.equal(c.player.total, 0);
});

test('sem pontuação duplicada: repetir a abertura não soma de novo', () => {
  const s = setup(); const a = s.join('Ana'); s.join('Beto'); s.go(); s.advance(4000);
  const r1 = s.eng.openDoc(s.room.code, a.player.id, a.token, s.target());
  const r2 = s.eng.openDoc(s.room.code, a.player.id, a.token, s.target());
  assert.equal(r2.already, true); assert.equal(a.player.total, 1000); assert.equal(s.room.round.results.length, 1);
  assert.equal(r1.result.elapsedMs, r2.result.elapsedMs);
});

test('15. pausa e retomada preservam o tempo efetivo; ações bloqueadas na pausa', () => {
  const s = setup(); const a = s.join('Ana'); s.go();
  s.advance(10_000);
  assert.ok(s.eng.host(s.room.code, s.hostToken, 'pause').ok);
  s.advance(60_000);
  assert.equal(s.eng.timer(s.room).elapsedMs, 10_000);
  assert.equal(s.eng.openDoc(s.room.code, a.player.id, a.token, s.target()).code, 'paused');
  assert.ok(s.eng.host(s.room.code, s.hostToken, 'resume').ok);
  s.advance(5_000);
  assert.equal(s.eng.openDoc(s.room.code, a.player.id, a.token, s.target()).result.elapsedMs, 15_000);
});

test('16. encerramento administrativo impede novas conclusões', () => {
  const s = setup(); const a = s.join('Ana'); const b = s.join('Beto'); s.go(); s.advance(3000);
  s.eng.openDoc(s.room.code, a.player.id, a.token, s.target());
  assert.ok(s.eng.host(s.room.code, s.hostToken, 'endRound').ok);
  assert.equal(s.room.phase, 'roundEnd');
  assert.equal(s.eng.openDoc(s.room.code, b.player.id, b.token, s.target()).code, 'inactive');
  assert.equal(b.player.total, 0);
});

test('tempo limite encerra a rodada automaticamente (descontando pausa)', () => {
  const s = setup(); s.join('Ana');
  assert.ok(s.eng.host(s.room.code, s.hostToken, 'settings', { totalRounds: 10, questionSeconds: 5, searchSeconds: 90 }).ok);
  s.go();
  s.advance(80_000); s.eng.host(s.room.code, s.hostToken, 'pause'); s.advance(500_000); s.eng.host(s.room.code, s.hostToken, 'resume');
  assert.equal(s.room.phase, 'playing'); s.advance(9_999); assert.equal(s.room.phase, 'playing');
  s.advance(1); assert.equal(s.room.phase, 'roundEnd'); assert.equal(s.room.round.endReason, 'tempo');
});

test('configurações do anfitrião: valida limites e só altera no lobby', () => {
  const s = setup(); s.join('Ana');
  assert.equal(s.eng.host(s.room.code, s.hostToken, 'settings', { totalRounds: 0, questionSeconds: 15, searchSeconds: 180 }).ok, false);
  assert.equal(s.eng.host(s.room.code, s.hostToken, 'settings', { totalRounds: 11, questionSeconds: 15, searchSeconds: 180 }).ok, false);
  assert.equal(s.eng.host(s.room.code, s.hostToken, 'settings', { totalRounds: 3, questionSeconds: 8, searchSeconds: 75 }).ok, true);
  assert.deepEqual(s.room.settings, { totalRounds: 3, questionSeconds: 8, searchSeconds: 75, classificationMode: 'roundEnd' });
  s.go();
  assert.equal(s.room.round.limitMs, 75_000);
  assert.equal(s.eng.host(s.room.code, s.hostToken, 'settings', { totalRounds: 2, questionSeconds: 8, searchSeconds: 60 }).ok, false);
});

test('placar pós-rodada mostra subida e descida em relação à classificação anterior', () => {
  const s = setup(); const a = s.join('Ana'); const b = s.join('Beto'); const c = s.join('Caio');
  s.go();
  s.advance(1000); assert.ok(s.eng.openDoc(s.room.code, b.player.id, b.token, s.target()).ok);
  s.advance(1000); assert.ok(s.eng.openDoc(s.room.code, a.player.id, a.token, s.target()).ok);
  assert.ok(s.eng.host(s.room.code, s.hostToken, 'endRound').ok);
  const board = s.eng.playerView(s.room, c.player).standings;
  assert.deepEqual(board.map((p) => [p.nick, p.pos, p.previousPos, p.movement]), [
    ['Beto', 1, 2, 1], ['Ana', 2, 1, -1], ['Caio', 3, 3, 0],
  ]);
});

test('quantidade configurada de rodadas encerra a sessão no limite escolhido', () => {
  const s = setup(); const p = s.join('Ana');
  assert.ok(s.eng.host(s.room.code, s.hostToken, 'settings', { totalRounds: 2, questionSeconds: 5, searchSeconds: 30 }).ok);
  s.go();
  assert.equal(s.eng.playerView(s.room, p.player).totalLevels, 2);
  assert.ok(s.eng.openDoc(s.room.code, p.player.id, p.token, s.target()).ok);
  assert.equal(s.room.phase, 'roundEnd');
  assert.ok(s.eng.host(s.room.code, s.hostToken, 'next').ok);
  s.advance(5000); s.advance(3000);
  assert.equal(s.room.level, 2);
  assert.ok(s.eng.openDoc(s.room.code, p.player.id, p.token, s.target()).ok);
  assert.equal(s.room.phase, 'roundEnd');
  assert.ok(s.eng.host(s.room.code, s.hostToken, 'next').finished);
  assert.equal(s.room.phase, 'finished');
});

test('17-23. dez níveis consecutivos, pontos acumulados, resultados preservados, pódio e encerramento', () => {
  const s = setup(); const ps = ['Ana', 'Beto', 'Caio', 'Duda', 'Edu', 'Fabi', 'Gui'].map((n) => s.join(n));
  assert.equal(s.eng.host(s.room.code, s.hostToken, 'next').ok, false);
  s.go();
  for (let lvl = 1; lvl <= 10; lvl += 1) {
    assert.equal(s.room.level, lvl);
    const order = lvl % 2 ? ps : [...ps].reverse();
    order.forEach((p, i) => { s.advance(1000 + i * 10); assert.ok(s.eng.openDoc(s.room.code, p.player.id, p.token, s.target()).ok); });
    assert.equal(s.room.phase, 'roundEnd'); // todos concluíram -> encerra sozinho
    assert.equal(Object.keys(s.room.history).length, lvl); // histórico nunca é apagado
    if (lvl < 10) { assert.ok(s.eng.host(s.room.code, s.hostToken, 'next').ok); s.advance(s.room.settings.questionSeconds * 1000); s.advance(3000); }
  }
  assert.ok(s.eng.host(s.room.code, s.hostToken, 'next').finished);
  assert.equal(s.room.phase, 'finished');
  const st = s.eng.standings(s.room);
  assert.equal(st.length, 7);
  assert.ok(st.every((x) => x.levelsDone === 10));
  assert.equal(st.reduce((a, x) => a + x.total, 0), 10 * [1000, 900, 800, 700, 600, 550, 500].reduce((a, b) => a + b, 0));
  for (let i = 1; i < st.length; i += 1) assert.ok(st[i - 1].total >= st[i].total);
  assert.equal(s.eng.host(s.room.code, s.hostToken, 'close').ok, true);
  assert.equal(s.room.phase, 'closed');
  assert.equal(s.eng.joinRoom(s.room.code, 'Tarde').code, 'not_found');
});

test('desempate por menor tempo total e depois por ordem de entrada', () => {
  const s = setup(); const a = s.join('Ana'); const b = s.join('Beto'); const c = s.join('Caio'); s.go();
  s.advance(5000); s.eng.openDoc(s.room.code, a.player.id, a.token, s.target()); // 1º: 1000
  s.advance(1);    s.eng.openDoc(s.room.code, b.player.id, b.token, s.target());
  s.eng.host(s.room.code, s.hostToken, 'endRound'); s.eng.host(s.room.code, s.hostToken, 'next'); s.advance(s.room.settings.questionSeconds * 1000); s.advance(3000);
  s.advance(2000); s.eng.openDoc(s.room.code, b.player.id, b.token, s.target()); // Beto 1º: 900+1000
  s.advance(5);    s.eng.openDoc(s.room.code, a.player.id, a.token, s.target()); // Ana 2º: 1000+900
  assert.equal(a.player.total, b.player.total);
  assert.ok(b.player.totalMs < a.player.totalMs);
  assert.equal(s.eng.standings(s.room)[0].nick, 'Beto');
  assert.equal(c.player.total, 0); // quem não concluiu não pontua
});

test('20-21. entrada tardia só joga da próxima rodada; bloqueio recusa novos', () => {
  const s = setup(); const a = s.join('Ana'); s.go(); s.advance(2000);
  const late = s.eng.joinRoom(s.room.code, 'Tardio'); assert.ok(late.ok && late.late);
  assert.equal(s.eng.openDoc(s.room.code, late.player.id, late.token, s.target()).code, 'spectator');
  assert.equal(late.player.total, 0);
  assert.equal(s.eng.playerView(s.room, late.player).me.waitingNext, true);
  s.eng.host(s.room.code, s.hostToken, 'lock', true);
  assert.equal(s.eng.joinRoom(s.room.code, 'Bloqueado').code, 'locked');
  s.eng.host(s.room.code, s.hostToken, 'lock', false);
  s.eng.host(s.room.code, s.hostToken, 'lateJoin', false);
  assert.equal(s.eng.joinRoom(s.room.code, 'Outro').code, 'started');
  s.eng.openDoc(s.room.code, a.player.id, a.token, s.target()); // Ana conclui; tardio não conta na rodada
  assert.equal(s.room.phase, 'roundEnd');
  s.eng.host(s.room.code, s.hostToken, 'next'); s.advance(s.room.settings.questionSeconds * 1000); s.advance(3000);
  assert.ok(s.eng.openDoc(s.room.code, late.player.id, late.token, s.target()).ok); // próxima rodada: pode pontuar
  assert.equal(late.player.total, 1000);
});

test('19. desconexão/reconexão restaura estado e não duplica pontos', () => {
  const s = setup(); const a = s.join('Ana'); const b = s.join('Beto'); s.go(); s.advance(4000);
  s.eng.openDoc(s.room.code, a.player.id, a.token, s.target());
  s.eng.setOnline(s.room.code, a.player.id, false);
  assert.equal(s.eng.hostView(s.room).players.find((p) => p.nick === 'Ana').online, false);
  assert.equal(a.player.total, 1000);
  const back = s.eng.resumePlayer(s.room.code, a.player.id, a.token);
  assert.ok(back.ok); assert.equal(s.eng.openDoc(s.room.code, a.player.id, a.token, s.target()).already, true);
  assert.equal(a.player.total, 1000);
  assert.equal(s.eng.resumePlayer(s.room.code, a.player.id, 'falso').code, 'auth');
  assert.equal(s.eng.playerView(s.room, a.player).timer.elapsedMs, 4000); // cronômetro oficial continua
  assert.equal(s.room.phase, 'playing'); void b;
});

test('18. persistência: serialização e restauração (queda do servidor pausa a rodada)', () => {
  const s = setup(); const a = s.join('Ana'); s.join('Beto'); s.go(); s.advance(7000);
  s.eng.openDoc(s.room.code, a.player.id, a.token, s.target());
  const snap = JSON.parse(JSON.stringify(s.eng.serialize()));
  const eng2 = new GameEngine({ now: () => s.clock.t + 120_000 }); eng2.restore(snap);
  const r2 = eng2.getRoom(s.room.code);
  assert.equal(r2.phase, 'paused'); assert.equal(r2.players.find((p) => p.nick === 'Ana').total, 1000);
  assert.ok(r2.players.every((p) => !p.online));
  assert.equal(eng2.timer(r2).elapsedMs, 7000); // queda não consome tempo de jogo
  assert.ok(eng2.resumePlayer(r2.code, a.player.id, a.token).ok);
  assert.ok(eng2.host(r2.code, s.hostToken, 'resume').ok);
});

test('visões: jogador não recebe alvo oculto nem dados de terceiros; host vê tudo', () => {
  const s = setup(); const a = s.join('Ana'); s.join('Beto'); s.go();
  s.room.level = 6; s.room.round.level = 6; // nível 6+ não revela o nome do arquivo
  const pv = s.eng.playerView(s.room, a.player);
  assert.equal(pv.challenge.fileName, null); assert.ok(pv.challenge.description.length > 20);
  assert.equal(JSON.stringify(pv).includes('targetId'), false);
  assert.equal(pv.standings.length, 1); assert.equal(pv.roundResults.length, 0);
  assert.equal(s.eng.hostView(s.room).players.length, 2);
});

test('expulsar jogador libera o apelido e invalida a sessão', () => {
  const s = setup(); const a = s.join('Ana'); s.eng.host(s.room.code, s.hostToken, 'kick', a.player.id);
  assert.equal(s.eng.resumePlayer(s.room.code, a.player.id, a.token).code, 'auth');
  assert.ok(s.eng.joinRoom(s.room.code, 'Ana').ok);
});

test('pontuação configurável', () => {
  const s = setup({ points: [500, 300] });
  const a = s.join('Ana'); const b = s.join('Beto'); s.go(); s.advance(1000);
  assert.equal(s.eng.openDoc(s.room.code, a.player.id, a.token, s.target()).result.points, 500);
  assert.equal(s.eng.openDoc(s.room.code, b.player.id, b.token, s.target()).result.points, 300);
  assert.equal(pointsForPlace(6), 550); assert.equal(pointsForPlace(40), 100);
});

test('novas partidas variam documentos e situações-problema nos dez níveis', () => {
  const namesOf = (node, out = []) => {
    for (const item of node.c || []) {
      if (item.id) out.push(item.n);
      else namesOf(item, out);
    }
    return out.sort();
  };
  const firstGame = Array.from({ length: 10 }, (_, i) => buildLevel(i + 1, 1234));
  const secondGame = Array.from({ length: 10 }, (_, i) => buildLevel(i + 1, 5678));
  const replay = Array.from({ length: 10 }, (_, i) => buildLevel(i + 1, 1234));

  assert.equal(new Set(firstGame.map((x) => x.targetName)).size, 10, 'cada nível usa um tipo documental diferente na mesma partida');
  assert.notDeepEqual(firstGame.map((x) => x.targetName), secondGame.map((x) => x.targetName), 'outra partida escolhe outros documentos-alvo');
  assert.notDeepEqual(firstGame.map((x) => namesOf(x.root)), secondGame.map((x) => namesOf(x.root)), 'a coleção de arquivos muda entre partidas');
  assert.notDeepEqual(firstGame.map((x) => x.situation), secondGame.map((x) => x.situation), 'as situações-problema também mudam');
  assert.deepEqual(firstGame.map((x) => [x.targetName, x.situation]), replay.map((x) => [x.targetName, x.situation]), 'a mesma semente reproduz os mesmos desafios');
  for (const tree of firstGame) {
    assert.ok(tree.situation.length > 80, 'a situação deve apresentar um contexto, não só metadados');
    assert.ok(!/AAAA-MM-DD/.test(tree.situation), 'a situação não traz o texto técnico do formato do nome');
    assert.ok(tree.hints.length === 2 && tree.hints[0].length > 20, 'as dicas ajudam a identificar o documento');
  }
});

test('árvores: dificuldade crescente e alvo único e sem ambiguidade em várias sementes', () => {
  let prev = 0;
  for (let lvl = 1; lvl <= 10; lvl += 1) {
    for (const seed of [1, 7, 99, 12345]) {
      const t = buildLevel(lvl, seed); let hits = 0; const ids = new Set();
      const w = (n) => (n.c || []).forEach((c) => { if (c.id) { ids.add(c.id); if (c.n === t.targetName) hits += 1; } else w(c); });
      w(t.root);
      assert.equal(hits, 1, `nível ${lvl} seed ${seed}`);
      assert.ok(ids.has(t.targetId));
    }
    const c = countNodes(buildLevel(lvl, 1).root);
    assert.ok(c.files > prev, `nível ${lvl} deve ter mais arquivos`); prev = c.files;
  }
});

test('erros: contados por arquivo distinto, descontam pontos e entram no desempate', () => {
  const s = setup(); const a = s.join('Ana'); const b = s.join('Beto'); s.go(); s.advance(1000);
  const w1 = s.wrong();
  assert.equal(s.eng.openDoc(s.room.code, a.player.id, a.token, w1).errors, 1);
  assert.equal(s.eng.openDoc(s.room.code, a.player.id, a.token, w1).errors, 1); // mesmo arquivo: não soma de novo
  let other = null; const t = s.eng._tree(s.room, 1);
  const w = (n) => n.c.forEach((c) => { if (!other && c.id && c.id !== t.targetId && c.id !== w1) other = c.id; else if (!c.id) w(c); }); w(t.root);
  assert.equal(s.eng.openDoc(s.room.code, a.player.id, a.token, other).errors, 2);
  assert.equal(s.eng.hostView(s.room).players.find((p) => p.nick === 'Ana').wrong, 2);
  const ra = s.eng.openDoc(s.room.code, a.player.id, a.token, s.target());
  assert.equal(ra.result.points, 900); assert.equal(ra.result.errors, 2); // 1º lugar, 2 erros
  const rb = s.eng.openDoc(s.room.code, b.player.id, b.token, s.target());
  assert.equal(rb.result.points, 900); assert.equal(rb.result.errors, 0); // 2º lugar, sem erros
  // pontos iguais: menos erros fica na frente, mesmo tendo concluído depois
  assert.equal(s.eng.standings(s.room)[0].nick, 'Beto');
  assert.equal(s.eng.standings(s.room)[0].errors, 0);
});

test('piso de pontos para quem concluiu mesmo com muitos erros', () => {
  const s = setup(); const a = s.join('Ana'); s.go(); s.advance(1000);
  const t = s.eng._tree(s.room, 1); const ids = [];
  const w = (n) => n.c.forEach((c) => { if (c.id && c.id !== t.targetId) ids.push(c.id); else if (!c.id) w(c); }); w(t.root);
  ids.slice(0, 30).forEach((id) => s.eng.openDoc(s.room.code, a.player.id, a.token, id));
  assert.equal(s.eng.openDoc(s.room.code, a.player.id, a.token, s.target()).result.points, 100);
});

test('sair da sala: jogador sai do lobby, pode voltar com o mesmo apelido e a sessão antiga não restaura', () => {
  const s = setup(); const a = s.join('Ana'); const b = s.join('Beto');
  assert.equal(s.eng.leaveRoom(s.room.code, a.player.id, a.token).ok, true);
  assert.equal(s.eng.hostView(s.room).players.length, 1);
  assert.equal(s.eng.standings(s.room).length, 1);
  assert.equal(s.eng.resumePlayer(s.room.code, a.player.id, a.token).code, 'auth');
  assert.equal(s.eng.leaveRoom(s.room.code, a.player.id, a.token).code, 'auth');
  const again = s.eng.joinRoom(s.room.code, 'Ana'); assert.ok(again.ok, again.error); // apelido liberado
  assert.equal(s.eng.leaveRoom(s.room.code, b.player.id, 'token-errado').code, 'auth');
});

test('sair da sala no meio da rodada: libera a rodada e ela termina quando os demais acham', () => {
  const s = setup(); const a = s.join('Ana'); const b = s.join('Beto'); s.go(); s.advance(1000);
  assert.equal(s.eng.leaveRoom(s.room.code, a.player.id, a.token).ok, true);
  assert.equal(s.eng.openDoc(s.room.code, b.player.id, b.token, s.target()).result.points, 1000);
  assert.equal(s.room.phase, 'roundEnd', 'rodada encerrou sem esperar quem saiu');
  assert.equal(s.eng.standings(s.room).length, 1);
});

test('encerrar a sala: professor fecha, ninguém mais entra nem restaura a sessão', () => {
  const s = setup(); const a = s.join('Ana');
  assert.equal(s.eng.host(s.room.code, s.hostToken, 'close').ok, true);
  assert.equal(s.room.phase, 'closed');
  assert.equal(s.eng.joinRoom(s.room.code, 'Beto').code, 'not_found');
  assert.equal(s.eng.resumePlayer(s.room.code, a.player.id, a.token).code, 'not_found');
  assert.equal(s.eng.resumeHost(s.room.code, s.hostToken).code, 'not_found');
  assert.equal(s.eng.host(s.room.code, s.hostToken, 'close').code, 'not_found');
});

test('PIN fixo do ambiente: toda sala nova usa o mesmo PIN (QR estável)', () => {
  const eng = new GameEngine({ fixedPin: '123456' });
  const r1 = eng.createRoom();
  assert.ok(r1.ok, r1.error);
  assert.equal(r1.room.code, '123456');
  assert.equal(r1.room.pinFixed, true);
  assert.equal(eng.hostView(r1.room).pinFixed, true);
  // Segunda sala com o mesmo PIN enquanto a primeira está ativa: recusada.
  assert.equal(eng.createRoom().code, 'pin_in_use');
  // Depois de encerrar, uma nova partida pode reusar o mesmo PIN.
  assert.ok(eng.host('123456', r1.hostToken, 'close').ok);
  const r2 = eng.createRoom();
  assert.ok(r2.ok, r2.error);
  assert.equal(r2.room.code, '123456');
});

test('PIN fixo pedido pelo professor e precedência do PIN do ambiente', () => {
  const eng = new GameEngine();
  const r = eng.createRoom({ pin: '654321' });
  assert.ok(r.ok, r.error); assert.equal(r.room.code, '654321'); assert.equal(r.room.pinFixed, true);
  assert.equal(new GameEngine().createRoom({ pin: '123' }).code, 'pin');
  assert.equal(new GameEngine().createRoom({ pin: 'abcdef' }).code, 'pin');
  // Ambiente (PIN_FIXO) manda sobre o pedido da tela; sandbox ignora ambos.
  const engFixed = new GameEngine({ fixedPin: '111111' });
  assert.equal(engFixed.createRoom({ pin: '222222' }).room.code, '111111');
  const engFixed2 = new GameEngine({ fixedPin: '111111' });
  const sb = engFixed2.createRoom({ sandbox: true });
  assert.ok(sb.ok); assert.notEqual(sb.room.code, '111111'); assert.equal(sb.room.pinFixed, false);
});

test('URL pública normalizada vai para a visão (QR Code fixo)', () => {
  const eng = new GameEngine({ publicUrl: 'https://jogo.exemplo.com/' });
  const { room } = eng.createRoom();
  assert.equal(room.pinFixed, false);
  assert.equal(eng.hostView(room).publicUrl, 'https://jogo.exemplo.com');
  const p = eng.joinRoom(room.code, 'Ana');
  assert.equal(eng.playerView(room, p.player).publicUrl, 'https://jogo.exemplo.com');
  assert.equal(eng.playerView(room, p.player).debugSpectate, false);
  const engDebug = new GameEngine({ debugSpectate: true });
  const rd = engDebug.createRoom();
  assert.equal(engDebug.hostView(rd.room).debugSpectate, true);
});

test('hierarquia oficial Setor > Assunto > Tipo e nomenclatura SETOR_TIPO_IDENTIFICADOR_REFERENCIA_DATA_STATUS.EXT', () => {
  // Seis setores com nomes simples, numerados (incluindo o antigo Almoxarifado).
  assert.deepEqual(SECTORS.map((s) => `${s.code}. ${s.name}`), [
    '01. Recursos Humanos', '02. Tributário', '03. Financeiro',
    '04. Jurídico', '05. Compras', '06. Logística',
  ]);
  for (const sector of SECTORS) assert.ok(sector.subjects.length >= 3, `${sector.name} tem 3+ assuntos`);
  assert.ok(SECTORS[5].subjects.some((s) => s.code === '06.3' && s.types.some((t) => t[0] === 'Inventário de Estoque')));
  const NAME_RE = /^[a-z]+_[a-z0-9]+(?:_[a-z0-9]+)*_doc\d{4}_[a-z0-9]+(?:_[a-z0-9]+)*_\d{4}-\d{2}-\d{2}_(?:[a-z]+_)?v\d{2}\.[a-z]+$/;
  const tree = buildLevel(10, 99); // nível máximo: todos os setores/tipos presentes
  assert.ok(tree.root.c.some((s) => s.n === '06. Logística'));
  // Toda pasta segue Setor > Assunto (código) > Tipo Documental, numerada, com 2+ filhos.
  for (const sNode of tree.root.c) {
    const sector = SECTORS.find((s) => `${s.code}. ${s.name}` === sNode.n);
    assert.ok(sector, `setor inesperado: ${sNode.n}`);
    assert.ok(sNode.c.length >= 2, `setor ${sNode.n} sem pasta única`);
    for (const aNode of sNode.c) {
      const subject = sector.subjects.find((s) => `${s.code}. ${s.name}` === aNode.n);
      assert.ok(subject, `assunto inesperado: ${aNode.n}`);
      assert.ok(aNode.c.length >= 2, `assunto ${aNode.n} sem pasta única`);
      for (const tNode of aNode.c) {
        assert.match(tNode.n, /^\d{2}\.\d\.\d\. /, 'tipo documental numerado');
        assert.ok(subject.types.some((t) => tNode.n.endsWith(t[0])), `tipo inesperado: ${tNode.n}`);
      }
    }
  }
  // Alvo: nome completo (sem abreviar), em minúsculas, com 3 níveis de pastas.
  assert.match(tree.targetName, NAME_RE);
  assert.equal(tree.targetName, tree.targetName.toLowerCase());
  const path = pathNames(tree.root, tree.targetId);
  assert.equal(path.length, 4); // Empresa › Setor › Assunto › Tipo
  assert.match(path[1], /^\d{2}\. /); assert.match(path[2], /^\d{2}\.\d\. /); assert.match(path[3], /^\d{2}\.\d\.\d\. /);
  assert.equal(locate(tree.root, tree.targetId).file.n, tree.targetName);
  // Quase todos os arquivos seguem o padrão (exceções são armadilhas deliberadas).
  const names = [];
  const walk = (n) => (n.c || []).forEach((c) => { if (c.id) names.push(c.n); else walk(c); });
  walk(tree.root);
  assert.ok(names.filter((n) => NAME_RE.test(n)).length / names.length > 0.9, 'maioria dos arquivos no padrão novo');
  assert.equal(slugify('Controle e Auditoria de Estoque'), 'CONTROLE_E_AUDITORIA_DE_ESTOQUE');
  // Situação no estilo pedido (só a situação, sem o texto técnico) + dicas 1/2.
  assert.match(tree.situation, /mais atualizad|mais atual|mais recente|revisada|primeira versão|versão original|PDF|versão de/i);
  assert.ok(!/AAAA-MM-DD/.test(tree.situation));
  assert.equal(tree.hints.length, 2);
  assert.match(tree.hints[1], /versões \(V1, V2, V3/);
});

test('dicas progressivas: estágios, desconto na pontuação e dica final com o nome', () => {
  assert.equal(scoreFor(1, 0, undefined, undefined, 450), 550);
  assert.equal(scoreFor(1, 0, undefined, undefined, 9999), 100); // piso para quem concluiu
  const s = setup(); const a = s.join('Ana'); const b = s.join('Beto'); s.go(); s.advance(1000);
  assert.equal(s.eng.requestHint(s.room.code, a.player.id, 'errado').code, 'auth');
  const h1 = s.eng.requestHint(s.room.code, a.player.id, a.token);
  assert.deepEqual([h1.ok, h1.stage, h1.cost, h1.hintPenalty], [true, 1, 50, 50]);
  assert.ok(h1.hint.length > 20);
  // Dica revelada só aparece na visão de quem pediu.
  assert.equal(s.eng.playerView(s.room, a.player).challenge.hints.length, 1);
  assert.equal(s.eng.playerView(s.room, b.player).challenge.hints.length, 0);
  assert.equal(s.eng.playerView(s.room, b.player).me.hintPenalty, 0);
  const h2 = s.eng.requestHint(s.room.code, a.player.id, a.token);
  assert.deepEqual([h2.stage, h2.hintPenalty], [2, 150]);
  assert.match(h2.hint, /versões/);
  const h3 = s.eng.requestHint(s.room.code, a.player.id, a.token);
  assert.deepEqual([h3.stage, h3.cost, h3.hintPenalty], [3, 300, 450]);
  assert.equal(h3.hint, s.eng._tree(s.room, 1).targetName); // dica final = nome do arquivo
  const h3again = s.eng.requestHint(s.room.code, a.player.id, a.token);
  assert.equal(h3again.stage, 3); assert.equal(h3again.hintPenalty, 450); // sem cobrança em dobro
  const pv = s.eng.playerView(s.room, a.player);
  assert.equal(pv.me.hintsStage, 3); assert.equal(pv.me.hintPenalty, 450);
  assert.equal(pv.challenge.hints[2].label, 'DICA FINAL');
  assert.equal(pv.challenge.hints[2].text, h3.hint);
  assert.equal(pv.challenge.fileName, null); // fileName oficial continua só pós-rodada
  // Host vê estágio/desconto de cada jogador (para o placar ao vivo).
  const hp = s.eng.hostView(s.room).players.find((p) => p.nick === 'Ana');
  assert.deepEqual([hp.hintsStage, hp.hintPenalty], [3, 450]);
  // Concluir com as três dicas: 1000 (1º) − 450 = 550.
  const r = s.eng.openDoc(s.room.code, a.player.id, a.token, s.target());
  assert.equal(r.result.points, 550);
  assert.deepEqual([r.result.hints, r.result.hintPenalty], [3, 450]);
  assert.equal(s.eng.standings(s.room).find((x) => x.nick === 'Ana').hintsPenalty, 450);
  // Depois de encontrar, não pede mais dica.
  assert.equal(s.eng.requestHint(s.room.code, a.player.id, a.token).code, 'finished');
});

test('classificação ao vivo do host muda com a rodada (líder e movimento)', () => {
  const s = setup(); const b = s.join('Beto'); const a = s.join('Ana'); // Beto entrou primeiro: lidera no empate inicial
  assert.ok(s.eng.host(s.room.code, s.hostToken, 'settings', { totalRounds: 10, questionSeconds: 15, searchSeconds: null, classificationMode: 'live' }).ok);
  s.go(); s.advance(1000);
  s.eng.openDoc(s.room.code, b.player.id, b.token, s.wrong()); // Beto erra (sem pontos)
  s.eng.openDoc(s.room.code, a.player.id, a.token, s.target()); // Ana acha primeiro
  const hv = s.eng.hostView(s.room);
  assert.equal(hv.phase, 'playing');
  assert.equal(hv.standings[0].nick, 'Ana'); // liderança já aparece durante a rodada
  assert.equal(hv.standings[0].movement, 1); // subiu desde o início da rodada
  assert.equal(hv.standings[1].nick, 'Beto');
  s.advance(1000);
  s.eng.openDoc(s.room.code, b.player.id, b.token, s.target());
  const hv2 = s.eng.hostView(s.room);
  assert.equal(hv2.phase, 'roundEnd');
  assert.equal(hv2.standings[0].total, 1000);
  assert.equal(hv2.roundResults.find((x) => x.nick === 'Beto').points, 900 - 50); // 2º com 1 erro
});

test('classificação por configuração: padrão congela durante a rodada e revela no fim', () => {
  const s = setup(); const b = s.join('Beto'); const a = s.join('Ana');
  assert.equal(s.room.settings.classificationMode, 'roundEnd'); // padrão
  s.go(); s.advance(5000);
  s.eng.openDoc(s.room.code, b.player.id, b.token, s.target()); // Beto acha a rodada 1 (5 s)
  assert.ok(s.eng.host(s.room.code, s.hostToken, 'endRound').ok);
  assert.ok(s.eng.host(s.room.code, s.hostToken, 'next').ok);
  s.advance(15000); s.advance(3000); // leitura + contagem da rodada 2
  s.advance(1000);
  s.eng.openDoc(s.room.code, a.player.id, a.token, s.target()); // Ana acha a rodada 2 (1 s, empata em pontos e ganha no tempo)
  const during = s.eng.hostView(s.room);
  assert.equal(during.phase, 'playing');
  assert.equal(during.standings[0].nick, 'Beto'); // congelado: Beto ainda lidera DURANTE a rodada
  assert.equal(during.standings[0].total, 1000);
  assert.equal(during.standings[1].total, 0);
  assert.equal(during.players.find((p) => p.nick === 'Ana').total, 0); // total congelado no início da rodada
  const pv = s.eng.playerView(s.room, a.player);
  assert.equal(pv.me.pos, 2); // posição congelada para a própria jogadora também
  assert.ok(s.eng.host(s.room.code, s.hostToken, 'endRound').ok);
  const ended = s.eng.hostView(s.room);
  assert.equal(ended.phase, 'roundEnd');
  assert.equal(ended.standings[0].nick, 'Ana'); // no fim da rodada, o placar revela a troca
  assert.equal(ended.standings[0].total, 1000);
  assert.equal(ended.standings[0].movement, 1);
  // Modo inválido é recusado na configuração.
  const s2 = setup();
  assert.equal(s2.eng.host(s2.room.code, s2.hostToken, 'settings', { totalRounds: 10, questionSeconds: 15, searchSeconds: null, classificationMode: 'sempre' }).ok, false);
});

test('código padrão: primeiro que entra vira host, demais jogadores (QR sempre funciona)', () => {
  const eng = new GameEngine();
  assert.equal(eng.standardCode, '123456'); // padrão sem PIN_FIXO configurado
  const first = eng.joinStandard('123456', 'Prof');
  assert.ok(first.ok, first.error);
  assert.equal(first.role, 'host');
  assert.equal(first.room.code, '123456');
  assert.ok(first.hostToken);
  const second = eng.joinStandard('123456', 'Ana');
  assert.equal(second.role, 'player');
  assert.equal(second.player.nick, 'Ana');
  assert.equal(eng.joinStandard('999999', 'Beto').code, 'not_found');
  // Depois de encerrar, a próxima pessoa que entrar volta a ser o host.
  assert.ok(eng.host('123456', first.hostToken, 'close').ok);
  const again = eng.joinStandard('123456', 'OutraProf');
  assert.equal(again.role, 'host');
  assert.notEqual(again.hostToken, first.hostToken);
  // Com PIN_FIXO, o código padrão é esse PIN.
  const engFixed = new GameEngine({ fixedPin: '654321' });
  assert.equal(engFixed.standardCode, '654321');
  assert.equal(engFixed.joinStandard('123456', 'Ana').code, 'not_found');
  assert.equal(engFixed.joinStandard('654321', 'Prof').role, 'host');
  // Desligado explicitamente, ninguém vira host pelo código padrão.
  const engOff = new GameEngine({ standardCode: false });
  assert.equal(engOff.standardCode, null);
  assert.equal(engOff.joinStandard('123456', 'Ana').code, 'not_found');
});

test('ícone obrigatório: personagem genérico automático, escolhido válido e inválido recusado', () => {
  const eng = new GameEngine();
  const { room } = eng.createRoom();
  const a = eng.joinRoom(room.code, 'Ana'); // sem escolher nada: recebe um genérico
  assert.ok(a.ok); assert.match(a.player.av, /^icon:[a-z]+$/); assert.ok(a.player.icon);
  const b = eng.joinRoom(room.code, 'Beto', 'icon:panda');
  assert.equal(b.player.av, 'icon:panda'); assert.equal(b.player.icon, 'panda');
  assert.equal(eng.joinRoom(room.code, 'Carol', 'icon:inexistente').code, 'avatar');
  const bot = eng.joinRoom(room.code, 'RoboZeca', undefined, { bot: true });
  assert.match(bot.player.av, /^icon:[a-z]+$/);
  const hv = eng.hostView(room);
  assert.equal(hv.players.find((p) => p.nick === 'Beto').av, 'icon:panda');
  assert.ok(hv.players.every((p) => p.av && p.av.startsWith('icon:') === (p.nick !== 'Ana' ? true : true)));
});

test('situação-problema disponível durante a busca (o jogador a consulta ao vivo)', () => {
  const s = setup(); const a = s.join('Ana'); s.go(); s.advance(1000); // playing
  const pv = s.eng.playerView(s.room, a.player);
  assert.equal(pv.phase, 'playing');
  assert.ok(pv.challenge.situation.length > 40, 'situação visível durante a procura');
  assert.match(pv.challenge.situation, /mais atualizad|mais atual|mais recente|revisada|primeira versão|versão original|PDF|versão de/i);
  assert.deepEqual(pv.challenge.hints, []); // dicas só após pedir (pela situação)
  assert.equal(pv.challenge.fileName, null); // situação não revela o arquivo
  const hv = s.eng.hostView(s.room);
  assert.equal(hv.challenge.situation, pv.challenge.situation); // mesma situação no telão
});

test('arquivos formam documentos coerentes: sem clones impossíveis e alvo único no objetivo', () => {
  for (const level of [2, 6, 10]) {
    const tree = buildLevel(level, 77);
    // Mistura de tipos dentro das pastas (variedade real).
    let own = 0; let other = 0; let mixed = 0; let folders = 0;
    const walkFolders = (n) => {
      for (const c of n.c || []) {
        if (c.id) continue;
        if ((c.c || []).some((x) => x.id)) {
          folders += 1;
          const typeName = c.n.replace(/^\d+(\.\d+)+\. /, '');
          let o = 0; let x = 0;
          for (const f of c.c) { if (!f.id) continue; if (f.tp === typeName) o += 1; else x += 1; }
          own += o; other += x;
          if (o && x) mixed += 1;
        }
        walkFolders(c);
      }
    };
    walkFolders(tree.root);
    const ratio = own / (own + other);
    assert.ok(ratio > 0.5 && ratio < 0.75, `maioria do próprio tipo, com variedade (${ratio.toFixed(2)})`);
    assert.ok(other > 0 && mixed > 0, 'há pastas com tipos variados, não só clones');
    // Coleta os arquivos e valida a coerência das cadeias.
    const files = [];
    const walk = (n) => (n.c || []).forEach((c) => { if (c.id) files.push(c); else walk(c); });
    walk(tree.root);
    const verSeen = new Set(); const comboSeen = new Set(); const byDoc = new Map();
    for (const f of files) {
      const dk = `${f.tp}|${f.ref}`;
      assert.ok(!verSeen.has(`${dk}|${f.v}`), `versão repetida do mesmo documento: ${f.n}`);
      verSeen.add(`${dk}|${f.v}`);
      const ck = `${dk}|${f.v}|${f.md}`;
      assert.ok(!comboSeen.has(ck), `mesma versão/data repetida: ${f.n}`);
      comboSeen.add(ck);
      if (!byDoc.has(dk)) byDoc.set(dk, []);
      byDoc.get(dk).push(f);
    }
    for (const [dk, list] of byDoc) {
      const sorted = [...list].sort((a, b) => a.md.localeCompare(b.md));
      for (let i = 1; i < sorted.length; i += 1) {
        assert.ok(Number(sorted[i].v) > Number(sorted[i - 1].v), `cadeia fora de ordem em ${dk}: ${sorted[i - 1].n} → ${sorted[i].n}`);
      }
    }
    // O objetivo sorteado é satisfeito só pelo alvo dentro do documento-alvo.
    const target = findById(tree.root, tree.targetId);
    const doc = byDoc.get(`${target.tp}|${target.ref}`);
    assert.ok(doc.length >= 1 && doc.length <= 3, 'o documento-alvo tem de 1 a 3 versões');
    if (tree.objective !== 'latest') assert.ok(doc.length >= 2, 'objetivos de comparação exigem 2+ versões');
    if (tree.objective === 'latest') {
      assert.ok(doc.filter((f) => f.st === '').every((f) => f.md < target.md || (f.md === target.md && Number(f.v) <= Number(target.v))), 'alvo é a final mais atual');
    } else if (tree.objective === 'first') {
      assert.ok(doc.every((f) => f.md >= target.md), 'alvo é a versão mais antiga');
    } else if (tree.objective === 'revision') {
      assert.equal(doc.filter((f) => f.st === 'REVISAO').length, 1, 'uma única revisão no documento');
      assert.equal(target.st, 'REVISAO');
    } else if (tree.objective === 'pdf') {
      assert.equal(doc.filter((f) => f.e === 'pdf').length, 1, 'um único PDF no documento');
      assert.equal(target.e, 'pdf');
    } else { // month
      assert.equal(doc.filter((f) => f.md.slice(0, 7) === target.md.slice(0, 7)).length, 1, 'uma única versão no mês');
    }
    // E o alvo continua único na árvore inteira.
    let hits = 0;
    const count = (n) => (n.c || []).forEach((c) => { if (c.id === tree.targetId) hits += 1; else if (!c.id) count(c); });
    count(tree.root);
    assert.equal(hits, 1);
  }
});
test('situação-problema fica menos óbvia conforme o nível (mas segue interpretável)', () => {
  for (const level of [1, 2, 3]) {
    const tree = buildLevel(level, 4242);
    const typeName = tree.targetName; // não usamos o nome completo; conferimos o tipo pelo caminho
    void typeName;
    const path = pathNames(tree.root, tree.targetId);
    const tipo = path[3].replace(/^\d+(\.\d+)+\. /, '').toLowerCase();
    assert.ok(tree.situation.toLowerCase().includes(tipo), `nível ${level} cita o tipo`);
    assert.ok(tree.situation.includes(tree.targetRef), 'a entidade-alvo aparece na situação');
    assert.ok(tree.situation.toLowerCase().includes(SECTOR_VOICE[path[1].slice(0, 2)].short), `nível ${level} cita o setor`);
  }
  for (const level of [8, 9, 10]) {
    const tree = buildLevel(level, 4242);
    const path = pathNames(tree.root, tree.targetId);
    const tipo = path[3].replace(/^\d+(\.\d+)+\. /, '').toLowerCase();
    const assunto = path[2].replace(/^\d+(\.\d+)+\. /, '').toLowerCase();
    assert.ok(!tree.situation.toLowerCase().includes(tipo), `nível ${level} não entrega o tipo exato`);
    assert.ok(tree.situation.toLowerCase().includes(assunto), `nível ${level} ainda dá uma pista do assunto`);
    assert.ok(tree.situation.includes(tree.targetRef), 'a entidade-alvo aparece também nos níveis difíceis');
    assert.match(tree.situation, /mais atualizad|mais atual|mais recente|revisada|primeira versão|versão original|PDF|versão de/i);
    assert.equal(tree.hints.length, 2, 'as dicas continuam ajudando');
  }
});

test('código padrão: sala antiga no lobby sem apresentador online é reassumida', () => {
  const eng = new GameEngine();
  const first = eng.joinStandard('123456', 'Prof');
  assert.equal(first.role, 'host');
  assert.equal(eng.joinStandard('123456', 'Ana').role, 'player');
  // Nenhum host conectado + lobby: o próximo a entrar reassume a apresentação.
  const claimed = eng.joinStandard('123456', 'Prof2', undefined, { claimHostIfFree: true });
  assert.equal(claimed.role, 'host');
  assert.notEqual(claimed.hostToken, first.hostToken);
  // Com host conectado (ou fora do lobby) a opção não é aplicada.
  assert.equal(eng.joinStandard('123456', 'Beto').role, 'player');
});

test('v2.7: pastas variadas — 10+ arquivos, vários formatos, cadeias de 1 a 3 versões e armadilhas', () => {
  const lens = new Set(); const extsAll = new Set();
  for (const level of [1, 4, 7, 10]) {
    for (const seed of [3, 21, 555]) {
      const tree = buildLevel(level, seed);
      const files = [];
      const walk = (n) => (n.c || []).forEach((c) => { if (c.id) files.push(c); else walk(c); });
      walk(tree.root);
      files.forEach((f) => extsAll.add(f.e));
      // Toda pasta de tipo tem pelo menos 10 arquivos.
      const small = [];
      const walkF = (n) => (n.c || []).forEach((c) => { if (c.id) return; const fs = (c.c || []).filter((x) => x.id); if (fs.length && fs.length < 10) small.push(c.n); walkF(c); });
      walkF(tree.root);
      assert.deepEqual(small, [], `nível ${level} seed ${seed}: pastas com menos de 10 arquivos`);
      // A pasta do alvo não é só o documento-alvo: tem outras entidades do mesmo tipo.
      const loc = locate(tree.root, tree.targetId);
      const folder = loc.folders[loc.folders.length - 1];
      const target = loc.file;
      const sameType = folder.c.filter((f) => f.id && f.tp === target.tp && f.ref !== target.ref);
      assert.ok(sameType.length >= 4, `pasta do alvo com outros documentos do mesmo tipo (${sameType.length})`);
      assert.ok(new Set(folder.c.filter((f) => f.id).map((f) => f.e)).size >= 3, 'pasta do alvo com 3+ formatos');
      // Versões do mesmo documento compartilham o identificador.
      const byDoc = new Map();
      files.forEach((f) => { const k = `${f.tp}|${f.ref}`; if (!byDoc.has(k)) byDoc.set(k, new Set()); byDoc.get(k).add(f.docId); });
      for (const [k, ids] of byDoc) assert.equal(ids.size, 1, `identificador único por documento: ${k}`);
      // Armadilha: a mesma entidade do alvo aparece em outras pastas (outros assuntos).
      const elsewhere = files.filter((f) => f.ref === target.ref && f.su !== target.su);
      assert.ok(elsewhere.length >= 1, 'mesma entidade em outras pastas');
      assert.ok(!files.some((f) => f.ref === target.ref && f.su === target.su && f.docId !== target.docId), 'nenhum outro documento da entidade no assunto do alvo');
      lens.add(files.filter((f) => f.ref === target.ref && f.tp === target.tp).length);
    }
  }
  assert.ok(lens.size >= 2, 'o tamanho da cadeia do alvo varia entre partidas');
  assert.ok(extsAll.size >= 7, `variedade de formatos (${[...extsAll].join(',')})`);
});
