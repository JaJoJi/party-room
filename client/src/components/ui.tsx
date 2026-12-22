import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { GameView, PublicPlayer, RoomView, Topic } from '@party/shared';
import type { ConnStatus } from '../lib/socket.ts';
import { setLang, t, tx, useLang } from '../lib/i18n.ts';
import { asset } from '../lib/server.ts';

export function Logo() {
  return (
    <Link to="/" className="logo" aria-label={t('Party Room home')}>
      <span className="mark">🎉</span>
      <span>Party Room</span>
    </Link>
  );
}

export function Spinner({ small }: { small?: boolean }) {
  return <div className={`spinner${small ? ' sm' : ''}`} role="status" aria-label={t('Loading')} />;
}

/** EN / ไทย switch. Each device keeps its own language. */
export function LangToggle() {
  const lang = useLang();
  return (
    <div className="lang-toggle" role="group" aria-label="Language / ภาษา">
      <button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>
        EN
      </button>
      <button type="button" aria-pressed={lang === 'th'} onClick={() => setLang('th')}>
        ไทย
      </button>
    </div>
  );
}

export function Loading({ label }: { label?: string }) {
  return (
    <div className="center-screen">
      <div className="stack" style={{ alignItems: 'center' }}>
        <Spinner />
        <p className="muted">{label ?? t('Loading…')}</p>
      </div>
    </div>
  );
}

export function ErrorScreen({ title, message, action }: { title: string; message?: string; action?: ReactNode }) {
  return (
    <div className="center-screen">
      <div className="stack" style={{ alignItems: 'center', maxWidth: 420 }}>
        <div style={{ fontSize: 56 }}>😵</div>
        <h2>{title}</h2>
        {message && <p className="muted">{tx(message)}</p>}
        {action ?? (
          <Link to="/" className="btn primary">
            {t('Back home')}
          </Link>
        )}
      </div>
    </div>
  );
}

export function ErrorBox({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <div className="error-box" role="alert">
      {typeof children === 'string' ? tx(children) : children}
    </div>
  );
}

export function Empty({ emoji, children }: { emoji: string; children: ReactNode }) {
  return (
    <div className="empty">
      <span className="big">{emoji}</span>
      {children}
    </div>
  );
}

export function ConnBanner({ conn }: { conn: ConnStatus }) {
  const [show, setShow] = useState(false);
  // Don't flash the banner during the first connect.
  useEffect(() => {
    if (conn === 'connected') return setShow(false);
    const t = setTimeout(() => setShow(true), 1200);
    return () => clearTimeout(t);
  }, [conn]);
  if (!show || conn === 'connected') return null;
  return (
    <div className={`conn-banner ${conn}`} role="status">
      {conn === 'offline' ? t('📡 Connection lost. Reconnecting…') : t('🔄 Reconnecting…')}
    </div>
  );
}

export function Avatar({
  p,
  size,
  showStatus,
}: {
  p?: (Pick<PublicPlayer, 'emoji' | 'color' | 'connected'> & { avatar?: string }) | null;
  size?: 'sm' | 'lg' | 'xl';
  showStatus?: boolean;
}) {
  const off = p && !p.connected;
  return (
    <span className={`avatar ${size ?? ''} ${off ? 'off' : ''}`} style={{ ['--c' as string]: p?.color ?? '#555' }} aria-hidden>
      {p?.avatar ? <img src={asset(p.avatar)} alt="" loading="lazy" decoding="async" /> : (p?.emoji ?? '👻')}
      {showStatus && p?.connected && <i className="dot" />}
    </span>
  );
}

export interface PlayerInfo {
  id: string;
  name: string;
  emoji: string;
  color: string;
  connected: boolean;
  avatar?: string;
}

/** Looks up players by id, falling back to the game's name snapshot for players who left. */
export function usePlayerLookup(room: RoomView, game?: GameView | null) {
  return useMemo(() => {
    const map = new Map(room.players.map((p) => [p.id, p]));
    return (id: string): PlayerInfo => {
      const p = map.get(id);
      if (p) return p;
      return { id, name: game?.names[id] ? t('{name} (left)', { name: game.names[id] }) : t('Someone'), emoji: '👻', color: '#555', connected: false };
    };
  }, [room.players, game?.names]);
}

export function Name({ p }: { p: PlayerInfo }) {
  return (
    <span className="row" style={{ gap: 8, display: 'inline-flex', minWidth: 0 }}>
      <Avatar p={p} size="sm" />
      <b style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</b>
    </span>
  );
}

export function TopicCard({ topic, kicker, accent }: { topic: Topic | null | undefined; kicker?: ReactNode; accent?: string }) {
  if (!topic) return null;
  const imgs = topic.images ?? [];
  return (
    <div className="topic" style={accent ? { ['--accent' as string]: accent } : undefined}>
      {kicker && <div className="kicker" style={{ marginBottom: 8 }}>{kicker}</div>}
      <div className="q">{topic.text}</div>
      {topic.description && <p className="desc">{topic.description}</p>}
      {imgs.length > 0 && (
        <div className={`topic-images ${imgs.length === 1 ? 'one' : ''}`}>
          {imgs.map((src) => (
            <img key={src} src={asset(src)} alt="" loading="lazy" decoding="async" />
          ))}
        </div>
      )}
    </div>
  );
}

export function Progress({ done, total, label }: { done: number; total: number; label?: string }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="stack tight">
      <div className="row between small">
        <span className="muted">{label ?? t('Submitted')}</span>
        <b>
          {done}/{total}
        </b>
      </div>
      <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
        <i style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Who has / hasn't submitted for the current step, by name only (never what they submitted). */
export function StatusStrip({ view, lookup }: { view: GameView; lookup: (id: string) => PlayerInfo }) {
  if (!view.expected.length) return null;
  return (
    <div className="stack tight">
      <Progress done={view.expected.filter((id) => view.submitted.includes(id)).length} total={view.expected.length} />
      <div className="status-strip">
        {view.expected.map((id) => {
          const p = lookup(id);
          const done = view.submitted.includes(id);
          return (
            <span key={id} className={`p ${done ? 'done' : 'wait'}`}>
              <Avatar p={p} size="sm" />
              {p.name}
              {done ? ' ✅' : p.connected ? ' …' : ' 📵'}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export function PickGrid({
  ids,
  lookup,
  selected,
  disabled,
  onPick,
}: {
  ids: string[];
  lookup: (id: string) => PlayerInfo;
  selected?: string | null;
  disabled?: (id: string) => boolean;
  onPick: (id: string) => void;
}) {
  return (
    <div className="pick-grid">
      {ids.map((id) => {
        const p = lookup(id);
        return (
          <button
            key={id}
            type="button"
            className={`pick ${selected === id ? 'on' : ''}`}
            disabled={disabled?.(id)}
            onClick={() => onPick(id)}
            aria-pressed={selected === id}
          >
            <Avatar p={p} size="lg" />
            <span>{p.name}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Countdown({ deadline }: { deadline?: number | null }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!deadline) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [deadline]);
  if (!deadline) return null;
  const left = Math.max(0, Math.ceil((deadline - now) / 1000));
  return (
    <span className={`timer ${left <= 10 ? 'low' : ''}`} aria-live="polite">
      ⏱ {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
    </span>
  );
}

export function Confetti({ emojis = ['🎉', '✨', '🎊', '⭐', '💥'] }: { emojis?: string[] }) {
  const bits = useMemo(
    () =>
      Array.from({ length: 28 }, (_, i) => ({
        e: emojis[i % emojis.length],
        left: Math.random() * 100,
        delay: Math.random() * 0.8,
        dur: 2.2 + Math.random() * 1.6,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  return (
    <div className="confetti" aria-hidden>
      {bits.map((b, i) => (
        <i key={i} style={{ left: `${b.left}%`, animationDelay: `${b.delay}s`, animationDuration: `${b.dur}s` }}>
          {b.e}
        </i>
      ))}
    </div>
  );
}

export function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle">
      <span className="stack tight" style={{ gap: 2 }}>
        <b>{label}</b>
        {hint && <span className="muted small">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="row between" style={{ marginBottom: 14 }}>
          <h3>{title}</h3>
          <button className="btn icon ghost" onClick={onClose} aria-label={t('Close')}>
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Scoreboard of points from a finished game (or room totals). */
export function Scoreboard({ points, lookup, title }: { points: Record<string, number>; lookup: (id: string) => PlayerInfo; title?: string }) {
  const rows = Object.entries(points).sort((a, b) => b[1] - a[1]);
  if (!rows.length) return null;
  const top = rows[0][1];
  return (
    <div className="stack tight">
      {title && <h3>{title}</h3>}
      <div className="scoreboard">
        {rows.map(([id, pts], i) => (
          <div key={id} className={`score-row ${pts === top && top > 0 ? 'first' : ''}`} style={{ animationDelay: `${i * 70}ms` }}>
            <span className="rank">{pts === top && top > 0 ? '👑' : i + 1}</span>
            <Name p={lookup(id)} />
            <span className="pts">{pts}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
