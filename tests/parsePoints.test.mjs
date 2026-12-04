import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePoints } from '../server/parsePoints.js';
import { DEFAULT_POINTS } from '../shared/constants.js';

// Regressão: sem PONTOS_POR_COLOCACAO, a tabela era [0] e todo mundo ganhava
// 100 pontos por rodada, não importando a colocação (Number('') === 0 passava
// no filtro e ''.split(',') virava ['']).
test('parsePoints: sem variável usa a tabela padrão', () => {
  assert.deepEqual(parsePoints(undefined), DEFAULT_POINTS);
  assert.deepEqual(parsePoints(''), DEFAULT_POINTS);
  assert.deepEqual(parsePoints('   '), DEFAULT_POINTS);
});

test('parsePoints: variável válida vira a tabela', () => {
  assert.deepEqual(parsePoints('1000,900,800,700,600'), [1000, 900, 800, 700, 600]);
  assert.deepEqual(parsePoints(' 1000 , 900 '), [1000, 900]);
});

test('parsePoints: itens inválidos são descartados, mas zero explícito fica', () => {
  assert.deepEqual(parsePoints('1000,x,800'), [1000, 800]);
  assert.deepEqual(parsePoints('1000,-5,800'), [1000, 800]);
  assert.deepEqual(parsePoints('0'), [0]);
  assert.deepEqual(parsePoints('x,y'), DEFAULT_POINTS);
});
