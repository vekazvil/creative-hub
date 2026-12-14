import { addWorkingDays, workingDaysBetween, type IsoDate } from '../working-days';
import type { RequestMode } from '../enums';
import { blockingPmQuestions } from './pm-agent';
import {
  buildSections,
  F,
  isFilled,
  sectionValue,
  type FormSection,
  type MissingField,
} from './sections';
import type { FieldDef, RequestFormData, WorkType } from './types';

/*
 * Submit now, start later.
 *
 * A request can be sent once it says what is asked, when, by whom and who to talk to. The rest
 * (SKUs, the specs of the type, assets, budget) is needed before the team can start, not before
 * the request can be sent: what is still open travels with the request as a checklist, the
 * item on the board says "Missing Info", and the timeline counts from the day the last item
 * arrives. The new dates are a suggestion for the project manager: nothing moves by itself.
 */

export type Needed = 'send' | 'start';

/** Sections whose required answers are needed to send: the dates and people, the basics. */
const SEND_SECTIONS = new Set(['dates', 'basics', 'update']);

/** Whether a required answer is needed to send the request, or only before the work starts. */
export function neededFor(section: Pick<FormSection, 'id'>, field: Pick<FieldDef, 'id'>): Needed {
  if (!SEND_SECTIONS.has(section.id)) return 'start';
  // The products sit with the basics on the form, but the request can go without them.
  return field.id === F.products ? 'start' : 'send';
}

/** Required questions without an answer that are needed for `needed`, in form order. */
export function missingFor(
  sections: FormSection[],
  data: RequestFormData,
  needed: Needed,
): (MissingField & { pieceIndex?: number; sectionTitle: string })[] {
  const missing: (MissingField & { pieceIndex?: number; sectionTitle: string })[] = [];
  for (const s of sections)
    for (const f of s.fields)
      if (f.required && neededFor(s, f) === needed && !isFilled(sectionValue(data, s, f.id)))
        missing.push({
          sectionId: s.id,
          fieldId: f.id,
          label: f.label,
          sectionTitle: s.title,
          ...(s.pieceIndex !== undefined && { pieceIndex: s.pieceIndex }),
        });
  return missing;
}

/** One thing the team needs before it can start. */
export interface StartItem {
  /** Stable while the request lives: "field:<section>:<field>" or "pm:<question id>". */
  id: string;
  label: string;
  kind: 'field' | 'question';
  sectionId?: string;
  fieldId?: string;
  /** When it arrived (ISO time). Open without it. */
  doneAt?: string;
}

/** What a request sent with open items carries, kept on the request. */
export interface StartInfo {
  items: StartItem[];
  /** The Texas day it was sent, and the dates it was sent with. */
  sentOn: IsoDate;
  dates: { firstDraft?: IsoDate; finalFiles?: IsoDate };
  /** When the last item arrived (ISO time). */
  completeAt?: string;
  /** New dates for the project manager to confirm, when the info arrived later than sent. */
  suggestion?: { firstDraft?: IsoDate; finalFiles?: IsoDate; workingDays: number };
  /** What the project manager did with the suggestion. */
  decision?: { accepted: boolean; byEmail: string; at: string };
}

/** What is open right now: required start answers and the project manager's must-answer questions. */
export function openStartItems(
  type: WorkType,
  mode: RequestMode,
  data: RequestFormData,
): StartItem[] {
  const fields = missingFor(buildSections(type, mode, data), data, 'start').map((m): StartItem => ({
    id: `field:${m.sectionId}:${m.fieldId}`,
    // A campaign piece asks the same things as another: say whose it is.
    label: m.pieceIndex === undefined ? m.label : `${m.sectionTitle}: ${m.label}`,
    kind: 'field',
    sectionId: m.sectionId,
    fieldId: m.fieldId,
  }));
  const questions = blockingPmQuestions(data).map((q): StartItem => ({
    id: `pm:${q.id}`,
    label: q.question,
    kind: 'question',
  }));
  return [...fields, ...questions];
}

const isoDay = (value: unknown): IsoDate | undefined =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;

/** The checklist a request starts with; null when nothing is open (it is sent complete). */
export function startInfoAtSend(
  type: WorkType,
  mode: RequestMode,
  data: RequestFormData,
  today: IsoDate,
): StartInfo | null {
  const items = openStartItems(type, mode, data);
  if (!items.length) return null;
  const firstDraft = isoDay(data.values[F.firstDraft]);
  const finalFiles = isoDay(data.values[F.finalFiles]);
  return {
    items,
    sentOn: today,
    dates: { ...(firstDraft && { firstDraft }), ...(finalFiles && { finalFiles }) },
  };
}

/** Still waiting on the requester: sent with open items and not all of them are in. */
export function waitingOnInfo(info: StartInfo | null | undefined): info is StartInfo {
  return !!info && !info.completeAt && info.items.some((i) => !i.doneAt);
}

export function openItems(info: StartInfo | null | undefined): StartItem[] {
  return info ? info.items.filter((i) => !i.doneAt) : [];
}

/**
 * The dates moved by as many working days as the info took to arrive: the timeline counts from
 * the day it is complete. Nothing when it arrived the day the request was sent.
 */
export function shiftedDates(
  info: Pick<StartInfo, 'sentOn' | 'dates'>,
  completeOn: IsoDate,
): StartInfo['suggestion'] {
  const workingDays = workingDaysBetween(info.sentOn, completeOn);
  if (workingDays <= 0 || (!info.dates.firstDraft && !info.dates.finalFiles)) return undefined;
  return {
    workingDays,
    ...(info.dates.firstDraft && {
      firstDraft: addWorkingDays(info.dates.firstDraft, workingDays),
    }),
    ...(info.dates.finalFiles && {
      finalFiles: addWorkingDays(info.dates.finalFiles, workingDays),
    }),
  };
}

/**
 * The checklist after the answers changed: what is no longer open is marked as arrived, and
 * when the last item arrives the request is complete, with new dates to suggest when it took
 * working days. An item never reopens, and nothing changes once complete.
 */
export function updateStartInfo(
  info: StartInfo,
  type: WorkType,
  mode: RequestMode,
  data: RequestFormData,
  now: Date,
  today: IsoDate,
): StartInfo {
  if (info.completeAt) return info;
  const open = new Set(openStartItems(type, mode, data).map((i) => i.id));
  const items = info.items.map((i) =>
    i.doneAt || open.has(i.id) ? i : { ...i, doneAt: now.toISOString() },
  );
  if (items.some((i) => !i.doneAt)) return { ...info, items };
  const suggestion = shiftedDates(info, today);
  return { ...info, items, completeAt: now.toISOString(), ...(suggestion && { suggestion }) };
}

/** Whether the project manager still has new dates to decide on. */
export function datesToDecide(info: StartInfo | null | undefined): boolean {
  return !!info?.suggestion && !info.decision;
}
