import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { io } from 'socket.io-client';
import type { Ack, RoomView } from '@party/shared';
import { SERVER_URL } from './server.ts';

export const socket = io(SERVER_URL || undefined, { autoConnect: false, transports: ['websocket', 'polling'], reconnectionDelayMax: 3000 });

export type ConnStatus = 'connecting' | 'connected' | 'offline';

let status: ConnStatus = 'connecting';
const listeners = new Set<() => void>();
const setStatus = (s: ConnStatus) => {
  status = s;
  listeners.forEach((l) => l());
};
socket.on('connect', () => setStatus('connected'));
socket.on('disconnect', () => setStatus('offline'));
socket.io.on('reconnect_attempt', () => setStatus('connecting'));
socket.on('connect_error', () => setStatus('offline'));

export function useConnStatus(): ConnStatus {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => status,
  );
}

/** Emits with an acknowledgement; resolves with an error instead of hanging if the server doesn't answer. */
export function emit<T = {}>(event: string, payload: unknown = {}, timeoutMs = 8000): Promise<Ack<T>> {
  return new Promise((resolve) => {
    if (!socket.connected) socket.connect();
    socket.timeout(timeoutMs).emit(event, payload, (err: unknown, res: Ack<T>) => {
      if (err) resolve({ ok: false, error: 'The server did not answer. Check your connection.' });
      else resolve(res ?? { ok: false, error: 'Empty reply' });
    });
  });
}

export type RoomEnd = 'kicked' | 'closed' | 'left';

/**
 * Keeps this tab attached to a room: re-runs `attach` on every (re)connect
 * and exposes the latest per-viewer state pushed by the server.
 */
export function useRoom(code: string | undefined, attach: () => Promise<Ack<any>>) {
  const [view, setView] = useState<RoomView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ended, setEnded] = useState<RoomEnd | null>(null);
  const attachRef = useRef(attach);
  attachRef.current = attach;
  const conn = useConnStatus();

  useEffect(() => {
    if (!code) return;
    setView(null);
    setError(null);
    setEnded(null);
    let alive = true;
    const onState = (v: RoomView) => {
      if (alive && v.code === code.toUpperCase()) setView(v);
    };
    const onConnect = async () => {
      const r = await attachRef.current();
      if (!alive) return;
      if (!r.ok) setError(r.error);
      else setError(null);
    };
    const onKicked = () => setEnded('kicked');
    const onClosed = () => setEnded('closed');
    const onLeft = () => setEnded('left');
    socket.on('state', onState);
    socket.on('connect', onConnect);
    socket.on('kicked', onKicked);
    socket.on('closed', onClosed);
    socket.on('left', onLeft);
    if (socket.connected) onConnect();
    else socket.connect();
    return () => {
      alive = false;
      socket.off('state', onState);
      socket.off('connect', onConnect);
      socket.off('kicked', onKicked);
      socket.off('closed', onClosed);
      socket.off('left', onLeft);
    };
  }, [code]);

  return { view, error, ended, conn, setError };
}
