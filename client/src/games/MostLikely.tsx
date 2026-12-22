import type { GameView, MostLikelyData } from '@party/shared';
import { Confetti, PickGrid, StatusStrip, Toggle, TopicCard } from '../components/ui.tsx';
import { t } from '../lib/i18n.ts';
import { Err, GamePoints, LookUp, RoundKicker, TallyBars, Waiting, Winners, useSubmit, type ConfigProps, type PlayerProps, type ScreenProps } from './common.tsx';

function Kicker({ view, lookup }: { view: GameView<MostLikelyData>; lookup: PlayerProps<MostLikelyData>['lookup'] }) {
  const by = view.data.topicBy;
  return (
    <>
      <RoundKicker view={view} />
      {by && <span style={{ textTransform: 'none', letterSpacing: 0 }}> · {t('asked by {name}', { name: lookup(by).name })}</span>}
    </>
  );
}

export function MostLikelyPlayer({ view, me, act, lookup }: PlayerProps<MostLikelyData>) {
  const d = view.data;
  const { send, busy, error } = useSubmit(act);
  if (view.phase === 'final') return <MostLikelyFinal view={view} lookup={lookup} />;
  if (view.phase === 'reveal') {
    const won = d.result?.winners.includes(me);
    const votedWinner = d.myVote && d.result?.winners.includes(d.myVote);
    return (
      <div className="stack">
        {won && <Confetti emojis={['😂', '👉', '🎯', '😳']} />}
        <TopicCard topic={d.question} kicker={<Kicker view={view} lookup={lookup} />} />
        <div className="card center stack">
          <h2>{won ? t('That’s you! 😳') : votedWinner ? t('You read the room! +1') : t('Results are in')}</h2>
          <p className="muted">{t('Check the big screen for the full results.')}</p>
        </div>
      </div>
    );
  }
  const voted = !!d.myVote;
  return (
    <div className="stack">
      <TopicCard topic={d.question} kicker={<Kicker view={view} lookup={lookup} />} />
      <p className="center muted">{voted ? t('Tap another friend to change your vote') : t('Tap a friend to vote')}</p>
      <PickGrid
        ids={d.candidates}
        lookup={lookup}
        selected={d.myVote}
        disabled={(id) => busy || (!d.allowSelf && id === me)}
        onPick={(id) => send({ type: 'vote', target: id })}
      />
      <Err error={error} />
      {voted && <Waiting view={view} lookup={lookup}>{t('Vote locked in: {name}', { name: lookup(d.myVote!).name })}</Waiting>}
    </div>
  );
}

export function MostLikelyScreen({ view, lookup }: ScreenProps<MostLikelyData>) {
  const d = view.data;
  if (view.phase === 'final') return <MostLikelyFinal view={view} lookup={lookup} />;
  return (
    <div className="stack loose">
      <TopicCard topic={d.question} kicker={<Kicker view={view} lookup={lookup} />} />
      {view.phase === 'vote' && (
        <>
          <p className="center muted">{d.anonymous ? t('📱 Vote on your phone. Votes are anonymous.') : t('📱 Vote on your phone')}</p>
          <StatusStrip view={view} lookup={lookup} />
        </>
      )}
      {view.phase === 'reveal' && d.result && (
        <>
          <Confetti />
          <Winners ids={d.result.winners} lookup={lookup} title={t('{n} of {total} votes', { n: d.result.tally[0]?.count ?? 0, total: d.result.total })} />
          <div className="card">
            <TallyBars tally={d.result.tally} total={d.result.total} winners={d.result.winners} lookup={lookup} />
          </div>
        </>
      )}
    </div>
  );
}

function MostLikelyFinal({ view, lookup }: { view: PlayerProps<MostLikelyData>['view']; lookup: PlayerProps<MostLikelyData>['lookup'] }) {
  const s = view.data.summary ?? [];
  const titles = new Map<string, number>();
  for (const r of s) for (const w of r.winners) titles.set(w, (titles.get(w) ?? 0) + 1);
  const most = [...titles.entries()].sort((a, b) => b[1] - a[1]);
  return (
    <div className="stack loose">
      <Confetti />
      <h2 className="center">{t('🏁 The verdicts')}</h2>
      {most.length > 0 && <Winners ids={most.filter((m) => m[1] === most[0][1]).map((m) => m[0])} lookup={lookup} title={t('Won the most titles ({n})', { n: most[0][1] })} />}
      <div className="stack tight">
        {s.map((r, i) => (
          <div key={i} className="card flat row between wrap">
            <span style={{ flex: '1 1 220px' }}>{r.question}</span>
            <b>{r.winners.length ? r.winners.map((w) => lookup(w).name).join(' & ') : '—'}</b>
          </div>
        ))}
      </div>
      <GamePoints view={view} lookup={lookup} title={t('Read the room (voted with the majority)')} />
    </div>
  );
}

export function MostLikelyConfig({ config, set }: ConfigProps) {
  return (
    <div>
      <Toggle label={t('Anonymous votes')} hint={t('Only totals are shown, not who voted for whom')} checked={!!config.anonymous} onChange={(anonymous) => set({ anonymous })} />
      <Toggle label={t('Allow voting for yourself')} checked={!!config.allowSelf} onChange={(allowSelf) => set({ allowSelf })} />
      <Toggle label={t('Shuffle questions')} checked={!!config.shuffle} onChange={(shuffle) => set({ shuffle })} />
    </div>
  );
}

export const mostLikelyNext = (phase: string, last: boolean) =>
  phase === 'vote' ? 'Reveal votes' : phase === 'reveal' ? (last ? 'Final results' : 'Next question') : null;

