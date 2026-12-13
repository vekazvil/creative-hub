/**
 * Dates for the calendar and the timeline of My requests. Everything is a plain day,
 * "2026-11-20", as the requests keep their dates; no time of day and no time zone here.
 */

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const ISO_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const toIso = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(iso: string, days: number): string {
  const d = toDate(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return toIso(d);
}

/** Whole days from `a` to `b`; negative when `b` is earlier. */
export function daysBetween(a: string, b: string): number {
  return Math.round((+toDate(b) - +toDate(a)) / 86_400_000);
}

/** 0 for Monday … 6 for Sunday. */
export const weekdayIndex = (iso: string) => (toDate(iso).getUTCDay() + 6) % 7;
export const isWeekend = (iso: string) => weekdayIndex(iso) >= 5;
/** The Monday of the week `iso` is in. */
export const mondayOf = (iso: string) => addDays(iso, -weekdayIndex(iso));

/** A real day as written in the address, or null. */
export function parseDay(v: unknown): string | null {
  if (typeof v !== 'string' || !ISO_DAY.test(v)) return null;
  const d = toDate(v);
  return Number.isNaN(+d) || toIso(d) !== v ? null : v;
}

/** "2026-11" as written in the address; anything else gives the month of `today`. */
export function parseMonth(v: unknown, today: string): string {
  return typeof v === 'string' && ISO_MONTH.test(v) ? v : today.slice(0, 7);
}

export function addMonths(month: string, n: number): string {
  const d = toDate(`${month}-01`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return toIso(d).slice(0, 7);
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** "November 2026". */
export const monthTitle = (month: string) =>
  `${MONTH_NAMES[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
/** "Nov 20". */
export const shortDay = (iso: string) =>
  `${MONTH_NAMES[Number(iso.slice(5, 7)) - 1]!.slice(0, 3)} ${Number(iso.slice(8, 10))}`;

/**
 * The weeks a month is shown in, Monday to Sunday: from the Monday on or before the 1st to the
 * Sunday on or after the last day, so the grid is always whole weeks.
 */
export function monthWeeks(month: string): string[][] {
  const first = `${month}-01`;
  const last = addDays(`${addMonths(month, 1)}-01`, -1);
  const weeks: string[][] = [];
  for (let day = mondayOf(first); day <= last; day = addDays(day, 7))
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(day, i)));
  return weeks;
}

/** How many weeks the timeline shows at once. */
export const GANTT_WEEKS = 5;
export const GANTT_DAYS = GANTT_WEEKS * 7;

/**
 * The first Monday of the timeline: the one asked for (moved to its Monday), or the week before
 * this one, so what was just sent and what is due soon are both in view.
 */
export function ganttStart(v: unknown, today: string): string {
  const asked = parseDay(v);
  return mondayOf(asked ?? addDays(today, -7));
}

export interface GanttBar {
  /** Where the bar starts and how long it is, in days within the range. */
  offset: number;
  length: number;
  /** The work started before the range, or ends after it. */
  clippedStart: boolean;
  clippedEnd: boolean;
}

/**
 * The part of the work from `start` to `end` (both days included) that falls in the range.
 * Null when none of it does. A start after the end counts as one day, on the end.
 */
export function ganttBar(start: string, end: string, rangeStart: string): GanttBar | null {
  const from = start > end ? end : start;
  const a = daysBetween(rangeStart, from);
  const b = daysBetween(rangeStart, end);
  if (b < 0 || a >= GANTT_DAYS) return null;
  const offset = Math.max(0, a);
  const last = Math.min(GANTT_DAYS - 1, b);
  return {
    offset,
    length: last - offset + 1,
    clippedStart: a < 0,
    clippedEnd: b > GANTT_DAYS - 1,
  };
}
