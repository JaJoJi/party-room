import { useCallback, useState, type ReactNode } from 'react';
import { GAME_META, type Ack, type GameConfig, type GameView, type RoomView, type Tally } from '@party/shared';
import { Avatar, ErrorBox, Scoreboard, StatusStrip, type PlayerInfo } from '../components/ui.tsx';
import { t as tr } from '../lib/i18n.ts';

export type Act = (action: Record<string, unknown>) => Promise<Ack>;
export type Lookup = (id: string) => PlayerInfo;

export interface PlayerProps<D> {
  view: GameView<D>;
  room: RoomView;
  me: string;
  act: Act;
  lookup: Lookup;
}

export interface ScreenProps<D> {
  view: GameView<D>;
  room: RoomView;
  lookup: Lookup;
}

export interface ConfigProps {
  config: GameConfig;
  set: (patch: Partial<GameConfig>) => void;
}

/** Wraps an action with busy + error state; double taps are ignored while a request is in flight. */
export function useSubmit(act: Act) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = useCallback(
    async (action: Record<string, unknown>) => {
      if (busy) return false;
      setBusy(true);
      setError(null);
      const r = await act(action);
      setBusy(false);
      if (!r.ok) setError(r.error);
      return r.ok;
    },
    [act, busy],
  );
  return { send, busy, error, setError };
}

export function RoundKicker({ view, label }: { view: GameView; label?: string }) {
  const meta = GAME_META[view.id];
  return (
    <span className="kicker">
      {meta.emoji} {label ?? tr(meta.name)}
      {view.rounds > 1 && view.phase !== 'final' && (
        <>
          {' '}
          · {view.round + 1}/{view.rounds}
        </>
      )}
    </span>
  );
}

export function Waiting({ view, lookup, children }: { view: GameView; lookup: Lookup; children?: ReactNode }) {
  return (
    <div className="card flat stack center" style={{ alignItems: 'center' }}>
      <div style={{ fontSize: 44 }}>✅</div>
      <h3>{children ?? tr('Locked in!')}</h3>
      <p className="muted">{tr('Waiting for the others. You can still change your answer until everyone is in.')}</p>
      <div style={{ width: '100%', textAlign: 'left' }}>
        <StatusStrip view={view} lookup={lookup} />
      </div>
    </div>
  );
}

export function LookUp({ text }: { text?: string }) {
  return (
    <div className="card flat center stack" style={{ alignItems: 'center' }}>
      <div style={{ fontSize: 44 }}>📺</div>
      <h3>{text ?? tr('Look at the big screen 👀')}</h3>
    </div>
  );
}

export function TallyBars({ tally, total, winners, lookup }: { tally: Tally[]; total: number; winners: string[]; lookup: Lookup }) {
  const max = Math.max(1, ...tally.map((t) => t.count));
  return (
    <div className="stack tight">
      {tally.map((t, i) => {
        const p = lookup(t.id);
        return (
          <div key={t.id} className={`stack tight ${winners.includes(t.id) ? 'win' : ''}`} style={{ gap: 4 }}>
            <div className={`bar-row ${winners.includes(t.id) ? 'win' : ''}`}>
              <Avatar p={p} size="sm" />
              <div className="bar" aria-label={tr('{name}: {n} of {total}', { name: p.name, n: t.count, total })}>
                <i style={{ width: `${(t.count / max) * 100}%`, animationDelay: `${i * 80}ms`, opacity: t.count ? 1 : 0 }} />
                <b style={{ position: 'relative', padding: '0 10px', lineHeight: '34px' }}>{p.name}</b>
              </div>
              <span className="count">{t.count}</span>
            </div>
            {t.voters && t.voters.length > 0 && (
              <span className="muted small" style={{ paddingLeft: 44 }}>
                ← {t.voters.map((v) => lookup(v).name).join(', ')}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function Winners({ ids, lookup, title }: { ids: string[]; lookup: Lookup; title: string }) {
  if (!ids.length) return <h2 className="center">{tr('Nobody voted 🤷')}</h2>;
  return (
    <div className="winner stack" style={{ alignItems: 'center' }}>
      <div className="crown">👑</div>
      <div className="row wrap" style={{ justifyContent: 'center', gap: 16 }}>
        {ids.map((id) => (
          <div key={id} className="stack tight" style={{ alignItems: 'center' }}>
            <Avatar p={lookup(id)} size="xl" />
            <div className="name">{lookup(id).name}</div>
          </div>
        ))}
      </div>
      <p className="muted">{ids.length > 1 ? `${tr('It’s a tie!')} ${title}` : title}</p>
    </div>
  );
}

export function GamePoints({ view, lookup, title }: { view: GameView; lookup: Lookup; title?: string }) {
  const pts = { ...Object.fromEntries(Object.keys(view.names).map((id) => [id, 0])), ...view.points };
  if (!Object.keys(view.points).length) return null;
  return <Scoreboard points={pts} lookup={lookup} title={title ?? tr('Points this game')} />;
}

export function Err({ error }: { error: string | null }) {
  return <ErrorBox>{error}</ErrorBox>;
}
