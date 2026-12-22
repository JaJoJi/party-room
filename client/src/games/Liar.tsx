import { useState } from 'react';
import type { LiarData } from '@party/shared';
import { Avatar, Confetti, PickGrid, StatusStrip, Toggle, TopicCard } from '../components/ui.tsx';
import { t as tr } from '../lib/i18n.ts';
import { asset } from '../lib/server.ts';
import { Err, GamePoints, LookUp, RoundKicker, TallyBars, Waiting, useSubmit, type ConfigProps, type Lookup, type PlayerProps, type ScreenProps } from './common.tsx';

function SecretCard({ card, onSeen, seen }: { card: NonNullable<LiarData['card']>; onSeen: () => void; seen: boolean }) {
  const [flipped, setFlipped] = useState(false);
  const liar = card.isLiar === true;
  const reveal = () => {
    setFlipped(true);
    if (!seen) onSeen();
  };
  return (
    <div className={`secret-card ${flipped ? 'flipped' : ''}`}>
      <div className="secret-inner">
        <div
          role="button"
          tabIndex={0}
          className="secret-face secret-front"
          onClick={reveal}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && reveal()}
          aria-label={tr('Reveal your secret card')}
        >
          <div style={{ fontSize: 56 }}>🃏</div>
          <h2>{tr('Tap to reveal your card')}</h2>
          <p className="muted">{tr('Keep your screen hidden from the others!')}</p>
        </div>
        <div className={`secret-face secret-back ${liar ? 'liar' : ''}`} onClick={() => setFlipped(false)}>
          <span className="kicker">{liar ? tr('🤫 Secret role') : tr('Your question')}</span>
          <h2 style={{ fontSize: liar ? 24 : 26 }}>{liar ? tr(card.text) : card.text}</h2>
          {card.description && <p className="muted">{card.description}</p>}
          {card.images && card.images.length > 0 && (
            <div className="topic-images one">
              {card.images.map((src) => (
                <img key={src} src={asset(src)} alt="" />
              ))}
            </div>
          )}
          <p className="muted small">{tr('Tap to hide')}</p>
        </div>
      </div>
    </div>
  );
}

function SpeakingOrder({ order, lookup }: { order: string[]; lookup: Lookup }) {
  return (
    <ol className="stack tight" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
      {order.map((id, i) => (
        <li key={id} className="score-row" style={{ animationDelay: `${i * 60}ms` }}>
          <span className="rank">{i + 1}</span>
          <Avatar p={lookup(id)} size="sm" />
          <b>{lookup(id).name}</b>
        </li>
      ))}
    </ol>
  );
}

export function LiarPlayer({ view, me, act, lookup }: PlayerProps<LiarData>) {
  const d = view.data;
  const { send, busy, error } = useSubmit(act);
  const seen = view.submitted.includes(me);

  if (view.phase === 'final') return <LiarFinal view={view} lookup={lookup} />;

  if (view.phase === 'reveal' && d.result) {
    const r = d.result;
    const iAmLiar = r.liar === me;
    const gained = r.gained[me] ?? 0;
    return (
      <div className="stack">
        <div className="card glow center stack" style={{ alignItems: 'center', ['--accent' as string]: iAmLiar ? 'var(--pink)' : 'var(--purple)' }}>
          {(iAmLiar ? !r.caught : gained > 0) && <Confetti />}
          <span className="kicker">{tr('The liar was')}</span>
          <Avatar p={lookup(r.liar)} size="xl" />
          <h2>{iAmLiar ? tr('You! 😈') : lookup(r.liar).name}</h2>
          <p>
            {iAmLiar
              ? r.caught
                ? tr('They caught you 😬')
                : tr('You got away with it! +2')
              : gained
                ? tr('You spotted them! +1')
                : tr('You got fooled 🙃')}
          </p>
        </div>
        <LookUp text={tr('Full results on the big screen')} />
      </div>
    );
  }

  return (
    <div className="stack">
      <RoundKicker view={view} />
      {d.card ? (
        <SecretCard key={view.round} card={d.card} seen={seen} onSeen={() => send({ type: 'seen' })} />
      ) : (
        <div className="card center">{tr('You’re watching this round.')}</div>
      )}
      <Err error={error} />
      {view.phase === 'brief' && seen && <Waiting view={view} lookup={lookup}>{tr('Got it! Waiting for everyone to read their card')}</Waiting>}
      {view.phase === 'discuss' && (
        <div className="card stack">
          <h3>{tr('🎤 Take turns answering out loud')}</h3>
          <p className="muted small">{tr('In this order. Tap your card above to peek again.')}</p>
          <SpeakingOrder order={d.order} lookup={lookup} />
        </div>
      )}
      {view.phase === 'vote' && (
        <div className="stack">
          <h3 className="center">{tr('🕵️ Who is the liar?')}</h3>
          <PickGrid ids={d.candidates} lookup={lookup} selected={d.myVote} disabled={(id) => busy || id === me} onPick={(id) => send({ type: 'vote', target: id })} />
          {d.myVote && <Waiting view={view} lookup={lookup}>{tr('You accused {name}', { name: lookup(d.myVote).name })}</Waiting>}
        </div>
      )}
    </div>
  );
}

export function LiarScreen({ view, lookup }: ScreenProps<LiarData>) {
  const d = view.data;
  if (view.phase === 'final') return <LiarFinal view={view} lookup={lookup} />;
  if (view.phase === 'reveal' && d.result) {
    const r = d.result;
    return (
      <div className="stack loose">
        <RoundKicker view={view} />
        <div className="winner stack" style={{ alignItems: 'center' }}>
          <Confetti emojis={r.caught ? ['🕵️', '🎯', '✅'] : ['😈', '🤫', '🎭']} />
          <span className="kicker">{tr('The liar was')}</span>
          <Avatar p={lookup(r.liar)} size="xl" />
          <div className="name">{lookup(r.liar).name}</div>
          <h2>{r.caught ? tr('Caught red-handed! 🎯') : tr('Got away with it! 😈')}</h2>
        </div>
        <div className="screen-grid">
          <div className="stack">
            <TopicCard topic={{ text: r.question }} kicker={tr('Everyone else got')} accent="var(--purple)" />
            {r.liarText ? (
              <TopicCard topic={{ text: r.liarText }} kicker={tr('The liar secretly got')} accent="var(--pink)" />
            ) : (
              <p className="muted center">{tr('The liar didn’t know the question and had to bluff.')}</p>
            )}
          </div>
          <div className="card stack">
            <h3>{tr('Votes')}</h3>
            <TallyBars tally={r.tally} total={r.tally.reduce((a, t) => a + t.count, 0)} winners={[r.liar]} lookup={lookup} />
          </div>
        </div>
        <GamePoints view={view} lookup={lookup} title={tr('Scores so far')} />
      </div>
    );
  }
  return (
    <div className="stack loose">
      <RoundKicker view={view} />
      {view.phase === 'brief' && (
        <div className="stack center" style={{ alignItems: 'center' }}>
          <div style={{ fontSize: 80 }}>🃏</div>
          <h1>{tr('Check your secret card')}</h1>
          <p className="muted">
            {d.mode === 'different' ? tr('One of you is the liar and doesn’t even know it. Don’t show your phone!') : tr('One of you is the liar. Don’t show your phone!')}
          </p>
          <div style={{ width: '100%', maxWidth: 800 }}>
            <StatusStrip view={view} lookup={lookup} />
          </div>
        </div>
      )}
      {view.phase === 'discuss' && (
        <div className="screen-grid">
          <div className="stack">
            <h1>{tr('🎤 Answer out loud')}</h1>
            <p className="muted">{tr('Everyone answers their card in this order. Listen carefully: whose story doesn’t fit?')}</p>
          </div>
          <div className="card">
            <SpeakingOrder order={d.order} lookup={lookup} />
          </div>
        </div>
      )}
      {view.phase === 'vote' && (
        <div className="stack center" style={{ alignItems: 'center' }}>
          <div style={{ fontSize: 80 }}>🕵️</div>
          <h1>{tr('Vote for the liar')}</h1>
          <p className="muted">{tr('📱 On your phone')}</p>
          <div style={{ width: '100%', maxWidth: 800 }}>
            <StatusStrip view={view} lookup={lookup} />
          </div>
        </div>
      )}
    </div>
  );
}

function LiarFinal({ view, lookup }: { view: PlayerProps<LiarData>['view']; lookup: Lookup }) {
  return (
    <div className="stack loose">
      <Confetti />
      <h2 className="center">{tr('🏁 Final scores')}</h2>
      <GamePoints view={view} lookup={lookup} title="" />
      {!Object.keys(view.points).length && <p className="center muted">{tr('No points scored. Everyone is a terrible detective 😅')}</p>}
    </div>
  );
}

export function LiarConfig({ config, set }: ConfigProps) {
  return (
    <div className="stack">
      <div className="stack tight">
        <b>{tr('Liar mode')}</b>
        <div className="row wrap">
          <button className={`chip ${config.liarMode !== 'different' ? 'on' : ''}`} onClick={() => set({ liarMode: 'blind' })}>
            {tr('🤫 Liar knows and bluffs')}
          </button>
          <button className={`chip ${config.liarMode === 'different' ? 'on' : ''}`} onClick={() => set({ liarMode: 'different' })}>
            {tr('🎭 Liar secretly gets a different question')}
          </button>
        </div>
        <span className="muted small">
          {config.liarMode === 'different'
            ? tr('The liar gets the “liar’s question” and doesn’t know they are the liar. Items without one fall back to bluff mode.')
            : tr('The liar is told they are the liar and never sees the question.')}
        </span>
      </div>
      <Toggle label={tr('Shuffle prompts')} checked={!!config.shuffle} onChange={(shuffle) => set({ shuffle })} />
      <label className="field">
        <span>{tr('Rounds to play (0 = one per prompt)')}</span>
        <input className="input" type="number" inputMode="numeric" min={0} max={50} value={config.rounds ?? 0} onChange={(e) => set({ rounds: Number(e.target.value) })} />
      </label>
      <p className="notice small">{tr('🙈 Tip: if the host is also playing, use random prompts so you don’t know the answer.')}</p>
    </div>
  );
}

export const liarNext = (phase: string, last: boolean) =>
  ({ brief: 'Start answering', discuss: 'Start voting', vote: 'Reveal the liar', reveal: last ? 'Final scores' : 'Next round' })[phase] ?? null;
