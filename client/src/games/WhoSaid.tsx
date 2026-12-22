import { useState } from 'react';
import { LIMITS, type WhoSaidData } from '@party/shared';
import { Avatar, Confetti, PickGrid, StatusStrip, Toggle, TopicCard } from '../components/ui.tsx';
import { t as tr } from '../lib/i18n.ts';
import { Err, GamePoints, RoundKicker, Waiting, useSubmit, type ConfigProps, type Lookup, type PlayerProps, type ScreenProps } from './common.tsx';

function AnswerCard({ text, sub }: { text: string; sub?: string }) {
  return (
    <div className="topic" style={{ ['--accent' as string]: 'var(--green)' }}>
      {sub && <div className="kicker" style={{ marginBottom: 8 }}>{sub}</div>}
      <div className="q">“{text}”</div>
    </div>
  );
}

function WriteBox({ initial, onSend, busy }: { initial: string; onSend: (t: string) => Promise<boolean>; busy: boolean }) {
  const [text, setText] = useState(initial);
  const changed = text.trim() !== initial;
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) onSend(text);
      }}
    >
      <label className="field">
        <span>{tr('Your anonymous answer')}</span>
        <textarea
          className="textarea"
          rows={3}
          maxLength={LIMITS.answer}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={tr('Be funny, be honest, be sneaky…')}
        />
        <span className="counter">
          {text.length}/{LIMITS.answer}
        </span>
      </label>
      <button className="btn primary big block" disabled={!text.trim() || busy || (!!initial && !changed)}>
        {initial ? (changed ? tr('Update answer') : tr('Submitted ✅')) : tr('Submit answer')}
      </button>
    </form>
  );
}

export function WhoSaidPlayer({ view, me, act, lookup }: PlayerProps<WhoSaidData>) {
  const d = view.data;
  const { send, busy, error } = useSubmit(act);
  if (view.phase === 'final') return <WhoSaidFinal view={view} lookup={lookup} />;
  if (view.phase === 'write')
    return (
      <div className="stack">
        <TopicCard topic={d.question} kicker={<RoundKicker view={view} />} accent="var(--green)" />
        <WriteBox key={view.step} initial={d.myAnswer ?? ''} busy={busy} onSend={(text) => send({ type: 'answer', text })} />
        <Err error={error} />
        {d.myAnswer && <Waiting view={view} lookup={lookup} />}
      </div>
    );
  const a = d.answer;
  if (!a) return null;
  if (view.phase === 'reveal' && d.result) {
    const r = d.result;
    const mine = r.author === me;
    const gained = r.gained[me] ?? 0;
    return (
      <div className="stack">
        {gained > 0 && <Confetti />}
        <AnswerCard text={a.text} sub={tr('Answer {i}/{n}', { i: a.index + 1, n: a.total })} />
        <div className="card center stack" style={{ alignItems: 'center' }}>
          <span className="kicker">{tr('Written by')}</span>
          <Avatar p={lookup(r.author)} size="lg" />
          <h2>{mine ? tr('You!') : lookup(r.author).name}</h2>
          <p>
            {mine
              ? gained
                ? tr(gained === 1 ? 'You fooled {n} friend! +{n}' : 'You fooled {n} friends! +{n}', { n: gained })
                : tr('Everyone knew it was you 😅')
              : gained
                ? tr('You got it! +1')
                : tr('Nope! 🙃')}
          </p>
        </div>
      </div>
    );
  }
  return (
    <div className="stack">
      <AnswerCard text={a.text} sub={`${tr('Answer {i}/{n}', { i: a.index + 1, n: a.total })} · ${d.question?.text ?? ''}`} />
      {a.mine ? (
        <div className="card center stack">
          <h3>{tr('🤫 This one is yours')}</h3>
          <p className="muted">{tr('Keep a straight face. Every friend who guesses wrong gives you a point.')}</p>
          <StatusStrip view={view} lookup={lookup} />
        </div>
      ) : (
        <>
          <h3 className="center">{tr('Who wrote this?')}</h3>
          <PickGrid ids={d.candidates} lookup={lookup} selected={d.myGuess} disabled={(id) => busy || id === me} onPick={(id) => send({ type: 'guess', target: id })} />
          {d.myGuess && <Waiting view={view} lookup={lookup}>{tr('You guessed {name}', { name: lookup(d.myGuess).name })}</Waiting>}
        </>
      )}
      <Err error={error} />
    </div>
  );
}

export function WhoSaidScreen({ view, lookup }: ScreenProps<WhoSaidData>) {
  const d = view.data;
  if (view.phase === 'final') return <WhoSaidFinal view={view} lookup={lookup} />;
  if (view.phase === 'write')
    return (
      <div className="stack loose">
        <TopicCard topic={d.question} kicker={<RoundKicker view={view} />} accent="var(--green)" />
        <p className="center muted">{tr('📱 Write your answer in secret')}</p>
        <StatusStrip view={view} lookup={lookup} />
      </div>
    );
  const a = d.answer;
  if (!a) return null;
  const r = d.result;
  return (
    <div className="stack loose">
      <span className="kicker">
        💬 {d.question?.text} · {tr('Answer {i}/{n}', { i: a.index + 1, n: a.total })}
      </span>
      <AnswerCard text={a.text} />
      {view.phase === 'guess' && (
        <>
          <p className="center muted">{tr('📱 Who wrote it? Guess on your phone')}</p>
          <StatusStrip view={view} lookup={lookup} />
        </>
      )}
      {view.phase === 'reveal' && r && (
        <div className="screen-grid">
          <div className="winner stack" style={{ alignItems: 'center' }}>
            <Confetti emojis={['💬', '😂', '🎯']} />
            <span className="kicker">{tr('Written by')}</span>
            <Avatar p={lookup(r.author)} size="xl" />
            <div className="name">{lookup(r.author).name}</div>
          </div>
          <div className="card stack tight">
            <h3>{tr('Guesses')}</h3>
            {Object.entries(r.guesses).length === 0 && <p className="muted">{tr('No guesses')}</p>}
            {Object.entries(r.guesses).map(([g, t]) => (
              <div key={g} className="row between">
                <span>{lookup(g).name}</span>
                <span>
                  {t === r.author ? '✅' : '❌'} {lookup(t).name}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function WhoSaidFinal({ view, lookup }: { view: PlayerProps<WhoSaidData>['view']; lookup: Lookup }) {
  return (
    <div className="stack loose">
      <Confetti />
      <h2 className="center">{tr('🏁 Final scores')}</h2>
      <GamePoints view={view} lookup={lookup} title="" />
    </div>
  );
}

export function WhoSaidConfig({ config, set }: ConfigProps) {
  return <Toggle label={tr('Shuffle questions')} checked={!!config.shuffle} onChange={(shuffle) => set({ shuffle })} />;
}

export const whoSaidNext = (phase: string, last: boolean) =>
  ({ write: 'Start guessing', guess: 'Reveal author', reveal: last ? 'Next' : 'Next' })[phase] ?? null;
