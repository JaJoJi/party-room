import type { WyrData } from '@party/shared';
import { Avatar, Confetti, StatusStrip, Toggle } from '../components/ui.tsx';
import { t } from '../lib/i18n.ts';
import { asset } from '../lib/server.ts';
import { Err, RoundKicker, Waiting, useSubmit, type ConfigProps, type Lookup, type PlayerProps, type ScreenProps } from './common.tsx';

function Options({
  d,
  onPick,
  disabled,
  lookup,
}: {
  d: WyrData;
  onPick?: (c: 'a' | 'b') => void;
  disabled?: boolean;
  lookup: Lookup;
}) {
  const it = d.item!;
  const r = d.result;
  const total = r ? r.a + r.b : 0;
  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);
  const opt = (k: 'a' | 'b') => {
    const text = k === 'a' ? it.a : it.b;
    const img = k === 'a' ? it.aImage : it.bImage;
    const voters = k === 'a' ? r?.aVoters : r?.bVoters;
    const win = r && (k === 'a' ? r.a > r.b : r.b > r.a);
    return (
      <button
        type="button"
        className={`wyr-opt ${k} ${d.myChoice === k ? 'on' : ''}`}
        onClick={() => onPick?.(k)}
        disabled={disabled || !onPick}
        aria-pressed={d.myChoice === k}
        style={win ? { borderColor: 'var(--yellow)' } : undefined}
      >
        {img && <img src={asset(img)} alt="" />}
        <span>{text}</span>
        {r && (
          <>
            <span className="pct" style={{ animation: 'pop .5s ease' }}>
              {pct(k === 'a' ? r.a : r.b)}%
            </span>
            {voters && voters.length > 0 && (
              <span className="row wrap" style={{ justifyContent: 'center', gap: 4 }}>
                {voters.map((v) => (
                  <span key={v} title={lookup(v).name}>
                    <Avatar p={lookup(v)} size="sm" />
                  </span>
                ))}
              </span>
            )}
          </>
        )}
        {d.myChoice === k && !r && <span className="badge green">{t('Your pick')}</span>}
      </button>
    );
  };
  return (
    <div className="wyr-options">
      {opt('a')}
      {opt('b')}
    </div>
  );
}

export function WyrPlayer({ view, act, lookup }: PlayerProps<WyrData>) {
  const d = view.data;
  const { send, busy, error } = useSubmit(act);
  if (view.phase === 'final') return <WyrFinal d={d} />;
  if (!d.item) return null;
  return (
    <div className="stack">
      <RoundKicker view={view} />
      <h2 className="center">{t(d.item.text || 'Would you rather…')}</h2>
      {d.item.description && <p className="center muted">{d.item.description}</p>}
      <Options d={d} lookup={lookup} disabled={busy || view.phase !== 'vote'} onPick={view.phase === 'vote' ? (c) => send({ type: 'choose', choice: c }) : undefined} />
      <Err error={error} />
      {view.phase === 'vote' && d.myChoice && <Waiting view={view} lookup={lookup} />}
    </div>
  );
}

export function WyrScreen({ view, lookup }: ScreenProps<WyrData>) {
  const d = view.data;
  if (view.phase === 'final') return <WyrFinal d={d} />;
  if (!d.item) return null;
  return (
    <div className="stack loose">
      <RoundKicker view={view} />
      <h1 className="center">{t(d.item.text || 'Would you rather…')}</h1>
      {view.phase === 'reveal' && <Confetti emojis={['⚖️', '✨']} />}
      <Options d={d} lookup={lookup} />
      {view.phase === 'vote' && <StatusStrip view={view} lookup={lookup} />}
    </div>
  );
}

function WyrFinal({ d }: { d: WyrData }) {
  return (
    <div className="stack loose">
      <h2 className="center">{t('🏁 How the group split')}</h2>
      {(d.summary ?? []).map((s, i) => {
        const total = s.aCount + s.bCount || 1;
        return (
          <div key={i} className="card flat stack tight">
            <div className="row between wrap small">
              <b>{s.a}</b>
              <b>{s.b}</b>
            </div>
            <div className="progress" style={{ height: 18, display: 'flex' }}>
              <i style={{ width: `${(s.aCount / total) * 100}%`, background: 'var(--pink)', borderRadius: 0 }} />
              <i style={{ width: `${(s.bCount / total) * 100}%`, background: 'var(--cyan)', borderRadius: 0 }} />
            </div>
            <div className="row between small muted">
              <span>{s.aCount}</span>
              <span>{s.bCount}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function WyrConfig({ config, set }: ConfigProps) {
  return (
    <div>
      <Toggle label={t('Anonymous')} hint={t('Hide who picked which side')} checked={!!config.anonymous} onChange={(anonymous) => set({ anonymous })} />
      <Toggle label={t('Shuffle questions')} checked={!!config.shuffle} onChange={(shuffle) => set({ shuffle })} />
    </div>
  );
}

export const wyrNext = (phase: string, last: boolean) => (phase === 'vote' ? 'Reveal split' : phase === 'reveal' ? (last ? 'Summary' : 'Next dilemma') : null);
