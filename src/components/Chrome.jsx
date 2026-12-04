import { useEffect, useState } from 'react';
import { Contrast, Maximize2, Menu, Minus, Palette, Plus, X, Zap } from 'lucide-react';

const KEY = 'drive-hunt-ged.a11y';
export const THEMES = [['amoled', 'AMOLED', '#000000'], ['fosco', 'Fosco claro', '#e8e2d9'], ['lavanda', 'Lavanda', '#6d5df0'], ['oceano', 'Oceano', '#0f86c9'], ['menta', 'Menta', '#14996f'], ['por-do-sol', 'Pôr do sol', '#e5566d'], ['noite', 'Noite', '#1e1b30']];
export function useA11y() {
  const base = { scale: 1, contrast: false, calm: false, big: false, theme: 'amoled' };
  const [s, setS] = useState(() => { try { return { ...base, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return base; } });
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ } }, [s]);
  return [s, setS];
}

// Cabeçalho sem barra: cor (esquerda) · PIN (centro) · conexão e menu (direita).
export function TopBar({ connected, attempts, code, a11y, setA11y }) {
  const [panel, setPanel] = useState(null); // 'theme' | 'a11y' | null
  const toggle = (k) => setPanel((p) => (p === k ? null : k));
  const Row = ({ on, set, icon, label }) => <button type="button" className={`dh-toggle ${on ? 'on' : ''}`} aria-pressed={on} onClick={set}>{icon}{label}<span>{on ? 'Ativado' : 'Desativado'}</span></button>;
  return (
    <header className="dh-top3">
      <div className="dh-top-l">
        <button type="button" className="dh-roundbtn" onClick={() => toggle('theme')} aria-label="Tema de cores" aria-expanded={panel === 'theme'}><Palette size={19} /></button>
        {panel === 'theme' && (
          <div className="dh-pop left" role="dialog" aria-label="Escolher tema">
            <div className="dh-themes">{THEMES.map(([id, name, c]) => <button key={id} type="button" className="dh-swatch" style={{ background: c }} aria-pressed={a11y.theme === id} aria-label={`Tema ${name}`} title={name} onClick={() => { setA11y((v) => ({ ...v, theme: id })); setPanel(null); }} />)}</div>
          </div>
        )}
      </div>
      <div className="dh-top-c">{code && <span className="dh-pinpill" aria-label={`PIN da sala ${code}`}>PIN <b>{code}</b></span>}</div>
      <div className="dh-top-r">
        <span className={`dh-connpill ${connected ? 'on' : ''}`} role="status" aria-live="polite" title={connected ? 'Conectado' : 'Reconectando'}><i className="dot" /><span>{connected ? 'Conectado' : attempts ? `Reconectando (${attempts})` : 'Conectando…'}</span></span>
        <button type="button" className="dh-roundbtn" onClick={() => toggle('a11y')} aria-label="Menu e acessibilidade" aria-expanded={panel === 'a11y'}><Menu size={19} /></button>
        {panel === 'a11y' && (
          <div className="dh-pop right dh-a11y" role="dialog" aria-label="Opções de acessibilidade">
            <div className="dh-a11y-head"><strong>Acessibilidade</strong><button type="button" className="dh-x" onClick={() => setPanel(null)} aria-label="Fechar"><X size={16} /></button></div>
            <div className="dh-size"><span>Tamanho do texto</span>
              <button type="button" onClick={() => setA11y((v) => ({ ...v, scale: Math.max(0.9, +(v.scale - 0.1).toFixed(2)) }))} aria-label="Diminuir texto"><Minus size={15} /></button>
              <b>{Math.round(a11y.scale * 100)}%</b>
              <button type="button" onClick={() => setA11y((v) => ({ ...v, scale: Math.min(1.5, +(v.scale + 0.1).toFixed(2)) }))} aria-label="Aumentar texto"><Plus size={15} /></button></div>
            <Row on={a11y.contrast} set={() => setA11y((v) => ({ ...v, contrast: !v.contrast }))} icon={<Contrast size={16} />} label="Alto contraste" />
            <Row on={a11y.calm} set={() => setA11y((v) => ({ ...v, calm: !v.calm }))} icon={<Zap size={16} />} label="Reduzir animações" />
            <Row on={a11y.big} set={() => setA11y((v) => ({ ...v, big: !v.big }))} icon={<Maximize2 size={16} />} label="Botões ampliados" />
          </div>
        )}
      </div>
    </header>
  );
}
