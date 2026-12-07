import type { RequestStatus } from '@creative-hub/core';

/**
 * How open requests are grouped on Home and My requests, most pressing first. Our own status
 * plus what the team's Monday item says (read into `team_statuses`):
 * - Blocked: setting it up failed, or the team marked it Stuck or Missing Info.
 * - Pending: waits for the PM or creative manager (deadline under 5 working days).
 * - For review: the team waits on the requester (For Feedback, Requester Review, or the
 *   "Revisions / Adjustments by Requester" group, Needs Changes; confirmed by the client).
 * - In progress: everything else that is open.
 * `groupRankSql` in data.ts is the same rule in SQL; keep them together.
 */
export const OPEN_GROUPS = [
  {
    id: 'blocked',
    label: 'Blocked',
    hint: 'Something stopped these. Open one to see what it needs.',
  },
  {
    id: 'pending',
    label: 'Pending',
    hint: 'Waiting for approval before the creative team starts.',
  },
  {
    id: 'review',
    label: 'For review',
    hint: 'The creative team is waiting on you: feedback, a review or something they asked for.',
  },
  {
    id: 'progress',
    label: 'In progress',
    hint: 'With the creative team.',
  },
] as const;

export type OpenGroupId = (typeof OPEN_GROUPS)[number]['id'];

/** Statuses of requests that are still open (not drafts, not closed). */
export const OPEN_STATUSES: RequestStatus[] = [
  'failed',
  'pending_approval',
  'submitted',
  'approved',
  'creating',
  'created',
];

/** Monday statuses that mean the work is stuck. */
export const BLOCKED_LABEL = /stuck|missing info/i;

export interface GroupableRow {
  status: RequestStatus;
  teamPhase?: string | null;
  teamStatusLabel?: string | null;
}

export function groupOf(r: GroupableRow): OpenGroupId {
  if (r.status === 'failed' || BLOCKED_LABEL.test(r.teamStatusLabel ?? '')) return 'blocked';
  if (r.status === 'pending_approval') return 'pending';
  if (r.teamPhase === 'waiting_on_you') return 'review';
  return 'progress';
}

/** Splits rows into the open groups, keeping the order the rows came in. Empty groups stay. */
export function groupOpen<T extends GroupableRow>(rows: T[]) {
  return OPEN_GROUPS.map((g) => ({ ...g, rows: rows.filter((r) => groupOf(r) === g.id) }));
}
