import type { ContentItem, GameConfig, GameId } from './types.ts';

export interface GameMeta {
  id: GameId;
  name: string;
  emoji: string;
  tagline: string;
  color: string;
  minPlayers: number;
  /** Content is required to start (Draw & Guess can fill prompts itself). */
  needsContent: boolean;
  contentNoun: string;
  defaultConfig: GameConfig;
  howTo: string[];
  /** Drinking mode rule, shown to players. */
  drinkRule: string;
}

export const DEFAULT_TIERS = ['S', 'A', 'B', 'C', 'D', 'F'];

export const GAME_META: Record<GameId, GameMeta> = {
  tierlist: {
    id: 'tierlist',
    name: 'Rank Your Friends',
    emoji: '🏆',
    tagline: 'Put everyone in a tier list, then compare.',
    color: '#ffb020',
    minPlayers: 2,
    needsContent: true,
    contentNoun: 'topic',
    defaultConfig: { tiers: DEFAULT_TIERS, includeSelf: true, anonymous: false, shuffle: false, playerTopics: true },
    drinkRule: 'The bottom tier drinks. The hottest take drinks too.',
    howTo: [
      'Everyone writes one topic, then the group ranks everyone for each topic.',
      'See the group average, the hot takes and who reads the room best.',
    ],
  },
  mostlikely: {
    id: 'mostlikely',
    name: 'Most Likely To',
    emoji: '👉',
    tagline: 'Vote for who fits the question best.',
    color: '#ff4d8d',
    minPlayers: 2,
    needsContent: true,
    contentNoun: 'question',
    defaultConfig: { anonymous: true, allowSelf: false, shuffle: true, playerTopics: true },
    drinkRule: 'Whoever gets the most votes drinks.',
    howTo: ['Everyone writes one “most likely to” question. Then read each one and vote for a friend.', 'Votes are revealed together. Voting with the majority scores a point.'],
  },
  liar: {
    id: 'liar',
    name: 'Find The Liar',
    emoji: '🕵️',
    tagline: 'One of you got a different card. Sniff them out.',
    color: '#8b5cf6',
    minPlayers: 3,
    needsContent: true,
    contentNoun: 'prompt',
    defaultConfig: { liarMode: 'blind', shuffle: true, rounds: 0, playerTopics: true },
    drinkRule: 'Caught liar drinks 3. If the liar escapes, everyone who missed drinks.',
    howTo: [
      'Check your secret card. One player is the liar.',
      'Take turns answering out loud, then vote for the liar.',
      'Catch the liar: +1. Liar escapes: +2 for the liar.',
    ],
  },
  whosaid: {
    id: 'whosaid',
    name: 'Who Said That?',
    emoji: '💬',
    tagline: 'Answer anonymously, then guess who wrote what.',
    color: '#22c55e',
    minPlayers: 3,
    needsContent: true,
    contentNoun: 'question',
    defaultConfig: { shuffle: true, playerTopics: true },
    drinkRule: 'Wrong guessers drink. If nobody was fooled, the author drinks.',
    howTo: ['Everyone answers in secret.', 'Guess the author of each answer: +1 for a correct guess, +1 to the author for every friend they fool.'],
  },
  wyr: {
    id: 'wyr',
    name: 'Would You Rather',
    emoji: '⚖️',
    tagline: 'Pick a side. See where the group lands.',
    color: '#06b6d4',
    minPlayers: 2,
    needsContent: true,
    contentNoun: 'dilemma',
    defaultConfig: { anonymous: false, shuffle: true, playerTopics: true },
    drinkRule: 'The minority drinks. A perfect split means everyone drinks.',
    howTo: ['Choose one of two options.', 'Watch the group split.'],
  },
  draw: {
    id: 'draw',
    name: 'Draw & Guess',
    emoji: '🎨',
    tagline: 'Telephone, but with doodles.',
    color: '#f97316',
    minPlayers: 3,
    needsContent: false,
    contentNoun: 'prompt',
    defaultConfig: { stepSeconds: 90, rounds: 0, playerTopics: true },
    drinkRule: 'Skipped turns drink. If the last guess has nothing to do with the prompt, the last guesser drinks.',
    howTo: [
      'Draw your prompt. Your drawing goes to the next player, who guesses it.',
      'That guess gets drawn again, and so on.',
      'Then watch how each chain fell apart.',
    ],
  },
};

export const LIMITS = {
  name: 20,
  text: 200,
  description: 300,
  option: 100,
  answer: 140,
  guess: 60,
  items: 40,
  imagesPerItem: 4,
  players: 20,
  tierLabel: 12,
  drawingBytes: 350_000,
};

export const IMAGE_URL_RE = /^\/uploads\/[a-f0-9]{16,64}\.(webp|jpg|png|gif)$/;

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const img = (v: unknown) => (typeof v === 'string' && IMAGE_URL_RE.test(v) ? v : undefined);

/** Normalizes untrusted content. Returns null if the item is unusable for this game. */
export function sanitizeItem(game: GameId, raw: unknown): ContentItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id, 40) || Math.random().toString(36).slice(2, 10);
  const item: ContentItem = { id, text: str(r.text, LIMITS.text) };
  const description = str(r.description, LIMITS.description);
  if (description) item.description = description;
  if (Array.isArray(r.images)) {
    const images = r.images.map(img).filter((x): x is string => !!x).slice(0, LIMITS.imagesPerItem);
    if (images.length) item.images = images;
  }
  if (game === 'liar') {
    const liarText = str(r.liarText, LIMITS.text);
    if (liarText) item.liarText = liarText;
  }
  if (game === 'wyr') {
    item.a = str(r.a, LIMITS.option);
    item.b = str(r.b, LIMITS.option);
    const aImage = img(r.aImage);
    const bImage = img(r.bImage);
    if (aImage) item.aImage = aImage;
    if (bImage) item.bImage = bImage;
  }
  return item;
}

/** Error message if the item is not ready to play, else null. */
export function itemProblem(game: GameId, item: ContentItem): string | null {
  if (game === 'wyr') {
    if (!item.a && !item.aImage) return 'Option A is empty';
    if (!item.b && !item.bImage) return 'Option B is empty';
    return null;
  }
  if (!item.text) return `The ${GAME_META[game].contentNoun} is empty`;
  return null;
}

export function sanitizeConfig(game: GameId, raw: unknown): GameConfig {
  const d = GAME_META[game].defaultConfig;
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const bool = (k: keyof GameConfig) => (typeof r[k] === 'boolean' ? (r[k] as boolean) : (d[k] as boolean | undefined));
  const cfg: GameConfig = {};
  if ('anonymous' in d) cfg.anonymous = bool('anonymous');
  if ('allowSelf' in d) cfg.allowSelf = bool('allowSelf');
  if ('shuffle' in d) cfg.shuffle = bool('shuffle');
  if ('includeSelf' in d) cfg.includeSelf = bool('includeSelf');
  if ('playerTopics' in d) cfg.playerTopics = bool('playerTopics');
  if ('rounds' in d) {
    const n = Number(r.rounds);
    cfg.rounds = Number.isFinite(n) ? Math.max(0, Math.min(50, Math.floor(n))) : d.rounds;
  }
  if ('liarMode' in d) cfg.liarMode = r.liarMode === 'different' ? 'different' : 'blind';
  if ('stepSeconds' in d) {
    const n = Number(r.stepSeconds);
    cfg.stepSeconds = Number.isFinite(n) ? (n <= 0 ? 0 : Math.max(20, Math.min(300, Math.floor(n)))) : d.stepSeconds;
  }
  if ('tiers' in d) {
    const tiers = Array.isArray(r.tiers) ? r.tiers.map((t) => str(t, LIMITS.tierLabel)).filter(Boolean) : [];
    cfg.tiers = tiers.length >= 2 && tiers.length <= 8 ? tiers : DEFAULT_TIERS;
  }
  return cfg;
}

/** Whether the host must add content before starting. */
export function contentRequired(game: GameId, config: GameConfig): boolean {
  if (config.playerTopics) return false;
  return GAME_META[game].needsContent;
}

/** Fields players fill in during the "everyone adds" phase. */
export const COLLECT_FIELDS: Record<GameId, { images: boolean; liar?: boolean; ab?: boolean; prefix?: string }> = {
  tierlist: { images: true },
  mostlikely: { images: true, prefix: 'Who is most likely to ' },
  liar: { images: false, liar: true },
  whosaid: { images: true },
  wyr: { images: false, ab: true },
  draw: { images: false },
};

export function newId() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}
