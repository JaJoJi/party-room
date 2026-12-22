export const GAME_IDS = ['tierlist', 'mostlikely', 'liar', 'whosaid', 'wyr', 'draw'] as const;
export type GameId = (typeof GAME_IDS)[number];

export const CATEGORIES = [
  { id: 'funny', label: 'Funny', emoji: '😂' },
  { id: 'friendship', label: 'Friendship', emoji: '🤝' },
  { id: 'embarrassing', label: 'Embarrassing', emoji: '🙈' },
  { id: 'hypothetical', label: 'Hypothetical', emoji: '🤔' },
  { id: 'survival', label: 'Survival', emoji: '🧟' },
  { id: 'personality', label: 'Personality', emoji: '🪞' },
  { id: 'relationship', label: 'Relationship', emoji: '💘' },
  { id: 'controversial', label: 'Hot Takes', emoji: '🌶️' },
  { id: 'dark', label: 'Dark Humor', emoji: '💀' },
  { id: 'chaos', label: 'Random Chaos', emoji: '🌀' },
  { id: 'spicy', label: 'Spicy 18+', emoji: '🔥', adult: true },
  { id: 'dark18', label: 'Dark 18+', emoji: '☠️', adult: true },
] as const;
export const ADULT_CATEGORIES: readonly CategoryId[] = ['spicy', 'dark18'];
/** 'any' = family-friendly categories, 'any18' = only 18+ categories, 'all' = everything. */
export type CategoryChoice = CategoryId | 'any' | 'any18' | 'all';
export type CategoryId = (typeof CATEGORIES)[number]['id'];

/** One topic / question / prompt authored by the host (or generated). Fields used depend on the game. */
export interface ContentItem {
  id: string;
  text: string;
  description?: string;
  /** Uploaded image URLs (always `/uploads/<hash>.<ext>`). */
  images?: string[];
  /** Find the Liar: the different question the liar receives. */
  liarText?: string;
  /** Would You Rather: the two options. */
  a?: string;
  b?: string;
  aImage?: string;
  bImage?: string;
  /** Player who wrote it in "everyone adds" mode (set by the server, never trusted from clients). */
  by?: string;
}

export interface GameConfig {
  /** Most Likely To / Would You Rather / Tier List: hide who voted for what. */
  anonymous?: boolean;
  /** Most Likely To: allow voting for yourself. */
  allowSelf?: boolean;
  /** Shuffle question order. */
  shuffle?: boolean;
  /** Tier List labels, best first. */
  tiers?: string[];
  /** Tier List: rank yourself too. */
  includeSelf?: boolean;
  /** Every game: after start, each player writes one topic/question/prompt. */
  playerTopics?: boolean;
  /** Find the Liar: 'blind' = liar is told and bluffs; 'different' = liar secretly gets a different question. */
  liarMode?: 'blind' | 'different';
  /** Max rounds to play (0 = all content). */
  rounds?: number;
  /** Draw & Guess: seconds per step (0 = no timer). */
  stepSeconds?: number;
}

export interface PublicPlayer {
  id: string;
  name: string;
  color: string;
  emoji: string;
  /** Profile photo for this session (`/uploads/…`). */
  avatar?: string;
  connected: boolean;
  ready: boolean;
  score: number;
  /** Drinks owed this session (drinking mode). */
  drinks: number;
  /** In the currently running game (false = joined late, spectating). */
  playing: boolean;
}

export type Viewer = { kind: 'screen' } | { kind: 'player'; id: string };

export interface GameView<D = unknown> {
  id: GameId;
  /** Opaque step key; players echo it with actions so stale actions are rejected. */
  step: string;
  phase: string;
  round: number;
  rounds: number;
  /** Player ids that have submitted for the current step. */
  submitted: string[];
  /** Player ids expected to submit for the current step. */
  expected: string[];
  /** Epoch ms when the current step auto-advances, if timed. */
  deadline?: number | null;
  names: Record<string, string>;
  /** Points earned so far in this game. */
  points: Record<string, number>;
  /** Drinking mode: who drinks for the current reveal. */
  drinks?: Drinks | null;
  data: D;
}

export interface Drinks {
  who: Record<string, number>;
  reason: string;
}

/** Data of the shared "everyone adds" phase (any game). */
export interface CollectData {
  collect: { mine: ContentItem | null; count: number };
}

export interface Setup {
  config: GameConfig;
  content: ContentItem[];
}

export interface RoomView {
  code: string;
  you: { role: 'host' | 'screen' | 'player'; playerId?: string };
  players: PublicPlayer[];
  selected: GameId;
  paused: boolean;
  game: GameView | null;
  /** Only sent to the host. */
  setups?: Record<GameId, Setup>;
  /** Host only: the public big-screen view of the game (the host's `game` is their private player view). */
  screenGame?: GameView | null;
  lastResult?: { game: GameId; points: Record<string, number> } | null;
  /** Host turned on 18+ content. */
  adult: boolean;
  /** Host turned on drinking rules. */
  drinking: boolean;
  /** Language of the room's generated content (the host's language). */
  lang: Lang;
}

export type Lang = 'en' | 'th';
export const LANGS: Lang[] = ['en', 'th'];

export type Ack<T = {}> = ({ ok: true } & T) | { ok: false; error: string };
