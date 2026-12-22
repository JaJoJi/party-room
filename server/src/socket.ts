import type { Server, Socket } from 'socket.io';
import type { Ack } from '@party/shared';
import type { Room, RoomManager } from './room.ts';

type Reply = (res: Ack<Record<string, unknown>>) => void;

interface SocketData {
  code?: string;
  role?: 'host' | 'screen' | 'player';
  playerId?: string;
}

export function registerSockets(io: Server, rooms: RoomManager) {
  io.on('connection', (socket: Socket) => {
    const data = socket.data as SocketData;
    // Simple flood protection: at most 40 events per 5 seconds per socket.
    let budget = 40;
    const refill = setInterval(() => (budget = 40), 5000);

    const leaveCurrent = () => {
      if (!data.code) return;
      rooms.get(data.code)?.detach(socket.id);
      socket.leave(data.code);
      data.code = data.role = data.playerId = undefined;
    };

    /** Wraps a handler with ack safety, rate limiting and error capture. */
    const on = (event: string, handler: (payload: any, reply: Reply) => void) => {
      socket.on(event, (payload: unknown, maybeReply: unknown) => {
        const reply: Reply = typeof maybeReply === 'function' ? (maybeReply as Reply) : () => {};
        if (--budget < 0) return reply({ ok: false, error: 'Slow down a little' });
        try {
          handler(payload ?? {}, reply);
        } catch (e) {
          console.error(`[socket] ${event} failed`, e);
          reply({ ok: false, error: 'Something went wrong on the server' });
        }
      });
    };

    const asHost = (fn: (room: Room, p: any) => { error: string } | null | void) => (p: any, reply: Reply) => {
      const room = data.role === 'host' ? rooms.get(data.code) : undefined;
      if (!room) return reply({ ok: false, error: 'Only the host can do that' });
      room.touch();
      const res = fn(room, p);
      reply(res ? { ok: false, error: res.error } : { ok: true });
    };

    // The creator is the host *and* a player.
    on('room:create', ({ name, avatar }, reply) => {
      const room = rooms.create();
      const res = room.join(name, undefined, avatar);
      if ('error' in res) {
        rooms.delete(room.code);
        return reply({ ok: false, error: res.error });
      }
      room.hostPlayerId = res.player.id;
      res.player.ready = true;
      leaveCurrent();
      data.code = room.code;
      data.role = 'host';
      data.playerId = res.player.id;
      socket.join(room.code);
      room.attach(socket.id, { kind: 'host', playerId: res.player.id });
      reply({ ok: true, code: room.code, hostToken: room.hostToken, token: res.player.token, playerId: res.player.id, name: res.player.name });
    });

    on('host:attach', ({ code, hostToken }, reply) => {
      const room = rooms.get(code);
      if (!room) return reply({ ok: false, error: 'Room not found. It may have expired.' });
      if (room.hostToken !== hostToken) return reply({ ok: false, error: 'You are not the host of this room' });
      leaveCurrent();
      const playerId = room.hostPlayerId && room.players.has(room.hostPlayerId) ? room.hostPlayerId : undefined;
      data.code = room.code;
      data.role = 'host';
      data.playerId = playerId;
      socket.join(room.code);
      room.attach(socket.id, { kind: 'host', playerId });
      reply({ ok: true });
    });

    on('screen:attach', ({ code }, reply) => {
      const room = rooms.get(code);
      if (!room) return reply({ ok: false, error: 'Room not found' });
      leaveCurrent();
      data.code = room.code;
      data.role = 'screen';
      socket.join(room.code);
      room.attach(socket.id, { kind: 'screen' });
      reply({ ok: true });
    });

    on('player:join', ({ code, name, token, avatar }, reply) => {
      const room = rooms.get(code);
      if (!room) return reply({ ok: false, error: 'No room with that code' });
      const res = room.join(name, token, avatar);
      if ('error' in res) return reply({ ok: false, error: res.error });
      leaveCurrent();
      data.code = room.code;
      data.role = 'player';
      data.playerId = res.player.id;
      socket.join(room.code);
      room.attach(socket.id, { kind: 'player', playerId: res.player.id });
      reply({ ok: true, playerId: res.player.id, token: res.player.token, name: res.player.name });
    });

    const asPlayer = (fn: (room: Room, playerId: string, p: any) => { error: string } | null | void) => (p: any, reply: Reply) => {
      const room = data.role === 'player' || data.role === 'host' ? rooms.get(data.code) : undefined;
      if (!room || !data.playerId || !room.players.has(data.playerId)) return reply({ ok: false, error: 'Join a room first' });
      const res = fn(room, data.playerId, p);
      reply(res ? { ok: false, error: res.error } : { ok: true });
    };

    on('player:ready', asPlayer((room, id, p) => room.setReady(id, !!p.ready)));
    on('player:avatar', asPlayer((room, id, p) => room.setAvatar(id, p.url)));
    on('player:act', asPlayer((room, id, p) => room.act(id, p.step, p.action)));
    on(
      'player:leave',
      asPlayer((room, id) => {
        const r = room.removePlayer(id, false);
        if (!r) data.code = data.role = data.playerId = undefined;
        return r;
      }),
    );

    on('host:select', asHost((room, p) => room.select(p.game)));
    on('host:setup', asHost((room, p) => room.saveSetup(p.game, p.config, p.content)));
    on('host:random', (p, reply) => {
      const room = data.role === 'host' ? rooms.get(data.code) : undefined;
      if (!room) return reply({ ok: false, error: 'Only the host can do that' });
      const res = room.random(p.game, p.category, p.count);
      reply('error' in res ? { ok: false, error: res.error } : { ok: true, items: res.items });
    });
    on('host:start', asHost((room) => room.start()));
    on('host:adult', asHost((room, p) => room.setAdult(!!p.on)));
    on('host:drinking', asHost((room, p) => room.setDrinking(!!p.on)));
    on('host:lang', asHost((room, p) => room.setLang(p.lang)));
    on('host:advance', asHost((room, p) => room.advance(p.step)));
    on('host:pause', asHost((room, p) => room.setPaused(!!p.paused)));
    on('host:restart', asHost((room) => room.restart()));
    on('host:end', asHost((room) => room.end()));
    on('host:kick', asHost((room, p) => room.removePlayer(String(p.playerId), true)));
    on(
      'host:close',
      asHost((room) => {
        rooms.delete(room.code);
      }),
    );

    socket.on('disconnect', () => {
      clearInterval(refill);
      leaveCurrent();
    });
  });
}
