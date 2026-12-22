import type { ContentItem, WhoSaidData } from '@party/shared';
import { LIMITS } from '@party/shared';
import { addPoints, pickRounds, shuffle, topicOf, type BaseState, type GameModule } from './types.ts';

interface Q {
  answers: Record<string, string>;
  /** Authors in reveal order. */
  queue: string[];
  cursor: number;
  guesses: Record<string, string>[];
  gained: Record<string, number>[];
}

interface S extends BaseState {
  phase: 'write' | 'guess' | 'reveal' | 'final';
  questions: ContentItem[];
  qs: Q[];
}

const emptyQ = (): Q => ({ answers: {}, queue: [], cursor: 0, guesses: [], gained: [] });

export const whoSaid: GameModule<S> = {
  id: 'whosaid',
  start({ players, names, config, content, rng }) {
    const questions = pickRounds(content, config, rng);
    return { phase: 'write', round: 0, rounds: questions.length, players, names, points: {}, questions, qs: [emptyQ()] };
  },
  stepInfo(s) {
    const q = s.qs[s.round];
    if (s.phase === 'write') return { step: `${s.round}:write`, expected: s.players, submitted: Object.keys(q.answers) };
    if (s.phase === 'guess') {
      const author = q.queue[q.cursor];
      return {
        step: `${s.round}:guess:${q.cursor}`,
        expected: s.players.filter((p) => p !== author),
        submitted: Object.keys(q.guesses[q.cursor] ?? {}),
      };
    }
    return { step: `${s.round}:${s.phase}:${q.cursor}`, expected: [], submitted: [] };
  },
  act(s, pid, action) {
    const q = s.qs[s.round];
    if (action.type === 'answer') {
      if (s.phase !== 'write') return 'Answers are closed';
      const text = typeof action.text === 'string' ? action.text.replace(/\s+/g, ' ').trim().slice(0, LIMITS.answer) : '';
      if (!text) return 'Write something first';
      q.answers[pid] = text;
      return null;
    }
    if (action.type === 'guess') {
      if (s.phase !== 'guess') return 'Guessing is closed';
      const author = q.queue[q.cursor];
      if (pid === author) return 'That one is yours';
      const target = String(action.target ?? '');
      if (!s.players.includes(target)) return 'Pick a player';
      if (target === pid) return 'You know you didn’t write it';
      q.guesses[q.cursor][pid] = target;
      return null;
    }
    return 'Unknown action';
  },
  advance(s, rng) {
    const q = s.qs[s.round];
    const nextQuestion = () => {
      if (s.round + 1 < s.rounds) {
        s.round++;
        s.qs.push(emptyQ());
        s.phase = 'write';
      } else s.phase = 'final';
    };
    switch (s.phase) {
      case 'write':
        q.queue = shuffle(Object.keys(q.answers), rng);
        q.guesses = q.queue.map(() => ({}));
        q.gained = q.queue.map(() => ({}));
        if (q.queue.length) s.phase = 'guess';
        else nextQuestion();
        break;
      case 'guess': {
        s.phase = 'reveal';
        const author = q.queue[q.cursor];
        const gained = q.gained[q.cursor];
        for (const [guesser, target] of Object.entries(q.guesses[q.cursor])) {
          if (target === author) gained[guesser] = (gained[guesser] ?? 0) + 1;
          else gained[author] = (gained[author] ?? 0) + 1;
        }
        addPoints(s.points, gained);
        break;
      }
      case 'reveal':
        if (q.cursor + 1 < q.queue.length) {
          q.cursor++;
          s.phase = 'guess';
        } else nextQuestion();
        break;
    }
  },
  view(s, { viewer }): WhoSaidData {
    const q = s.qs[s.round];
    const me = viewer.kind === 'player' ? viewer.id : null;
    const data: WhoSaidData = { question: s.phase === 'final' ? null : topicOf(s.questions[s.round]), candidates: s.players };
    if (me) data.myAnswer = q.answers[me] ?? null;
    if (s.phase === 'guess' || s.phase === 'reveal') {
      const author = q.queue[q.cursor];
      data.answer = { text: q.answers[author], index: q.cursor, total: q.queue.length, ...(me === author ? { mine: true } : {}) };
      if (me) data.myGuess = q.guesses[q.cursor][me] ?? null;
    }
    if (s.phase === 'reveal') {
      const author = q.queue[q.cursor];
      const guesses = q.guesses[q.cursor];
      data.result = {
        author,
        guesses,
        correct: Object.keys(guesses).filter((g) => guesses[g] === author),
        gained: q.gained[q.cursor],
      };
    }
    return data;
  },
  isOver: (s) => s.phase === 'final',
  drinks(s) {
    if (s.phase !== 'reveal') return null;
    const q = s.qs[s.round];
    const author = q.queue[q.cursor];
    const guesses = Object.entries(q.guesses[q.cursor] ?? {});
    if (!guesses.length) return null;
    const wrong = guesses.filter(([, t]) => t !== author).map(([g]) => g);
    if (!wrong.length) return { who: { [author]: 1 }, reason: 'Nobody was fooled' };
    return { who: Object.fromEntries(wrong.map((g) => [g, 1])), reason: 'Wrong guess' };
  },
};
