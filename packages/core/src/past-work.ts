import { rankWorkTypes } from './forms/suggest';

/*
 * Past work from the Master Board. Their "Category / Task Type" labels are typed by hand (over
 * 200: "SalesSheet", "Sales Sheet (Graphic Design)", "Sell Sheet / Spec Sheet"…), so each item
 * is matched to our work types by the same keywords the type suggestion uses.
 */

/** "SalesSheet" → "Sales Sheet", so keywords match labels written without spaces. */
const splitCamel = (s: string) => s.replace(/([a-z])([A-Z])/g, '$1 $2');

export function classifyPastWork(category: string | null, name: string): string | null {
  const fromCategory = category ? rankWorkTypes(splitCamel(category))[0] : undefined;
  if (fromCategory) return fromCategory.type.id;
  return rankWorkTypes(name)[0]?.type.id ?? null;
}

/** "01-.255 – LC – La Costeña Corporate…" or "01 135 - LC - …" → "01". */
export function brandCodeFromItemName(name: string): string | null {
  return /^\s*(\d{2})(?=[\s.-])/.exec(name)?.[1] ?? null;
}

/** "01-.255 – LC – Holiday Peppers" → "Holiday Peppers": the name without number and brand. */
export function pastWorkTitle(name: string): string {
  const parts = name.split(/\s+[–-]\s+/);
  return parts.length >= 3 && /^\s*\d/.test(parts[0]!) ? parts.slice(2).join(' – ') : name;
}
