import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';

/** Detects the real image type from the first bytes; the browser-supplied mimetype is not trusted. */
export function sniffImage(buf: Buffer): 'png' | 'jpg' | 'gif' | 'webp' | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf.toString('ascii', 1, 4) === 'PNG') return 'png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.toString('ascii', 0, 4) === 'GIF8') return 'gif';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

/** Tiny fixed-window rate limiter per IP. */
function rateLimit(max: number, windowMs: number) {
  const hits = new Map<string, { n: number; reset: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.ip ?? 'unknown';
    const now = Date.now();
    const h = hits.get(key);
    if (!h || h.reset < now) hits.set(key, { n: 1, reset: now + windowMs });
    else if (++h.n > max) return res.status(429).json({ ok: false, error: 'Too many uploads, wait a minute' });
    if (hits.size > 5000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
    next();
  };
}

export interface UploadOptions {
  dir: string;
  maxBytes: number;
  /** Files untouched for this long are deleted. */
  ttlMs: number;
}

export function uploadRouter({ dir, maxBytes, ttlMs }: UploadOptions) {
  fs.mkdirSync(dir, { recursive: true });
  const router = express.Router();
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: maxBytes, files: 1 } });

  router.post('/api/images', rateLimit(60, 60_000), (req, res) => {
    upload.single('image')(req, res, (err: unknown) => {
      if (err) {
        const tooBig = err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE';
        return res
          .status(tooBig ? 413 : 400)
          .json({ ok: false, error: tooBig ? `Image is larger than ${Math.round(maxBytes / 1e6)} MB` : 'Upload failed' });
      }
      const file = req.file;
      if (!file) return res.status(400).json({ ok: false, error: 'No image received' });
      const ext = sniffImage(file.buffer);
      if (!ext) return res.status(415).json({ ok: false, error: 'Only PNG, JPEG, WebP or GIF images are allowed' });
      // Content-addressed: the same image uploaded twice is stored once.
      const hash = createHash('sha256').update(file.buffer).digest('hex').slice(0, 32);
      const name = `${hash}.${ext}`;
      const full = path.join(dir, name);
      try {
        if (fs.existsSync(full)) {
          const now = new Date();
          fs.utimesSync(full, now, now);
        } else fs.writeFileSync(full, file.buffer);
      } catch {
        return res.status(500).json({ ok: false, error: 'Could not save the image' });
      }
      res.json({ ok: true, url: `/uploads/${name}`, bytes: file.size });
    });
  });

  router.use(
    '/uploads',
    express.static(dir, {
      maxAge: '7d',
      immutable: true,
      fallthrough: false,
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'none'");
      },
    }),
  );

  const sweep = () => {
    const cutoff = Date.now() - ttlMs;
    for (const f of fs.readdirSync(dir)) {
      try {
        const st = fs.statSync(path.join(dir, f));
        if (st.mtimeMs < cutoff) fs.unlinkSync(path.join(dir, f));
      } catch {
        /* ignore */
      }
    }
  };
  sweep();
  setInterval(sweep, 60 * 60 * 1000).unref();
  return router;
}
