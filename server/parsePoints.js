import { DEFAULT_POINTS } from '../shared/constants.js';

// Tabela de pontos por colocação a partir da variável de ambiente
// PONTOS_POR_COLOCACAO, ex.: "1000,900,800,700,600".
// Sem a variável (ou vazia/inválida), usa a tabela padrão. Itens vazios são
// ignorados — sem isso, String('').split(',') vira [''] e Number('') vira 0,
// o que transformava a tabela em [0] e dava 100 pontos para todo mundo.
export function parsePoints(value) {
  const list = String(value || '')
    .split(',')
    .map((v) => v.trim())
    .filter((v) => v !== '')
    .map((v) => Number(v))
    .filter((n) => Number.isFinite(n) && n >= 0);
  return list.length ? list : DEFAULT_POINTS;
}
