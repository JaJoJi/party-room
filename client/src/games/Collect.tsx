import { useState } from 'react';
import { COLLECT_FIELDS, GAME_META, LIMITS, generateContent, mostLikelyText, wyrTitle, type CollectData, type GameId, type GameView, type Lang } from '@party/shared';
import { getLang, t } from '../lib/i18n.ts';
import { ImageInput } from '../components/ImageInput.tsx';
import { ErrorBox, StatusStrip } from '../components/ui.tsx';
import { Waiting, useSubmit, type Act, type Lookup } from './common.tsx';


const COPY: Record<GameId, { title: string; desc: string; label: string; placeholder: string }> = {
  tierlist: {
    title: 'Add a topic for everyone to rank',
    desc: 'Everyone will put the whole group in a tier list for your topic.',
    label: 'Your topic',
    placeholder: 'e.g. Who would survive longest on a deserted island?',
  },
  mostlikely: { title: 'Add a question for the group', desc: 'Everyone votes on who fits it best.', label: 'Who is most likely to…', placeholder: '…forget their own birthday' },
  liar: {
    title: 'Add a question for Find The Liar',
    desc: 'Everyone answers it out loud except the liar. You’ll never be the liar for your own question.',
    label: 'Your question',
    placeholder: 'e.g. Describe your best holiday ever',
  },
  whosaid: { title: 'Add a question', desc: 'Everyone answers it anonymously, then guesses who wrote what.', label: 'Your question', placeholder: 'e.g. What is your most useless talent?' },
  wyr: { title: 'Add a dilemma', desc: 'Two options. The group picks a side.', label: 'Title (optional)', placeholder: 'Would you rather…' },
  draw: { title: 'Add something to draw', desc: 'Another player will draw it. You won’t get your own.', label: 'Drawing prompt', placeholder: 'e.g. A cat riding a skateboard' },
};

/** Turns a full "most likely to" question back into the part the player typed. */
const stripMlt = (q: string) =>
  q
    .replace(/^Who is most likely to /i, '')
    .replace(/\?$/, '')
    .replace(/^ใครน่าจะ/, '')
    .replace(/มากที่สุด$/, '');

/** "Everyone adds one" phase (any game): each player writes a topic/question/prompt on their phone. */
export function CollectForm({ view, act, lookup, adult, lang }: { view: GameView<CollectData>; act: Act; lookup: Lookup; adult: boolean; lang: Lang }) {
  const game = view.id;
  const f = COLLECT_FIELDS[game];
  const copy = COPY[game];
  const meta = GAME_META[game];
  const mine = view.data.collect.mine;
  const mlt = game === 'mostlikely';
  const init = {
    text: mine ? (mlt ? stripMlt(mine.text) : f.ab && mine.text === wyrTitle(lang) ? '' : mine.text) : '',
    liarText: mine?.liarText ?? '',
    a: mine?.a ?? '',
    b: mine?.b ?? '',
    images: mine?.images ?? [],
  };
  const [v, setV] = useState(init);
  const set = (patch: Partial<typeof v>) => setV((x) => ({ ...x, ...patch }));
  const { send, busy, error } = useSubmit(act);
  const changed = JSON.stringify(v) !== JSON.stringify(init);
  const ready = f.ab ? !!(v.a.trim() && v.b.trim()) : !!v.text.trim();

  const idea = () => {
    const g = generateContent(game, adult ? 'all' : 'any', new Set([v.text.toLowerCase()]), Math.random, getLang());
    if (!g) return;
    if (f.ab) set({ a: g.a ?? '', b: g.b ?? '' });
    else set({ text: mlt ? stripMlt(g.text) : g.text, liarText: g.liarText ?? '' });
  };

  return (
    <div className="stack">
      <div className="topic" style={{ ['--accent' as string]: meta.color }}>
        <div className="kicker" style={{ marginBottom: 8 }}>
          {meta.emoji} {t(meta.name)} · {t('step 1')}
        </div>
        <div className="q">{t(copy.title)}</div>
        <p className="desc">
          {t(copy.desc)} {t('It stays secret until its turn!')}
        </p>
      </div>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) send({ type: 'topic', ...v });
        }}
      >
        {f.ab ? (
          <>
            <label className="field">
              <span>{t('Option A')}</span>
              <input className="input" value={v.a} maxLength={LIMITS.option} onChange={(e) => set({ a: e.target.value })} placeholder={t('Be able to fly')} />
            </label>
            <div className="or">{t('OR')}</div>
            <label className="field">
              <span>{t('Option B')}</span>
              <input className="input" value={v.b} maxLength={LIMITS.option} onChange={(e) => set({ b: e.target.value })} placeholder={t('Be invisible')} />
            </label>
          </>
        ) : (
          <label className="field">
            <span>{t(copy.label)}</span>
            <textarea
              className="textarea"
              rows={2}
              maxLength={LIMITS.text - (mlt ? 24 : 0)}
              value={v.text}
              onChange={(e) => set({ text: e.target.value })}
              placeholder={t(copy.placeholder)}
            />
            {mlt && v.text.trim() && <span className="muted small">“{mostLikelyText(v.text, lang)}”</span>}
          </label>
        )}
        {f.liar && (
          <label className="field">
            <span>{t('The liar’s different question (optional)')}</span>
            <textarea
              className="textarea"
              rows={2}
              maxLength={LIMITS.text}
              value={v.liarText}
              onChange={(e) => set({ liarText: e.target.value })}
              placeholder={t('Similar, with a different answer, e.g. Describe your worst holiday')}
            />
            <span className="muted small">{t('Used when the host picks “liar secretly gets a different question”.')}</span>
          </label>
        )}
        <button type="button" className="btn ghost" onClick={idea}>
          🎲 {adult ? t('Give me an idea (18+ on)') : t('Give me an idea')}
        </button>
        {f.images && <ImageInput value={v.images} onChange={(images) => set({ images })} max={1} label={t('Add image (optional)')} />}
        <button className="btn primary big block" disabled={!ready || busy || (!!mine && !changed)}>
          {mine ? (changed ? t('Update mine') : t('Added ✅')) : t('Add my {noun}', { noun: t(meta.contentNoun) })}
        </button>
      </form>
      <ErrorBox>{error}</ErrorBox>
      {mine && <Waiting view={view} lookup={lookup}>{t('Added! Waiting for the others')}</Waiting>}
    </div>
  );
}

export function CollectScreen({ view, lookup }: { view: GameView; lookup: Lookup }) {
  const meta = GAME_META[view.id];
  return (
    <div className="stack loose center" style={{ alignItems: 'center' }}>
      <div style={{ fontSize: 80 }}>✍️</div>
      <span className="kicker">
        {meta.emoji} {t(meta.name)}
      </span>
      <h1>{t('Everyone, add a {noun}!', { noun: t(meta.contentNoun) })}</h1>
      <p className="muted" style={{ fontSize: 20 }}>
        {t('📱 Write one on your phone. They stay secret until it’s their turn.')}
      </p>
      <div style={{ width: '100%', maxWidth: 800, textAlign: 'left' }}>
        <StatusStrip view={view} lookup={lookup} />
      </div>
    </div>
  );
}
