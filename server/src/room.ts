import { randomBytes, randomInt } from 'node:crypto';
import {
  GAME_IDS,
  CATEGORIES,
  GAME_META,
  IMAGE_URL_RE,
  LANGS,
  type Lang,
  LIMITS,
  contentRequired,
  isAdultChoice,
  type CategoryChoice,
  contentKey,
  generateContent,
  itemProblem,
  newId,
  sanitizeConfig,
  sanitizeItem,
  type CategoryId,
  type ContentItem,
  type GameId,
  type GameView,
  type PublicPlayer,
  type RoomView,
  type Setup,
  type Viewer,
} from '@party/shared';
import { GAMES } from './games/index.ts';
import { collectItem, mergeCollected } from './games/collect.ts';
import type { BaseState, Rng } from './games/types.ts';

const COLORS = ['#ff4d8d', '#ffb020', '#22c55e', '#06b6d4', '#8b5cf6', '#f97316', '#ef4444', '#14b8a6', '#eab308', '#ec4899', '#3b82f6', '#a3e635'];
const EMOJIS = ['🦊', '🐸', '🐼', '🦄', '🐙', '🦁', '🐵', '🐧', '🦉', '🐨', '🐯', '🦖', '🐝', '🦋', '🐳', '🦩', '🐰', '🐻', '🐲', '🦔'];

export const cryptoRng: Rng = () => randomInt(0, 2 ** 32) / 2 ** 32;

export interface Player {
  id: string;
  name: string;
  token: string;
  color: string;
  emoji: string;
  sockets: Set<string>;
  ready: boolean;
  score: number;
  avatar?: string;
  drinks: number;
}

/** The shared "everyone adds a topic" phase that runs before any game when `playerTopics` is on. */
interface Collecting {
  id: GameId;
  players: string[];
  names: Record<string, string>;
  collected: Record<string, ContentItem>;
}

/** The host is also a player (playerId set) unless their seat was lost. */
export type Conn = { kind: 'host'; playerId?: string } | { kind: 'screen' } | { kind: 'player'; playerId: string };
const playerOf = (c: Conn) => ('playerId' in c ? c.playerId : undefined);

export type Emit = (socketId: string, event: string, payload?: unknown) => void;

interface Running {
  id: GameId;
  state: BaseState;
  scored: boolean;
}

type Result = { error: string } | null;

export class Room {
  readonly hostToken = randomBytes(18).toString('base64url');
  players = new Map<string, Player>();
  conns = new Map<string, Conn>();
  selected: GameId = 'mostlikely';
  setups: Record<GameId, Setup>;
  game: Running | null = null;
  collecting: Collecting | null = null;
  /** Drinking mode: steps whose drinks were already added to the tally. */
  private drinkSteps = new Set<string>();
  paused = false;
  pausedAt = 0;
  lastActive = Date.now();
  lastResult: RoomView['lastResult'] = null;
  /** 18+ content allowed (host's choice). */
  adult = false;
  /** Drinking rules on (host's choice). */
  drinking = false;
  /** Language for generated content: follows the host's UI language. */
  lang: Lang = 'en';
  /** The room creator's player seat. */
  hostPlayerId: string | null = null;
  /** Content keys already used in this room, so random prompts don't repeat. */
  used = new Set<string>();
  private banned = new Set<string>();
  private timer: NodeJS.Timeout | null = null;

  constructor(
    readonly code: string,
    private emit: Emit,
    private rng: Rng = cryptoRng,
  ) {
    this.setups = Object.fromEntries(
      GAME_IDS.map((g) => [g, { config: { ...GAME_META[g].defaultConfig }, content: [] }]),
    ) as unknown as Record<GameId, Setup>;
  }

  // ---------- connections ----------

  touch() {
    this.lastActive = Date.now();
  }

  attach(socketId: string, conn: Conn) {
    this.conns.set(socketId, conn);
    const pid = playerOf(conn);
    if (pid) this.players.get(pid)?.sockets.add(socketId);
    this.touch();
    this.broadcast();
  }

  detach(socketId: string) {
    const conn = this.conns.get(socketId);
    if (!conn) return;
    this.conns.delete(socketId);
    const pid = playerOf(conn);
    if (pid) this.players.get(pid)?.sockets.delete(socketId);
    this.touch();
    this.broadcast();
  }

  get connectionCount() {
    return this.conns.size;
  }

  // ---------- players ----------

  join(rawName: unknown, token: unknown, avatar?: unknown): { error: string } | { player: Player } {
    if (typeof token === 'string' && token) {
      if (this.banned.has(token)) return { error: 'The host removed you from this room' };
      const existing = [...this.players.values()].find((p) => p.token === token);
      if (existing) return { player: existing };
    }
    const name = typeof rawName === 'string' ? rawName.replace(/\s+/g, ' ').trim().slice(0, LIMITS.name) : '';
    if (!name) return { error: 'Enter a nickname' };
    if ([...this.players.values()].some((p) => p.name.toLowerCase() === name.toLowerCase()))
      return { error: 'That nickname is taken in this room' };
    if (this.players.size >= LIMITS.players) return { error: 'This room is full' };
    const used = new Set([...this.players.values()].map((p) => p.emoji));
    const emoji = EMOJIS.find((e) => !used.has(e)) ?? EMOJIS[this.players.size % EMOJIS.length];
    const player: Player = {
      id: newId(),
      name,
      token: randomBytes(18).toString('base64url'),
      color: COLORS[this.players.size % COLORS.length],
      emoji,
      sockets: new Set(),
      ready: false,
      score: 0,
      drinks: 0,
      ...(typeof avatar === 'string' && IMAGE_URL_RE.test(avatar) ? { avatar } : {}),
    };
    this.players.set(player.id, player);
    this.touch();
    return { player };
  }

  setAvatar(playerId: string, url: unknown): Result {
    const p = this.players.get(playerId);
    if (!p) return { error: 'Player not found' };
    if (url === null || url === '') delete p.avatar;
    else if (typeof url === 'string' && IMAGE_URL_RE.test(url)) p.avatar = url;
    else return { error: 'That picture could not be used' };
    this.broadcast();
    return null;
  }

  setLang(lang: unknown): Result {
    if (!LANGS.includes(lang as Lang)) return { error: 'Unknown language' };
    this.lang = lang as Lang;
    this.broadcast();
    return null;
  }

  setDrinking(on: boolean): Result {
    this.drinking = on;
    this.afterChange();
    return null;
  }

  setReady(playerId: string, ready: boolean) {
    const p = this.players.get(playerId);
    if (!p) return;
    p.ready = ready;
    this.broadcast();
  }

  removePlayer(playerId: string, ban: boolean) {
    const p = this.players.get(playerId);
    if (!p) return { error: 'Player not found' };
    if (playerId === this.hostPlayerId) return { error: 'The host can’t be removed. Close the room instead.' };
    if (ban) this.banned.add(p.token);
    this.players.delete(playerId);
    for (const sid of p.sockets) {
      if (this.conns.get(sid)?.kind === 'host') continue;
      this.conns.delete(sid);
      this.emit(sid, ban ? 'kicked' : 'left');
    }
    this.checkAutoAdvance();
    this.broadcast();
    return null;
  }

  private active() {
    return new Set(this.players.keys());
  }

  // ---------- host setup ----------

  select(game: unknown): Result {
    if (!GAME_IDS.includes(game as GameId)) return { error: 'Unknown game' };
    if (this.collecting || (this.game && !GAMES[this.game.id].isOver(this.game.state))) return { error: 'Finish or end the current game first' };
    this.selected = game as GameId;
    this.broadcast();
    return null;
  }

  saveSetup(game: unknown, rawConfig: unknown, rawContent: unknown): Result {
    if (!GAME_IDS.includes(game as GameId)) return { error: 'Unknown game' };
    const g = game as GameId;
    const content = (Array.isArray(rawContent) ? rawContent : [])
      .slice(0, LIMITS.items)
      .map((c) => sanitizeItem(g, c))
      .filter((c): c is ContentItem => !!c);
    this.setups[g] = { config: sanitizeConfig(g, rawConfig), content };
    this.touch();
    // Only the host sees setups; tell other host tabs.
    this.broadcast((c) => c.kind === 'host');
    return null;
  }

  setAdult(on: boolean): Result {
    this.adult = on;
    this.broadcast();
    return null;
  }

  random(game: unknown, category: unknown, count: unknown): { error: string } | { items: ContentItem[] } {
    if (!GAME_IDS.includes(game as GameId)) return { error: 'Unknown game' };
    const g = game as GameId;
    const valid = ['any', 'any18', 'all', ...CATEGORIES.map((c) => c.id)];
    const cat = (typeof category === 'string' && valid.includes(category) ? category : 'any') as CategoryChoice;
    if (isAdultChoice(cat) && !this.adult) return { error: 'Turn on 18+ mode to use spicy categories' };
    const n = Math.max(1, Math.min(10, Number(count) || 1));
    const exclude = new Set(this.used);
    for (const c of this.setups[g].content) exclude.add(contentKey(g, c));
    const items: ContentItem[] = [];
    for (let i = 0; i < n; i++) {
      const gen = generateContent(g, cat, exclude, this.rng, this.lang);
      if (!gen) break;
      const { category: _c, ...rest } = gen;
      const key = contentKey(g, rest);
      exclude.add(key);
      this.used.add(key);
      items.push({ id: newId(), ...rest });
    }
    return { items };
  }

  // ---------- game flow ----------

  start(): Result {
    const id = this.selected;
    const meta = GAME_META[id];
    const players = [...this.players.values()].filter((p) => p.sockets.size > 0).map((p) => p.id);
    if (players.length < meta.minPlayers)
      return { error: `${meta.name} needs at least ${meta.minPlayers} connected players (${players.length} now)` };
    const setup = this.setups[id];
    const bad = setup.content.find((c) => itemProblem(id, c));
    if (bad) return { error: `Fix or remove the incomplete ${meta.contentNoun}: ${itemProblem(id, bad)}` };
    if (contentRequired(id, setup.config) && !setup.content.length) return { error: `Add at least one ${meta.contentNoun} first` };
    const names = Object.fromEntries(players.map((pid) => [pid, this.players.get(pid)!.name]));
    this.game = null;
    this.paused = false;
    this.lastResult = null;
    for (const p of this.players.values()) p.ready = p.id === this.hostPlayerId;
    if (setup.config.playerTopics) {
      this.collecting = { id, players, names, collected: {} };
      this.afterChange();
      return null;
    }
    this.collecting = null;
    this.launch(id, players, names, setup.content);
    return null;
  }

  /** Starts the game module itself (after collecting, if any). */
  private launch(id: GameId, players: string[], names: Record<string, string>, content: ContentItem[]) {
    const setup = this.setups[id];
    for (const c of content) this.used.add(contentKey(id, c));
    this.drinkSteps.clear();
    this.game = {
      id,
      state: GAMES[id].start({ players, names, config: { ...setup.config, playerTopics: false }, content, rng: this.rng, lang: this.lang }),
      scored: false,
    };
    this.afterChange();
  }

  /** Collect phase is over: merge host + player content and start the game. */
  private finishCollect() {
    const c = this.collecting!;
    this.collecting = null;
    const content = mergeCollected(this.setups[c.id].content, c.collected, this.rng);
    const players = c.players.filter((id) => this.players.has(id));
    if (!content.length && GAME_META[c.id].needsContent) {
      // Nobody wrote anything: back to the lobby.
      this.lastResult = null;
      this.broadcast();
      return;
    }
    this.launch(c.id, players, c.names, content);
  }

  act(playerId: string, step: unknown, action: unknown): Result {
    const c = this.collecting;
    if (c) {
      if (this.paused) return { error: 'The game is paused' };
      if (!c.players.includes(playerId)) return { error: 'You are watching this game' };
      if (step !== 'collect') return { error: 'That round is over' };
      if (!action || typeof action !== 'object') return { error: 'Bad action' };
      const others = [...this.setups[c.id].content, ...Object.entries(c.collected).filter(([k]) => k !== playerId).map(([, v]) => v)];
      const res = collectItem(c.id, playerId, action as Record<string, unknown>, others, this.lang);
      if ('error' in res) return res;
      c.collected[playerId] = res.item;
      this.touch();
      if (!this.checkAutoAdvance()) this.broadcast();
      return null;
    }
    const g = this.game;
    if (!g) return { error: 'No game is running' };
    if (this.paused) return { error: 'The game is paused' };
    if (!g.state.players.includes(playerId)) return { error: 'You are watching this game' };
    const mod = GAMES[g.id];
    if (step !== mod.stepInfo(g.state).step) return { error: 'That round is over' };
    if (!action || typeof action !== 'object') return { error: 'Bad action' };
    const err = mod.act(g.state, playerId, action as Record<string, unknown>);
    if (err) return { error: err };
    this.touch();
    if (!this.checkAutoAdvance()) this.broadcast();
    return null;
  }

  /** Host pressed next / reveal / skip waiting. */
  advance(step?: unknown): Result {
    if (this.collecting) {
      if (step !== undefined && step !== 'collect') return { error: 'Already moved on' };
      this.finishCollect();
      return null;
    }
    const g = this.game;
    if (!g) return { error: 'No game is running' };
    const mod = GAMES[g.id];
    if (step !== undefined && step !== mod.stepInfo(g.state).step) return { error: 'Already moved on' };
    if (mod.isOver(g.state)) return { error: 'The game is over' };
    mod.advance(g.state, this.rng);
    this.afterChange();
    return null;
  }

  /** Advances when everyone still in the room has submitted. Returns true if it advanced. */
  private checkAutoAdvance(): boolean {
    if (this.collecting && !this.paused) {
      const c = this.collecting;
      const need = c.players.filter((id) => this.players.has(id));
      if (!need.length || !need.every((id) => c.collected[id])) return false;
      this.finishCollect();
      return true;
    }
    const g = this.game;
    if (!g || this.paused) return false;
    const mod = GAMES[g.id];
    const { expected, submitted } = mod.stepInfo(g.state);
    const active = this.active();
    const need = expected.filter((id) => active.has(id));
    if (!need.length || !need.every((id) => submitted.includes(id))) return false;
    mod.advance(g.state, this.rng);
    this.afterChange();
    return true;
  }

  setPaused(paused: boolean): Result {
    if (!this.game && !this.collecting) return { error: 'No game is running' };
    if (paused === this.paused) return null;
    this.paused = paused;
    const st = this.game?.state;
    if (paused) this.pausedAt = Date.now();
    else if (st?.deadline) st.deadline += Date.now() - this.pausedAt;
    if (!paused) this.checkAutoAdvance();
    this.afterChange();
    return null;
  }

  restart(): Result {
    const id = this.game?.id ?? this.collecting?.id;
    if (!id) return { error: 'No game is running' };
    this.selected = id;
    return this.start();
  }

  end(): Result {
    this.game = null;
    this.collecting = null;
    this.paused = false;
    this.clearTimer();
    this.broadcast();
    return null;
  }

  private clearTimer() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private afterChange() {
    const g = this.game;
    this.clearTimer();
    if (g) {
      const mod = GAMES[g.id];
      if (mod.isOver(g.state) && !g.scored) {
        g.scored = true;
        for (const [id, pts] of Object.entries(g.state.points)) {
          const p = this.players.get(id);
          if (p) p.score += pts;
        }
        this.lastResult = { game: g.id, points: { ...g.state.points } };
      }
      if (this.drinking) {
        const d = mod.drinks?.(g.state);
        const step = mod.stepInfo(g.state).step;
        if (d && !this.drinkSteps.has(step)) {
          this.drinkSteps.add(step);
          for (const [id, n] of Object.entries(d.who)) {
            const p = this.players.get(id);
            if (p) p.drinks += n;
          }
        }
      }
      const deadline = g.state.deadline;
      if (deadline && !this.paused) {
        const step = mod.stepInfo(g.state).step;
        // A short grace period lets phones auto-submit when their timer hits zero.
        this.timer = setTimeout(() => {
          if (this.game === g && mod.stepInfo(g.state).step === step) this.advance();
        }, Math.max(0, deadline - Date.now()) + 2500);
        this.timer.unref?.();
      }
    }
    this.broadcast();
  }

  // ---------- views ----------

  private publicPlayers(): PublicPlayer[] {
    const playing = new Set(this.game?.state.players ?? this.collecting?.players ?? []);
    return [...this.players.values()].map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      emoji: p.emoji,
      ...(p.avatar ? { avatar: p.avatar } : {}),
      connected: p.sockets.size > 0,
      ready: p.ready,
      score: p.score,
      drinks: p.drinks,
      playing: playing.has(p.id),
    }));
  }

  gameView(viewer: Viewer): GameView | null {
    const c = this.collecting;
    if (c) {
      const active = this.active();
      const mine = viewer.kind === 'player' ? (c.collected[viewer.id] ?? null) : null;
      return {
        id: c.id,
        step: 'collect',
        phase: 'collect',
        round: 0,
        rounds: 0,
        submitted: Object.keys(c.collected),
        expected: c.players.filter((id) => active.has(id)),
        deadline: null,
        names: c.names,
        points: {},
        data: { collect: { mine, count: Object.keys(c.collected).length } },
      };
    }
    const g = this.game;
    if (!g) return null;
    const mod = GAMES[g.id];
    const info = mod.stepInfo(g.state);
    const active = this.active();
    return {
      id: g.id,
      step: info.step,
      phase: g.state.phase,
      round: g.state.round,
      rounds: g.state.rounds,
      submitted: info.submitted,
      expected: info.expected.filter((id) => active.has(id)),
      deadline: g.state.deadline ?? null,
      names: g.state.names,
      points: g.state.points,
      drinks: this.drinking ? (mod.drinks?.(g.state) ?? null) : null,
      data: mod.view(g.state, { viewer, active }),
    };
  }

  viewFor(conn: Conn): RoomView {
    const pid = playerOf(conn);
    const viewer: Viewer = pid ? { kind: 'player', id: pid } : { kind: 'screen' };
    return {
      code: this.code,
      you: { role: conn.kind, ...(pid ? { playerId: pid } : {}) },
      players: this.publicPlayers(),
      selected: this.selected,
      paused: this.paused,
      game: this.gameView(viewer),
      lastResult: this.lastResult,
      adult: this.adult,
      drinking: this.drinking,
      lang: this.lang,
      ...(conn.kind === 'host' ? { setups: this.setups, screenGame: pid ? this.gameView({ kind: 'screen' }) : undefined } : {}),
    };
  }

  broadcast(filter?: (c: Conn) => boolean) {
    // Screens and hosts share one view; build it once.
    let screen: RoomView | null = null;
    for (const [sid, conn] of this.conns) {
      if (filter && !filter(conn)) continue;
      if (conn.kind === 'screen') this.emit(sid, 'state', (screen ??= this.viewFor(conn)));
      else this.emit(sid, 'state', this.viewFor(conn));
    }
  }

  close() {
    this.clearTimer();
    for (const sid of this.conns.keys()) this.emit(sid, 'closed');
    this.conns.clear();
  }
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

export class RoomManager {
  rooms = new Map<string, Room>();
  constructor(
    private emit: Emit,
    private idleMs = 3 * 60 * 60 * 1000,
  ) {}

  create(): Room {
    let code = '';
    do {
      code = Array.from({ length: 4 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
    } while (this.rooms.has(code));
    const room = new Room(code, this.emit);
    this.rooms.set(code, room);
    return room;
  }

  get(code: unknown): Room | undefined {
    return typeof code === 'string' ? this.rooms.get(code.trim().toUpperCase()) : undefined;
  }

  delete(code: string) {
    this.rooms.get(code)?.close();
    this.rooms.delete(code);
  }

  /** Removes rooms nobody is connected to that have been idle too long. */
  sweep(now = Date.now()) {
    for (const [code, room] of this.rooms)
      if (room.connectionCount === 0 && now - room.lastActive > this.idleMs) this.delete(code);
  }
}
