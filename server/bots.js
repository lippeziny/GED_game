// Bots do sandbox: jogadores simulados que navegam pelas pastas como uma pessoa faria
// (lendo a descrição, entrando em pastas, errando, abrindo cópias parecidas) usando a mesma API do motor.
import { locate } from './tree.js';

// Perfis de habilidade. Tempos em ms (velocidade 1×); `decoy` = média de documentos errados abertos na pasta final.
export const SKILLS = {
  expert:   { label: 'Especialista', accuracy: 0.97, read: [1200, 2200], step: [800, 1700],  open: [900, 1500],  decoy: 0.12, detour: 1 },
  good:     { label: 'Atento',       accuracy: 0.9,  read: [1800, 3200], step: [1300, 2600], open: [1200, 2200], decoy: 0.4,  detour: 1 },
  average:  { label: 'Mediano',      accuracy: 0.78, read: [2500, 4500], step: [2000, 4200], open: [1800, 3200], decoy: 0.8,  detour: 2 },
  novice:   { label: 'Iniciante',    accuracy: 0.6,  read: [3500, 6500], step: [3000, 6000], open: [2500, 4500], decoy: 1.4,  detour: 2 },
  careless: { label: 'Apressado',    accuracy: 0.65, read: [600, 1200],  step: [600, 1400],  open: [500, 1000],  decoy: 2.2,  detour: 2 },
  afk:      { label: 'Distraído',    accuracy: 0.7,  read: [4000, 9000], step: [4000, 9000], open: [3000, 6000], decoy: 1,    detour: 2, quitChance: 0.55 },
};

// Misturas prontas de perfis (pesos).
export const MIXES = {
  equilibrada: { label: 'Equilibrada', w: { expert: 1, good: 2, average: 3, novice: 2, careless: 1, afk: 0.5 } },
  turma: { label: 'Turma comum', w: { good: 2, average: 4, novice: 3, careless: 1, afk: 1 } },
  experts: { label: 'Só especialistas', w: { expert: 1 } },
  iniciantes: { label: 'Só iniciantes', w: { novice: 3, careless: 1, afk: 1 } },
  caos: { label: 'Caótica', w: { expert: 1, good: 1, average: 1, novice: 1, careless: 2, afk: 2 } },
};

export const BOT_NAMES = ['Ana', 'Bruno', 'Carla', 'Diego', 'Elisa', 'Fábio', 'Gabi', 'Heitor', 'Iara', 'João', 'Karen', 'Lucas', 'Marina', 'Nando', 'Olívia', 'Paulo', 'Quésia', 'Rafa', 'Sofia', 'Tiago', 'Ursula', 'Vítor', 'Wesley', 'Yasmin', 'Zeca', 'Alice', 'Breno', 'Clara', 'Davi', 'Eva', 'Felipe', 'Gisele', 'Hugo', 'Isis', 'Jonas', 'Kauã', 'Lívia', 'Murilo', 'Nina', 'Otávio'];
export const MAX_BOTS = 40;

// Gerador pseudoaleatório com semente (simulações reproduzíveis).
export function seededRand(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function weightedPick(weights, rand) {
  const entries = Object.entries(weights);
  const total = entries.reduce((a, [, w]) => a + w, 0);
  let x = rand() * total;
  for (const [k, w] of entries) { x -= w; if (x <= 0) return k; }
  return entries[entries.length - 1][0];
}

const between = (rand, [lo, hi]) => lo + rand() * (hi - lo);
const subfolders = (node) => (node.c || []).filter((c) => !c.id);
const filesOf = (node) => (node.c || []).filter((c) => c.id);

// Quanto um documento errado "parece" o alvo (cópias do mesmo documento enganam mais).
function similarity(f, target) {
  let s = 1;
  if (f.tp === target.tp && f.as === target.as) s += 3;
  if (f.d === target.d) s += 1;
  if (f.v === target.v) s += 1;
  if (f.e === target.e) s += 0.5;
  return s;
}

function pickWeighted(list, weightOf, rand) {
  const total = list.reduce((a, x) => a + weightOf(x), 0);
  let x = rand() * total;
  for (const item of list) { x -= weightOf(item); if (x <= 0) return item; }
  return list[list.length - 1];
}

// Monta a sequência de ações de um bot em uma rodada. `at` é o tempo do bot (velocidade 1×) desde o início.
export function planRound({ tree, level, skill, rand }) {
  const prof = SKILLS[skill] || SKILLS.average;
  const loc = locate(tree.root, tree.targetId);
  const events = [];
  let at = between(rand, prof.read); // lê a descrição do documento-alvo
  const acc = Math.max(0.35, prof.accuracy - (level - 1) * 0.012); // níveis difíceis confundem mais
  const names = (stack) => stack.map((n) => n.n);
  const scan = prof.step[0] * 0.1; // tempo para ler cada item da pasta (pastas maiores pedem mais atenção)
  const nav = (stack, why = 'nav') => { at += between(rand, prof.step) + ((stack[stack.length - 1].c || []).length * scan); events.push({ at, kind: 'nav', path: names(stack), why }); };
  const stack = [loc.folders[0]];
  events.push({ at: 0, kind: 'nav', path: names(stack), why: 'start' });

  for (let d = 1; d < loc.folders.length; d += 1) {
    const here = loc.folders[d - 1];
    const right = loc.folders[d];
    let detours = 0;
    // Erros de navegação: entra numa pasta errada, olha, às vezes abre um arquivo e volta.
    while (detours < prof.detour && rand() > acc) {
      const wrong = subfolders(here).filter((f) => f !== right);
      if (!wrong.length) break;
      detours += 1;
      let cur = wrong[Math.floor(rand() * wrong.length)];
      const trail = [...stack, cur];
      nav(trail, 'wrong');
      if (rand() < 0.45 && subfolders(cur).length) { // desce mais um nível no caminho errado
        cur = subfolders(cur)[Math.floor(rand() * subfolders(cur).length)];
        trail.push(cur); nav(trail, 'wrong');
      }
      const fs = filesOf(cur);
      if (fs.length && rand() < Math.min(0.9, prof.decoy * 0.4)) {
        const f = fs[Math.floor(rand() * fs.length)];
        at += between(rand, prof.open); events.push({ at, kind: 'open', fileId: f.id, name: f.n, path: names(trail), correct: false });
      }
      at += between(rand, prof.step) * 0.6; // percebe o engano e volta
      events.push({ at, kind: 'nav', path: names(stack), why: 'back' });
    }
    stack.push(right);
    nav(stack, 'right');
  }

  // Pasta final: abre cópias/versões parecidas antes (ou não) de achar o alvo.
  const leaf = loc.folders[loc.folders.length - 1];
  const decoys = filesOf(leaf).filter((f) => f.id !== tree.targetId);
  let n = Math.floor(prof.decoy + rand());
  if (rand() < 0.25) n += 1;
  n = Math.min(n, decoys.length);
  const pool = [...decoys];
  at += filesOf(leaf).length * scan * 1.5; // compara os nomes dos arquivos da pasta
  for (let i = 0; i < n; i += 1) {
    const f = pickWeighted(pool, (x) => similarity(x, loc.file), rand);
    pool.splice(pool.indexOf(f), 1);
    at += between(rand, prof.open);
    events.push({ at, kind: 'open', fileId: f.id, name: f.n, path: names(stack), correct: false });
  }
  const quits = prof.quitChance && rand() < prof.quitChance; // jogador distraído: desiste antes de achar
  if (!quits) {
    at += between(rand, prof.open);
    events.push({ at, kind: 'open', fileId: tree.targetId, name: loc.file.n, path: names(stack), correct: true });
  }
  return { events, quits: Boolean(quits), skill };
}

const STATUS_LABEL = { idle: 'Aguardando', reading: 'Lendo o alvo', navigating: 'Navegando', opening: 'Abrindo documento', found: 'Encontrou', lost: 'Desistiu' };

export class BotRunner {
  constructor(engine, { rand = Math.random, now = () => Date.now() } = {}) {
    this.engine = engine;
    this.rand = rand;
    this.now = now;
    this.state = new Map(); // `${code}:${playerId}` -> { level, startAt, plan, idx, location, status, lastWrong }
    this.advanceAt = new Map(); // code -> instante em que o avanço automático ocorrerá
    this.lastPush = new Map(); // code -> instante da última atualização enviada por navegação
    this.dirty = new Set(); // salas com mudança visível ainda não enviada ao painel
  }

  config(room) {
    room.sandboxCfg ||= { speed: 1, autoAdvance: true, mix: 'equilibrada' };
    return room.sandboxCfg;
  }

  bots(room) { return room.players.filter((p) => p.isBot && !p.removed); }

  // ---- gestão dos bots de uma sala ----
  addBots(room, count = 1, { skill = null, mix = null } = {}) {
    const cfg = this.config(room);
    const weights = skill && SKILLS[skill] ? { [skill]: 1 } : (MIXES[mix || cfg.mix] || MIXES.equilibrada).w;
    const added = []; const errors = [];
    const want = Math.max(0, Math.min(count, MAX_BOTS - this.bots(room).length));
    for (let i = 0; i < want; i += 1) {
      const kind = weightedPick(weights, this.rand);
      let r = null;
      for (let tryN = 0; tryN < 80 && !(r && r.ok); tryN += 1) {
        const taken = new Set(room.players.filter((p) => !p.removed).map((p) => p.key));
        const free = BOT_NAMES.filter((nm) => !taken.has(nm.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()));
        const base = free.length ? free[Math.floor(this.rand() * free.length)] : `${BOT_NAMES[Math.floor(this.rand() * BOT_NAMES.length)]} ${2 + tryN}`;
        r = this.engine.joinRoom(room.code, base.slice(0, 20), undefined, { bot: true, skill: kind });
        if (!r.ok && !['duplicate'].includes(r.code)) { errors.push(r.error); break; }
      }
      if (r && r.ok) added.push(r.player);
      else if (!errors.length) errors.push('Não foi possível criar mais bots.');
      if (errors.length) break;
    }
    return { added, error: errors[0] || null };
  }

  clear(room) {
    let n = 0;
    for (const p of this.bots(room)) { this.engine.host(room.code, room.hostToken, 'kick', p.id); this.state.delete(`${room.code}:${p.id}`); n += 1; }
    return n;
  }

  // ---- painel do sandbox (enviado só ao professor) ----
  info(room) {
    const cfg = this.config(room);
    const bots = this.bots(room).map((p) => {
      const st = this.state.get(`${room.code}:${p.id}`);
      const found = room.round?.results?.some((x) => x.playerId === p.id);
      const live = st && st.level === room.round?.level;
      const status = found ? 'found' : live ? st.status : 'idle';
      return {
        id: p.id, nick: p.nick, skill: p.skill, skillLabel: SKILLS[p.skill]?.label || p.skill,
        status, statusLabel: STATUS_LABEL[status] || status,
        location: live ? st.location : [], wrong: room.round ? (p.wrong[room.round.level] || 0) : 0,
        total: p.total,
      };
    });
    return { speed: cfg.speed, autoAdvance: cfg.autoAdvance, mix: cfg.mix, max: MAX_BOTS, skills: Object.fromEntries(Object.entries(SKILLS).map(([k, v]) => [k, v.label])), mixes: Object.fromEntries(Object.entries(MIXES).map(([k, v]) => [k, v.label])), bots };
  }

  // ---- laço principal (chamado a cada ~200 ms, ou a cada passo na simulação) ----
  tick() {
    const t = this.now();
    for (const room of [...this.engine.rooms.values()]) {
      if (!room.sandbox || room.phase === 'closed') continue;
      const bots = this.bots(room);
      if (!bots.length) continue;
      for (const p of bots) if (!p.online) p.online = true; // após reinício do servidor os bots voltam sozinhos
      const cfg = this.config(room);
      if (room.phase === 'playing') this._play(room, bots, cfg, t);
      else if (room.phase === 'roundEnd' && cfg.autoAdvance) {
        if (!this.advanceAt.has(room.code)) this.advanceAt.set(room.code, t + 5000 / Math.max(0.25, cfg.speed));
        if (t >= this.advanceAt.get(room.code)) { this.advanceAt.delete(room.code); this.engine.host(room.code, room.hostToken, 'next'); }
      } else this.advanceAt.delete(room.code);
    }
  }

  _play(room, bots, cfg, t) {
    const r = room.round;
    const elapsed = this.engine.elapsed(room, t);
    let visible = false;
    for (const p of bots) {
      if (!r.participants.includes(p.id) || r.results.some((x) => x.playerId === p.id)) continue;
      const key = `${room.code}:${p.id}`;
      let st = this.state.get(key);
      if (!st || st.level !== r.level || st.startAt !== r.startAt) {
        const tree = this.engine._tree(room, r.level);
        const plan = planRound({ tree, level: r.level, skill: p.skill || 'average', rand: this.rand });
        // Se o servidor reiniciou no meio da rodada, o plano começa de onde o relógio está.
        const offset = elapsed > 2500 ? elapsed * cfg.speed : 0;
        st = { level: r.level, startAt: r.startAt, plan, idx: 0, offset, location: [], status: 'reading', lastWrong: false };
        this.state.set(key, st);
        visible = true;
      }
      const botClock = elapsed * cfg.speed - st.offset;
      while (st.idx < st.plan.events.length && st.plan.events[st.idx].at <= botClock) {
        const ev = st.plan.events[st.idx]; st.idx += 1;
        if (ev.kind === 'nav') { st.location = ev.path; st.status = 'navigating'; visible = true; continue; }
        st.location = ev.path; st.status = 'opening';
        const res = this.engine.openDoc(room.code, p.id, p.token, ev.fileId);
        if (res.ok && res.correct) { st.status = 'found'; visible = true; break; }
        visible = true;
      }
      if (st.idx >= st.plan.events.length && st.plan.quits && st.status !== 'found' && st.status !== 'lost') {
        st.status = 'lost';
        // Desistiu: sai da lista de esperados da rodada (continua na sala para as próximas).
        this.engine.forfeit(room.code, p.id);
        visible = true;
      }
    }
    // Notifica o painel quando algo mudou (no máximo ~2× por segundo para não sobrecarregar).
    if (visible) this.dirty.add(room.code);
    if (this.dirty.has(room.code) && t - (this.lastPush.get(room.code) || 0) > 450) { this.dirty.delete(room.code); this.lastPush.set(room.code, t); this.engine.onChange(room); }
  }
}
