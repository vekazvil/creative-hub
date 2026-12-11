/*
 * Everything people notice on a team's Monday item, kept between two reads, so any change can
 * be told in one notification: "Priority: Medium → High · Design: Working on it → Stuck".
 * The status label itself has its own notifications; time tracking is left out (it changes
 * every minute while a timer runs).
 */

export interface ItemWatch {
  name: string;
  group: string;
  status: string | null;
  priority: string | null;
  approver: string[];
  owner: string[];
  responsible: string[];
  draftDue: string | null;
  finalDeadline: string | null;
  /** Steps in board order. */
  subitems: { id: string; name: string; status: string | null }[];
}

const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const date = (iso: string | null) => (iso ? day.format(new Date(`${iso}T12:00:00Z`)) : 'none');
const label = (v: string | null | undefined) => v?.trim() || 'none';
const same = (a: string | null | undefined, b: string | null | undefined) =>
  (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();
/** "📥 Brief & Planning" → "Brief & Planning". */
const groupName = (g: string) => g.replace(/^[^\p{L}\p{N}]+/u, '').trim() || g;
/** "title 1 – Design" → "Design": the app names steps after the request. */
const stepName = (n: string) => n.split(' – ').at(-1)?.trim() || n;
const people = (list: string[]) => (list.length ? list.join(', ') : 'nobody');

/**
 * What changed between two reads, one short line each, in the board's order. `skip` leaves
 * out what another notification of the same read already says: the status, and the group
 * when the move made the work delivered, on hold or the like.
 */
export function itemWatchChanges(
  prev: ItemWatch,
  next: ItemWatch,
  skip: { status?: boolean; group?: boolean } = {},
): string[] {
  const out: string[] = [];
  if (!same(prev.name, next.name)) out.push(`Renamed to “${next.name.trim()}”`);
  if (!skip.group && !same(prev.group, next.group)) out.push(`Moved to ${groupName(next.group)}`);
  if (!skip.status && !same(prev.status, next.status))
    out.push(`Status: ${label(prev.status)} → ${label(next.status)}`);
  if (!same(prev.priority, next.priority))
    out.push(`Priority: ${label(prev.priority)} → ${label(next.priority)}`);
  for (const [key, title] of [
    ['approver', 'Approver'],
    ['owner', 'Owner'],
    ['responsible', 'Responsible'],
  ] as const) {
    if (!same(prev[key].join(','), next[key].join(',')))
      out.push(`${title}: ${people(prev[key])} → ${people(next[key])}`);
  }
  if (prev.draftDue !== next.draftDue)
    out.push(`First draft: ${date(prev.draftDue)} → ${date(next.draftDue)}`);
  if (prev.finalDeadline !== next.finalDeadline)
    out.push(`Final deadline: ${date(prev.finalDeadline)} → ${date(next.finalDeadline)}`);

  const before = new Map(prev.subitems.map((s) => [s.id, s]));
  const now = new Set(next.subitems.map((s) => s.id));
  for (const s of next.subitems) {
    const was = before.get(s.id);
    if (!was) {
      out.push(`New step “${stepName(s.name)}”${s.status ? ` (${s.status})` : ''}`);
      continue;
    }
    if (!same(was.name, s.name))
      out.push(`Step “${stepName(was.name)}” renamed to “${stepName(s.name)}”`);
    if (!same(was.status, s.status))
      out.push(`${stepName(s.name)}: ${label(was.status)} → ${label(s.status)}`);
  }
  for (const s of prev.subitems) if (!now.has(s.id)) out.push(`Step “${stepName(s.name)}” removed`);
  return out;
}
