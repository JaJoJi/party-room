import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import { RoomManager } from './room.ts';
import { registerSockets } from './socket.ts';
import { uploadRouter } from './uploads.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
// Optional .env in the repo root (Node's built-in loader; real env vars still win).
if (fs.existsSync(path.join(root, '.env'))) {
  const before = { ...process.env };
  process.loadEnvFile(path.join(root, '.env'));
  Object.assign(process.env, before);
}

const PORT = Number(process.env.PORT ?? 3001);
const HOST = process.env.HOST ?? '0.0.0.0';
const PUBLIC_URL = process.env.PUBLIC_URL?.replace(/\/$/, '') || null;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN ? process.env.CLIENT_ORIGIN.split(',').map((s) => s.trim()) : null;
const UPLOAD_DIR = path.resolve(root, process.env.UPLOAD_DIR ?? 'uploads');
const MAX_UPLOAD_MB = Number(process.env.MAX_UPLOAD_MB ?? 5);
const UPLOAD_TTL_DAYS = Number(process.env.UPLOAD_TTL_DAYS ?? 14);
const ROOM_IDLE_HOURS = Number(process.env.ROOM_IDLE_HOURS ?? 3);
const CLIENT_DIST = path.resolve(root, 'client/dist');

const app = express();
app.set('trust proxy', process.env.TRUST_PROXY === '1');
app.disable('x-powered-by');
const server = http.createServer(app);
const io = new Server(server, {
  // Drawings are sent as data URLs (≤350 KB); leave headroom.
  maxHttpBufferSize: 1e6,
  cors: CLIENT_ORIGIN ? { origin: CLIENT_ORIGIN } : undefined,
});

// The web app may be hosted elsewhere (e.g. GitHub Pages): allow its origin to call the HTTP API too.
if (CLIENT_ORIGIN)
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && CLIENT_ORIGIN.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      if (req.method === 'OPTIONS') return void res.sendStatus(204);
    }
    next();
  });

const rooms = new RoomManager((sid, event, payload) => io.to(sid).emit(event, payload), ROOM_IDLE_HOURS * 3600_000);
setInterval(() => rooms.sweep(), 5 * 60_000).unref();
registerSockets(io, rooms);

function lanAddresses() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((i): i is os.NetworkInterfaceInfo => !!i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
}

app.get('/api/health', (_req, res) => res.json({ ok: true, rooms: rooms.rooms.size }));
app.get('/api/info', (_req, res) => res.json({ ok: true, publicUrl: PUBLIC_URL, lan: lanAddresses() }));
app.get('/api/rooms/:code', (req, res) => {
  const room = rooms.get(req.params.code);
  res.status(room ? 200 : 404).json(room ? { ok: true, code: room.code, players: room.players.size } : { ok: false, error: 'No room with that code' });
});
app.use(uploadRouter({ dir: UPLOAD_DIR, maxBytes: MAX_UPLOAD_MB * 1e6, ttlMs: UPLOAD_TTL_DAYS * 86400_000 }));

if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST, { index: false, maxAge: '1h' }));
  app.get(/^\/(?!api\/|uploads\/|socket\.io\/).*/, (_req, res) => res.sendFile(path.join(CLIENT_DIST, 'index.html')));
} else {
  app.get('/', (_req, res) =>
    res.type('text').send('Party Room API is running. Start the client with `npm run dev`, or build it with `npm run build`.'),
  );
}

server.listen(PORT, HOST, () => {
  const lan = lanAddresses();
  console.log(`🎉 Party Room server on http://localhost:${PORT}`);
  if (lan.length) console.log(`   On your network: ${lan.map((a) => `http://${a}:${PORT}`).join('  ')}`);
});
