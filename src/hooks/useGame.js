import { useCallback, useEffect, useRef, useState } from 'react';
import { socket, emitAck, session } from '../services/socket.js';

export function useGame() {
  const [connected, setConnected] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [sess, setSess] = useState(() => session.load());
  const [view, setView] = useState(null);
  const [tree, setTree] = useState(null);
  const [notice, setNotice] = useState('');
  const [ended, setEnded] = useState(null); // 'closed' | 'kicked'
  const sessRef = useRef(sess);
  const stamp = useRef(0);
  const noticeTimer = useRef(null);
  sessRef.current = sess;

  const toast = useCallback((m) => { setNotice(m); clearTimeout(noticeTimer.current); noticeTimer.current = setTimeout(() => setNotice(''), 4000); }, []);

  const resume = useCallback(async () => {
    const s = sessRef.current; if (!s) return;
    const res = s.role === 'host' ? await emitAck('host:resume', { code: s.code, hostToken: s.hostToken }) : await emitAck('player:resume', { code: s.code, playerId: s.playerId, token: s.token });
    if (res.ok) { stamp.current = performance.now(); setView(res.view); return; }
    if (['auth', 'not_found'].includes(res.code)) { session.clear(); setSess(null); setView(null); setTree(null); toast('Sua sessão anterior não está mais disponível.'); }
  }, [toast]);

  useEffect(() => {
    const onConnect = () => { setConnected(true); setAttempts(0); resume(); };
    const onDisc = () => setConnected(false);
    const onState = (v) => { stamp.current = performance.now(); setView(v); };
    const onTree = (t) => setTree(t);
    const onEnd = (kind) => (code) => {
      // O 'closed' carrega o PIN da sala encerrada: se já estamos em outra sala
      // (ex.: o professor criou uma nova partida logo após encerrar), ignore.
      if (code && sessRef.current && sessRef.current.code !== code) return;
      setEnded(kind); session.clear(); setSess(null);
    };
    const onAttempt = (n) => setAttempts(n);
    const closed = onEnd('closed'); const kicked = onEnd('kicked');
    socket.on('connect', onConnect); socket.on('disconnect', onDisc); socket.on('state', onState); socket.on('tree', onTree);
    socket.on('closed', closed); socket.on('kicked', kicked); socket.io.on('reconnect_attempt', onAttempt);
    socket.connect();
    return () => { socket.off('connect', onConnect); socket.off('disconnect', onDisc); socket.off('state', onState); socket.off('tree', onTree); socket.off('closed', closed); socket.off('kicked', kicked); socket.io.off('reconnect_attempt', onAttempt); socket.disconnect(); };
  }, [resume]);

  const createRoom = useCallback(async () => {
    const r = await emitAck('host:create');
    if (!r.ok) { toast(r.error); return r; }
    const s = { role: 'host', code: r.code, hostToken: r.hostToken }; session.save(s); setSess(s); stamp.current = performance.now(); setView(r.view); setEnded(null);
    return r;
  }, [toast]);

  const join = useCallback(async (code, nick, avatar) => {
    const r = await emitAck('player:join', { code, nick, avatar });
    if (!r.ok) return r;
    const s = { role: 'player', code: r.code, playerId: r.playerId, token: r.token, nick }; session.save(s); setSess(s); stamp.current = performance.now(); setView(r.view); setEnded(null);
    return r;
  }, []);

  const hostAction = useCallback(async (action, arg) => { const r = await emitAck('host:action', { action, arg }); if (!r.ok) toast(r.error); return r; }, [toast]);
  const openDoc = useCallback((fileId) => emitAck('doc:open', { fileId }), []);
  // Sair da sala: avisa o servidor (o jogador é removido e a rodada é liberada)
  // e volta ao início sem derrubar a conexão — dá para criar outra partida na hora.
  const leave = useCallback(async () => {
    const s = sessRef.current;
    if (s?.role === 'player') { try { await emitAck('player:leave'); } catch { /* sair localmente mesmo sem resposta */ } }
    session.clear(); setSess(null); setView(null); setTree(null); setEnded(null);
  }, []);
  // Encerrar a sala atual e criar outra em seguida (professor, tela final).
  const newGame = useCallback(async () => {
    await hostAction('close');
    await leave();
    return createRoom();
  }, [hostAction, leave, createRoom]);

  // Modo teste com bots (sandbox): cria a sala de teste e controla os bots.
  const createSandbox = useCallback(async (params) => {
    const r = await emitAck('sandbox:create', params || {});
    if (!r.ok) { toast(r.error); return r; }
    const s = { role: 'host', code: r.code, hostToken: r.hostToken }; session.save(s); setSess(s); stamp.current = performance.now(); setView(r.view); setEnded(null);
    return r;
  }, [toast]);
  const sandboxAction = useCallback(async (action, arg) => { const r = await emitAck('sandbox:action', { action, arg }); if (!r.ok) toast(r.error); return r; }, [toast]);

  return { connected, attempts, sess, view, tree, stamp, notice, ended, toast, createRoom, join, hostAction, openDoc, leave, newGame, createSandbox, sandboxAction };
}

// Cronômetro local ancorado no instante oficial enviado pelo servidor.
export function useTimer(view, stamp) {
  const [, force] = useState(0);
  const phase = view?.phase;
  useEffect(() => {
    if (!['question', 'countdown', 'playing'].includes(phase)) return undefined;
    const id = setInterval(() => force((n) => n + 1), 100);
    return () => clearInterval(id);
  }, [phase]);
  if (!view) return { elapsedMs: 0, remainingMs: 0, countdownMs: 0, questionRemainingMs: 0 };
  const t = view.timer; const drift = performance.now() - stamp.current;
  if (phase === 'question') return { elapsedMs: 0, remainingMs: t.limitMs, countdownMs: 0, questionRemainingMs: Math.max(0, t.questionRemainingMs - drift) };
  if (phase === 'countdown') return { elapsedMs: 0, remainingMs: t.limitMs, countdownMs: Math.max(0, t.countdownMs - drift), questionRemainingMs: 0 };
  if (phase === 'playing') { const el = t.elapsedMs + drift; return { elapsedMs: el, remainingMs: Math.max(0, t.limitMs - el), countdownMs: 0, questionRemainingMs: 0 }; }
  return { elapsedMs: t.elapsedMs, remainingMs: t.remainingMs, countdownMs: 0, questionRemainingMs: 0 };
}
