import { formatDate } from './forms/brief';
import {
  addWorkingDays,
  subtractWorkingDays,
  workingDaysBetween,
  type IsoDate,
} from './working-days';

/*
 * Suggested dates from how long the creative team has taken for the same kind of work, read
 * from their Master Board: working days (Texas) from when a project was put on the board to its
 * draft due date and final deadline. These are the team's planned dates, the best record the
 * board has of how long things take.
 */

export interface TypeTiming {
  /** Projects the numbers come from. */
  samples: number;
  /** Median working days from request to first draft; null when the board rarely has it. */
  draftDays: number | null;
  /** Median working days from request to final files. */
  finalDays: number;
  /** What the numbers are about, e.g. "sell sheet" or "similar". */
  label: string;
}

const MIN_SAMPLES = 5;
const MAX_DAYS = 120;

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : Math.round((s[mid - 1]! + s[mid]!) / 2);
};

/** Typical durations from past projects; null when there are too few to say. */
export function timingFromPast(
  rows: { createdOn: IsoDate | null; draftDue: IsoDate | null; finalDeadline: IsoDate | null }[],
  label: string,
): TypeTiming | null {
  const sane = (d: number) => d >= 1 && d <= MAX_DAYS;
  const finals: number[] = [];
  const drafts: number[] = [];
  for (const r of rows) {
    if (!r.createdOn) continue;
    if (r.finalDeadline) {
      const d = workingDaysBetween(r.createdOn, r.finalDeadline);
      if (sane(d)) finals.push(d);
    }
    if (r.draftDue) {
      const d = workingDaysBetween(r.createdOn, r.draftDue);
      if (sane(d)) drafts.push(d);
    }
  }
  if (finals.length < MIN_SAMPLES) return null;
  const finalDays = median(finals);
  const draft = drafts.length >= MIN_SAMPLES ? median(drafts) : null;
  return {
    samples: finals.length,
    finalDays,
    draftDays: draft !== null && draft < finalDays ? draft : null,
    label,
  };
}

export interface DateSuggestion {
  firstDraft: IsoDate;
  finalFiles: IsoDate;
  /** Why, in a sentence or two, for the requester. */
  reason: string;
  /** Set when the requester's own final date is shorter than usual. */
  tight?: { givenDays: number; usualDays: number };
}

const days = (n: number) => `${n} working ${n === 1 ? 'day' : 'days'}`;
const short = (iso: IsoDate) => formatDate(iso).split(', ').slice(0, 2).join(', ');

/**
 * Dates to suggest. Without a final date from the requester: both counted from today. With one:
 * it stays, the first draft is placed before it the way the team usually spaces them, and a
 * shorter-than-usual deadline is flagged.
 */
export function suggestDates(
  timing: TypeTiming,
  today: IsoDate,
  given: { finalFiles?: IsoDate | null } = {},
): DateSuggestion {
  const gap = timing.draftDays !== null ? timing.finalDays - timing.draftDays : null;
  const basis = `Based on ${timing.samples} ${timing.label} projects on the team’s board, final files usually come ${days(timing.finalDays)} after the request${
    timing.draftDays !== null ? `, with a first draft after ${days(timing.draftDays)}` : ''
  }.`;

  const finalGiven = given.finalFiles && given.finalFiles > today ? given.finalFiles : null;
  if (!finalGiven) {
    const finalFiles = addWorkingDays(today, timing.finalDays);
    const firstDraft = addWorkingDays(today, timing.draftDays ?? Math.ceil(timing.finalDays * 0.6));
    return {
      firstDraft,
      finalFiles,
      reason: `${basis} So I suggest a first draft on ${short(firstDraft)} and final files on ${short(finalFiles)}.`,
    };
  }

  const givenDays = workingDaysBetween(today, finalGiven);
  const draftBefore = gap ?? Math.max(1, Math.floor(timing.finalDays * 0.4));
  let firstDraft = subtractWorkingDays(
    finalGiven,
    Math.min(draftBefore, Math.max(givenDays - 1, 0)),
  );
  if (firstDraft <= today) firstDraft = addWorkingDays(today, 1);
  if (firstDraft > finalGiven) firstDraft = finalGiven;
  const tight = givenDays < timing.finalDays;
  return {
    firstDraft,
    finalFiles: finalGiven,
    reason: tight
      ? `${basis} Your date gives ${days(givenDays)}, which is shorter than usual, so the team may ask to move it. I suggest a first draft on ${short(firstDraft)}.`
      : `${basis} Your date leaves enough time, so I suggest a first draft on ${short(firstDraft)}.`,
    ...(tight && { tight: { givenDays, usualDays: timing.finalDays } }),
  };
}
