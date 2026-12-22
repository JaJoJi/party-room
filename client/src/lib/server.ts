/**
 * Where the game server lives. Empty = same origin (local/LAN and single-host deploys).
 * Set VITE_SERVER_URL at build time when the web app is hosted separately (e.g. GitHub Pages).
 */
export const SERVER_URL = ((import.meta.env.VITE_SERVER_URL as string | undefined) ?? '').trim().replace(/\/$/, '');

/** True when the web app and the game server are on different hosts. */
export const SPLIT_DEPLOY = SERVER_URL !== '';

/** URL of a server HTTP endpoint, e.g. api('/api/info'). */
export const api = (path: string) => SERVER_URL + path;

/** Uploaded images are stored as `/uploads/…` paths on the server. */
export const asset = (src: string | undefined): string | undefined => (src && src.startsWith('/uploads/') ? SERVER_URL + src : src);

/** Path inside the app, including the base path (e.g. `/party-room/` on GitHub Pages). */
export const appPath = (path: string) => import.meta.env.BASE_URL.replace(/\/$/, '') + path;
