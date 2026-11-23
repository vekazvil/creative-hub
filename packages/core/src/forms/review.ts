import { z } from 'zod';

import type { RequestMode } from '../enums';
import type { Approver } from './approvers';
import type { Brand } from './brands';
import { buildBrief, formatDate } from './brief';
import { buildSections, F, isFilled } from './sections';
import type { BriefRewrite, FieldDef, RequestFormData, ReviewAssist, WorkType } from './types';

/*
 * The agent on "Check and send": it first says in plain words what the request is, then offers
 * clearer wording for the requester's own text answers. It works only from what is in the brief.
 * The requester takes the suggested wording or keeps their own; their wording is kept either way.
 */

/** Text answers the agent may reword. Facts like dates, brand, products and specs are never touched. */
const REWORDABLE = [F.title, F.objective, F.audience, F.message, F.changes, F.keep] as const;

export const reviewAssistSchema = z.object({
  summary: z
    .string()
    .describe(
      '2 or 3 short sentences: what gets made, for which brand and where it will be used, and when it is due. Only facts from the brief.',
    ),
  rewrites: z
    .array(
      z.object({
        fieldId: z.string(),
        text: z.string().describe('The clearer wording, same facts, same language.'),
      }),
    )
    .describe('Only answers that get clearly better. Leave out answers that are already clear.'),
});
export type ReviewAssistResult = z.infer<typeof reviewAssistSchema>;

/** Stable short hash of everything the brief is made from. Changes when any answer changes. */
export function briefFingerprint(type: WorkType, mode: RequestMode, data: RequestFormData): string {
  const source = JSON.stringify([type.id, mode, data.values, data.pieces ?? [], data.notes ?? '']);
  let h = 0x811c9dc5;
  for (let i = 0; i < source.length; i++) {
    h ^= source.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** The rewordable fields this request actually has and answered. */
export function rewordableFields(
  type: WorkType,
  mode: RequestMode,
  data: RequestFormData,
): FieldDef[] {
  const fields = new Map<string, FieldDef>();
  for (const s of buildSections(type, mode, data)) {
    if (s.pieceIndex !== undefined) continue;
    for (const f of s.fields) fields.set(f.id, f);
  }
  return REWORDABLE.map((id) => fields.get(id)).filter(
    (f): f is FieldDef =>
      !!f && (f.kind === 'text' || f.kind === 'textarea') && isFilled(data.values[f.id]),
  );
}

export function reviewAssistInstructions(opts: {
  type: WorkType;
  mode: RequestMode;
  data: RequestFormData;
  requester: string;
  brands: readonly Brand[];
  approvers?: readonly Approver[];
}): string {
  const { type, mode, data, requester, brands, approvers = [] } = opts;
  const brief = buildBrief(type, mode, data, requester, brands, approvers)
    .map(
      (s) =>
        `${s.code}. ${s.title}\n${s.rows.map((r) => `- ${r.label}: ${r.value || '(empty)'}`).join('\n')}`,
    )
    .join('\n\n');
  const fields = rewordableFields(type, mode, data)
    .map((f) => `- ${f.id} (${f.label}): ${JSON.stringify(data.values[f.id])}`)
    .join('\n');
  return [
    'You check a request for the creative team at Vilore Foods (La Costeña USA) just before the requester sends it.',
    '',
    'summary:',
    '- Say in 2 or 3 short sentences what this request really is: what gets made, for which brand, where it will be used, and when it is due.',
    '- Use only facts from the brief below. If something important is empty, do not guess; you may say it is not given.',
    '- Name each date for what it is (first draft, final files, event date). Never say two things are due on a date unless both are listed with it.',
    '- Write in English. Write in Spanish only when the requester wrote their answers in Spanish. Spanish brand or product names (La Costeña, salsa verde) do not make the answers Spanish.',
    '',
    'rewrites:',
    '- Offer clearer wording only for the answers listed under "Answers you may reword", and only when it gets clearly better: correct grammar, easier to read, better order.',
    '- Never suggest a change that only adds or removes commas, changes capital letters or swaps a word for a synonym.',
    '- Write each rewrite in the language of that answer.',
    '- Keep every fact exactly. Never add facts, numbers, products, channels, dates or claims that are not in the brief.',
    '- Keep the language of each answer. Keep it about as long or shorter. A title stays a few words.',
    '- Leave out answers that are already clear. An empty list is fine.',
    '- Plain punctuation everywhere: no em dashes (—); use a comma, a colon or a new sentence.',
    '',
    'The brief:',
    brief,
    '',
    'Dates, one by one (the brief above joins them in one row):',
    `- First draft: ${dateOrEmpty(data.values[F.firstDraft])}`,
    `- Final files: ${dateOrEmpty(data.values[F.finalFiles])}`,
    '',
    'Answers you may reword (id, label, current answer):',
    fields || '- none',
  ].join('\n');
}

function dateOrEmpty(value: unknown): string {
  return typeof value === 'string' && value ? formatDate(value) : '(not given)';
}

/** Text without punctuation, spacing or case, to tell real rewrites from cosmetic ones. */
const bare = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** Drops rewrites for other fields, empty ones and ones that change nothing. */
export function normalizeReviewAssist(
  type: WorkType,
  mode: RequestMode,
  data: RequestFormData,
  raw: ReviewAssistResult,
): ReviewAssist {
  const allowed = new Set(rewordableFields(type, mode, data).map((f) => f.id));
  const seen = new Set<string>();
  const rewrites: BriefRewrite[] = [];
  for (const r of raw.rewrites) {
    const text = r.text.trim();
    const current = data.values[r.fieldId];
    if (!allowed.has(r.fieldId) || seen.has(r.fieldId) || !text) continue;
    if (typeof current !== 'string' || bare(current) === bare(text)) continue;
    seen.add(r.fieldId);
    rewrites.push({ fieldId: r.fieldId, text });
  }
  return {
    fingerprint: briefFingerprint(type, mode, data),
    summary: raw.summary.trim(),
    rewrites,
  };
}

/**
 * Puts the suggested wording into the chosen fields. The requester's own wording is kept in the
 * field's meta, so the brief version records both. Only facts-preserving wording changed, so the
 * summary stays valid and the cached read is moved to the new answers.
 */
export function applyRewrites(
  type: WorkType,
  mode: RequestMode,
  data: RequestFormData,
  fieldIds: readonly string[],
): RequestFormData {
  const assist = data.assist;
  const chosen = (assist?.rewrites ?? []).filter((r) => fieldIds.includes(r.fieldId));
  if (!assist || !chosen.length) return data;
  const values = { ...data.values };
  const meta = { ...data.meta };
  for (const r of chosen) {
    const current = values[r.fieldId];
    if (typeof current !== 'string') continue;
    values[r.fieldId] = r.text;
    meta[r.fieldId] = {
      source: 'ai',
      note: 'Suggested wording. Your own is kept with the brief.',
      checked: true,
      original: meta[r.fieldId]?.original ?? current,
    };
  }
  const next: RequestFormData = { ...data, values, meta };
  next.assist = {
    fingerprint: briefFingerprint(type, mode, next),
    summary: assist.summary,
    rewrites: assist.rewrites.filter((r) => !fieldIds.includes(r.fieldId)),
  };
  return next;
}

/** Marks filled-in answers as checked by the requester. They keep their source. */
export function confirmAnswers(
  data: RequestFormData,
  fieldIds: readonly string[],
): RequestFormData {
  const meta = { ...data.meta };
  for (const id of fieldIds) {
    const m = meta[id];
    if (m && id in data.values) meta[id] = { ...m, checked: true };
  }
  return { ...data, meta };
}
