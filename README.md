# 🎉 Party Room

Party games for friends in the same room. The host opens a room on a laptop, TV or phone. Everyone joins by scanning a QR code with their phone: no accounts, no app install. **The host plays too**: they enter a nickname when creating the room and get their own private cards and votes on the host page (🎮 My turn), with a 📺 Big screen tab for the shared view. The phones are the controllers. The big screen shows questions, progress and reveals, but never anyone's secrets.

**Games**

| Game | What happens |
| --- | --- |
| 🏆 Rank Your Friends | **Everyone adds a topic** first (on by default): after Start, each player writes one secret topic on their phone (optional image, 🎲 idea button, duplicates rejected). The host can add extra topics too, or switch the mode off and write them all. Then everyone puts the group into a tier list (drag, or tap a friend then tap a tier). You see the group average, the hottest take, the most divisive person, self-image vs the group, and who "reads the room". |
| 👉 Most Likely To | **Everyone adds a question** first (on by default): players type just the ending (“…steal a car”) and it becomes “Who is most likely to steal a car?”. Then vote for a friend. Optional anonymous voting and self-votes. Ties are highlighted. +1 for voting with the majority. |
| 🕵️ Find The Liar | One random player is the liar. **Bluff mode:** the liar is told and never sees the question. **Different-question mode:** the liar secretly gets a similar question and doesn't know they're the liar. Players answer out loud in a shuffled order, then vote. Catching the liar: +1. Escaping: +2 for the liar. |
| 💬 Who Said That? | Everyone answers in secret, then guesses the author of each answer. +1 per correct guess, +1 to the author for each friend fooled. |
| ⚖️ Would You Rather | Pick A or B (each can have an image). See the split. |
| 🎨 Draw & Guess | Telephone with doodles: draw → guess → draw…, passed around the circle, with an optional timer. Then each chain is revealed step by step. |

Each game supports **custom content**: write your own topics and questions, add descriptions and images, reorder or delete them, or roll a **random** one from 10 categories (Funny, Friendship, Embarrassing, Hypothetical, Survival, Personality, Relationship, Hot Takes, Dark Humor, Random Chaos). Random picks never repeat within a room. **🔞 18+ mode** (host switch in the lobby, off by default, with an “everyone here is 18+” confirmation) unlocks two extra categories in every game, 🔥 Spicy 18+ (innuendo, hookups, kinks) and ☠️ Dark 18+ (morbid and crime humor), and lets the players' 🎲 idea button use them. The TV and phones show a 🔞 badge while it's on. **Collections** let you prepare question packs before the party, reuse them, and import or export them as JSON (images included).

## Running it

Requirements: Node.js 22+ (tested on Node 26) and npm 10+.

```bash
npm install
npm run dev
```

- Host: open <http://localhost:5173> and click **Create a room**.
- Phones on the **same Wi-Fi** scan the QR code. When you open the app on `localhost`, the QR code automatically uses your computer's LAN address (for example `http://192.168.1.20:5173/join/ABCD`).
- Optional: open **📺 TV screen** (`/screen/ABCD`) on a TV or second monitor. It's a read-only display.

If phones can't connect, allow Node through your firewall on ports 5173 (dev) or 3001 (production).

### Production / one-port mode

```bash
npm run build   # builds the client into client/dist
npm start       # serves the app, API, uploads and websockets on PORT (default 3001)
```

Open `http://<this-computer>:3001`. To deploy on a public host, put it behind HTTPS and set `PUBLIC_URL` so the QR codes point to the right address.

### Tests

```bash
npm test          # unit tests for game rules, scoring, privacy and stale/duplicate actions (Vitest)
npm run typecheck
npm run e2e       # browser tests: a desktop host plus 3 phone-sized players play every game (Playwright)
```

The e2e tests use your installed Google Chrome (`channel: 'chrome'`). Run `PW_CHANNEL= npx playwright install chromium` to use Playwright's own browser instead.

## Configuration

Copy `.env.example` to `.env` (optional; every value has a default):

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `3001` | Server port |
| `HOST` | `0.0.0.0` | Bind address (0.0.0.0 = reachable on your LAN) |
| `PUBLIC_URL` | (auto) | Base URL used in QR codes / share links |
| `CLIENT_ORIGIN` | (none) | Extra CORS origins, only if the client is hosted on another origin |
| `UPLOAD_DIR` | `uploads` | Where images are stored |
| `MAX_UPLOAD_MB` | `5` | Max size per image (after browser compression) |
| `UPLOAD_TTL_DAYS` | `14` | Images untouched this long are deleted |
| `ROOM_IDLE_HOURS` | `3` | Rooms with nobody connected are removed after this long |
| `TRUST_PROXY` | `0` | Set to `1` behind a reverse proxy |
| `SERVER_PORT` / `CLIENT_PORT` | `3001` / `5173` | Dev only: ports the Vite dev server uses and proxies to |

## How it works

```
shared/   types, game metadata, validation, random-topic bank (used by both sides)
server/   Express + Socket.IO. Rooms in memory, one module per game, image uploads
client/   React + Vite. Pages, per-game Player/Screen components, content editor
e2e/      Playwright multi-device tests
```

### Multiplayer

- **The server is the authority.** Phones send intents (`vote for X`, `rank`, `answer`), and the server validates them, updates the game state and pushes a fresh snapshot to every connected device.
- **Per-viewer snapshots keep secrets on the server.** Each socket gets a view built for it alone: a player sees their own card and vote, while the big screen and host see progress (who has submitted) but not the content. Liar roles, authors and votes only leave the server at the reveal. Unit tests check that the screen view never contains the liar's question or role.
- **No duplicates and no overwrites.** Submissions are stored per player id, so resubmitting (changing your vote) only replaces your own entry. Every action carries the current step key, and actions from a previous round are rejected.
- **Reconnects:** each player gets a random session token stored in `localStorage`. A refresh, a locked phone or a dropped Wi-Fi connection rejoins the same seat automatically, and the others see the player as 📵 offline meanwhile. Socket.IO reconnects with backoff, and a banner shows the connection state.
- **Flow control:** a round auto-advances when everyone still in the room has submitted. The host can **skip waiting** for someone who's away, pause and resume (timers pause too), restart, end a game, or remove a player. Removed players can't rejoin with the same token. People who join mid-game watch until the next game.
- **Game modules** (`server/src/games/*.ts`) all implement one interface: `start`, `stepInfo`, `act`, `advance`, `view`, `isOver`. Adding a game means one server module, a client `Player`/`Screen`/`Config` component file, and a registry entry.

### Image uploads

1. The browser checks the file type and size, then resizes the image to at most 1280 px and re-encodes it as WebP (or JPEG on Safari) at about 0.8 quality. A typical phone photo ends up around 100–250 KB. GIFs are kept as-is so they stay animated.
2. A preview appears straight away while the upload runs. Tapping an image replaces it, and ✕ removes it.
3. `POST /api/images` (multipart, field `image`) accepts one file up to `MAX_UPLOAD_MB`. It checks the **real file type from its first bytes** (PNG, JPEG, GIF or WebP only; the browser's mimetype is ignored), names the file by its content hash, and returns `/uploads/<hash>.<ext>`. It is rate-limited to 60 uploads per minute per IP.
4. Files are served with `nosniff` and a strict CSP. Content only accepts image URLs matching `/uploads/<hash>.<ext>`, so arbitrary external URLs can't be injected. Images not reused for `UPLOAD_TTL_DAYS` are deleted.

Collection exports inline images as data URLs, and importing re-uploads them, so a pack can move between servers.

## Known limitations

- **Rooms live in memory.** Restarting the server ends live games (players see "room not found"). There is no Redis or database yet, so the server can't run as multiple instances.
- **Collections are stored per browser** (`localStorage`) and aren't synced across devices. Use export/import to move them.
- **Uploads are public by URL** (unguessable hashes, but no auth). That's fine for a party app, but not for private photos on a public deployment.
- **The host page shows the host's private player view** (their own card and vote). If the host laptop is mirrored to a TV, open `/screen/CODE` on the TV instead, or switch to the 📺 Big screen tab. **The host also knows the content they typed:** For Find The Liar, a host who also plays should use random prompts. The TV screen (`/screen/CODE`) never shows prompts before the reveal.
- **The random bank is hand-written:** 6–16 prompts per game and category, 678 in total. Random picks don't repeat within a room until a category runs out, then fall back to other categories.
- **Draw & Guess sends drawings as compressed JPEG data URLs** (about 30–60 KB each) over the socket. That's fine for party-sized groups, but not tuned for 20 players on slow mobile data.
- **No sound effects or host-side "kick by vote".** There is no automated accessibility audit beyond keyboard focus styles, labels and reduced-motion support.

## Everyone adds, profile photos, drinking mode

- **Everyone adds a topic/question/prompt** is a switch in every game's settings, on by default. After the host presses Start, every phone asks for one item: a tier topic, a "most likely to" ending, a Liar question (plus an optional liar version), a Who Said That question, an A/B dilemma, or a drawing prompt. The host's own items are mixed in. The game starts when everyone has added one, or when the host presses Skip waiting. Nobody is the liar for their own question, and Draw & Guess avoids handing anyone their own prompt.
- **Profile photos**: optional on the create/join form, or tap your avatar in the lobby (the host taps their own row in the Players list). Photos are cropped square, shrunk to 320 px, and only last as long as the uploads TTL.
- **🍻 Drinking mode**: a host switch next to 18+ mode. Each game has a rule (shown in the lobby and on the TV). At every reveal, the people who drink get a big "Drink N sips!" card, the others and the TV see who drinks, and the lobby keeps a per-player 🍻 tally.

## ภาษาไทย / Thai and English

- Every page has an **EN / ไทย** switch. Each phone, the host page and the TV pick their own language, and it's remembered on that device. Phones with a Thai system language start in Thai.
- The **host's language decides the room's content**: 🎲 random prompts come from the Thai or the English prompt bank (all 6 games and 12 categories, including 18+), and the WYR title follows it.
- Player-written "most likely to" questions are phrased in the language they were typed in: "steal a car" → "Who is most likely to steal a car?", "ลืมกุญแจบ้าน" → "ใครน่าจะลืมกุญแจบ้านมากที่สุด?".
- Server messages (errors, drink reasons, tier-list insights) are translated on each phone. Translations live in `client/src/lib/th.ts`, keyed by the English text; anything missing falls back to English.

## Deploy: GitHub Pages + a game server

GitHub Pages only hosts static files, so it serves the **web app** while a small Node server runs the **rooms** (Socket.IO).

1. **Game server (Render, free):** on render.com choose **New → Blueprint**, pick this repo, and accept `render.yaml`. When it's live you get a URL like `https://party-room-xxxx.onrender.com`. That URL alone is already a complete working site.
2. **Point the Pages site at it:** in the GitHub repo, open **Settings → Secrets and variables → Actions → Variables** and add `SERVER_URL` = your Render URL (no trailing slash). Then run the **Deploy web app to GitHub Pages** workflow again (Actions tab → Run workflow).
3. Play at `https://<user>.github.io/party-room/`. QR codes and join links point to the Pages site.

Notes: Render's free plan sleeps after ~15 minutes without traffic, so the first visit can take up to a minute to wake it. Rooms live in memory, so they reset when the server restarts or sleeps. If you host the site somewhere other than `https://<user>.github.io`, put that origin in `CLIENT_ORIGIN` on the server (comma-separated for several).
