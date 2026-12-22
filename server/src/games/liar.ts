import type { ContentItem, LiarData } from '@party/shared';
import { addPoints, pickRounds, shuffle, tally, type BaseState, type GameModule } from './types.ts';

export const BLIND_LIAR_TEXT = 'You are the LIAR 🤫 You don’t know the question. Listen to the others and bluff a believable answer.';

interface Round {
  liar: string;
  order: string[];
  seen: string[];
  votes: Record<string, string>;
  gained: Record<string, number>;
}

interface S extends BaseState {
  phase: 'brief' | 'discuss' | 'vote' | 'reveal' | 'final';
  mode: 'blind' | 'different';
  prompts: ContentItem[];
  rs: Round[];
}

const useDifferent = (s: S, p: ContentItem) => s.mode === 'different' && !!p.liarText;

/** Picks a liar: never the prompt's author (they know the question), and not the same liar twice in a row if possible. */
function newRound(players: string[], prevLiar: string | undefined, author: string | undefined, rng: () => number): Round {
  let pool = players.filter((p) => p !== author);
  if (!pool.length) pool = players;
  if (pool.length > 2 && prevLiar) pool = pool.filter((p) => p !== prevLiar);
  const liar = pool[Math.floor(rng() * pool.length)];
  return { liar, order: shuffle(players, rng), seen: [], votes: {}, gained: {} };
}

export const liar: GameModule<S> = {
  id: 'liar',
  start({ players, names, config, content, rng }) {
    const prompts = pickRounds(content, config, rng);
    return {
      phase: 'brief',
      round: 0,
      rounds: prompts.length,
      players,
      names,
      points: {},
      mode: config.liarMode ?? 'blind',
      prompts,
      rs: [newRound(players, undefined, prompts[0]?.by, rng)],
    };
  },
  stepInfo(s) {
    const r = s.rs[s.round];
    const step = `${s.round}:${s.phase}`;
    if (s.phase === 'brief') return { step, expected: s.players, submitted: r.seen };
    if (s.phase === 'vote') return { step, expected: s.players, submitted: Object.keys(r.votes) };
    return { step, expected: [], submitted: [] };
  },
  act(s, pid, action) {
    const r = s.rs[s.round];
    if (action.type === 'seen') {
      if (s.phase !== 'brief') return 'Too late';
      if (!r.seen.includes(pid)) r.seen.push(pid);
      return null;
    }
    if (action.type === 'vote') {
      if (s.phase !== 'vote') return 'Voting is closed';
      const target = String(action.target ?? '');
      if (!s.players.includes(target)) return 'Pick a player';
      if (target === pid) return 'You can’t vote for yourself';
      r.votes[pid] = target;
      return null;
    }
    return 'Unknown action';
  },
  advance(s, rng) {
    const r = s.rs[s.round];
    switch (s.phase) {
      case 'brief':
        s.phase = 'discuss';
        break;
      case 'discuss':
        s.phase = 'vote';
        break;
      case 'vote': {
        s.phase = 'reveal';
        const { winners } = tally(r.votes, s.players, true);
        const caught = winners.length === 1 && winners[0] === r.liar;
        for (const [voter, target] of Object.entries(r.votes)) if (target === r.liar && voter !== r.liar) r.gained[voter] = 1;
        if (!caught) r.gained[r.liar] = (r.gained[r.liar] ?? 0) + 2;
        addPoints(s.points, r.gained);
        break;
      }
      case 'reveal':
        if (s.round + 1 < s.rounds) {
          s.round++;
          s.rs.push(newRound(s.players, r.liar, s.prompts[s.round]?.by, rng));
          s.phase = 'brief';
        } else s.phase = 'final';
        break;
    }
  },
  view(s, { viewer }): LiarData {
    const r = s.rs[s.round];
    const p = s.prompts[s.round];
    const data: LiarData = { mode: s.mode, order: s.phase === 'final' ? [] : r.order, candidates: s.players };
    const live = s.phase === 'brief' || s.phase === 'discuss' || s.phase === 'vote';
    if (viewer.kind === 'player' && live && s.players.includes(viewer.id)) {
      const isLiar = viewer.id === r.liar;
      if (useDifferent(s, p)) {
        // The liar doesn't know: both cards look the same, and no images (they would give it away).
        data.card = { text: isLiar ? p.liarText! : p.text };
      } else {
        data.card = isLiar
          ? { text: BLIND_LIAR_TEXT, isLiar: true }
          : { text: p.text, description: p.description, images: p.images, isLiar: false };
      }
    }
    if (viewer.kind === 'player') data.myVote = r.votes[viewer.id] ?? null;
    if (s.phase === 'reveal') {
      const { rows, winners } = tally(r.votes, s.players, false);
      data.result = {
        liar: r.liar,
        caught: winners.length === 1 && winners[0] === r.liar,
        question: p.text,
        liarText: useDifferent(s, p) ? p.liarText! : null,
        tally: rows,
        gained: r.gained,
      };
    }
    return data;
  },
  isOver: (s) => s.phase === 'final',
  drinks(s) {
    if (s.phase !== 'reveal') return null;
    const r = s.rs[s.round];
    const { winners } = tally(r.votes, s.players, true);
    if (winners.length === 1 && winners[0] === r.liar) return { who: { [r.liar]: 3 }, reason: 'Caught lying' };
    const who = Object.fromEntries(s.players.filter((p) => p !== r.liar && r.votes[p] !== r.liar).map((p) => [p, 1]));
    return Object.keys(who).length ? { who, reason: 'The liar fooled you' } : null;
  },
};
