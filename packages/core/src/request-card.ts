import type { RequestStatus } from './enums';

/*
 * What a request's card says on Home and My requests: does it need the requester, what status
 * to show, which dates, and the order of the cards. The team's Monday item is the source as
 * soon as it exists (read into `team_statuses`); before that, the request itself.
 */

export interface CardRow {
  status: RequestStatus;
  firstDraftOn: string | null;
  finalFilesOn: string | null;
  /** `TeamPhase` of the Monday item, once it has been read. */
  teamPhase?: string | null;
  /** The status as the team has it on their board, e.g. "For Feedback". */
  teamStatusLabel?: string | null;
  /** The colour of that status on their board, e.g. "#fdab3d". */
  teamStatusColor?: string | null;
  /** Dates as the team planned them on the board; they win over the requester's. */
  teamDraftDue?: string | null;
  teamFinalDeadline?: string | null;
}

/** Requests that are with the team or on their way there. */
const OPEN: readonly RequestStatus[] = [
  'failed',
  'pending_approval',
  'submitted',
  'approved',
  'creating',
  'created',
];
const TEAM_DONE = ['delivered', 'cancelled'];
const isOpen = (r: CardRow) => OPEN.includes(r.status) && !TEAM_DONE.includes(r.teamPhase ?? '');

/** The team cannot go on without something from the requester (a file, data, a decision). */
const INFO_NEEDED = /missing info/i;
/** The team asks the requester to change something they sent or decided. */
const CHANGES_NEEDED = /needs changes/i;

export type CardFlag = 'review' | 'info' | 'changes';

/**
 * The badge that says "this one needs you": `review` when the team waits for the requester's
 * feedback or review, `info` when they wait for something the requester must send, `changes`
 * when the board says "Needs Changes" (the client: that also waits on the requester). Null when
 * nothing is asked, so the cards that do need attention stand out.
 */
export function cardFlag(r: CardRow): CardFlag | null {
  if (!isOpen(r)) return null;
  if (INFO_NEEDED.test(r.teamStatusLabel ?? '')) return 'info';
  if (CHANGES_NEEDED.test(r.teamStatusLabel ?? '')) return 'changes';
  return r.teamPhase === 'waiting_on_you' ? 'review' : null;
}

export const CARD_FLAG_LABEL: Record<CardFlag, string> = {
  review: 'Review needed',
  info: 'Info needed',
  changes: 'Needs you',
};

/**
 * The status on the card: the label from the team's board, with its colour, once the Monday
 * item has one, so the card says what the board says. Before that, our own status. A request
 * whose setup failed keeps "Needs attention": that is the news, even if the item was made.
 */
export function cardStatus(
  r: CardRow,
): { from: 'team'; label: string; color: string | null } | { from: 'own'; status: RequestStatus } {
  const label = r.teamStatusLabel?.trim();
  if (label && ON_BOARD.includes(r.status))
    return { from: 'team', label, color: hexColor(r.teamStatusColor) };
  return { from: 'own', status: r.status };
}

/** The item exists on the board in these (set-up can still be finishing after it is made). */
const ON_BOARD: readonly RequestStatus[] = ['submitted', 'approved', 'creating', 'created'];

const hexColor = (c: string | null | undefined) =>
  c && /^#[0-9a-f]{6}$/i.test(c.trim()) ? c.trim().toLowerCase() : null;

export interface CardDate {
  date: string;
  /** Final files only: the date has passed and the work is still open. */
  late: boolean;
}

/**
 * First draft and final files. A passed first draft is not marked late: the draft may well have
 * been shared, the board does not say. A passed final date on open work is late.
 */
export function cardDates(
  r: CardRow,
  today: string,
): { firstDraft: CardDate | null; finalFiles: CardDate | null } {
  const draft = r.teamDraftDue ?? r.firstDraftOn;
  const final = r.teamFinalDeadline ?? r.finalFilesOn;
  return {
    firstDraft: draft ? { date: draft, late: false } : null,
    finalFiles: final ? { date: final, late: isOpen(r) && final < today } : null,
  };
}

/** The date that comes next: the first draft while it is ahead, then the final files. */
export function nextDue(r: CardRow, today: string): string | null {
  const { firstDraft, finalFiles } = cardDates(r, today);
  if (firstDraft && firstDraft.date >= today) return firstDraft.date;
  return finalFiles?.date ?? firstDraft?.date ?? null;
}

/**
 * Cards that need the requester first (review, then info), then the closest due date; work
 * without a date last. Rows that tie keep the order they came in.
 */
export function sortCards<T extends CardRow>(rows: readonly T[], today: string): T[] {
  const rank = (r: T) => ({ review: 0, info: 1, changes: 1, none: 2 })[cardFlag(r) ?? 'none'];
  return rows
    .map((row, i) => ({ row, i, rank: rank(row), due: nextDue(row, today) ?? '9999-12-31' }))
    .sort((a, b) => a.rank - b.rank || a.due.localeCompare(b.due) || a.i - b.i)
    .map((x) => x.row);
}

/** "Florence Delitzsch" → "FD", "Paula Vanesa Espinosa" → "PE", "ana" → "A". */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  const first = words[0]![0]!;
  const last = words.length > 1 ? words.at(-1)![0]! : '';
  return (first + last).toUpperCase();
}
