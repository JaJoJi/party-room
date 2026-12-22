import { COLLECT_FIELDS, contentKey, itemProblem, mostLikelyText, sanitizeItem, wyrTitle, type ContentItem, type GameId, type Lang } from '@party/shared';
import { shuffle, type Rng } from './types.ts';

/**
 * Validates one player's contribution in the "everyone adds" phase.
 * `others` = everything already in the list except this player's own entry (for duplicate checks).
 */
export function collectItem(
  game: GameId,
  pid: string,
  raw: Record<string, unknown>,
  others: ContentItem[],
  lang: Lang = 'en',
): { item: ContentItem } | { error: string } {
  const f = COLLECT_FIELDS[game];
  const clean = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
  let text = clean(raw.text);
  if (game === 'mostlikely') text = mostLikelyText(text, lang);
  if (game === 'wyr') text = text || wyrTitle(lang);
  const item = sanitizeItem(game, {
    id: `p-${pid}`,
    text,
    images: f.images ? raw.images : undefined,
    liarText: f.liar ? raw.liarText : undefined,
    a: f.ab ? raw.a : undefined,
    b: f.ab ? raw.b : undefined,
  });
  if (!item) return { error: 'Write something first' };
  delete item.description;
  if (item.images) item.images = item.images.slice(0, 1);
  const problem = itemProblem(game, item);
  if (problem) return { error: problem.replace(/is empty$/, 'is missing') };
  const key = contentKey(game, item);
  if (others.some((o) => contentKey(game, o) === key)) return { error: 'Someone already added that one. Try another!' };
  item.by = pid;
  return { item };
}

/** Host items first, then players' items in random order. */
export function mergeCollected(host: ContentItem[], collected: Record<string, ContentItem>, rng: Rng): ContentItem[] {
  return [...host, ...shuffle(Object.values(collected), rng)];
}
