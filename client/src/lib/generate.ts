import { contentKey, generateContent, newId, type CategoryChoice, type ContentItem, type GameId } from '@party/shared';
import { emit } from './socket.ts';
import { getLang } from './i18n.ts';

/** Offline generator (collections page): avoids repeating what's already in the list. */
export function localGenerate(game: GameId, existing: ContentItem[]) {
  return async (category: CategoryChoice, count: number): Promise<ContentItem[]> => {
    const exclude = new Set(existing.map((i) => contentKey(game, i)));
    const out: ContentItem[] = [];
    for (let i = 0; i < count; i++) {
      const g = generateContent(game, category, exclude, Math.random, getLang());
      if (!g) break;
      const { category: _c, ...rest } = g;
      exclude.add(contentKey(game, rest));
      out.push({ id: newId(), ...rest });
    }
    return out;
  };
}

/** Room generator: the server remembers what was already used in this room. */
export function roomGenerate(game: GameId) {
  return async (category: CategoryChoice, count: number): Promise<ContentItem[] | { error: string }> => {
    const r = await emit<{ items: ContentItem[] }>('host:random', { game, category, count });
    return r.ok ? r.items : { error: r.error };
  };
}
