import { DRAFT_READY } from './forms/involved-email';

/*
 * In-app notifications: who hears about what happens on a request or a task, and in which
 * words. Only rules here; the server reads the people and writes the rows.
 */

export const NOTIFICATION_KINDS = [
  'request.sent',
  'approval.needed',
  'request.approved',
  'request.rejected',
  'project.created',
  'project.failed',
  'team.draft_ready',
  'team.waiting_on_you',
  'team.delivered',
  'team.on_hold',
  'team.cancelled',
  'team.status_changed',
  'team.updated',
  'team.comment',
  'work.assigned',
  'survey.requested',
  'survey.answered',
  'info.complete',
  'info.dates',
  'email.approval',
  'workflow.needed',
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export function isNotificationKind(value: unknown): value is NotificationKind {
  return typeof value === 'string' && (NOTIFICATION_KINDS as readonly string[]).includes(value);
}

export type NotificationGroup = 'requests' | 'approvals' | 'work' | 'admin';
/** Colour of the icon: approved green, not approved red, waiting on you orange. */
export type NotificationTone = 'neutral' | 'success' | 'danger' | 'attention';

/** How each kind is shown on the settings page and in the list. */
export const NOTIFICATION_META: Record<
  NotificationKind,
  { group: NotificationGroup; label: string; description: string; tone: NotificationTone }
> = {
  'request.sent': {
    group: 'requests',
    label: 'Request sent',
    description: 'Someone sent a request that names you, or came through your public link.',
    tone: 'neutral',
  },
  'approval.needed': {
    group: 'approvals',
    label: 'Approval needed',
    description: 'An urgent request waits for your decision.',
    tone: 'attention',
  },
  'request.approved': {
    group: 'requests',
    label: 'Approved',
    description: 'An urgent request of yours was approved.',
    tone: 'success',
  },
  'request.rejected': {
    group: 'requests',
    label: 'Not approved',
    description: 'An urgent request of yours was not approved, with the reason.',
    tone: 'danger',
  },
  'project.created': {
    group: 'requests',
    label: 'Project set up',
    description: 'Your request has its project number, board item and folder.',
    tone: 'success',
  },
  'project.failed': {
    group: 'admin',
    label: 'Project setup failed',
    description: 'Setting up a project failed after every retry.',
    tone: 'danger',
  },
  'team.draft_ready': {
    group: 'requests',
    label: 'Draft ready',
    description: 'The creative team has a draft for your review.',
    tone: 'attention',
  },
  'team.waiting_on_you': {
    group: 'requests',
    label: 'Waiting on you',
    description: 'The creative team needs something from you to go on.',
    tone: 'attention',
  },
  'team.delivered': {
    group: 'requests',
    label: 'Delivered',
    description: 'The work is finished and delivered.',
    tone: 'success',
  },
  'team.on_hold': {
    group: 'requests',
    label: 'On hold',
    description: 'The creative team put the work on hold.',
    tone: 'neutral',
  },
  'team.cancelled': {
    group: 'requests',
    label: 'Cancelled',
    description: 'The creative team cancelled the work.',
    tone: 'danger',
  },
  'team.status_changed': {
    group: 'requests',
    label: 'Other status changes',
    description: 'The creative team moved your project on, e.g. to In Progress.',
    tone: 'neutral',
  },
  'team.updated': {
    group: 'requests',
    label: 'Other changes on Monday',
    description: 'Name, priority, people, dates or steps changed on the team’s board.',
    tone: 'neutral',
  },
  'team.comment': {
    group: 'requests',
    label: 'Team comments',
    description: 'Someone on the creative team commented on your request.',
    tone: 'neutral',
  },
  'work.assigned': {
    group: 'work',
    label: 'Task assigned',
    description: 'You were made responsible for a task on the team’s board.',
    tone: 'neutral',
  },
  'survey.requested': {
    group: 'requests',
    label: 'Feedback on a delivered project',
    description: 'Your project is delivered: three short questions on how it went.',
    tone: 'attention',
  },
  'survey.answered': {
    group: 'admin',
    label: 'Project feedback answered',
    description: 'A requester answered the survey sent when their project was delivered.',
    tone: 'neutral',
  },
  'info.complete': {
    group: 'approvals',
    label: 'Missing info arrived',
    description: 'A request sent with details missing is complete; new dates may wait for you.',
    tone: 'attention',
  },
  'info.dates': {
    group: 'requests',
    label: 'Dates after late info',
    description: 'The project manager decided on the dates of your request once its info arrived.',
    tone: 'neutral',
  },
  'email.approval': {
    group: 'approvals',
    label: 'Email to approve',
    description: 'An email to an outside contact waits for you to approve before it is sent.',
    tone: 'attention',
  },
  'workflow.needed': {
    group: 'work',
    label: 'You are needed on a project',
    description: 'A project needs finance or legal, and that is you.',
    tone: 'attention',
  },
};

/** One row to write. */
export interface NotificationDraft {
  recipientEmail: string;
  requestId: string | null;
  kind: NotificationKind;
  title: string;
  body: string | null;
  href: string;
  actorEmail: string | null;
  data: Record<string, unknown>;
  dedupeKey: string;
}

type TeamStateKind =
  'team.draft_ready' | 'team.waiting_on_you' | 'team.delivered' | 'team.on_hold' | 'team.cancelled';

/** What happened on a request. */
export type RequestEvent =
  | { kind: 'request.sent' }
  | { kind: 'approval.needed'; workingDays: number | null }
  | { kind: 'request.approved'; briefVersion: number }
  | { kind: 'request.rejected'; briefVersion: number; comment: string | null }
  | { kind: 'project.created'; projectNumber: string | null }
  | { kind: 'project.failed'; jobId: string }
  | { kind: TeamStateKind; at: string; statusLabel: string | null }
  | { kind: 'team.status_changed'; at: string; statusLabel: string; from: string | null }
  | { kind: 'team.updated'; at: string; changes: string[] }
  | {
      kind: 'team.comment';
      comment: { id: string; author: string; text: string };
    };

/** The people around one request. */
export interface RequestAudience {
  requestId: string;
  /** The request's title; empty or null shows as "Creative request". */
  title: string | null;
  requesterEmail: string;
  requesterName: string;
  /** The person involved in context, named in the brief. */
  involvedEmail: string | null;
  /** Who made the public link the request came through. */
  linkOwnerEmail: string | null;
  /** URGENT_APPROVERS; when empty, the admins decide. */
  approverEmails: readonly string[];
  adminEmails: readonly string[];
  /** Who did it: never told about their own action. */
  actorEmail: string | null;
  /** Approver, Owner and Responsible on the team's Monday item who have an account. */
  itemPeople?: readonly { email: string; name: string }[];
}

/** The sender of requests through a public link before they give their details. */
const GUEST_EMAIL = 'guest@public-link.local';

type Role = 'requester' | 'involved' | 'linkOwner' | 'approver' | 'admin' | 'itemPeople';

const ROLES: Record<RequestEvent['kind'], Role[]> = {
  'request.sent': ['involved', 'linkOwner'],
  'approval.needed': ['approver'],
  'request.approved': ['requester', 'involved'],
  'request.rejected': ['requester', 'involved'],
  'project.created': ['requester'],
  'project.failed': ['admin'],
  // What happens on the team's item: also the people on it (Approver, Owner, Responsible).
  'team.draft_ready': ['requester', 'involved', 'itemPeople'],
  'team.waiting_on_you': ['requester', 'itemPeople'],
  'team.delivered': ['requester', 'involved', 'itemPeople'],
  'team.on_hold': ['requester', 'itemPeople'],
  'team.cancelled': ['requester', 'itemPeople'],
  'team.status_changed': ['requester', 'itemPeople'],
  'team.updated': ['requester', 'involved', 'itemPeople'],
  'team.comment': ['requester', 'itemPeople'],
};

const clip = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;

function emailsFor(role: Role, a: RequestAudience): string[] {
  switch (role) {
    case 'requester':
      return [a.requesterEmail];
    case 'involved':
      return a.involvedEmail ? [a.involvedEmail] : [];
    case 'linkOwner':
      return a.linkOwnerEmail ? [a.linkOwnerEmail] : [];
    case 'approver':
      return [...(a.approverEmails.length ? a.approverEmails : a.adminEmails)];
    case 'admin':
      return [...a.adminEmails];
    case 'itemPeople':
      return (a.itemPeople ?? []).map((p) => p.email);
  }
}

/** Heading and line for one person: the requester reads "your", anyone else the request's name. */
function words(
  event: RequestEvent,
  own: boolean,
  a: RequestAudience,
  title: string,
): { title: string; body: string | null } {
  switch (event.kind) {
    case 'request.sent':
      return { title: `${a.requesterName} sent a request`, body: title };
    case 'approval.needed':
      return {
        title: 'Urgent request needs your approval',
        body:
          event.workingDays === null
            ? title
            : `${title}, due in ${event.workingDays} working ${event.workingDays === 1 ? 'day' : 'days'}`,
      };
    case 'request.approved':
      return own
        ? { title: 'Your request was approved', body: title }
        : { title: `${title} was approved`, body: `Requested by ${a.requesterName}` };
    case 'request.rejected': {
      const why = event.comment?.trim() ? clip(event.comment.trim(), 200) : null;
      return own
        ? { title: 'Your request was not approved', body: why ?? title }
        : { title: `${title} was not approved`, body: why };
    }
    case 'project.created':
      return {
        title: 'Your project is set up',
        body: event.projectNumber ? `${event.projectNumber} · ${title}` : title,
      };
    case 'project.failed':
      return { title: 'Project setup failed', body: title };
    case 'team.draft_ready':
      return own
        ? { title: 'Draft ready for your review', body: title }
        : { title: 'Draft ready for review', body: title };
    case 'team.waiting_on_you':
      return {
        title: own ? 'The team is waiting on you' : `Waiting on ${a.requesterName}`,
        body: event.statusLabel ? `${event.statusLabel} · ${title}` : title,
      };
    case 'team.delivered':
      return own
        ? { title: 'Your project is delivered', body: title }
        : { title: `${title} is delivered`, body: `Requested by ${a.requesterName}` };
    case 'team.on_hold':
      return own
        ? { title: 'Your project is on hold', body: title }
        : { title: `${title} is on hold`, body: null };
    case 'team.cancelled':
      return own
        ? { title: 'Your project was cancelled', body: title }
        : { title: `${title} was cancelled`, body: null };
    case 'team.status_changed':
      return { title: `Status changed to ${event.statusLabel}`, body: title };
    case 'team.updated': {
      const shown = event.changes.slice(0, 4).join(' · ');
      const more = event.changes.length - 4;
      return {
        title:
          event.changes.length === 1
            ? `${title}: ${event.changes[0]}`
            : `${event.changes.length} changes on ${title}`,
        body: event.changes.length === 1 ? null : more > 0 ? `${shown} · ${more} more` : shown,
      };
    }
    case 'team.comment':
      return {
        title: `${event.comment.author} commented on ${title}`,
        body: clip(event.comment.text.replace(/\s+/g, ' ').trim(), 160),
      };
  }
}

function dedupeKey(event: RequestEvent): string {
  switch (event.kind) {
    case 'request.approved':
    case 'request.rejected':
      return `${event.kind}:${event.briefVersion}`;
    case 'project.failed':
      return `${event.kind}:${event.jobId}`;
    case 'team.draft_ready':
    case 'team.waiting_on_you':
    case 'team.delivered':
    case 'team.on_hold':
    case 'team.cancelled':
    case 'team.status_changed':
    case 'team.updated':
      return `${event.kind}:${event.at}`;
    case 'team.comment':
      return `${event.kind}:${event.comment.id}`;
    default:
      return event.kind;
  }
}

function eventData(event: RequestEvent): Record<string, unknown> {
  switch (event.kind) {
    case 'request.rejected':
      return event.comment ? { comment: event.comment } : {};
    case 'project.created':
      return event.projectNumber ? { projectNumber: event.projectNumber } : {};
    case 'team.draft_ready':
    case 'team.waiting_on_you':
    case 'team.delivered':
    case 'team.on_hold':
    case 'team.cancelled':
      return event.statusLabel ? { statusLabel: event.statusLabel } : {};
    case 'team.status_changed':
      return { statusLabel: event.statusLabel, from: event.from };
    case 'team.updated':
      return { changes: event.changes };
    case 'team.comment':
      return { commentId: event.comment.id, author: event.comment.author };
    default:
      return {};
  }
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * The notifications one event on a request makes. Each person once (as the first role that
 * names them), never the one who did it, never the public-link guest.
 */
export function notificationsFor(event: RequestEvent, a: RequestAudience): NotificationDraft[] {
  // The requester answering on the item themselves is not news to them.
  if (event.kind === 'team.comment' && sameName(event.comment.author, a.requesterName)) return [];
  const actor = a.actorEmail?.trim().toLowerCase() || null;
  const title = a.title?.trim() || 'Creative request';
  const href = event.kind === 'approval.needed' ? '/approvals' : `/requests/${a.requestId}`;
  const seen = new Set<string>();
  const out: NotificationDraft[] = [];
  // Whoever wrote the comment is on the item too: not told about their own words.
  const author =
    event.kind === 'team.comment'
      ? new Set(
          (a.itemPeople ?? [])
            .filter((p) => sameName(p.name, event.comment.author))
            .map((p) => p.email.trim().toLowerCase()),
        )
      : new Set<string>();
  for (const role of ROLES[event.kind]) {
    for (const raw of emailsFor(role, a)) {
      const email = raw.trim().toLowerCase();
      if (!email || email === GUEST_EMAIL || email === actor || seen.has(email)) continue;
      if (author.has(email)) continue;
      seen.add(email);
      out.push({
        recipientEmail: email,
        requestId: a.requestId,
        kind: event.kind,
        ...words(event, role === 'requester', a, title),
        href,
        actorEmail: actor,
        data: eventData(event),
        dedupeKey: dedupeKey(event),
      });
    }
  }
  return out;
}

/** What we keep of the team's Monday item between two reads. */
export interface TeamState {
  phase: string;
  statusLabel: string | null;
  lastComment: { id: string; author: string; text: string } | null;
}

/** Which state the requester hears about, if any. */
function stateKind(s: TeamState): TeamStateKind | null {
  if (s.statusLabel && DRAFT_READY.test(s.statusLabel)) return 'team.draft_ready';
  switch (s.phase) {
    case 'waiting_on_you':
      return 'team.waiting_on_you';
    case 'delivered':
      return 'team.delivered';
    case 'on_hold':
      return 'team.on_hold';
    case 'cancelled':
      return 'team.cancelled';
    default:
      return null;
  }
}

/**
 * A stored state older than this is too old to compare with: what changed since may be weeks
 * old (before the background run, items were read only when someone opened their requests).
 */
export const TEAM_STATE_FRESH_MS = 86_400_000;

/**
 * What changed on the team's item between two reads, seen at `at`. The first read of an item
 * (`prev` null), or one after a long gap, tells nobody, so old news is never sent as new. A new
 * state counts when it is a different kind than before: every revision round gets its own
 * notification. Any other change of the status label is one plain "status changed".
 */
export function teamChanges(
  prev: (TeamState & { syncedAt?: string | null }) | null,
  next: TeamState,
  at: string,
): RequestEvent[] {
  if (!prev) return [];
  if (prev.syncedAt && Date.parse(at) - Date.parse(prev.syncedAt) > TEAM_STATE_FRESH_MS) return [];
  const out: RequestEvent[] = [];
  const before = stateKind(prev);
  const now = stateKind(next);
  if (now && now !== before) out.push({ kind: now, at, statusLabel: next.statusLabel });
  // Any other new status ("In Progress", "On Review"): one plain line. A status that already
  // has its own notification (a second "waiting" label in a row) adds nothing.
  else if (
    !now &&
    next.statusLabel?.trim() &&
    next.statusLabel.trim().toLowerCase() !== (prev.statusLabel ?? '').trim().toLowerCase()
  )
    out.push({
      kind: 'team.status_changed',
      at,
      statusLabel: next.statusLabel.trim(),
      from: prev.statusLabel?.trim() || null,
    });
  const c = next.lastComment;
  if (c && c.id !== prev.lastComment?.id) out.push({ kind: 'team.comment', comment: c });
  return out;
}

export interface KnownAssignment {
  mondayItemId: string;
  personId: string;
  active: boolean;
}

export interface BoardTask {
  itemId: string;
  itemName: string;
  /** Monday ids of the people responsible. */
  personIds: readonly string[];
}

export interface Assignment {
  itemId: string;
  itemName: string;
  personId: string;
}

/**
 * Who is new on which task. `added`: never on it before. `returned`: taken off and put back.
 * `gone`: still listed as on it, but the task on the board no longer names them. A task missing
 * from the board (finished, or not read) changes nothing, so reopening it tells nobody again.
 */
export function newAssignments(
  known: readonly KnownAssignment[],
  board: readonly BoardTask[],
): { added: Assignment[]; returned: Assignment[]; gone: Assignment[] } {
  const byKey = new Map(known.map((k) => [`${k.mondayItemId}\u0000${k.personId}`, k]));
  const added: Assignment[] = [];
  const returned: Assignment[] = [];
  const gone: Assignment[] = [];
  const onBoard = new Set<string>();
  for (const task of board) {
    for (const personId of new Set(task.personIds)) {
      const key = `${task.itemId}\u0000${personId}`;
      onBoard.add(key);
      const k = byKey.get(key);
      const a = { itemId: task.itemId, itemName: task.itemName, personId };
      if (!k) added.push(a);
      else if (!k.active) returned.push(a);
    }
  }
  const tasks = new Map(board.map((t) => [t.itemId, t.itemName]));
  for (const k of known) {
    const name = tasks.get(k.mondayItemId);
    if (name === undefined || !k.active) continue;
    if (!onBoard.has(`${k.mondayItemId}\u0000${k.personId}`))
      gone.push({ itemId: k.mondayItemId, itemName: name, personId: k.personId });
  }
  return { added, returned, gone };
}

/** "You were assigned a task", for the person's account email. */
export function workAssignedNotification(opts: {
  email: string;
  itemId: string;
  itemName: string;
  /** When the assignment was seen, ISO: a later new assignment is a new notification. */
  since: string;
}): NotificationDraft {
  return {
    recipientEmail: opts.email.trim().toLowerCase(),
    requestId: null,
    kind: 'work.assigned',
    title: 'You were assigned a task',
    body: opts.itemName,
    href: `/chat/p/${opts.itemId}`,
    actorEmail: null,
    data: { mondayItemId: opts.itemId },
    dedupeKey: `work.assigned:${opts.itemId}:${opts.since}`,
  };
}

/** "How did it go?" for the requester of a delivered project; opens the survey. */
export function surveyRequestedNotification(opts: {
  email: string;
  requestId: string;
  title: string;
  token: string;
}): NotificationDraft {
  return {
    recipientEmail: opts.email.trim().toLowerCase(),
    requestId: opts.requestId,
    kind: 'survey.requested',
    title: 'How did it go? Three short questions',
    body: opts.title,
    href: `/s/${opts.token}`,
    actorEmail: null,
    data: {},
    dedupeKey: 'survey.requested',
  };
}

/** The requester's answers, for the admins; opens the roll-up. Never for the one who answered. */
export function surveyAnsweredNotifications(opts: {
  adminEmails: readonly string[];
  requestId: string;
  title: string;
  from: string;
  delivered: number;
  ease: number;
}): NotificationDraft[] {
  const from = opts.from.trim().toLowerCase();
  const emails = [...new Set(opts.adminEmails.map((e) => e.trim().toLowerCase()))];
  return emails
    .filter((email) => email && email !== from)
    .map((email) => ({
      recipientEmail: email,
      requestId: opts.requestId,
      kind: 'survey.answered' as const,
      title: `Feedback on ${opts.title}`,
      body: `Delivered what was needed ${opts.delivered}/5 · Easy to work with ${opts.ease}/5`,
      href: '/project-feedback',
      actorEmail: from,
      data: { delivered: opts.delivered, ease: opts.ease },
      dedupeKey: 'survey.answered',
    }));
}

/**
 * The same person in two lists: the same email, or else one exact name match and only one.
 * Joins Monday people with Creative Hub accounts.
 */
export function matchPerson<T extends { email: string; name: string }>(
  person: { email: string; name: string },
  candidates: readonly T[],
): T | undefined {
  const email = person.email.trim().toLowerCase();
  const byEmail = email
    ? candidates.find((c) => c.email.trim().toLowerCase() === email)
    : undefined;
  if (byEmail) return byEmail;
  const name = person.name.trim().toLowerCase();
  if (!name) return undefined;
  const same = candidates.filter((c) => c.name.trim().toLowerCase() === name);
  return same.length === 1 ? same[0] : undefined;
}

const uniqueEmails = (emails: readonly (string | null | undefined)[], not?: string | null) => {
  const skip = not?.trim().toLowerCase();
  return [...new Set(emails.flatMap((e) => (e?.trim() ? [e.trim().toLowerCase()] : [])))].filter(
    (e) => e !== skip,
  );
};

/** The last missing item arrived: the people who decide on the dates hear, with the suggestion. */
export function infoCompleteNotifications(opts: {
  to: readonly string[];
  requestId: string;
  title: string;
  actorEmail: string | null;
  suggestion?: { firstDraft?: string; finalFiles?: string; workingDays: number };
}): NotificationDraft[] {
  const s = opts.suggestion;
  return uniqueEmails(opts.to, opts.actorEmail).map((email) => ({
    recipientEmail: email,
    requestId: opts.requestId,
    kind: 'info.complete' as const,
    title: s ? `New dates to confirm for ${opts.title}` : `All the info is in for ${opts.title}`,
    body: s
      ? `The missing info took ${s.workingDays} working ${s.workingDays === 1 ? 'day' : 'days'} to arrive.`
      : 'The work can start.',
    href: `/requests/${opts.requestId}`,
    actorEmail: opts.actorEmail,
    data: s ? { ...s } : {},
    dedupeKey: 'info.complete',
  }));
}

/** The project manager decided on the suggested dates: the requester hears. */
export function infoDatesNotification(opts: {
  to: string;
  requestId: string;
  title: string;
  actorEmail: string;
  accepted: boolean;
  dates: string;
}): NotificationDraft[] {
  return uniqueEmails([opts.to], opts.actorEmail).map((email) => ({
    recipientEmail: email,
    requestId: opts.requestId,
    kind: 'info.dates' as const,
    title: opts.accepted ? `New dates for ${opts.title}` : `Dates stay the same for ${opts.title}`,
    body: opts.dates,
    href: `/requests/${opts.requestId}`,
    actorEmail: opts.actorEmail,
    data: { accepted: opts.accepted },
    dedupeKey: 'info.dates',
  }));
}

/** An email to an outside contact was drafted: who may approve it hears. */
export function emailApprovalNotifications(opts: {
  to: readonly string[];
  requestId: string;
  emailId: string;
  title: string;
  recipient: string;
}): NotificationDraft[] {
  return uniqueEmails(opts.to).map((email) => ({
    recipientEmail: email,
    requestId: opts.requestId,
    kind: 'email.approval' as const,
    title: `Email to ${opts.recipient} waits for your approval`,
    body: opts.title,
    href: '/approvals#emails',
    actorEmail: null,
    data: { emailId: opts.emailId },
    dedupeKey: `email.approval:${opts.emailId}`,
  }));
}

/** Finance or legal is needed on a project: that person hears, if they have an account. */
export function workflowNeededNotifications(opts: {
  to: readonly { email: string; task: string }[];
  requestId: string;
  title: string;
  actorEmail: string | null;
}): NotificationDraft[] {
  return opts.to
    .filter((p) => p.email.trim().toLowerCase() !== opts.actorEmail?.trim().toLowerCase())
    .map((p) => ({
      recipientEmail: p.email.trim().toLowerCase(),
      requestId: opts.requestId,
      kind: 'workflow.needed' as const,
      title: `${p.task} needed on ${opts.title}`,
      body: null,
      href: `/requests/${opts.requestId}`,
      actorEmail: opts.actorEmail,
      data: { task: p.task },
      dedupeKey: `workflow.needed:${p.task}`,
    }));
}
