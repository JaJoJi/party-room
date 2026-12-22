import type { ContentItem, Insight, TierListData } from '@party/shared';
import { DEFAULT_TIERS } from '@party/shared';
import { addPoints, pickRounds, topicOf, type BaseState, type GameModule } from './types.ts';

type Placement = Record<string, number>;

interface S extends BaseState {
  phase: 'rank' | 'reveal' | 'final';
  topics: ContentItem[];
  tiers: string[];
  includeSelf: boolean;
  anonymous: boolean;
  ranks: Record<string, Placement>[];
}

const targetsFor = (s: S, ranker: string) => (s.includeSelf ? s.players : s.players.filter((p) => p !== ranker));

export interface TierResult {
  group: { id: string; avg: number; tier: number; votes: number }[];
  insights: Insight[];
  /** "Reads the room" points: one per target placed in the same tier as the group. */
  gained: Record<string, number>;
  /** Ranker with the hottest take, if it was hot enough to mention. */
  hotBy?: string;
}

/** Insight text in English plus its template, so phones can show it in their own language. */
function tx(k: string, v: Record<string, string | number>) {
  return { text: k.replace(/\{(\w+)\}/g, (_, x) => String(v[x])), k, v };
}

export function computeTierResult(
  ranks: Record<string, Placement>,
  players: string[],
  tiers: string[],
  names: Record<string, string>,
): TierResult {
  const n = (id: string) => names[id] ?? '???';
  const scores = new Map<string, number[]>();
  for (const id of players) scores.set(id, []);
  for (const placement of Object.values(ranks))
    for (const [target, t] of Object.entries(placement)) scores.get(target)?.push(t);

  const group = players
    .map((id) => {
      const v = scores.get(id)!;
      const avg = v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN;
      return { id, avg, tier: Number.isNaN(avg) ? -1 : Math.round(avg), votes: v.length };
    })
    .filter((g) => g.votes > 0)
    .sort((a, b) => a.avg - b.avg);
  const avgOf = new Map(group.map((g) => [g.id, g]));

  const insights: Insight[] = [];
  const gained: Record<string, number> = {};
  const rankers = Object.keys(ranks);

  // Hot take: the single placement furthest from the group.
  let hot: { r: string; t: string; d: number; placed: number } | null = null;
  for (const r of rankers)
    for (const [t, placed] of Object.entries(ranks[r])) {
      const g = avgOf.get(t);
      if (!g || g.votes < 2) continue;
      const d = Math.abs(placed - g.avg);
      if (!hot || d > hot.d) hot = { r, t, d, placed };
    }
  let hotBy: string | undefined;
  if (hot && hot.d >= 1.5) {
    hotBy = hot.r;
    const g = avgOf.get(hot.t)!;
    insights.push({
      emoji: '🌶️',
      title: 'Hottest take',
      ...(hot.r === hot.t
        ? tx('{a} put themselves in {t1}. The group says {t2}.', { a: n(hot.r), t1: tiers[hot.placed], t2: tiers[g.tier] })
        : tx('{a} put {b} in {t1}. The group says {t2}.', { a: n(hot.r), b: n(hot.t), t1: tiers[hot.placed], t2: tiers[g.tier] })),
    });
  }

  // Consensus and controversy (standard deviation).
  const spread = group
    .filter((g) => g.votes >= 2)
    .map((g) => {
      const v = scores.get(g.id)!;
      const sd = Math.sqrt(v.reduce((a, x) => a + (x - g.avg) ** 2, 0) / v.length);
      return { ...g, sd };
    })
    .sort((a, b) => a.sd - b.sd);
  if (spread.length >= 2) {
    const calm = spread[0];
    const wild = spread[spread.length - 1];
    if (calm.sd < 0.6)
      insights.push({ emoji: '🤝', title: 'Everyone agrees', ...tx('{a} is {t1} tier. No debate.', { a: n(calm.id), t1: tiers[calm.tier] }) });
    if (wild.sd >= 1 && wild.id !== calm.id) {
      const v = scores.get(wild.id)!;
      insights.push({
        emoji: '⚔️',
        title: 'Most divisive',
        ...tx('{a} got everything from {t1} to {t2}.', { a: n(wild.id), t1: tiers[Math.min(...v)], t2: tiers[Math.max(...v)] }),
      });
    }
  }

  // Self image vs the group (only when people rank themselves).
  let ego: { id: string; d: number } | null = null;
  for (const r of rankers) {
    const self = ranks[r][r];
    if (self === undefined) continue;
    const others = Object.entries(ranks)
      .filter(([k]) => k !== r)
      .map(([, p]) => p[r])
      .filter((x) => x !== undefined);
    if (!others.length) continue;
    const oAvg = others.reduce((a, b) => a + b, 0) / others.length;
    const d = oAvg - self; // positive = rates themselves higher than others do
    if (!ego || Math.abs(d) > Math.abs(ego.d)) ego = { id: r, d };
  }
  if (ego && Math.abs(ego.d) >= 1.5) {
    const self = ranks[ego.id][ego.id];
    const others = Math.round(self + ego.d);
    insights.push(
      ego.d > 0
        ? { emoji: '👑', title: 'Main character energy', ...tx('{a} ranked themselves {t1}. Everyone else says {t2}.', { a: n(ego.id), t1: tiers[self], t2: tiers[others] }) }
        : { emoji: '🥺', title: 'Too humble', ...tx('{a} put themselves in {t1}, but the group says {t2}.', { a: n(ego.id), t1: tiers[self], t2: tiers[others] }) },
    );
  }

  // Reads the room.
  let best: { id: string; pts: number } | null = null;
  for (const r of rankers) {
    let pts = 0;
    for (const [t, placed] of Object.entries(ranks[r])) if (avgOf.get(t)?.tier === placed) pts++;
    gained[r] = pts;
    if (!best || pts > best.pts) best = { id: r, pts };
  }
  if (best && best.pts > 0 && rankers.length >= 2)
    insights.push({
      emoji: '🧠',
      title: 'Reads the room',
      ...tx(best.pts === 1 ? '{a} matched the group on {n} placement.' : '{a} matched the group on {n} placements.', { a: n(best.id), n: best.pts }),
    });

  return { group, insights, gained, hotBy };
}

export const tierList: GameModule<S> = {
  id: 'tierlist',
  start({ players, names, config, content, rng }) {
    const topics = pickRounds(content, config, rng);
    return {
      phase: 'rank',
      round: 0,
      rounds: topics.length,
      players,
      names,
      points: {},
      topics,
      tiers: config.tiers?.length ? config.tiers : DEFAULT_TIERS,
      includeSelf: config.includeSelf ?? true,
      anonymous: config.anonymous ?? false,
      ranks: topics.map(() => ({})),
    };
  },
  stepInfo(s) {
    return {
      step: `${s.round}:${s.phase}`,
      expected: s.phase === 'rank' ? s.players : [],
      submitted: s.phase === 'rank' ? Object.keys(s.ranks[s.round]) : [],
    };
  },
  act(s, pid, action) {
    if (s.phase !== 'rank') return 'Ranking is closed';
    if (action.type !== 'rank') return 'Unknown action';
    const raw = action.placement;
    if (!raw || typeof raw !== 'object') return 'Missing placement';
    const placement: Placement = {};
    for (const t of targetsFor(s, pid)) {
      const v = (raw as Record<string, unknown>)[t];
      if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v >= s.tiers.length) return 'Place everyone in a tier';
      placement[t] = v;
    }
    s.ranks[s.round][pid] = placement;
    return null;
  },
  advance(s) {
    if (s.phase === 'rank') {
      s.phase = 'reveal';
      addPoints(s.points, computeTierResult(s.ranks[s.round], s.players, s.tiers, s.names).gained);
    } else if (s.phase === 'reveal') {
      if (s.round + 1 < s.rounds) {
        s.round++;
        s.phase = 'rank';
      } else s.phase = 'final';
    }
  },
  view(s, { viewer }): TierListData {
    const ranks = s.ranks[s.round] ?? {};
    const data: TierListData = {
      topic: s.phase === 'final' ? null : topicOf(s.topics[s.round]),
      topicBy: s.phase === 'final' ? null : (s.topics[s.round]?.by ?? null),
      tiers: s.tiers,
      targets: viewer.kind === 'player' ? targetsFor(s, viewer.id) : s.players,
    };
    if (viewer.kind === 'player') data.myPlacement = ranks[viewer.id] ?? null;
    if (s.phase === 'reveal') {
      const r = computeTierResult(ranks, s.players, s.tiers, s.names);
      data.result = {
        group: r.group,
        insights: r.insights,
        rankers: Object.entries(ranks).map(([id, placement], i) =>
          s.anonymous ? { label: `Ranker ${i + 1}`, placement } : { id, label: s.names[id], placement },
        ),
      };
    }
    if (s.phase === 'final') {
      data.summary = s.topics.map((t, i) => {
        const { group } = computeTierResult(s.ranks[i], s.players, s.tiers, s.names);
        const best = group[0]?.avg;
        const worst = group[group.length - 1]?.avg;
        return {
          topic: t.text,
          top: group.filter((g) => g.avg === best).map((g) => g.id),
          bottom: group.length > 1 ? group.filter((g) => g.avg === worst).map((g) => g.id) : [],
        };
      });
    }
    return data;
  },
  isOver: (s) => s.phase === 'final',
  drinks(s) {
    if (s.phase !== 'reveal') return null;
    const r = computeTierResult(s.ranks[s.round], s.players, s.tiers, s.names);
    const who: Record<string, number> = {};
    if (r.group.length > 1) {
      const worst = r.group[r.group.length - 1].avg;
      if (worst !== r.group[0].avg) for (const g of r.group) if (g.avg === worst) who[g.id] = 1;
    }
    if (r.hotBy) who[r.hotBy] = (who[r.hotBy] ?? 0) + 1;
    return Object.keys(who).length ? { who, reason: r.hotBy ? 'Bottom tier + hottest take' : 'Bottom tier' } : null;
  },
};
