import { normalizeBrandText, type Brand } from './brands';
import { rankWorkTypes } from './suggest';
import type { WorkType } from './types';

/*
 * Hints while the requester types a description: the kind of work and the brand their words
 * point to, shown as chips under the field. Runs in the browser on every pause in typing, so it
 * is keyword matching only, no AI call. The AI still reads the whole description later.
 */

export interface DescriptionHints {
  /** At most two work types, best match first. */
  types: WorkType[];
  brands: Brand[];
}

const MIN_LENGTH = 4;

/** Whole-word match on normalized text: "la costena" in "for la costena salsa". */
function mentions(haystack: string, name: string): boolean {
  const needle = normalizeBrandText(name);
  return needle.length >= 3 && ` ${haystack} `.includes(` ${needle} `);
}

/** Short codes like "LC" count only when written in capitals, so "lc" in a word never matches. */
function mentionsShort(original: string, short: string): boolean {
  if (short.length < 2) return false;
  return new RegExp(`(^|[^A-Za-z0-9])${short.toUpperCase()}([^A-Za-z0-9]|$)`).test(original);
}

export function describeHints(notes: string, brands: readonly Brand[]): DescriptionHints {
  if (notes.trim().length < MIN_LENGTH) return { types: [], brands: [] };
  const text = normalizeBrandText(notes);
  const found = brands.filter(
    (b) =>
      mentions(text, b.name) ||
      b.aliases.some((a) => mentions(text, a)) ||
      (b.short ? mentionsShort(notes, b.short) : false),
  );
  return {
    types: rankWorkTypes(notes)
      .slice(0, 2)
      .map((s) => s.type),
    brands: found.slice(0, 2),
  };
}
