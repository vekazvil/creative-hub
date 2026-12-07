import { z } from 'zod';

import { rankWorkTypes } from './forms/suggest';

/*
 * Past work from the Master Board. Their "Category / Task Type" labels are typed by hand (over
 * 200: "SalesSheet", "Sales Sheet (Graphic Design)", "Sell Sheet / Spec Sheet"…), so each item
 * is matched to our work types by the same keywords the type suggestion uses.
 */

/** "SalesSheet" → "Sales Sheet", so keywords match labels written without spaces. */
const splitCamel = (s: string) => s.replace(/([a-z])([A-Z])/g, '$1 $2');

export function classifyPastWork(
  category: string | null,
  name: string,
  /** About half the board has no category, and many names say little: the brief decides then. */
  brief?: string | null,
): string | null {
  const fromCategory = category ? rankWorkTypes(splitCamel(category))[0] : undefined;
  if (fromCategory) return fromCategory.type.id;
  const fromName = rankWorkTypes(name)[0];
  if (fromName) return fromName.type.id;
  return (brief && rankWorkTypes(brief.slice(0, BRIEF_FOR_TYPE))[0]?.type.id) || null;
}

/** The start of a brief says what gets made; further down it lists channels and references. */
const BRIEF_FOR_TYPE = 600;
const BRIEF_MAX = 2400;
const SUBITEMS_MAX = 400;

/**
 * What was asked for on a past project, from its Monday item: the first update (the team pastes
 * the brief there; follow-ups and status notes come later) and the names of its subitems, which
 * often list the deliverables ("One vertical video (9:16) for Stories"). Null when there is
 * nothing to go by.
 */
export function pastWorkBrief(
  updates: readonly { text: string }[],
  subitems: readonly string[],
): string | null {
  const clean = (t: string) =>
    t
      .replace(/\r/g, '')
      .replace(/^[-=_*]{3,}$/gm, '')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{2,}/g, '\n')
      .trim();
  const first = updates.map((u) => clean(u.text)).find((t) => t.length >= 80) ?? '';
  // Subitems repeat the project name before a dash: "Recap Video – Copy" → "Copy".
  const pieces = [
    ...new Set(
      subitems.map((s) =>
        s
          .split(/\s+[–-]\s+/)
          .pop()!
          .trim(),
      ),
    ),
    // The team's four steps (Copy, Design, Review, Deployment) are on most items and say nothing.
  ].filter((s) => s && !/^(copy|design|review|deployment)$/i.test(s));
  const parts = [
    first.slice(0, BRIEF_MAX),
    pieces.length ? `Subitems: ${pieces.join('; ').slice(0, SUBITEMS_MAX)}` : '',
  ].filter(Boolean);
  return parts.length ? parts.join('\n') : null;
}

/*
 * The specs of a past project, read out of its brief by AI once per brief (at sync time), so the
 * chat can say "the last video for this brand was 16:9 and 9:16" without finding it in a long
 * text. Only what the brief states: an empty list is a fine answer.
 */
const factList = (what: string) => z.array(z.string()).describe(what);

export const pastWorkFactsSchema = z.object({
  pieces: factList(
    'What was made, each with its count when stated: "2 videos", "1 sell sheet", "3 shelf strips".',
  ),
  formats: factList(
    'Shapes and sizes exactly as written: "16:9", "9:16", "8.5 × 11 in", "1080 × 1920 px".',
  ),
  lengths: factList('Durations of video or audio: ":15", ":30", "2 min".'),
  channels: factList(
    'Where it runs or who it is for: "Instagram Reels", "LinkedIn", "Walmart", "foodservice".',
  ),
  fileTypes: factList('File types asked for: "MP4", "PDF", "PNG".'),
  languages: factList('Languages of the piece: "English", "Spanish".'),
  other: z
    .string()
    .nullable()
    .describe(
      'One short phrase for a deciding spec that fits none of the lists (subtitles, print method, template, colour mode); null when there is none.',
    ),
});

export type PastWorkFacts = z.infer<typeof pastWorkFactsSchema>;

export function pastWorkFactsInstructions(): string {
  return [
    'You read the brief of a finished project of a creative team (food brands) and note its specs, so the next request of the same kind can start from them.',
    'Take only what the text states. Never infer, complete or guess: a video brief that names no shape has no formats. An empty list is the right answer when the brief does not say.',
    'Write values short and in English, sizes and ratios exactly as written. No sentences, no duplicates, at most 6 values per list.',
    'Leave out dates, people, budgets, objectives and the message: only what describes the pieces themselves.',
    'The text may be in Spanish or English, and may end with "Subitems:", the names of the pieces on the board.',
  ].join('\n');
}

const FACT_LABELS: [keyof Omit<PastWorkFacts, 'other'>, string][] = [
  ['pieces', 'made'],
  ['formats', 'formats'],
  ['lengths', 'lengths'],
  ['channels', 'for'],
  ['fileTypes', 'files'],
  ['languages', 'languages'],
];

/** The facts as one short line ("made 2 videos; formats 16:9, 9:16"); null when there are none. */
export function pastWorkFactsLine(facts: PastWorkFacts | null | undefined): string | null {
  if (!facts) return null;
  const clean = (list: unknown) =>
    Array.isArray(list)
      ? [...new Set(list.map((v) => String(v).trim()).filter(Boolean))].slice(0, 6)
      : [];
  const parts = FACT_LABELS.map(([key, label]) => {
    const values = clean(facts[key]);
    return values.length ? `${label} ${values.join(', ')}` : '';
  }).filter(Boolean);
  const other = typeof facts.other === 'string' ? facts.other.trim() : '';
  if (other) parts.push(other);
  return parts.length ? parts.join('; ') : null;
}

const EXCERPT = 800;

/**
 * One past project as a line for the chat model: when, for which brand, what, the planned
 * dates, and the start of its brief with the subitems kept (they name the deliverables).
 */
export function pastProjectLine(p: {
  name: string;
  brandLabel: string | null;
  date: string | null;
  draftDue: string | null;
  finalDeadline: string | null;
  brief: string | null;
  /** Where its files are: the deliverable, else the working folder. */
  url?: string | null;
  /** Its specs as read from the brief (`pastWorkFactsLine`). */
  facts?: string | null;
}): string {
  const head = [p.date?.slice(0, 7), p.brandLabel, pastWorkTitle(p.name)]
    .filter(Boolean)
    .join(' · ');
  const dates = [
    p.draftDue && `first draft ${p.draftDue}`,
    p.finalDeadline && `final files ${p.finalDeadline}`,
  ].filter(Boolean);
  let brief = '';
  if (p.brief) {
    const at = p.brief.lastIndexOf('\nSubitems: ');
    const [text, subitems] = at < 0 ? [p.brief, ''] : [p.brief.slice(0, at), p.brief.slice(at + 1)];
    const flat = text.replace(/\s*\n\s*/g, ' / ');
    brief = [flat.length > EXCERPT ? `${flat.slice(0, EXCERPT).trimEnd()}…` : flat, subitems]
      .filter(Boolean)
      .join(' / ');
  }
  const specs = p.facts ? `. Specs: ${p.facts}` : '';
  return `${head}${dates.length ? ` (${dates.join(', ')})` : ''}${specs}${brief ? `. Brief: ${brief}` : '. No brief on the board.'}${p.url ? ` Files: ${p.url}` : ''}`;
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
