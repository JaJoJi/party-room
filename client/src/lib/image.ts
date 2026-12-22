import { api, asset } from './server.ts';
import type { Ack } from '@party/shared';

export const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const MAX_INPUT_BYTES = 25 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 5 * 1000 * 1000;
const MAX_SIDE = 1280;

async function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

/** Downscales and re-encodes a photo so it loads fast on mobile data. GIFs are kept as-is to stay animated. */
export async function compressImage(file: File): Promise<Blob> {
  if (file.type === 'image/gif') return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error('This image could not be read. Try a JPEG or PNG.');
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();
  // Safari can't encode WebP and silently returns PNG; fall back to JPEG then.
  let blob = await canvasToBlob(canvas, 'image/webp', 0.82);
  if (!blob || blob.type !== 'image/webp') blob = await canvasToBlob(canvas, 'image/jpeg', 0.82);
  if (!blob) throw new Error('Could not process this image');
  return blob.size < file.size ? blob : file;
}

export function validateImageFile(file: File): string | null {
  if (!ACCEPTED_TYPES.includes(file.type) && !/\.(png|jpe?g|webp|gif)$/i.test(file.name))
    return 'Use a PNG, JPEG, WebP or GIF image';
  if (file.size > MAX_INPUT_BYTES) return 'That image is too big (max 25 MB before compression)';
  return null;
}

export async function uploadBlob(blob: Blob, name = 'image'): Promise<Ack<{ url: string }>> {
  if (blob.size > MAX_UPLOAD_BYTES) return { ok: false, error: 'Image is still over 5 MB after compression' };
  const form = new FormData();
  form.append('image', blob, name);
  try {
    const res = await fetch(api('/api/images'), { method: 'POST', body: form });
    const json = await res.json().catch(() => null);
    if (!json) return { ok: false, error: `Upload failed (${res.status})` };
    return json;
  } catch {
    return { ok: false, error: 'Upload failed. Check your connection.' };
  }
}

export async function uploadImageFile(file: File): Promise<Ack<{ url: string }>> {
  const problem = validateImageFile(file);
  if (problem) return { ok: false, error: problem };
  try {
    const blob = await compressImage(file);
    return uploadBlob(blob, file.name);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Center-crops to a square and shrinks to 320px: small enough for every phone to load instantly. */
export async function uploadAvatarFile(file: File): Promise<Ack<{ url: string }>> {
  const problem = validateImageFile(file);
  if (problem) return { ok: false, error: problem };
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return { ok: false, error: 'This image could not be read. Try a JPEG or PNG.' };
  const side = Math.min(bitmap.width, bitmap.height);
  const out = Math.min(320, side);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = out;
  canvas.getContext('2d')!.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, out, out);
  bitmap.close?.();
  let blob = await canvasToBlob(canvas, 'image/webp', 0.85);
  if (!blob || blob.type !== 'image/webp') blob = await canvasToBlob(canvas, 'image/jpeg', 0.85);
  if (!blob) return { ok: false, error: 'Could not process this image' };
  return uploadBlob(blob, 'avatar');
}

export async function urlToDataUrl(url: string): Promise<string | null> {
  try {
    const blob = await (await fetch(asset(url)!)).blob();
    return await new Promise((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result as string);
      r.onerror = () => resolve(null);
      r.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  return (await fetch(dataUrl)).blob();
}
