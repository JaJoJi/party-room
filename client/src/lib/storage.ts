/** Small typed wrappers around localStorage that never throw (private mode, quota, etc.). */
export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function save(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function remove(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

export interface PlayerSession {
  token: string;
  playerId: string;
  name: string;
}

export const keys = {
  host: (code: string) => `party.host.${code.toUpperCase()}`,
  player: (code: string) => `party.player.${code.toUpperCase()}`,
  lastName: 'party.name',
  lastRoom: 'party.lastRoom',
  collections: 'party.collections',
  adult: 'party.adult',
  lang: 'party.lang',
};
