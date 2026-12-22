import type { ContentItem } from './types.ts';

export type Topic = Pick<ContentItem, 'text' | 'description' | 'images'>;
export interface Tally {
  id: string;
  count: number;
  /** Omitted when voting is anonymous. */
  voters?: string[];
}

export interface MostLikelyData {
  question: Topic | null;
  /** Player who wrote the current question (player-questions mode). */
  topicBy?: string | null;
  candidates: string[];
  allowSelf: boolean;
  anonymous: boolean;
  myVote?: string | null;
  result?: { tally: Tally[]; winners: string[]; total: number };
  summary?: { question: string; winners: string[]; count: number }[];
}

export interface Insight {
  /** English template with {placeholders} (translated by the client) and its values. */
  k?: string;
  v?: Record<string, string | number>;
  emoji: string;
  title: string;
  text: string;
}

export interface TierListData {
  topic: Topic | null;
  /** Player who wrote the current topic (player-topics mode). */
  topicBy?: string | null;
  tiers: string[];
  /** Who this viewer has to place. */
  targets: string[];
  myPlacement?: Record<string, number> | null;
  result?: {
    group: { id: string; avg: number; tier: number; votes: number }[];
    rankers: { id?: string; label: string; placement: Record<string, number> }[];
    insights: Insight[];
  };
  summary?: { topic: string; top: string[]; bottom: string[] }[];
}

export interface LiarData {
  mode: 'blind' | 'different';
  /** Only on a player's own phone. */
  card?: { text: string; description?: string; images?: string[]; isLiar?: boolean } | null;
  order: string[];
  candidates: string[];
  myVote?: string | null;
  result?: {
    liar: string;
    caught: boolean;
    question: string;
    liarText: string | null;
    tally: Tally[];
    gained: Record<string, number>;
  };
}

export interface WhoSaidData {
  question: Topic | null;
  myAnswer?: string | null;
  answer?: { text: string; index: number; total: number; mine?: boolean } | null;
  candidates: string[];
  myGuess?: string | null;
  result?: { author: string; guesses: Record<string, string>; correct: string[]; gained: Record<string, number> };
}

export interface WyrData {
  item: (Topic & Pick<ContentItem, 'a' | 'b' | 'aImage' | 'bImage'>) | null;
  anonymous: boolean;
  myChoice?: 'a' | 'b' | null;
  result?: { a: number; b: number; aVoters?: string[]; bVoters?: string[] };
  summary?: { text: string; a: string; b: string; aCount: number; bCount: number }[];
}

export interface DrawEntry {
  by: string;
  kind: 'drawing' | 'guess';
  /** Data URL for drawings, text for guesses; '' when skipped. */
  value: string;
}

export interface DrawData {
  steps: number;
  task?: { kind: 'draw' | 'guess'; prompt?: string; drawing?: string; done: boolean } | null;
  reveal?: { chain: number; chains: number; owner: string; prompt: string; entries: DrawEntry[]; total: number } | null;
  gallery?: { owner: string; prompt: string; last: DrawEntry | null; firstDrawing: string | null }[];
}
