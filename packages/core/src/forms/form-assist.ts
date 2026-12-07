import { isFilled } from './sections';
import type { FieldMeta, FieldValue } from './types';

/*
 * The assistant on top of a form fills fields as the requester talks. An answer the requester
 * gave by hand (no mark "From the chat" or "AI suggestion") changes only when they say so in
 * the chat; a suggestion of the AI never replaces it.
 */

export interface FormAssistChange {
  value: FieldValue;
  meta: FieldMeta;
}

const same = (a: FieldValue | undefined, b: FieldValue | undefined) =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** The requester's own answer: filled, and not marked as coming from the chat or the AI. */
export function ownAnswer(
  values: Record<string, FieldValue>,
  meta: Record<string, FieldMeta | undefined>,
  fieldId: string,
): boolean {
  return isFilled(values[fieldId]) && !meta[fieldId];
}

/** What the assistant's turn changed in the form, without the requester's own answers. */
export function formAssistChanges(
  before: { values: Record<string, FieldValue>; meta: Record<string, FieldMeta | undefined> },
  after: { values: Record<string, FieldValue>; meta: Record<string, FieldMeta | undefined> },
): Record<string, FormAssistChange> {
  const changes: Record<string, FormAssistChange> = {};
  for (const [id, value] of Object.entries(after.values)) {
    if (same(value, before.values[id]) || !isFilled(value)) continue;
    const meta = after.meta[id];
    if (!meta) continue;
    if (ownAnswer(before.values, before.meta, id) && meta.source !== 'chat') continue;
    changes[id] = { value, meta };
  }
  return changes;
}
