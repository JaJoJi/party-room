import type { DrawData, DrawEntry } from '@party/shared';
import { generateContent, LIMITS, contentKey } from '@party/shared';
import { shuffle, type BaseState, type GameModule } from './types.ts';

interface Chain {
  owner: string;
  prompt: string;
  entries: DrawEntry[];
}

interface S extends BaseState {
  phase: 'play' | 'reveal' | 'final';
  /** Seat order; chain i starts with order[i]. */
  order: string[];
  chains: Chain[];
  /** Current play step (0 = draw the prompt). round === step during play. */
  steps: number;
  stepSeconds: number;
  /** During reveal: how many entries of chain `round` are shown. */
  shown: number;
}

const DATA_URL_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const kindAt = (step: number): DrawEntry['kind'] => (step % 2 === 0 ? 'drawing' : 'guess');
/** Chain the player in seat `seat` works on at `step`. */
const chainFor = (s: S, seat: number, step: number) => (seat - step + s.order.length * 4) % s.order.length;

function submittedAt(s: S, step: number) {
  return s.order.filter((_, seat) => s.chains[chainFor(s, seat, step)].entries.length > step);
}

function setDeadline(s: S) {
  s.deadline = s.phase === 'play' && s.stepSeconds > 0 ? Date.now() + s.stepSeconds * 1000 : null;
}

/** Gives each seat a custom prompt, avoiding a player's own prompt when possible (a few random tries is plenty). */
function assignPrompts(order: string[], items: { text: string; by?: string }[], rng: () => number): (string | undefined)[] {
  let best: (string | undefined)[] = [];
  let bestClashes = Infinity;
  for (let attempt = 0; attempt < 30 && bestClashes > 0; attempt++) {
    const list = shuffle(items, rng);
    const clashes = order.filter((p, i) => list[i]?.by === p).length;
    if (clashes < bestClashes) {
      bestClashes = clashes;
      best = order.map((_, i) => list[i]?.text);
    }
  }
  return best;
}

const words = (t: string) => new Set(t.toLowerCase().match(/[a-z]{3,}/g) ?? []);

export const draw: GameModule<S> = {
  id: 'draw',
  start({ players, names, config, content, rng, lang }) {
    const order = shuffle(players, rng);
    const used = new Set<string>();
    const custom = assignPrompts(order, content.filter((c) => c.text), rng);
    const prompts = order.map((_, i) => {
      if (custom[i]) return custom[i];
      const g = generateContent('draw', 'any', used, rng, lang);
      const text = g?.text ?? 'A happy accident';
      used.add(contentKey('draw', { text }));
      return text;
    });
    const n = order.length;
    const max = config.rounds && config.rounds > 0 ? Math.min(config.rounds, n) : n;
    const s: S = {
      phase: 'play',
      round: 0,
      rounds: max,
      steps: max,
      players,
      names,
      points: {},
      order,
      chains: order.map((owner, i) => ({ owner, prompt: prompts[i], entries: [] })),
      stepSeconds: config.stepSeconds ?? 0,
      shown: 0,
      deadline: null,
    };
    setDeadline(s);
    return s;
  },
  stepInfo(s) {
    if (s.phase === 'play') return { step: `play:${s.round}`, expected: s.order, submitted: submittedAt(s, s.round) };
    return { step: `${s.phase}:${s.round}:${s.shown}`, expected: [], submitted: [] };
  },
  act(s, pid, action) {
    if (s.phase !== 'play') return 'Not your turn';
    if (action.type !== 'submit') return 'Unknown action';
    const seat = s.order.indexOf(pid);
    if (seat < 0) return 'You are watching this game';
    const chain = s.chains[chainFor(s, seat, s.round)];
    if (chain.entries.length > s.round) return 'Already submitted';
    const kind = kindAt(s.round);
    let value = typeof action.value === 'string' ? action.value : '';
    if (kind === 'drawing') {
      if (value.length > LIMITS.drawingBytes || !DATA_URL_RE.test(value)) return 'That drawing could not be sent';
    } else {
      value = value.replace(/\s+/g, ' ').trim().slice(0, LIMITS.guess);
      if (!value) return 'Type a guess';
    }
    chain.entries.push({ by: pid, kind, value });
    return null;
  },
  advance(s) {
    if (s.phase === 'play') {
      // Fill in anyone who ran out of time.
      s.order.forEach((pid, seat) => {
        const chain = s.chains[chainFor(s, seat, s.round)];
        if (chain.entries.length <= s.round) chain.entries.push({ by: pid, kind: kindAt(s.round), value: '' });
      });
      if (s.round + 1 < s.steps) s.round++;
      else {
        s.phase = 'reveal';
        s.round = 0;
        s.rounds = s.chains.length;
        s.shown = 1;
      }
      setDeadline(s);
      return;
    }
    if (s.phase === 'reveal') {
      const chain = s.chains[s.round];
      if (s.shown < chain.entries.length) s.shown++;
      else if (s.round + 1 < s.chains.length) {
        s.round++;
        s.shown = 1;
      } else {
        s.phase = 'final';
        s.deadline = null;
      }
    }
  },
  view(s, { viewer }): DrawData {
    const data: DrawData = { steps: s.steps };
    if (s.phase === 'play' && viewer.kind === 'player') {
      const seat = s.order.indexOf(viewer.id);
      if (seat >= 0) {
        const chain = s.chains[chainFor(s, seat, s.round)];
        const kind = kindAt(s.round);
        const prev = chain.entries[s.round - 1];
        data.task = {
          kind: kind === 'drawing' ? 'draw' : 'guess',
          done: chain.entries.length > s.round,
          ...(kind === 'drawing'
            ? { prompt: s.round === 0 ? chain.prompt : prev?.value || '(they skipped, draw anything!)' }
            : { drawing: prev?.value ?? '' }),
        };
      }
    }
    if (s.phase === 'reveal') {
      const chain = s.chains[s.round];
      data.reveal = {
        chain: s.round,
        chains: s.chains.length,
        owner: chain.owner,
        prompt: chain.prompt,
        entries: chain.entries.slice(0, s.shown),
        total: chain.entries.length,
      };
    }
    if (s.phase === 'final' && viewer.kind === 'screen') {
      data.gallery = s.chains.map((c) => ({
        owner: c.owner,
        prompt: c.prompt,
        last: c.entries[c.entries.length - 1] ?? null,
        firstDrawing: c.entries.find((e) => e.kind === 'drawing' && e.value)?.value ?? null,
      }));
    }
    return data;
  },
  isOver: (s) => s.phase === 'final',
  drinks(s) {
    if (s.phase !== 'reveal') return null;
    const chain = s.chains[s.round];
    if (s.shown < chain.entries.length) return null;
    const who: Record<string, number> = {};
    for (const e of chain.entries) if (!e.value) who[e.by] = (who[e.by] ?? 0) + 1;
    const last = chain.entries[chain.entries.length - 1];
    let broke = false;
    if (last?.kind === 'guess' && last.value) {
      const p = words(chain.prompt);
      broke = ![...words(last.value)].some((w) => p.has(w));
      if (broke) who[last.by] = (who[last.by] ?? 0) + 1;
    }
    return Object.keys(who).length ? { who, reason: broke ? 'The chain broke' : 'Skipped a turn' } : null;
  },
};
