// Gerador determinístico da árvore documental de cada nível.
// Hierarquia: Empresa > Setor > Assunto > Tipo Documental (todos numerados).
// Nomenclatura dos arquivos: [SETOR]_[TIPO]_[IDENTIFICADOR]_[REFERENCIA]_[DATA]_[STATUS].[ext]
// O alvo é conhecido apenas pelo servidor (a árvore enviada ao cliente não o marca).
import { TOTAL_LEVELS } from '../shared/constants.js';

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Estrutura consolidada: Setor > Assunto > Tipo Documental.
// Setores com nomes do dia a dia; assuntos e tipos curtos para caber na tela.
// Cada tipo é [nome exibido, token usado no nome do arquivo].
export const SECTORS = [
  {
    code: '01', sigla: 'rh', name: 'Recursos Humanos',
    subjects: [
      { code: '01.1', name: 'Recrutamento', token: 'Recrutamento', types: [['Edital Seletivo', 'Edital'], ['Currículo', 'Curriculo'], ['Parecer de Candidato', 'Parecer']] },
      { code: '01.2', name: 'Admissão', token: 'Admissao', types: [['Contrato de Trabalho', 'Contrato'], ['Ficha de Registro', 'Ficha'], ['Exame Admissional', 'ASO']] },
      { code: '01.3', name: 'Folha de Pagamento', token: 'Folha', types: [['Folha de Pagamento', 'Folha'], ['Recibo de Salário', 'Recibo'], ['Guia FGTS e INSS', 'Guia']] },
      { code: '01.4', name: 'Ponto e Férias', token: 'Ponto', types: [['Cartão de Ponto', 'Ponto'], ['Aviso de Férias', 'Ferias'], ['Atestado Médico', 'Atestado']] },
      { code: '01.5', name: 'Rescisão', token: 'Rescisao', types: [['Aviso Prévio', 'Aviso'], ['Rescisão TRCT', 'TRCT'], ['Seguro Desemprego', 'Seguro']] },
    ],
  },
  {
    code: '02', sigla: 'trib', name: 'Tributário',
    subjects: [
      { code: '02.1', name: 'Contabilidade', token: 'Contabilidade', types: [['Livro Diário', 'Diario'], ['Livro Razão', 'Razao'], ['Balancete', 'Balancete'], ['Balanço', 'Balanco']] },
      { code: '02.2', name: 'Obrigações', token: 'Obrigacoes', types: [['Guia DARF', 'DARF'], ['Guia ICMS', 'GIA'], ['Declaração IRPJ', 'IRPJ']] },
      { code: '02.3', name: 'Notas Fiscais', token: 'Notas', types: [['NF-e', 'NFe'], ['NFS-e', 'NFSe'], ['Cancelamento de NF', 'Cancelamento']] },
    ],
  },
  {
    code: '03', sigla: 'fin', name: 'Financeiro',
    subjects: [
      { code: '03.1', name: 'Contas', token: 'Contas', types: [['Fatura', 'Fatura'], ['Duplicata', 'Duplicata'], ['Boleto', 'Boleto'], ['Recibo RPA', 'RPA']] },
      { code: '03.2', name: 'Banco', token: 'Banco', types: [['Extrato', 'Extrato'], ['Conciliação', 'Conciliacao'], ['Borderô', 'Bordero']] },
      { code: '03.3', name: 'Caixa', token: 'Caixa', types: [['Fechamento de Caixa', 'Fechamento'], ['Sangria', 'Sangria'], ['Comprovante de Depósito', 'Deposito']] },
    ],
  },
  {
    code: '04', sigla: 'jur', name: 'Jurídico',
    subjects: [
      { code: '04.1', name: 'Societário', token: 'Societario', types: [['Contrato Social', 'Contrato_Social'], ['Alteração Contratual', 'Alteracao'], ['Ata de Assembleia', 'Ata'], ['Procuração', 'Procuracao']] },
      { code: '04.2', name: 'Contratos', token: 'Contratos', types: [['Contrato de Serviço', 'Servico'], ['Contrato de Compra', 'Compra'], ['Termo Aditivo', 'Aditivo'], ['Distrato', 'Distrato']] },
      { code: '04.3', name: 'Licenças', token: 'Licencas', types: [['Alvará', 'Alvara'], ['Certidão Negativa', 'CND'], ['AVCB', 'AVCB']] },
    ],
  },
  {
    code: '05', sigla: 'com', name: 'Compras',
    subjects: [
      { code: '05.1', name: 'Aquisições', token: 'Aquisicoes', types: [['Requisição de Compra', 'Requisicao'], ['Mapa de Cotação', 'Cotacao'], ['Pedido de Compra', 'Pedido'], ['Ordem de Compra', 'Ordem']] },
      { code: '05.2', name: 'Patrimônio', token: 'Patrimonio', types: [['Termo Patrimonial', 'Termo'], ['Inventário Físico', 'Inventario'], ['Baixa de Bens', 'Baixa']] },
      { code: '05.3', name: 'Fornecedores', token: 'Fornecedores', types: [['Cadastro de Fornecedor', 'Cadastro'], ['Certidão de Fornecedor', 'Certidao'], ['Contrato de Fornecimento', 'Fornecimento']] },
    ],
  },
  {
    code: '06', sigla: 'log', name: 'Logística',
    subjects: [
      { code: '06.1', name: 'Recebimento', token: 'Recebimento', types: [['Nota de Entrada', 'DANFE'], ['Termo de Recebimento', 'Recebimento'], ['Não Conformidade', 'Nao_Conformidade']] },
      { code: '06.2', name: 'Consumo', token: 'Consumo', types: [['Requisição de Material', 'Material'], ['Transferência de Estoque', 'Transferencia'], ['Ficha de EPI', 'EPI']] },
      { code: '06.3', name: 'Estoque', token: 'Estoque', types: [['Inventário de Estoque', 'Inventario'], ['Perda e Descarte', 'Perda'], ['Curva ABC', 'Curva_ABC']] },
    ],
  },
];

// Universo fictício do jogo: empresas parceiras, pessoas e unidades da Nexa
// Soluções Integradas. Usado na REFERÊNCIA do nome do arquivo e na situação.
export const COMPANIES = [
  'Alvorada Logística', 'Meridiano Alimentos', 'Prisma Tecnologia', 'Vega Engenharia',
  'Nortec Ferramentas', 'Bela Vista Saúde', 'Cedro & Vale Advogados', 'Atlas Distribuidora',
  'Horizonte Energia', 'Lumen Comunicações', 'Solaris Química', 'Ipê Construções',
  'Aurora Gráfica', 'Delta Seguros', 'Mantis Softwares', 'Rio Claro Transportes',
  'Potiguar Equipamentos', 'Serra Azul Agroindústria', 'Cardeal Importadora', 'Estaleiro Marfim',
  'Pedra Branca Mineração', 'Via Costeira Hotéis', 'Farol Telecom', 'Jacarandá Móveis',
  'Água Clara Saneamento', 'Tucano Alimentos', 'Mirante Consultoria', 'Bandeirante Peças',
  'São Bento Têxtil', 'Gralha Azul Papelaria',
];
export const PEOPLE = [
  'Mariana Duarte', 'Rafael Nogueira', 'Beatriz Camargo', 'João Pedro Almeida',
  'Larissa Fontes', 'Carlos Eduardo Prado', 'Helena Braga', 'Diego Martins',
  'Sofia Rocha', 'André Tavares', 'Camila Rezende', 'Thiago Bastos',
  'Juliana Peixoto', 'Gustavo Mendonça', 'Renata Queiroz', 'Bruno Salgado',
  'Patrícia Amaral', 'Eduardo Lima', 'Fernanda Castro', 'Vinícius Barros',
  'Alice Monteiro', 'Otávio Farias', 'Clara Bezerra', 'Henrique Vasques',
  'Isabela Moura', 'Murilo Sampaio', 'Lívia Correia', 'Fábio Antunes',
  'Natália Pires', 'Rodrigo Serrano',
];
export const UNITS = [
  'CD Norte', 'Filial Campinas', 'Almoxarifado Central', 'Depósito Sul', 'Unidade Recife', 'CD Litoral', 'Filial Goiânia', 'Terminal Porto',
  'Filial Curitiba', 'Unidade Manaus', 'CD Sudeste', 'Depósito Leste', 'Filial Salvador', 'Filial Fortaleza', 'Unidade Belém', 'Terminal Santos',
  'Armazém Betim', 'Filial Porto Alegre', 'CD Oeste', 'Unidade Cuiabá', 'Almoxarifado Norte', 'Depósito Anexo', 'Filial Florianópolis', 'Unidade Vitória',
];

// O tipo documental indica que tipo de entidade entra na REFERÊNCIA.
const PERSON_TYPE = /Ficha|ASO|Exame|Folha|Recibo|Férias|Aviso|Atestado|TRCT|Seguro|Ata|Procuração|RPA|Currículo|Parecer|Edital|Contrato de Trabalho/;
const UNIT_TYPE = /Inventário|Perda|Curva ABC|Transferência|Material|EPI|DANFE|Nota de Entrada|Recebimento|Não Conformidade/;
export const referencePool = (typeName) => (PERSON_TYPE.test(typeName) ? PEOPLE : UNIT_TYPE.test(typeName) ? UNITS : COMPANIES);

const EXTS = ['pdf', 'docx', 'xlsx', 'pptx', 'txt', 'csv', 'jpg', 'xml'];
const KB = { pdf: [180, 980], docx: [90, 620], xlsx: [120, 1450], pptx: [350, 2600], txt: [8, 85], csv: [25, 340], jpg: [240, 3400], xml: [4, 160] };

// Formato de arquivo mais provável para cada tipo documental (variedade realista):
// planilhas para controles numéricos, XML para nota eletrônica, imagem para
// documento digitalizado/assinado, DOCX para texto editável, PDF como padrão.
export function pickExt(rand, typeName, exclude = []) {
  const w = { pdf: 30, docx: 18, xlsx: 8, pptx: 2, txt: 4, csv: 4, jpg: 10, xml: 0 };
  if (/NF-e|NFS-e/.test(typeName)) { w.xml += 34; w.pdf += 12; w.docx = 3; }
  if (/Folha|Balancete|Balanço|Razão|Diário|Conciliação|Extrato|Curva ABC|Inventário|Cotação|Fechamento|Borderô|Mapa/.test(typeName)) { w.xlsx += 38; w.csv += 12; }
  if (/Atestado|Recibo|Comprovante|Sangria|Boleto|Procuração|Alvará|AVCB|Certidão|Ponto|EPI|Termo|Sangria|Guia|Duplicata/.test(typeName)) w.jpg += 26;
  if (/Edital|Parecer|Contrato|Ata|Aditivo|Distrato|Alteração|Aviso|Requisição|Pedido|Ordem/.test(typeName)) w.docx += 24;
  if (/Balanço|Edital|Curva ABC|Parecer/.test(typeName)) w.pptx += 8;
  const entries = Object.entries(w).filter(([e, v]) => v > 0 && !exclude.includes(e));
  let v = rand() * entries.reduce((n, [, x]) => n + x, 0);
  for (const [e, x] of entries) { v -= x; if (v < 0) return e; }
  return entries[0][0];
}

// A empresa aparece sempre inteira (todos os 6 setores e todos os assuntos);
// a dificuldade cresce pelo total de pastas de tipo documental, arquivos por
// pasta, armadilhas e janela de datas (meses).
// Regra: nunca uma pasta com um único filho (todo assunto tem 2+ tipos).
const PARAMS = [
  { types: 40, f: 10, x: 4, m: 6 },
  { types: 41, f: 10, x: 6, m: 6 },
  { types: 42, f: 11, x: 8, m: 9 },
  { types: 43, f: 12, x: 10, m: 12 },
  { types: 44, f: 12, x: 12, m: 12 },
  { types: 45, f: 13, x: 14, m: 18 },
  { types: 46, f: 14, x: 16, m: 18 },
  { types: 48, f: 14, x: 18, m: 24 },
  { types: 49, f: 15, x: 20, m: 24 },
  { types: 50, f: 16, x: 24, m: 36 },
];

export const levelParams = (level) => PARAMS[level - 1];

// Tipos documentais ("achatados") para o sorteio do alvo por sala.
export const ALL_TYPES = SECTORS.flatMap((sector) => sector.subjects.flatMap((subject) => subject.types.map((type, ti) => ({ sector, subject, type: { n: type[0], k: type[1] }, ti }))));

// ---------- Textos e nomes ----------
export const slugify = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/_+/g, '_');
// Token do nome do arquivo: minúsculas, como no padrão da empresa (sem caixa alta).
export const tokenize = (s) => slugify(s).toLowerCase();

export const formatDateBR = (iso = '') => { const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
const pad = (n) => String(n).padStart(2, '0');
export const sectorFolder = (s) => `${s.code}. ${s.name}`;
export const subjectFolder = (s) => `${s.code}. ${s.name}`;
export const typeFolder = (subject, ti, type) => `${subject.code}.${ti + 1}. ${type.n}`;

// Nome oficial do arquivo, na fórmula genérica do GED:
// [SETOR]_[TIPO]_[IDENTIFICADOR]_[REFERENCIA]_[DATA]_[STATUS].[ext]
// Ex.: log_inventario_de_estoque_doc3452_estoque_2025-02-08_v05.xlsx
// O TIPO vai por extenso (sem abreviação) e tudo em minúsculas.
export function statusToken(status, ver) {
  const v = `v${pad(ver)}`;
  if (status === 'RASCUNHO') return `rascunho_${v}`;
  if (status === 'REVISAO') return `revisao_${v}`;
  return v;
}
export function fileNameOf({ date, setor, tipo, id, referencia, status = '', ver, ext }) {
  return `${setor}_${tipo}_${String(id).toLowerCase()}_${referencia}_${date}_${statusToken(status, ver)}.${String(ext).toLowerCase()}`;
}

// ---------- Situação-problema e dicas ----------
// A situação embute as pistas numa história (setor, tipo, entidade-alvo e uma
// janela de tempo) em vez de mandar "procure no setor X". Quanto maior o
// nível, mais vaga a janela e menos explícito o tipo.
export const SECTOR_VOICE = {
  '01': { lead: 'No RH', short: 'RH' },
  '02': { lead: 'No fiscal', short: 'fiscal' },
  '03': { lead: 'No financeiro', short: 'financeiro' },
  '04': { lead: 'No jurídico', short: 'jurídico' },
  '05': { lead: 'No setor de compras', short: 'compras' },
  '06': { lead: 'No almoxarifado', short: 'almoxarifado' },
};

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
// Janela de tempo (com preposição, pronta para a frase): mês/ano nos níveis
// fáceis, semestre nos médios e só o ano nos difíceis. A data exata é a Dica 2.
export function periodPhrase(iso, level) {
  const [y, m = 1] = iso.split('-').map(Number);
  if (level <= 3) return `de ${MONTHS[m - 1]} de ${y}`;
  if (level <= 6) return `do ${m <= 6 ? '1º' : '2º'} semestre de ${y}`;
  return `de ${y}`;
}

// Objetivo da rodada: nem toda busca pede "o mais recente". O alvo é sempre a
// versão da cadeia que corresponde ao objetivo sorteado.
export const OBJECTIVES = ['latest', 'first', 'revision', 'pdf', 'month'];
const OBJECTIVE_WEIGHTS = { latest: 40, first: 15, revision: 15, pdf: 15, month: 15 };
export function pickObjective(rand) {
  const total = OBJECTIVES.reduce((n, o) => n + OBJECTIVE_WEIGHTS[o], 0);
  let v = rand() * total;
  for (const o of OBJECTIVES) { v -= OBJECTIVE_WEIGHTS[o]; if (v < 0) return o; }
  return 'latest';
}
const OBJECTIVE_TEXT = {
  latest: 'a versão final mais atualizada',
  first: 'a versão original, a mais antiga do documento',
  revision: 'a versão revisada, anterior à final',
  pdf: 'a versão em PDF do documento',
};

const BAND_TEMPLATES = {
  a: [
    '{lead}, {ent} está com um documento de {tipo} em aberto {jan} e a equipe quer {obj}.',
    '{lead}, {ent} pediu a segunda via do documento de {tipo} {jan}; a equipe quer {obj}.',
    '{lead}, bateu uma pendência: {ent} cobrou o documento de {tipo} {jan} e é preciso achar {obj}.',
  ],
  b: [
    '{ent} está com um documento de {tipo} em aberto {jan}; a equipe quer {obj}.',
    'Antes da conferência, {ent} reuniu as cópias do documento de {tipo} {jan} e quer {obj}.',
    'Chegaram cópias do documento de {tipo} {jan} em nome de {ent}; a equipe quer {obj}.',
  ],
  c: [
    'Antes da auditoria {jan}, os responsáveis cobraram de {ent} o controle de {assunto}; a equipe quer {obj}.',
    'No fechamento {jan}, {ent} pediu o registro de {assunto} e a equipe quer {obj}.',
    'Uma revisão interna {jan} apontou pendências no material de {assunto} em nome de {ent}; a equipe quer {obj}.',
  ],
};

const HINT1_THEMES = [
  [/INVENTARIO/, 'Inventário é um controle de estoque: é a conferência dos itens armazenados.'],
  [/FOLHA|RECIBO/, 'Folha de pagamento reúne salários, descontos e encargos dos colaboradores.'],
  [/CONTRATO/, 'Contrato é o acordo formal que registra condições e responsabilidades entre as partes.'],
  [/TERMO/, 'Termo é o registro formal de um compromisso, entrega ou encerramento.'],
  [/CERTIDAO|CND/, 'Certidão é a declaração formal de que uma situação está regular ou registrada.'],
  [/ATESTADO/, 'Atestado é a comprovação formal de saúde ou de um fato apresentado.'],
  [/EXTRATO|CONCILIACAO|BORDERO/, 'Documentos bancários mostram o que entrou e saiu da conta da empresa.'],
  [/DANFE|NFE|NFSE|FATURA|DUPLICATA|BOLETO/, 'Documentos fiscais e financeiros registram compras, vendas e cobranças.'],
];

function describeTarget(info, rand, level = 1) {
  const { sector, subject, type, referencia, objective, targetMonth } = info;
  const setor = sector.name;
  const assunto = subject.name;
  const tipo = type.n;
  const band = level <= 3 ? 'a' : level <= 6 ? 'b' : 'c';
  const voice = SECTOR_VOICE[sector.code] || SECTOR_VOICE['01'];
  const template = BAND_TEMPLATES[band][Math.floor(rand() * 3)];
  const obj = objective === 'month' ? `a versão de ${targetMonth}` : (OBJECTIVE_TEXT[objective] || OBJECTIVE_TEXT.latest);
  const situation = template
    .replace('{lead}', voice.lead)
    .replace('{ent}', referencia)
    .replace('{tipo}', tipo.toLowerCase())
    .replace('{assunto}', assunto.toLowerCase())
    .replace('{obj}', obj)
    .replace('{jan}', periodPhrase(info.date, level));
  const theme = HINT1_THEMES.find(([re]) => re.test(slugify(type.n))) || [];
  const statusTxt = info.status === 'RASCUNHO' ? 'rascunho' : info.status === 'REVISAO' ? 'revisão' : 'final';
  const hints = [
    `${theme[1] || `${tipo} é um documento do assunto ${assunto}.`} Siga o caminho Setor › Assunto › Tipo Documental: ${setor} › ${assunto} › ${tipo}.`,
    `Lembre-se das versões (V1, V2, V3...): a versão certa é a v${pad(info.ver)} (${statusTxt}), de ${formatDateBR(info.date)}.`,
  ];
  return { situation, hints };
}

// ---------- Datas ----------
const END_MS = Date.UTC(2026, 11, 31);
const fmtISODate = (ms) => new Date(ms).toISOString().slice(0, 10);
function randomDate(rand, months) {
  const days = Math.floor(rand() * Math.max(1, months * 30));
  return fmtISODate(END_MS - days * 86400000);
}
function shiftDate(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  return fmtISODate(Date.UTC(y, m - 1, d) + days * 86400000);
}

// ---------- Construção do nível ----------
function shuffled(arr, rand) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function targetDeck(seed) {
  const deck = [...ALL_TYPES];
  const random = rng((Math.imul(seed >>> 0, 2654435761) + 0x51ed270b) >>> 0);
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function buildLevel(level, seed = 1) {
  if (level < 1 || level > TOTAL_LEVELS) throw new Error('Nível inválido');
  const P = PARAMS[level - 1];
  const rand = rng(seed * 7919 + level * 104729);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];

  // ---- Alvo: tipo documental, entidade e objetivo da rodada ----
  const targetChoice = targetDeck(seed)[level - 1];
  const targetSector = targetChoice.sector;
  const targetSubject = targetChoice.subject;
  const targetType = targetChoice.type;
  const targetReference = pick(referencePool(targetType.n));
  const objective = pickObjective(rand);
  const finalDate = randomDate(rand, P.m);

  // Cadeia do alvo com tamanho variável (1 a 3 versões), conforme o objetivo:
  //  latest → 1, 2 ou 3 versões · first/pdf/month → 2 ou 3 · revision → 3
  //  (rascunho → revisão → final).
  const roll = rand();
  const chainLen = objective === 'revision' ? 3
    : objective === 'latest' ? (roll < 0.15 ? 1 : roll < 0.6 ? 2 : 3)
      : (roll < 0.55 ? 2 : 3);
  const draftFirst = rand() < 0.65; // cadeia de 2: rascunho → final, ou final → final
  const shapes = {
    1: [{ ver: rand() < 0.7 ? 1 : 2 + Math.floor(rand() * 2), status: '' }],
    2: draftFirst ? [{ ver: 1, status: 'RASCUNHO' }, { ver: 2, status: '' }] : [{ ver: 1, status: '' }, { ver: 2, status: '' }],
    3: [{ ver: 1, status: 'RASCUNHO' }, { ver: 2, status: 'REVISAO' }, { ver: 3, status: '' }],
  }[chainLen];
  const dates = [finalDate];
  for (let i = 1; i < chainLen; i += 1) dates.unshift(shiftDate(dates[0], -(35 + Math.floor(rand() * 21))));
  // Formatos: no objetivo "pdf" só a versão final é PDF; nos demais, a extensão
  // varia livremente (não existe "atalho" de formato).
  const baseExt = pickExt(rand, targetType.n, ['pdf']);
  const chain = shapes.map((sh, i) => {
    const last = i === chainLen - 1;
    let ext;
    if (objective === 'pdf') ext = last ? 'pdf' : (rand() < 0.6 ? baseExt : pickExt(rand, targetType.n, ['pdf']));
    else ext = rand() < 0.55 ? (last || i === 0 ? pickExt(rand, targetType.n) : baseExt) : pickExt(rand, targetType.n);
    return { ...sh, date: dates[i], ext };
  });
  const targetIdx = objective === 'first' ? 0
    : objective === 'latest' || objective === 'pdf' ? chainLen - 1
      : objective === 'revision' ? 1
        : Math.floor(rand() * chainLen); // month: qualquer versão da cadeia
  const targetMonth = MONTHS[Number(chain[targetIdx].date.split('-')[1]) - 1];
  const T = { tipo: tokenize(targetType.n), refToken: tokenize(targetReference), refName: targetReference };

  // O documento-alvo (tipo + entidade) é reservado: nenhuma outra cópia o recria.
  const docKey = (tipo, ref) => `${tipo}|${ref}`;
  const usedDocs = new Set([docKey(T.tipo, T.refToken)]); // um documento (tipo + entidade) por nível

  let nextId = 1;
  const newId = () => `f${(nextId++).toString(36)}${Math.floor(rand() * 1296).toString(36)}`;
  const usedNames = new Set();
  const usedDocIds = new Set();
  const newDocId = () => {
    let id;
    do { id = `DOC${1000 + Math.floor(rand() * 9000)}`; } while (usedDocIds.has(id));
    usedDocIds.add(id);
    return id;
  };

  const root = { n: 'Empresa', c: [] };
  const leaves = []; // { sector, subject, type, folder, isTarget }
  // A empresa entra inteira: todos os 6 setores e todos os assuntos, com 2+
  // tipos por assunto (nenhuma pasta com 1 filho).
  const sectorOrder = [targetSector, ...shuffled(SECTORS.filter((s) => s !== targetSector), rand)];
  const subjectsOf = new Map(sectorOrder.map((s) => [s, shuffled(s.subjects, rand)]));
  const typesOf = new Map(); // subject -> type[] (com índice original)
  for (const sector of sectorOrder) {
    for (const subject of subjectsOf.get(sector)) {
      const all = subject.types.map((t, ti) => ({ n: t[0], k: t[1], ti }));
      const first = subject === targetSubject ? [all.find((t) => t.k === targetType.k)] : [];
      const rest = shuffled(all.filter((t) => !first.includes(t)), rand);
      typesOf.set(subject, [...first, ...rest].slice(0, 2));
    }
  }
  let typeCount = [...typesOf.values()].reduce((n, list) => n + list.length, 0);
  const subjectsCycle = shuffled([...typesOf.keys(), ...typesOf.keys()], rand);
  for (let guard = 0; typeCount < P.types && guard < 400; guard += 1) {
    const subject = subjectsCycle[guard % subjectsCycle.length];
    const list = typesOf.get(subject);
    if (list.length >= Math.min(4, subject.types.length)) continue;
    const next = subject.types.map((t, ti) => ({ n: t[0], k: t[1], ti })).find((t) => !list.some((x) => x.k === t.k));
    if (next) { list.push(next); typeCount += 1; }
  }
  for (const sector of sectorOrder) {
    const sNode = { n: sectorFolder(sector), c: [] };
    root.c.push(sNode);
    for (const subject of subjectsOf.get(sector)) {
      const aNode = { n: subjectFolder(subject), c: [] };
      sNode.c.push(aNode);
      const list = typesOf.get(subject);
      const ordered = subject === targetSubject
        ? [list.find((t) => t.k === targetType.k), ...shuffled(list.filter((t) => t.k !== targetType.k), rand)]
        : shuffled(list, rand);
      for (const type of ordered) {
        const tNode = { n: typeFolder(subject, type.ti, type), c: [] };
        aNode.c.push(tNode);
        leaves.push({ sector, subject, type, folder: tNode, isTarget: sector === targetSector && subject === targetSubject && type.k === targetType.k });
      }
    }
  }
  const targetLeaf = leaves.find((l) => l.isTarget);
  const folderCount = new Map(); // pasta -> arquivos gerados

  const addFile = (leaf, spec) => {
    const name = fileNameOf({ date: spec.date, setor: leaf.sector.sigla, tipo: spec.tipo, id: spec.docId, referencia: spec.referencia, status: spec.status, ver: spec.ver, ext: spec.ext });
    if (usedNames.has(name)) return null;
    usedNames.add(name);
    const [lo, hi] = KB[spec.ext];
    const kb = lo + Math.floor(rand() * (hi - lo + 1));
    const file = {
      id: newId(), n: name, e: spec.ext, s: kb * 1024,
      tp: spec.tpName, as: spec.asName, ref: spec.refName, d: leaf.sector.code, sec: leaf.sector.name, su: leaf.subject.name,
      v: pad(spec.ver), st: spec.status, cl: leaf.subject.code, cr: spec.date, mt: `${pad(8 + Math.floor(rand() * 10))}:${pad(Math.floor(rand() * 60))}`, md: spec.date, docId: spec.docId,
    };
    leaf.folder.c.push(file);
    folderCount.set(leaf, (folderCount.get(leaf) || 0) + 1);
    return file;
  };

  // ---- Documento-alvo: a cadeia inteira (1 a 3 versões) na pasta do alvo,
  // todas com o MESMO identificador (versões do mesmo documento). ----
  let targetFile = null;
  const targetDocId = newDocId();
  chain.forEach((c, i) => {
    const file = addFile(targetLeaf, {
      tipo: T.tipo, referencia: T.refToken, refName: T.refName, tpName: targetType.n, asName: targetSubject.name,
      date: c.date, ver: c.ver, status: c.status, ext: c.ext, docId: targetDocId,
    });
    if (i === targetIdx) targetFile = file;
  });
  if (!targetFile) throw new Error('Falha ao gerar o documento-alvo');

  // ---- Demais documentos: formas variadas (1 ou 2 versões) ----
  //  rascunho→final · final→final · só rascunho · só revisão · final único (v1–v4)
  const addDocument = (leaf, typeName, room, opts = {}) => {
    const tipo = tokenize(typeName);
    const ref = opts.ref || pick(referencePool(typeName));
    const refTok = tokenize(ref);
    // Na pasta/assunto do alvo, nenhum outro documento da mesma entidade
    // (a situação-problema nunca fica ambígua, nem nos níveis sem o tipo).
    if (leaf.subject === targetSubject && refTok === T.refToken) return 0;
    const dk = docKey(tipo, refTok);
    if (usedDocs.has(dk)) return 0;
    const docId = newDocId();
    const finalD = opts.near
      ? shiftDate(chain[targetIdx].date, (rand() < 0.5 ? -1 : 1) * (3 + Math.floor(rand() * 18)))
      : randomDate(rand, P.m);
    const r = rand();
    const two = room >= 2;
    let specs;
    if (two && r < 0.3) specs = [{ date: shiftDate(finalD, -(20 + Math.floor(rand() * 50))), ver: 1, status: 'RASCUNHO' }, { date: finalD, ver: 2, status: '' }];
    else if (two && r < 0.42) specs = [{ date: shiftDate(finalD, -(40 + Math.floor(rand() * 90))), ver: 1, status: '' }, { date: finalD, ver: 2, status: '' }];
    else if (r < 0.5) specs = [{ date: finalD, ver: 1, status: 'RASCUNHO' }];
    else if (r < 0.57) specs = [{ date: finalD, ver: 2, status: 'REVISAO' }];
    else specs = [{ date: finalD, ver: 1 + Math.floor(rand() * 4), status: '' }];
    usedDocs.add(dk);
    const baseExt = pickExt(rand, typeName);
    specs.forEach((sp, i) => {
      addFile(leaf, { tipo, referencia: refTok, refName: ref, tpName: typeName, asName: leaf.subject.name, ext: i === 0 || rand() < 0.5 ? baseExt : pickExt(rand, typeName), docId, ...sp });
    });
    return specs.length;
  };

  // Armadilha 1 — mesma pasta do alvo, mesmo tipo, outras entidades e datas
  // vizinhas à do alvo (só a data ou só o tipo não resolve).
  const nearN = 2 + (level >= 5 ? 1 : 0) + (level >= 8 ? 1 : 0);
  for (let i = 0, guard = 0; i < nearN && guard < 60; guard += 1) {
    if (addDocument(targetLeaf, targetType.n, 2, { near: true })) i += 1;
  }

  // Preenchimento das pastas: tamanho de cada pasta varia (mín. 10 arquivos),
  // maioria do próprio tipo e uma parte de tipos vizinhos do mesmo assunto.
  const neighborsOf = (leaf) => leaf.subject.types
    .map((t, ti) => ({ n: t[0], k: t[1], ti }))
    .filter((t) => t.k !== leaf.type.k);
  leaves.forEach((leaf) => {
    const want = P.f + Math.floor(rand() * 4);
    const mix = leaf.isTarget ? 0.3 : 0.42;
    const neighbors = neighborsOf(leaf);
    for (let guard = 0; (folderCount.get(leaf) || 0) < want && guard < want * 40; guard += 1) {
      const neighbor = neighbors.length && rand() < mix ? pick(neighbors) : null;
      addDocument(leaf, neighbor ? neighbor.n : leaf.type.n, want - (folderCount.get(leaf) || 0));
    }
  });

  // Armadilha 2 — a MESMA entidade do alvo aparece em outras pastas (outros
  // assuntos, de preferência no mesmo setor): só o tipo/assunto a diferencia.
  const sameEntity = shuffled(leaves.filter((l) => l !== targetLeaf && l.subject !== targetSubject && referencePool(l.type.n) === referencePool(targetType.n)), rand)
    .sort((a, b) => Number(b.sector === targetSector) - Number(a.sector === targetSector));
  const decoyN = Math.min(sameEntity.length, Math.ceil(P.x / 2));
  for (let i = 0; i < decoyN; i += 1) addDocument(sameEntity[i], sameEntity[i].type.n, 2, { ref: targetReference });
  // Volume extra: documentos soltos espalhados pela empresa.
  for (let i = 0; i < Math.floor(P.x / 2); i += 1) {
    const leaf = pick(leaves);
    addDocument(leaf, leaf.type.n, 2);
  }
  // A ordem de criação não vaza: embaralha o conteúdo de cada pasta.
  leaves.forEach((leaf) => { leaf.folder.c = shuffled(leaf.folder.c, rand); });

  root.c.sort((a, b) => a.n.localeCompare(b.n, 'pt-BR'));
  const described = describeTarget({ sector: targetSector, subject: targetSubject, type: targetType, referencia: targetReference, objective, targetMonth, date: chain[targetIdx].date, ver: chain[targetIdx].ver, status: chain[targetIdx].status, ext: chain[targetIdx].ext }, rand, level);
  return {
    root, targetId: targetFile.id, targetName: targetFile.n, targetRef: targetReference, objective,
    target: { tipo: T.tipo, assunto: tokenize(targetSubject.name), referencia: T.refToken, dept: targetSector.code, date: chain[targetIdx].date, ver: chain[targetIdx].ver, status: chain[targetIdx].status, ext: chain[targetIdx].ext, docId: targetFile.docId, objective },
    situation: described.situation,
    hints: described.hints, // dicas 1 e 2 (a dica final é o próprio nome do arquivo)
    description: described.situation,
    level,
  };
}

export function countNodes(node) {
  let files = 0; let folders = 0; let depth = 0;
  const walk = (n, dpt) => {
    depth = Math.max(depth, dpt);
    (n.c || []).forEach((ch) => { if (ch.id) files += 1; else { folders += 1; walk(ch, dpt + 1); } });
  };
  walk(node, 0);
  return { files, folders, depth };
}

export function findById(node, id) {
  for (const ch of node.c || []) {
    if (ch.id === id) return ch;
    if (!ch.id) { const r = findById(ch, id); if (r) return r; }
  }
  return null;
}

// Caminho até um arquivo: pastas (da raiz até a pasta final) e o próprio arquivo.
export function locate(node, id, trail = []) {
  const here = [...trail, node];
  for (const ch of node.c || []) {
    if (ch.id === id) return { folders: here, file: ch };
    if (!ch.id) { const r = locate(ch, id, here); if (r) return r; }
  }
  return null;
}

// Nomes das pastas do caminho (ex.: ['Empresa', '06. Logística', '06.3. Estoque', '06.3.1. Inventário de Estoque']).
export function pathNames(root, id) {
  const r = locate(root, id);
  return r ? r.folders.map((f) => f.n) : [];
}
