import { useSyncExternalStore } from 'react';
import type { Lang } from '@party/shared';
import { TH, TH_PATTERNS } from './th.ts';
import { keys, load, save } from './storage.ts';

function initial(): Lang {
  const saved = load<string | null>(keys.lang, null);
  if (saved === 'en' || saved === 'th') return saved;
  return typeof navigator !== 'undefined' && /^th\b/i.test(navigator.language) ? 'th' : 'en';
}

let current: Lang = initial();
const listeners = new Set<() => void>();
if (typeof document !== 'undefined') document.documentElement.lang = current;

export const getLang = () => current;

export function setLang(l: Lang) {
  if (l === current) return;
  current = l;
  save(keys.lang, l);
  document.documentElement.lang = l;
  listeners.forEach((f) => f());
}

export function useLang(): Lang {
  return useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    getLang,
    getLang,
  );
}

type Vars = Record<string, string | number>;
const fill = (s: string, vars?: Vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s);

/**
 * Translates an English UI string (the English text is the key). Missing translations fall back to English.
 * `{name}` placeholders are filled from `vars`.
 */
export function t(en: string, vars?: Vars): string {
  return fill(current === 'th' ? (TH[en] ?? en) : en, vars);
}

/** Like `t`, for text that came from the server (errors, reasons): also tries the pattern list. */
export function tx(en: string | null | undefined): string {
  if (!en) return '';
  if (current !== 'th') return en;
  if (TH[en]) return TH[en];
  for (const [re, th] of TH_PATTERNS) {
    const m = en.match(re);
    if (m) return th.replace(/\$(\d)/g, (_, i) => TH[m[+i]] ?? m[+i]);
  }
  return en;
}

/** Plural helper for English; Thai has no plural forms. */
export const plural = (n: number, one: string, many: string) => t(n === 1 ? one : many, { n });
