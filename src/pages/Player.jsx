import { useEffect, useRef, useState } from 'react';
import { Check, CircleAlert, Clock, Copy, Hourglass, Info, LogOut, Trophy } from 'lucide-react';
import Explorer from '../components/Explorer.jsx';
import PreviewPane from '../components/DocViewer.jsx';
import { Podium, RoundResults, Standings } from '../components/Ranking.jsx';
import { Countdown, Question } from './Host.jsx';
import { fmtClock, fmtSeconds, ordinal } from '../lib/format.js';
import Avatar from '../components/Avatar.jsx';

function Wait({ icon, title, children }) {
  return <main className="dh-stage center"><div className="dh-wait">{icon}<h1>{title}</h1>{children}</div></main>;
}

function Result({ v }) {
  const r = v.me.result;
  return (
    <section className="dh-resultcard" aria-live="polite">
      <span className="dh-check"><Check size={30} /></span>
      <h1>Documento encontrado!</h1>
      <p className="lead">Você concluiu o desafio em <b>{fmtSeconds(r.elapsedMs)}</b> e conquistou a <b>{r.place}ª colocação</b> nesta rodada, com <b>{r.errors === 1 ? '1 erro' : `${r.errors ?? 0} erros`}</b>.</p>
      <dl className="dh-stats">
        <div><dt>Tempo</dt><dd>{fmtSeconds(r.elapsedMs)}</dd></div>
        <div><dt>Colocação</dt><dd>{ordinal(r.place)}</dd></div>
        <div><dt>Erros</dt><dd>{r.errors ?? 0}</dd></div>
        <div><dt>Pontos</dt><dd>+{r.points}</dd></div>
        <div><dt>Acumulado</dt><dd>{v.me.total}</dd></div>
      </dl>
    </section>
  );
}

export default function Player({ game, timer }) {
  const v = game.view;
  const [doc, setDoc] = useState(null); // { file, path, verdict }
  const guard = useRef(false);
  useEffect(() => { setDoc(null); guard.current = false; }, [v?.level, v?.phase === 'lobby']);
  if (!v) return <Wait icon={<Clock size={36} />} title="Conectando à partida…" />;
  const me = v.me;

  const openFile = async (file, path) => {
    setDoc({ file, path, verdict: 'checking' });
    if (guard.current) return;
    const res = await game.openDoc(file.id);
    if (!res.ok) { setDoc((d) => d && { ...d, verdict: 'error' }); game.toast(res.error); return; }
    if (res.correct) { guard.current = true; setDoc(null); } else setDoc((d) => d && { ...d, verdict: 'wrong' });
  };

  const leaveRoom = () => { if (window.confirm('Sair da sala? Você poderá entrar novamente com outro apelido.')) game.leave(); };
  const copyLink = async () => {
    const link = `${window.location.origin}${window.location.pathname}#/entrar/${v.code}`;
    try { await navigator.clipboard.writeText(link); game.toast('Link copiado.'); } catch { game.toast(link); }
  };

  if (v.phase === 'lobby') {
    return (
      <Wait icon={<Check size={36} />} title={`Você está na partida, ${me.nick}!`}>
        <p>Aguardando o professor iniciar. A partida ainda não começou.</p>
        <p className="dh-count-line">{v.count.total} participante{v.count.total === 1 ? '' : 's'} na sala · PIN <b>{v.code}</b></p>
        <ul className="dh-chips">{(v.names || []).map((n) => <li key={n.id} className={n.id === me.id ? 'self' : ''}><Avatar id={n.id} nick={n.nick} av={n.av} size={22} />{n.nick}</li>)}</ul>
        <div className="dh-row">
          <button type="button" className="dh-btn ghost" onClick={copyLink}><Copy size={16} /> Copiar link da sala</button>
          <button type="button" className="dh-btn danger" onClick={() => game.leave()}><LogOut size={16} /> Sair da sala</button>
        </div>
      </Wait>
    );
  }
  if (v.phase === 'question') return me.eligible ? <Question v={v} timer={timer} game={game} /> : <Wait icon={<Clock size={36} />} title="Próxima rodada"><p>Você entrou com a partida em andamento e jogará a partir do próximo nível. Seus pontos começam do zero, sem retroativos.</p><div className="dh-row"><button type="button" className="dh-btn danger" onClick={() => game.leave()}><LogOut size={16} /> Sair da sala</button></div></Wait>;
  if (v.phase === 'countdown') return me.eligible ? <Countdown v={v} timer={timer} game={game} /> : <Wait icon={<Clock size={36} />} title="Próxima rodada"><p>Você entrou com a partida em andamento e jogará a partir do próximo nível. Seus pontos começam do zero, sem retroativos.</p><div className="dh-row"><button type="button" className="dh-btn danger" onClick={() => game.leave()}><LogOut size={16} /> Sair da sala</button></div></Wait>;
  if (v.phase === 'finished') {
    return (
      <main className="dh-stage final">
        <h1 className="dh-final-title">Pódio</h1>
        <Podium rows={v.standings.slice(0, 3)} totalLevels={v.totalLevels} />
        <section className="dh-resultcard compact"><h2>Você ficou em {me.pos ? ordinal(me.pos) : '—'} lugar</h2>
          <dl className="dh-stats"><div><dt>Pontuação total</dt><dd>{me.total}</dd></div><div><dt>Tempo total</dt><dd>{fmtSeconds(me.totalMs)}</dd></div><div><dt>Níveis concluídos</dt><dd>{me.levelsDone}/{v.totalLevels}</dd></div><div><dt>Erros</dt><dd>{me.totalErrors}</dd></div><div><dt>Colocação</dt><dd>{me.pos ? ordinal(me.pos) : '—'}</dd></div></dl></section>
        <section className="dh-panel wide dh-leaderboard-panel"><div className="dh-leaderboard-title"><div><h2>Classificação completa</h2><p>Posição final da partida.</p></div></div><Standings rows={v.standings} meId={me.id} /></section>
        <button type="button" className="dh-btn ghost" onClick={game.leave}><LogOut size={16} /> Sair</button>
      </main>
    );
  }
  if (v.phase === 'roundEnd') {
    return (
      <main className="dh-stage">
        <header className="dh-hostbar"><div><span className="dh-tag">Nível {v.level} encerrado</span><h1>Resultado da rodada</h1></div></header>
        {me.result ? <Result v={v} /> : <section className="dh-resultcard miss"><h1>{me.eligible ? 'Você não encontrou a tempo' : 'Você aguarda a próxima rodada'}</h1><p>{me.eligible ? 'Sem pontos neste nível. O documento era:' : 'Entrada tardia: sem pontos retroativos.'}</p>{v.challenge?.fileName && <code>{v.challenge.fileName}</code>}</section>}
        <section className="dh-panel"><h2><Trophy size={18} /> Classificação da rodada</h2><RoundResults rows={v.roundResults} meId={me.id} /></section>
        <section className="dh-panel dh-leaderboard-panel"><div className="dh-leaderboard-title"><div><h2>Placar geral</h2><p>Classificação acumulada após a rodada {v.level}. As setas mostram quem subiu ou desceu.</p></div><span className="dh-live-pill">Atualizado</span></div><Standings rows={v.standings} meId={me.id} animate showMovement /></section>
        <p className="dh-tip"><strong>Para fixar:</strong> {v.tip}</p>
        <p className="dh-muted center">Aguardando o professor avançar para o próximo nível…</p>
        <div className="dh-row"><button type="button" className="dh-btn danger" onClick={() => game.leave()}><LogOut size={16} /> Sair da sala</button></div>
      </main>
    );
  }

  // playing | paused
  if (!me.eligible) return <Wait icon={<Clock size={36} />} title="Aguarde a próxima rodada"><p>Você entrou com a rodada em andamento. Poderá jogar a partir do próximo nível, sem pontos retroativos.</p><div className="dh-row"><button type="button" className="dh-btn danger" onClick={() => game.leave()}><LogOut size={16} /> Sair da sala</button></div></Wait>;
  if (me.result) return (
    <main className="dh-stage"><Result v={v} />
      <p className="dh-muted center">Aguardando os demais jogadores ou o professor… ({v.progress.found}/{v.progress.of} já encontraram)</p>
      <p className="dh-tip"><Info size={15} /> Compare o que você abriu com os rótulos do nome: tipo, setor, ano e versão ajudam a eliminar as cópias.</p></main>
  );
  const c = v.challenge;
  return (
    <main className="dh-stage play">
      {v.phase === 'paused' && <div className="dh-pause" role="alert"><h1>Partida pausada</h1><p>O professor pausou o jogo. O cronômetro está parado.</p></div>}
      <header className="dh-playbar">
        <div><span className="dh-tag">Rodada {v.level} de {v.totalLevels} · {c.difficulty}</span><h1>Encontre o documento</h1><p>A situação-problema já foi exibida. Explore as pastas e confira os nomes dos arquivos.</p></div>
        <div className="dh-play-metrics">
          <span className={`dh-chip ${timer.remainingMs < 15000 ? 'low' : ''}`} role="timer" aria-label="Tempo restante" title="Tempo restante"><Hourglass size={16} />{fmtClock(timer.remainingMs)}</span>
          <span className="dh-chip" aria-label="Seu tempo de procura" title="Seu tempo de procura"><Clock size={16} />{fmtSeconds(timer.elapsedMs)}</span>
          <span className={`dh-chip err ${me.errors ? 'has' : ''}`} aria-label={`${me.errors} erros`} title="Erros"><CircleAlert size={16} />{me.errors}</span>
          <button type="button" className="dh-btn ghost" onClick={leaveRoom} aria-label="Sair da sala"><LogOut size={16} /> Sair</button>
        </div>
      </header>
      {game.tree?.level === v.level
        ? <Explorer root={game.tree.root} onOpenFile={openFile} disabled={v.phase === 'paused'} selectedId={doc?.file.id} side={doc && <PreviewPane file={doc.file} path={doc.path} verdict={doc.verdict} onClose={() => setDoc(null)} />} />
        : <p className="dh-muted center">Carregando o arquivo da empresa…</p>}
    </main>
  );
}
