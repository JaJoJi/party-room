import { describe, expect, it } from 'vitest';
import type { CollectData, ContentItem, LiarData, MostLikelyData, RoomView, TierListData, WhoSaidData, DrawData } from '@party/shared';
import { CATEGORIES, GAME_IDS, bankSize } from '@party/shared';
import { Room } from '../src/room.ts';
import { computeTierResult } from '../src/games/tierlist.ts';
import { BLIND_LIAR_TEXT } from '../src/games/liar.ts';

/** Deterministic rng. */
function seeded(seed = 42) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 2 ** 32;
    return s / 2 ** 32;
  };
}

function makeRoom(n: number) {
  const sent: { sid: string; event: string; payload: any }[] = [];
  const room = new Room('TEST', (sid, event, payload) => sent.push({ sid, event, payload }), seeded());
  room.attach('host', { kind: 'host' });
  room.attach('screen', { kind: 'screen' });
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    const r = room.join(`P${i}`, undefined);
    if ('error' in r) throw new Error(r.error);
    room.attach(`s${i}`, { kind: 'player', playerId: r.player.id });
    ids.push(r.player.id);
  }
  const last = (sid: string): RoomView => [...sent].reverse().find((m) => m.sid === sid && m.event === 'state')!.payload;
  const step = () => room.gameView({ kind: 'screen' })!.step;
  return { room, ids, sent, last, step };
}

const q = (text: string, extra: Partial<ContentItem> = {}): ContentItem => ({ id: text, text, ...extra });

describe('room', () => {
  it('rejects duplicate names and supports rejoin by token', () => {
    const { room } = makeRoom(1);
    expect(room.join('p0', undefined)).toEqual({ error: 'That nickname is taken in this room' });
    const a = room.join('Zed', undefined);
    if ('error' in a) throw new Error();
    const again = room.join('', a.player.token);
    expect('player' in again && again.player.id).toBe(a.player.id);
  });

  it('banned players cannot rejoin with their token', () => {
    const { room, ids } = makeRoom(2);
    const token = room.players.get(ids[0])!.token;
    room.removePlayer(ids[0], true);
    expect(room.join('P0', token)).toEqual({ error: 'The host removed you from this room' });
  });

  it('requires content and enough players', () => {
    const { room } = makeRoom(1);
    room.select('mostlikely');
    expect(room.start()?.error).toMatch(/at least 2/);
    const r2 = makeRoom(3).room;
    r2.saveSetup('mostlikely', { playerTopics: false }, []);
    r2.select('mostlikely');
    expect(r2.start()?.error).toMatch(/Add at least one/);
  });

  it('only sends setups to the host', () => {
    const { room, last } = makeRoom(2);
    room.saveSetup('liar', { playerTopics: false }, [q('secret question', { liarText: 'other' })]);
    room.broadcast();
    expect(last('host').setups?.liar.content[0].text).toBe('secret question');
    expect(last('screen').setups).toBeUndefined();
    expect(last('s0').setups).toBeUndefined();
  });

  it('rejects stale steps and actions from spectators', () => {
    const { room, ids, step } = makeRoom(3);
    room.saveSetup('mostlikely', { playerTopics: false, shuffle: false }, [q('A?'), q('B?')]);
    room.select('mostlikely');
    expect(room.start()).toBeNull();
    const late = room.join('Late', undefined);
    if ('error' in late) throw new Error();
    expect(room.act(late.player.id, step(), { type: 'vote', target: ids[0] })?.error).toMatch(/watching/);
    const old = step();
    room.advance();
    expect(room.act(ids[0], old, { type: 'vote', target: ids[1] })?.error).toBe('That round is over');
  });

  it('random never repeats within a room', () => {
    const { room } = makeRoom(2);
    const seen = new Set<string>();
    for (let i = 0; i < 12; i++) {
      const r = room.random('mostlikely', 'funny', 1);
      if ('error' in r) throw new Error();
      for (const it of r.items) {
        expect(seen.has(it.text)).toBe(false);
        seen.add(it.text);
      }
    }
  });
});

describe('most likely to', () => {
  it('auto-reveals when everyone voted, blocks self votes, scores the majority', () => {
    const { room, ids, step, last } = makeRoom(3);
    room.saveSetup('mostlikely', { playerTopics: false, shuffle: false, allowSelf: false, anonymous: true }, [q('Who?')]);
    room.select('mostlikely');
    room.start();
    expect(room.act(ids[0], step(), { type: 'vote', target: ids[0] })?.error).toMatch(/yourself/);
    room.act(ids[0], step(), { type: 'vote', target: ids[1] });
    room.act(ids[1], step(), { type: 'vote', target: ids[2] });
    // Changing a vote overwrites only your own entry.
    room.act(ids[0], step(), { type: 'vote', target: ids[2] });
    expect(room.gameView({ kind: 'screen' })!.phase).toBe('vote');
    room.act(ids[2], step(), { type: 'vote', target: ids[1] });
    const v = last('screen').game!;
    expect(v.phase).toBe('reveal');
    const d = v.data as MostLikelyData;
    expect(d.result!.winners).toEqual([ids[2]]);
    expect(d.result!.tally[0].voters).toBeUndefined(); // anonymous
    expect(v.points).toEqual({ [ids[0]]: 1, [ids[1]]: 1 });
    room.advance();
    expect(room.gameView({ kind: 'screen' })!.phase).toBe('final');
    expect(room.players.get(ids[0])!.score).toBe(1);
  });

  it('kicking a player who has not voted lets the round continue', () => {
    const { room, ids, step } = makeRoom(3);
    room.saveSetup('mostlikely', { playerTopics: false, shuffle: false }, [q('Who?')]);
    room.select('mostlikely');
    room.start();
    room.act(ids[0], step(), { type: 'vote', target: ids[1] });
    room.act(ids[1], step(), { type: 'vote', target: ids[0] });
    room.removePlayer(ids[2], true);
    expect(room.gameView({ kind: 'screen' })!.phase).toBe('reveal');
  });
});

describe('tier list', () => {
  it('validates complete placements and computes the group', () => {
    const { room, ids, step, last } = makeRoom(3);
    room.saveSetup('tierlist', { tiers: ['S', 'A', 'B'], includeSelf: true, playerTopics: false }, [q('Smartest')]);
    room.select('tierlist');
    room.start();
    expect(room.act(ids[0], step(), { type: 'rank', placement: { [ids[0]]: 0 } })?.error).toMatch(/Place everyone/);
    expect(room.act(ids[0], step(), { type: 'rank', placement: { [ids[0]]: 0, [ids[1]]: 9, [ids[2]]: 1 } })?.error).toMatch(/Place everyone/);
    const all = (a: number, b: number, c: number) => ({ [ids[0]]: a, [ids[1]]: b, [ids[2]]: c });
    room.act(ids[0], step(), { type: 'rank', placement: all(0, 1, 2) });
    room.act(ids[1], step(), { type: 'rank', placement: all(0, 1, 2) });
    room.act(ids[2], step(), { type: 'rank', placement: all(0, 2, 1) });
    const d = last('screen').game!.data as TierListData;
    expect(d.result!.group[0]).toMatchObject({ id: ids[0], avg: 0, tier: 0 });
    expect(d.result!.rankers).toHaveLength(3);
  });

  it('excludes yourself when includeSelf is off', () => {
    const { room, ids, last } = makeRoom(3);
    room.saveSetup('tierlist', { includeSelf: false, playerTopics: false }, [q('Funniest')]);
    room.select('tierlist');
    room.start();
    expect((last('s0').game!.data as TierListData).targets).toEqual([ids[1], ids[2]]);
  });

  it('collects one topic per player before ranking, with no host content needed', () => {
    const { room, ids, step, last } = makeRoom(3);
    room.saveSetup('tierlist', { playerTopics: true, shuffle: false }, []);
    room.select('tierlist');
    expect(room.start()).toBeNull();
    expect(last('screen').game!.phase).toBe('collect');
    expect(room.act(ids[0], step(), { type: 'topic', text: '' })?.error).toMatch(/missing/);
    expect(room.act(ids[0], step(), { type: 'topic', text: 'Best cook' })).toBeNull();
    expect(room.act(ids[1], step(), { type: 'topic', text: 'best COOK' })?.error).toMatch(/already/);
    // Players can change their own topic; the screen never sees topic texts during collecting.
    expect(room.act(ids[0], step(), { type: 'topic', text: 'Best chef' })).toBeNull();
    expect((last('s0').game!.data as CollectData).collect.mine!.text).toBe('Best chef');
    room.act(ids[1], step(), { type: 'topic', text: 'Worst driver' });
    expect(JSON.stringify(last('screen').game)).not.toContain('Best chef');
    room.act(ids[2], step(), { type: 'topic', text: 'Loudest laugh', images: ['/uploads/0123456789abcdef.png', 'javascript:x'] });
    const v = last('screen').game!;
    expect(v.phase).toBe('rank');
    expect(v.rounds).toBe(3);
    const d = v.data as TierListData;
    expect(ids).toContain(d.topicBy);
    const all = (room.game!.state as any).topics.map((t: any) => t.text).sort();
    expect(all).toEqual(['Best chef', 'Loudest laugh', 'Worst driver']);
    const loud = (room.game!.state as any).topics.find((t: any) => t.text === 'Loudest laugh');
    expect(loud.images).toEqual(['/uploads/0123456789abcdef.png']);
  });

  it('host topics are kept alongside player topics; skipping with none collected ends the game', () => {
    const a = makeRoom(2);
    a.room.saveSetup('tierlist', { playerTopics: true }, [q('Host topic')]);
    a.room.select('tierlist');
    a.room.start();
    a.room.act(a.ids[0], a.step(), { type: 'topic', text: 'Player topic' });
    a.room.advance();
    expect((a.room.game!.state as any).topics.map((t: any) => t.text).sort()).toEqual(['Host topic', 'Player topic']);
    const b = makeRoom(2);
    b.room.saveSetup('tierlist', { playerTopics: true }, []);
    b.room.select('tierlist');
    b.room.start();
    b.room.advance();
    expect(b.room.game).toBeNull(); // nothing written: back to the lobby
    expect(b.room.gameView({ kind: 'screen' })).toBeNull();
  });

  it('finds hot takes and ego gaps', () => {
    const tiers = ['S', 'A', 'B', 'C', 'D', 'F'];
    const names = { a: 'Ann', b: 'Ben', c: 'Cat', d: 'Dan' };
    const r = computeTierResult(
      {
        a: { a: 0, b: 1, c: 5, d: 2 },
        b: { a: 4, b: 1, c: 0, d: 2 },
        c: { a: 5, b: 1, c: 0, d: 2 },
        d: { a: 4, b: 1, c: 0, d: 2 },
      },
      ['a', 'b', 'c', 'd'],
      tiers,
      names,
    );
    const titles = r.insights.map((i) => i.title);
    expect(titles).toContain('Hottest take');
    expect(titles).toContain('Main character energy');
    expect(titles).toContain('Everyone agrees');
  });
});

describe('find the liar', () => {
  function setup(mode: 'blind' | 'different') {
    const ctx = makeRoom(4);
    ctx.room.saveSetup('liar', { playerTopics: false, liarMode: mode, shuffle: false }, [q('Best holiday?', { liarText: 'Worst holiday?', images: ['/uploads/0123456789abcdef0123456789abcdef.webp'] })]);
    ctx.room.select('liar');
    expect(ctx.room.start()).toBeNull();
    const liar = (ctx.room.game!.state as any).rs[0].liar as string;
    return { ...ctx, liar };
  }

  it('never shows roles or the question on the big screen', () => {
    const { last } = setup('blind');
    const screen = JSON.stringify(last('screen'));
    expect(screen).not.toContain('Best holiday?');
    expect(screen).not.toContain('Worst holiday?');
    expect((last('screen').game!.data as LiarData).card).toBeUndefined();
    expect(JSON.stringify(last('host').game)).not.toContain('"liar":');
  });

  it('blind mode: liar is told, others see the question', () => {
    const { ids, liar, last } = setup('blind');
    for (let i = 0; i < 4; i++) {
      const card = (last(`s${i}`).game!.data as LiarData).card!;
      if (ids[i] === liar) expect(card).toEqual({ text: BLIND_LIAR_TEXT, isLiar: true });
      else expect(card.text).toBe('Best holiday?');
    }
  });

  it('different mode: cards look alike and hide images', () => {
    const { ids, liar, last } = setup('different');
    for (let i = 0; i < 4; i++) {
      const card = (last(`s${i}`).game!.data as LiarData).card!;
      expect(Object.keys(card)).toEqual(['text']);
      expect(card.text).toBe(ids[i] === liar ? 'Worst holiday?' : 'Best holiday?');
    }
  });

  it('full round: catch the liar and score', () => {
    const { room, ids, liar, step, last } = setup('blind');
    for (const id of ids) room.act(id, step(), { type: 'seen' });
    expect(room.gameView({ kind: 'screen' })!.phase).toBe('discuss');
    room.advance();
    const honest = ids.filter((i) => i !== liar);
    for (const id of honest) room.act(id, step(), { type: 'vote', target: liar });
    expect(room.act(liar, step(), { type: 'vote', target: liar })?.error).toMatch(/yourself/);
    room.act(liar, step(), { type: 'vote', target: honest[0] });
    const d = last('screen').game!.data as LiarData;
    expect(d.result).toMatchObject({ liar, caught: true, question: 'Best holiday?' });
    for (const id of honest) expect(d.result!.gained[id]).toBe(1);
    expect(d.result!.gained[liar]).toBeUndefined();
  });
});

describe('who said that', () => {
  it('hides authors until reveal and scores fooling', () => {
    const { room, ids, step, last } = makeRoom(3);
    room.saveSetup('whosaid', { playerTopics: false, shuffle: false }, [q('Worst gift?')]);
    room.select('whosaid');
    room.start();
    ids.forEach((id, i) => room.act(id, step(), { type: 'answer', text: `answer ${i}` }));
    const v = last('screen').game!;
    expect(v.phase).toBe('guess');
    expect(JSON.stringify(v)).not.toMatch(/"author"/);
    const author = (room.game!.state as any).qs[0].queue[0] as string;
    const others = ids.filter((i) => i !== author);
    expect(room.act(author, step(), { type: 'guess', target: others[0] })?.error).toMatch(/yours/);
    room.act(others[0], step(), { type: 'guess', target: author });
    room.act(others[1], step(), { type: 'guess', target: others[0] });
    const d = last('screen').game!.data as WhoSaidData;
    expect(d.result!.author).toBe(author);
    expect(d.result!.gained).toEqual({ [others[0]]: 1, [author]: 1 });
  });
});

describe('draw & guess', () => {
  it('passes work around the circle and fills skipped turns', () => {
    const { room, ids, step, last } = makeRoom(3);
    room.saveSetup('draw', { playerTopics: false, stepSeconds: 0 }, []);
    room.select('draw');
    expect(room.start()).toBeNull();
    const png = 'data:image/png;base64,iVBORw0KGgo=';
    const tasks = ids.map((_, i) => (last(`s${i}`).game!.data as DrawData).task!);
    expect(tasks.every((t) => t.kind === 'draw' && t.prompt)).toBe(true);
    expect(room.act(ids[0], step(), { type: 'submit', value: 'javascript:alert(1)' })?.error).toBeTruthy();
    room.act(ids[0], step(), { type: 'submit', value: png });
    room.act(ids[1], step(), { type: 'submit', value: png });
    room.advance(); // host skips ids[2]
    const t = (last('s0').game!.data as DrawData).task!;
    expect(t.kind).toBe('guess');
    for (const id of ids) room.act(id, step(), { type: 'submit', value: 'a cat' });
    expect((last('s0').game!.data as DrawData).task!.kind).toBe('draw');
    for (const id of ids) room.act(id, step(), { type: 'submit', value: png });
    const v = last('screen').game!;
    expect(v.phase).toBe('reveal');
    const r = (v.data as DrawData).reveal!;
    expect(r.total).toBe(3);
    expect(r.entries).toHaveLength(1);
  });
});

describe('host is also a player', () => {
  it('gets a private player view plus the public screen view, and counts as a player', () => {
    const sent: { sid: string; event: string; payload: any }[] = [];
    const room = new Room('HOST', (sid, event, payload) => sent.push({ sid, event, payload }), seeded(7));
    const h = room.join('Hostie', undefined);
    if ('error' in h) throw new Error();
    room.hostPlayerId = h.player.id;
    room.attach('host', { kind: 'host', playerId: h.player.id });
    room.attach('screen', { kind: 'screen' });
    const ids = [h.player.id];
    for (const n of ['A', 'B']) {
      const r = room.join(n, undefined);
      if ('error' in r) throw new Error();
      room.attach(`s${n}`, { kind: 'player', playerId: r.player.id });
      ids.push(r.player.id);
    }
    room.saveSetup('liar', { playerTopics: false, shuffle: false }, [q('Secret Q')]);
    room.select('liar');
    expect(room.start()).toBeNull();
    expect((room.game!.state as any).players).toEqual(ids);
    const last = (sid: string): RoomView => [...sent].reverse().find((m) => m.sid === sid && m.event === 'state')!.payload;
    const hv = last('host');
    expect(hv.you).toEqual({ role: 'host', playerId: h.player.id });
    expect((hv.game!.data as LiarData).card).toBeTruthy();
    expect((hv.screenGame!.data as LiarData).card).toBeUndefined();
    expect(hv.players.find((p) => p.id === h.player.id)!.connected).toBe(true);
    // The host can act as a player and can't be removed.
    expect(room.act(h.player.id, room.gameView({ kind: 'screen' })!.step, { type: 'seen' })).toBeNull();
    expect(room.removePlayer(h.player.id, true)?.error).toMatch(/host/);
  });
});

describe('player questions in Most Likely To', () => {
  it('turns endings into full questions and plays them', () => {
    const { room, ids, step, last } = makeRoom(3);
    room.saveSetup('mostlikely', { shuffle: false }, []); // playerTopics is on by default
    room.select('mostlikely');
    expect(room.start()).toBeNull();
    expect(last('screen').game!.phase).toBe('collect');
    room.act(ids[0], step(), { type: 'topic', text: 'steal a car' });
    room.act(ids[1], step(), { type: 'topic', text: 'Who would cry at a wedding' });
    expect(room.act(ids[2], step(), { type: 'topic', text: 'Steal a car' })?.error).toMatch(/already/);
    room.act(ids[2], step(), { type: 'topic', text: 'most likely to forget their keys!' });
    const v = last('screen').game!;
    expect(v.phase).toBe('vote');
    const texts = (room.game!.state as any).questions.map((q: any) => q.text).sort();
    expect(texts).toEqual(['Who is most likely to forget their keys!', 'Who is most likely to steal a car?', 'Who would cry at a wedding?']);
    expect(ids).toContain((v.data as MostLikelyData).topicBy);
  });
});

describe('18+ mode', () => {
  it('blocks spicy categories until the host turns it on, and never mixes them into "any"', () => {
    const { room, last } = makeRoom(2);
    expect(room.random('mostlikely', 'spicy', 1)).toEqual({ error: 'Turn on 18+ mode to use spicy categories' });
    expect(room.random('mostlikely', 'any18', 1)).toHaveProperty('error');
    for (let i = 0; i < 40; i++) {
      const r = room.random('mostlikely', 'any', 1) as { items: ContentItem[] };
      expect(r.items[0].text).not.toMatch(/OnlyFans|mile-high|insurance money|true-crime|skinny dipping/);
    }
    room.setAdult(true);
    expect(last('s0').adult).toBe(true);
    const r = room.random('wyr', 'spicy', 3) as { items: ContentItem[] };
    expect(r.items).toHaveLength(3);
    const d = room.random('liar', 'dark18', 1) as { items: ContentItem[] };
    expect(d.items[0].liarText).toBeTruthy();
  });
});

describe('everyone adds, in every game', () => {
  it('Would You Rather collects A/B dilemmas', () => {
    const { room, ids, step } = makeRoom(2);
    room.saveSetup('wyr', { shuffle: false }, []);
    room.select('wyr');
    expect(room.start()).toBeNull();
    expect(room.act(ids[0], step(), { type: 'topic', a: 'Fly' })?.error).toMatch(/Option B/);
    expect(room.act(ids[0], step(), { type: 'topic', a: 'Fly', b: 'Swim' })).toBeNull();
    expect(room.act(ids[1], step(), { type: 'topic', a: 'fly', b: 'swim' })?.error).toMatch(/already/);
    room.act(ids[1], step(), { type: 'topic', a: 'Sing', b: 'Dance' });
    const v = room.gameView({ kind: 'screen' })!;
    expect(v.id).toBe('wyr');
    expect(v.phase).toBe('vote');
    expect(v.rounds).toBe(2);
  });

  it('the author of a Find The Liar prompt is never the liar for it', () => {
    for (let seed = 1; seed < 25; seed++) {
      const room = new Room('L', () => {}, seeded(seed));
      const ids: string[] = [];
      for (const n of ['a', 'b', 'c']) {
        const r = room.join(n, undefined) as { player: { id: string } };
        room.attach(`s${n}`, { kind: 'player', playerId: r.player.id });
        ids.push(r.player.id);
      }
      room.saveSetup('liar', { shuffle: false }, []);
      room.select('liar');
      room.start();
      room.act(ids[0], 'collect', { type: 'topic', text: 'Q from a', liarText: 'other' });
      room.advance(); // host skips b and c
      const st = room.game!.state as any;
      expect(st.prompts[0].by).toBe(ids[0]);
      expect(st.rs[0].liar).not.toBe(ids[0]);
    }
  });

  it('Draw & Guess avoids giving players their own prompt', () => {
    const { room, ids, step, last } = makeRoom(3);
    room.saveSetup('draw', { stepSeconds: 0 }, []);
    room.select('draw');
    room.start();
    ids.forEach((id, i) => room.act(id, step(), { type: 'topic', text: `prompt ${i}` }));
    ids.forEach((id, i) => expect((last(`s${i}`).game!.data as DrawData).task!.prompt).not.toBe(`prompt ${i}`));
  });
});

describe('profile pictures and drinking mode', () => {
  it('accepts only uploaded image URLs as avatars', () => {
    const { room, ids, last } = makeRoom(1);
    expect(room.setAvatar(ids[0], 'https://evil.example/x.png')?.error).toBeTruthy();
    expect(room.setAvatar(ids[0], '/uploads/0123456789abcdef.webp')).toBeNull();
    expect(last('screen').players[0].avatar).toBe('/uploads/0123456789abcdef.webp');
    room.setAvatar(ids[0], null);
    expect(last('screen').players[0].avatar).toBeUndefined();
    const j = room.join('Pic', undefined, '/uploads/0123456789abcdef.png') as { player: { avatar?: string } };
    expect(j.player.avatar).toBe('/uploads/0123456789abcdef.png');
  });

  it('shows who drinks at the reveal and counts it once', () => {
    const { room, ids, step, last } = makeRoom(3);
    room.setDrinking(true);
    room.saveSetup('mostlikely', { playerTopics: false, shuffle: false }, [q('Who?')]);
    room.select('mostlikely');
    room.start();
    room.act(ids[0], step(), { type: 'vote', target: ids[1] });
    room.act(ids[1], step(), { type: 'vote', target: ids[2] });
    room.act(ids[2], step(), { type: 'vote', target: ids[1] });
    const v = last('s0');
    expect(v.drinking).toBe(true);
    expect(v.game!.drinks).toEqual({ who: { [ids[1]]: 1 }, reason: 'Most votes' });
    room.broadcast();
    room.setPaused(true);
    room.setPaused(false);
    expect(room.players.get(ids[1])!.drinks).toBe(1);
    room.setDrinking(false);
    expect(last('s0').game!.drinks).toBeNull();
  });
});

describe('Thai language', () => {
  it('generates Thai prompts and phrases player questions in Thai when the host uses Thai', () => {
    const { room, ids, step, last } = makeRoom(2);
    expect(room.setLang('th')).toBeNull();
    expect(room.setLang('fr')?.error).toBeTruthy();
    expect(last('s0').lang).toBe('th');
    const r = room.random('mostlikely', 'any', 3) as { items: { text: string }[] };
    for (const it of r.items) expect(it.text).toMatch(/^ใครน่าจะ.+มากที่สุด\?$/);
    room.saveSetup('mostlikely', { shuffle: false }, []);
    room.select('mostlikely');
    room.start();
    room.act(ids[0], step(), { type: 'topic', text: 'ลืมกุญแจบ้าน' });
    room.act(ids[1], step(), { type: 'topic', text: 'steal a car' });
    const qs = (room.game!.state as any).questions.map((q: { text: string }) => q.text).sort();
    expect(qs).toEqual(['Who is most likely to steal a car?', 'ใครน่าจะลืมกุญแจบ้านมากที่สุด?'].sort());
  });

  it('has Thai prompts for every game and category', () => {
    for (const g of GAME_IDS) for (const c of CATEGORIES) expect(bankSize(g, c.id, 'th'), `${g}/${c.id}`).toBeGreaterThan(3);
  });
});
