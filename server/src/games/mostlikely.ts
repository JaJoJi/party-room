import type { ContentItem, MostLikelyData } from '@party/shared';
import { addPoints, pickRounds, tally, topicOf, type BaseState, type GameModule } from './types.ts';

interface S extends BaseState {
  phase: 'vote' | 'reveal' | 'final';
  questions: ContentItem[];
  votes: Record<string, string>[];
  anonymous: boolean;
  allowSelf: boolean;
}

export const mostLikely: GameModule<S> = {
  id: 'mostlikely',
  start({ players, names, config, content, rng }) {
    const questions = pickRounds(content, config, rng);
    return {
      phase: 'vote',
      round: 0,
      rounds: questions.length,
      players,
      names,
      points: {},
      questions,
      votes: questions.map(() => ({})),
      anonymous: config.anonymous ?? true,
      allowSelf: config.allowSelf ?? false,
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
    if (action.type !== 'vote') return 'Unknown action';
    const target = String(action.target ?? '');
    if (!s.players.includes(target)) return 'Pick a player';
    if (!s.allowSelf && target === pid) return 'You can’t vote for yourself';
    s.votes[s.round][pid] = target;
    return null;
  },
  advance(s) {
    if (s.phase === 'vote') {
      s.phase = 'reveal';
      const { winners } = tally(s.votes[s.round], s.players, true);
      const gained: Record<string, number> = {};
      for (const [voter, target] of Object.entries(s.votes[s.round])) if (winners.includes(target)) gained[voter] = 1;
      addPoints(s.points, gained);
    } else if (s.phase === 'reveal') {
      if (s.round + 1 < s.rounds) {
        s.round++;
        s.phase = 'vote';
      } else s.phase = 'final';
    }
  },
  view(s, { viewer }): MostLikelyData {
    const votes = s.votes[s.round] ?? {};
    const data: MostLikelyData = {
      topicBy: s.phase === 'final' ? null : (s.questions[s.round]?.by ?? null),
      question: s.phase === 'final' ? null : topicOf(s.questions[s.round]),
      candidates: s.players,
      allowSelf: s.allowSelf,
      anonymous: s.anonymous,
    };
    if (viewer.kind === 'player') data.myVote = votes[viewer.id] ?? null;
    if (s.phase === 'reveal') {
      const { rows, winners } = tally(votes, s.players, s.anonymous);
      data.result = { tally: rows, winners, total: Object.keys(votes).length };
    }
    if (s.phase === 'final') {
      data.summary = s.questions.map((q, i) => {
        const { rows, winners } = tally(s.votes[i], s.players, true);
        return { question: q.text, winners, count: rows[0]?.count ?? 0 };
      });
    }
    return data;
  },
  isOver: (s) => s.phase === 'final',
  drinks(s) {
    if (s.phase !== 'reveal') return null;
    const { winners } = tally(s.votes[s.round], s.players, true);
    return winners.length ? { who: Object.fromEntries(winners.map((w) => [w, 1])), reason: 'Most votes' } : null;
  },
};
