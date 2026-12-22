import { GAME_IDS, LIMITS, newId, sanitizeItem, type ContentItem, type GameId } from '@party/shared';
import { useCallback, useEffect, useState } from 'react';
import { dataUrlToBlob, uploadBlob, urlToDataUrl } from './image.ts';
import { keys, load, save } from './storage.ts';

export interface Collection {
  id: string;
  name: string;
  game: GameId;
  items: ContentItem[];
  updatedAt: number;
}

const EVENT = 'party:collections';

export function getCollections(): Collection[] {
  return load<Collection[]>(keys.collections, []).filter((c) => GAME_IDS.includes(c.game));
}

function write(list: Collection[]) {
  const ok = save(keys.collections, list);
  window.dispatchEvent(new Event(EVENT));
  if (!ok) throw new Error('Could not save. Browser storage may be full or disabled.');
}

export function upsertCollection(c: Omit<Collection, 'updatedAt' | 'id'> & { id?: string }): Collection {
  const list = getCollections();
  const next: Collection = { ...c, id: c.id ?? newId(), name: c.name.trim().slice(0, 60) || 'Untitled', updatedAt: Date.now() };
  const i = list.findIndex((x) => x.id === next.id);
  if (i >= 0) list[i] = next;
  else list.unshift(next);
  write(list);
  return next;
}

export function deleteCollection(id: string) {
  write(getCollections().filter((c) => c.id !== id));
}

export function useCollections(game?: GameId) {
  const [list, setList] = useState(getCollections);
  useEffect(() => {
    const on = () => setList(getCollections());
    window.addEventListener(EVENT, on);
    window.addEventListener('storage', on);
    return () => {
      window.removeEventListener(EVENT, on);
      window.removeEventListener('storage', on);
    };
  }, []);
  const filtered = game ? list.filter((c) => c.game === game) : list;
  return { collections: filtered, refresh: useCallback(() => setList(getCollections()), []) };
}

// ---------- import / export ----------

interface ExportFile {
  format: 'party-room-collections';
  version: 1;
  exportedAt: string;
  collections: Collection[];
}

const IMAGE_FIELDS = ['aImage', 'bImage'] as const;

/** Inline uploaded images as data URLs so the file works on another server. */
async function inlineImages(item: ContentItem): Promise<ContentItem> {
  const out: ContentItem = { ...item };
  if (item.images?.length) out.images = (await Promise.all(item.images.map(urlToDataUrl))).filter((x): x is string => !!x);
  for (const f of IMAGE_FIELDS) if (item[f]) out[f] = (await urlToDataUrl(item[f]!)) ?? undefined;
  return out;
}

export async function exportCollections(list: Collection[]): Promise<Blob> {
  const collections = await Promise.all(list.map(async (c) => ({ ...c, items: await Promise.all(c.items.map(inlineImages)) })));
  const file: ExportFile = { format: 'party-room-collections', version: 1, exportedAt: new Date().toISOString(), collections };
  return new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
}

export function downloadBlob(blob: Blob, filename: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

async function uploadInline(v: unknown): Promise<string | undefined> {
  if (typeof v !== 'string') return undefined;
  if (v.startsWith('/uploads/')) return v;
  if (!/^data:image\/(png|jpeg|webp|gif);base64,/.test(v)) return undefined;
  const res = await uploadBlob(await dataUrlToBlob(v));
  return res.ok ? res.url : undefined;
}

/** Reads an exported file, re-uploads embedded images, and saves the collections. Returns how many were imported. */
export async function importCollections(file: File): Promise<number> {
  let parsed: ExportFile;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw new Error('That file is not valid JSON');
  }
  if (parsed?.format !== 'party-room-collections' || !Array.isArray(parsed.collections))
    throw new Error('That is not a Party Room collections file');
  let n = 0;
  for (const raw of parsed.collections.slice(0, 100)) {
    if (!raw || !GAME_IDS.includes(raw.game)) continue;
    const items: ContentItem[] = [];
    for (const it of (Array.isArray(raw.items) ? raw.items : []).slice(0, LIMITS.items)) {
      const withImages = { ...it } as Record<string, unknown>;
      if (Array.isArray(it.images)) withImages.images = (await Promise.all(it.images.map(uploadInline))).filter(Boolean);
      for (const f of IMAGE_FIELDS) withImages[f] = await uploadInline(it[f]);
      const clean = sanitizeItem(raw.game, { ...withImages, id: newId() });
      if (clean) items.push(clean);
    }
    upsertCollection({ name: String(raw.name ?? 'Imported'), game: raw.game, items });
    n++;
  }
  return n;
}
