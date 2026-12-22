import type { ContentItem, Drinks, GameConfig, GameId, Lang, Viewer } from '@party/shared';

export type Rng = () => number;

export interface StartCtx {
  /** Player ids in join order. */
  players: string[];
  names: Record<string, string>;
  config: GameConfig;
  content: ContentItem[];
  rng: Rng;
  /** Language for any prompts the game makes up itself. */
  lang?: Lang;
}

export interface ViewCtx {
  viewer: Viewer;
  /** Players still in the room (kicked players are gone). */
  active: Set<string>;
}

/** What every game state carries; modules add their own fields. */
export interface BaseState {
  phase: string;
  round: number;
  rounds: number;
  players: string[];
  names: Record<string, string>;
  points: Record<string, number>;
  /** Epoch ms when the current step should be force-advanced, if timed. */
  deadline?: number | null;
}

export interface StepInfo {
  /** Unique per step; actions must echo it. */
  step: string;
  /** Ids that must act before the step can auto-advance (before filtering by `active`). */
  expected: string[];
  submitted: string[];
}

export interface GameModule<S extends BaseState = BaseState> {
  id: GameId;
  start(ctx: StartCtx): S;
  stepInfo(s: S): StepInfo;
  /** Applies a player's action. Returns an error message, or null on success. */
  act(s: S, playerId: string, action: Record<string, unknown>): string | null;
  /** Moves to the next phase. `force` skips waiting for missing players. */
  advance(s: S, rng: Rng): void;
  view(s: S, ctx: ViewCtx): unknown;
  isOver(s: S): boolean;
  /** Drinking mode: who drinks right now (only during reveals). */
  drinks?(s: S): Drinks | null;
}

export const shuffle = <T>(arr: readonly T[], rng: Rng): T[] => {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

export const topicOf = (c: ContentItem | undefined) =>
  c ? { text: c.text, description: c.description, images: c.images } : null;

export function tally(votes: Record<string, string>, candidates: string[], anonymous: boolean) {
  const map = new Map<string, string[]>();
  for (const id of candidates) map.set(id, []);
  for (const [voter, target] of Object.entries(votes)) {
    if (!map.has(target)) map.set(target, []);
    map.get(target)!.push(voter);
  }
  const rows = [...map.entries()]
    .map(([id, voters]) => ({ id, count: voters.length, ...(anonymous ? {} : { voters }) }))
    .sort((a, b) => b.count - a.count);
  const top = rows[0]?.count ?? 0;
  const winners = top > 0 ? rows.filter((r) => r.count === top).map((r) => r.id) : [];
  return { rows, winners };
}

export function addPoints(points: Record<string, number>, gained: Record<string, number>) {
  for (const [id, n] of Object.entries(gained)) points[id] = (points[id] ?? 0) + n;
}

export function pickRounds<T>(items: T[], config: { shuffle?: boolean; rounds?: number }, rng: Rng): T[] {
  const list = config.shuffle ? shuffle(items, rng) : items.slice();
  return config.rounds && config.rounds > 0 ? list.slice(0, config.rounds) : list;
}
