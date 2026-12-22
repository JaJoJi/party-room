import type { ContentItem, WyrData } from '@party/shared';
import { pickRounds, type BaseState, type GameModule } from './types.ts';

interface S extends BaseState {
  phase: 'vote' | 'reveal' | 'final';
  items: ContentItem[];
  votes: Record<string, 'a' | 'b'>[];
  anonymous: boolean;
}

const split = (v: Record<string, 'a' | 'b'>) => {
  const a = Object.keys(v).filter((k) => v[k] === 'a');
  const b = Object.keys(v).filter((k) => v[k] === 'b');
  return { a, b };
};

export const wyr: GameModule<S> = {
  id: 'wyr',
  start({ players, names, config, content, rng }) {
    const items = pickRounds(content, config, rng);
    return {
      phase: 'vote',
      round: 0,
      rounds: items.length,
      players,
      names,
      points: {},
      items,
      votes: items.map(() => ({})),
      anonymous: config.anonymous ?? false,
    };
  },
  stepInfo(s) {
    return {
      step: `${s.round}:${s.phase}`,
      expected: s.phase === 'vote' ? s.players : [],
      submitted: s.phase === 'vote' ? Object.keys(s.votes[s.round]) : [],
    };
  },
  act(s, pid, action) {
    if (s.phase !== 'vote') return 'Voting is closed';
    if (action.type !== 'choose' || (action.choice !== 'a' && action.choice !== 'b')) return 'Pick A or B';
    s.votes[s.round][pid] = action.choice;
    return null;
  },
  advance(s) {
    if (s.phase === 'vote') s.phase = 'reveal';
    else if (s.phase === 'reveal') {
      if (s.round + 1 < s.rounds) {
        s.round++;
        s.phase = 'vote';
      } else s.phase = 'final';
    }
  },
  view(s, { viewer }): WyrData {
    const it = s.items[s.round];
    const data: WyrData = {
      item:
        s.phase === 'final' || !it
          ? null
          : { text: it.text, description: it.description, images: it.images, a: it.a, b: it.b, aImage: it.aImage, bImage: it.bImage },
      anonymous: s.anonymous,
    };
    if (viewer.kind === 'player') data.myChoice = s.votes[s.round]?.[viewer.id] ?? null;
    if (s.phase === 'reveal') {
      const { a, b } = split(s.votes[s.round]);
      data.result = { a: a.length, b: b.length, ...(s.anonymous ? {} : { aVoters: a, bVoters: b }) };
    }
    if (s.phase === 'final') {
      data.summary = s.items.map((x, i) => {
        const { a, b } = split(s.votes[i]);
        return { text: x.text, a: x.a ?? 'A', b: x.b ?? 'B', aCount: a.length, bCount: b.length };
      });
    }
    return data;
  },
  isOver: (s) => s.phase === 'final',
  drinks(s) {
    if (s.phase !== 'reveal') return null;
    const { a, b } = split(s.votes[s.round]);
    if (!a.length && !b.length) return null;
    if (a.length === b.length) return { who: Object.fromEntries([...a, ...b].map((p) => [p, 1])), reason: 'Perfect split: everyone drinks' };
    const minority = a.length < b.length ? a : b;
    return minority.length ? { who: Object.fromEntries(minority.map((p) => [p, 1])), reason: 'The minority' } : null;
  },
};
