import { useState } from 'react';
import { CATEGORIES, GAME_META, LIMITS, itemProblem, newId, wyrTitle, type CategoryChoice, type ContentItem, type GameConfig, type GameId } from '@party/shared';
import { ImageInput } from './ImageInput.tsx';
import { Empty, ErrorBox, Spinner } from './ui.tsx';
import { getLang, t, tx } from '../lib/i18n.ts';

export type Generate = (category: CategoryChoice, count: number) => Promise<ContentItem[] | { error: string }>;

const PLACEHOLDER: Record<GameId, string> = {
  tierlist: 'e.g. Who would survive longest in a zombie apocalypse?',
  mostlikely: 'e.g. Who is most likely to forget their own birthday?',
  liar: 'e.g. Describe your best holiday ever',
  whosaid: 'e.g. What is your most useless talent?',
  wyr: 'Optional title, e.g. Would you rather…',
  draw: 'e.g. A cat riding a skateboard',
};

function Text({
  label,
  value,
  onChange,
  max,
  placeholder,
  rows = 2,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  max: number;
  placeholder?: string;
  rows?: number;
}) {
  return (
    <label className="field">
      <span>{t(label)}</span>
      <textarea
        className="textarea"
        rows={rows}
        maxLength={max}
        value={value}
        placeholder={placeholder && t(placeholder)}
        onChange={(e) => onChange(e.target.value)}
      />
      {value.length > max * 0.8 && (
        <span className="counter">
          {value.length}/{max}
        </span>
      )}
    </label>
  );
}

function ItemEditor({
  game,
  item,
  index,
  total,
  config,
  onChange,
  onRemove,
  onMove,
  onReroll,
  rerolling,
}: {
  game: GameId;
  item: ContentItem;
  index: number;
  total: number;
  config?: GameConfig;
  onChange: (i: ContentItem) => void;
  onRemove: () => void;
  onMove: (dir: -1 | 1) => void;
  onReroll: () => void;
  rerolling: boolean;
}) {
  const [details, setDetails] = useState(!!item.description);
  const problem = itemProblem(game, item);
  const set = (patch: Partial<ContentItem>) => onChange({ ...item, ...patch });
  const noun = GAME_META[game].contentNoun;
  return (
    <div className={`item-card ${problem && (item.text || item.a || item.b) ? 'bad' : ''}`}>
      <div className="item-head">
        <span className="item-num">
          {t(noun).toUpperCase()} {index + 1}
        </span>
        <div className="row" style={{ gap: 6 }}>
          <button type="button" className="btn icon ghost sm" onClick={onReroll} disabled={rerolling} aria-label={t('Replace with a random one')} title={t('Random')}>
            {rerolling ? <Spinner small /> : '🎲'}
          </button>
          <button type="button" className="btn icon ghost sm" onClick={() => onMove(-1)} disabled={index === 0} aria-label={t('Move up')}>
            ↑
          </button>
          <button type="button" className="btn icon ghost sm" onClick={() => onMove(1)} disabled={index === total - 1} aria-label={t('Move down')}>
            ↓
          </button>
          <button type="button" className="btn icon danger sm" onClick={onRemove} aria-label={`${t('Delete')} ${t(noun)} ${index + 1}`}>
            🗑
          </button>
        </div>
      </div>

      <Text
        label={game === 'wyr' ? 'Title (optional)' : t(noun[0].toUpperCase() + noun.slice(1))}
        value={item.text}
        onChange={(text) => set({ text })}
        max={LIMITS.text}
        placeholder={PLACEHOLDER[game]}
      />

      {game === 'wyr' && (
        <div className="stack tight">
          <Text label="Option A" value={item.a ?? ''} onChange={(a) => set({ a })} max={LIMITS.option} placeholder="Be able to fly" rows={1} />
          <ImageInput value={item.aImage ? [item.aImage] : []} onChange={(u) => set({ aImage: u[0] })} max={1} label={t('Image A')} />
          <Text label="Option B" value={item.b ?? ''} onChange={(b) => set({ b })} max={LIMITS.option} placeholder="Be invisible" rows={1} />
          <ImageInput value={item.bImage ? [item.bImage] : []} onChange={(u) => set({ bImage: u[0] })} max={1} label={t('Image B')} />
        </div>
      )}

      {game === 'liar' && (
        <Text
          label={config?.liarMode === 'different' ? 'The liar’s different question' : 'Liar’s question (used in “different question” mode)'}
          value={item.liarText ?? ''}
          onChange={(liarText) => set({ liarText })}
          max={LIMITS.text}
          placeholder="A similar question with a different answer, e.g. Describe your worst holiday"
        />
      )}

      {game !== 'draw' && (
        <>
          {details ? (
            <Text label="Details or instructions" value={item.description ?? ''} onChange={(description) => set({ description })} max={LIMITS.description} />
          ) : (
            <button type="button" className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => setDetails(true)}>
              + {t('Add details')}
            </button>
          )}
          {game !== 'wyr' && <ImageInput value={item.images ?? []} onChange={(images) => set({ images })} max={LIMITS.imagesPerItem} />}
        </>
      )}
      {problem && (item.text || item.a || item.b) ? <span className="small" style={{ color: '#ffb4b4' }}>⚠ {tx(problem)}</span> : null}
    </div>
  );
}

/**
 * Editor for a list of topics/questions: write your own, roll random ones by category,
 * add images, reorder and delete.
 */
export function ContentEditor({
  game,
  items,
  onChange,
  generate,
  config,
  adult = false,
}: {
  game: GameId;
  items: ContentItem[];
  onChange: (items: ContentItem[]) => void;
  generate: Generate;
  config?: GameConfig;
  /** Show the 18+ categories. */
  adult?: boolean;
}) {
  const [category, setCategory] = useState<CategoryChoice>('any');
  const cats = CATEGORIES.filter((c) => adult || !('adult' in c));
  // Leaving 18+ mode while an 18+ category is picked falls back to family-friendly.
  const active: CategoryChoice = !adult && (category === 'any18' || CATEGORIES.some((c) => c.id === category && 'adult' in c)) ? 'any' : category;
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const meta = GAME_META[game];
  const full = items.length >= LIMITS.items;

  async function roll(count: number, replaceId?: string) {
    setBusy(replaceId ?? `add${count}`);
    setError(null);
    const res = await generate(active, count);
    setBusy(null);
    if ('error' in res) return setError(res.error);
    if (!res.length) return setError(t('No more ideas in this category. Try another one!'));
    if (replaceId) onChange(items.map((it) => (it.id === replaceId ? { ...res[0], id: it.id, images: it.images } : it)));
    else onChange([...items, ...res].slice(0, LIMITS.items));
  }

  const blank = (): ContentItem => (game === 'wyr' ? { id: newId(), text: wyrTitle(getLang()), a: '', b: '' } : { id: newId(), text: '' });

  return (
    <div className="stack">
      <div className="stack tight">
        <span className="kicker">{t('Random ideas from')}</span>
        <div className="row wrap" style={{ gap: 6 }}>
          <button type="button" className={`chip ${active === 'any' ? 'on' : ''}`} onClick={() => setCategory('any')}>
            🎰 {t('Any')}
          </button>
          {adult && (
            <button type="button" className={`chip adult ${active === 'any18' ? 'on' : ''}`} onClick={() => setCategory('any18')}>
              🔞 {t('Any 18+')}
            </button>
          )}
          {cats.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`chip ${'adult' in c ? 'adult' : ''} ${active === c.id ? 'on' : ''}`}
              onClick={() => setCategory(c.id)}
            >
              {c.emoji} {t(c.label)}
            </button>
          ))}
        </div>
      </div>

      <div className="row wrap">
        <button type="button" className="btn secondary grow" onClick={() => roll(1)} disabled={!!busy || full}>
          {busy === 'add1' ? <Spinner small /> : '🎲'} {t('Random {noun}', { noun: t(meta.contentNoun) })}
        </button>
        <button type="button" className="btn ghost" onClick={() => roll(5)} disabled={!!busy || full}>
          {busy === 'add5' ? <Spinner small /> : '+5'} {t('random')}
        </button>
        <button type="button" className="btn ghost" onClick={() => onChange([...items, blank()])} disabled={full}>
          ✍️ {t('Write my own')}
        </button>
      </div>
      <ErrorBox>{error}</ErrorBox>

      {items.length === 0 ? (
        <Empty emoji="🗒️">
          {game === 'draw'
            ? t('No prompts yet. That’s fine: everyone gets a random prompt. Add your own to customize.')
            : config?.playerTopics
              ? t('No {nouns} needed: every player adds one after you press Start. You can add extra ones here too.', { nouns: t(`${meta.contentNoun}s`) })
              : t('No {nouns} yet. Roll a random one or write your own.', { nouns: t(`${meta.contentNoun}s`) })}
        </Empty>
      ) : (
        <div className="stack">
          {items.map((it, i) => (
            <ItemEditor
              key={it.id}
              game={game}
              item={it}
              index={i}
              total={items.length}
              config={config}
              rerolling={busy === it.id}
              onReroll={() => roll(1, it.id)}
              onChange={(next) => onChange(items.map((x) => (x.id === it.id ? next : x)))}
              onRemove={() => onChange(items.filter((x) => x.id !== it.id))}
              onMove={(dir) => {
                const next = items.slice();
                const j = i + dir;
                [next[i], next[j]] = [next[j], next[i]];
                onChange(next);
              }}
            />
          ))}
        </div>
      )}
      <p className="muted small center">
        {items.length}/{LIMITS.items} {t(`${meta.contentNoun}s`)}
      </p>
    </div>
  );
}
