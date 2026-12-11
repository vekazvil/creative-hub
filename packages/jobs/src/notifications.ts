import {
  F,
  involvedPerson,
  isNotificationKind,
  notificationsFor,
  renamedOnBoard,
  type NotificationDraft,
  type NotificationKind,
  type RequestAudience,
  type RequestEvent,
} from '@creative-hub/core';
import { schema, type Database } from '@creative-hub/db';
import { and, eq, inArray } from 'drizzle-orm';

const {
  notifications,
  notificationPrefs,
  settings,
  requests,
  briefVersions,
  publicLinks,
  users,
  teamStatuses,
} = schema;

/** The database, or a transaction in it: notifications are written with the change they tell. */
export type DbOrTx = Database | Parameters<Parameters<Database['transaction']>[0]>[0];

/** `settings` key of the switches that hold for everyone. */
export const NOTIFICATION_SETTINGS_KEY = 'notifications';

export interface NotificationSettings {
  /** Team members hear when they are made responsible for a task. On unless turned off. */
  workAssigned: boolean;
}

export async function notificationSettings(db: DbOrTx): Promise<NotificationSettings> {
  const [row] = await db
    .select({ value: settings.value })
    .from(settings)
    .where(eq(settings.key, NOTIFICATION_SETTINGS_KEY))
    .limit(1);
  const value = (row?.value ?? {}) as Partial<NotificationSettings>;
  return { workAssigned: value.workAssigned !== false };
}

/** The kinds each of these people turned off. */
export async function kindsTurnedOff(
  db: DbOrTx,
  emails: readonly string[],
): Promise<Map<string, Set<NotificationKind>>> {
  const list = [...new Set(emails.map((e) => e.toLowerCase()))];
  if (!list.length) return new Map();
  const rows = await db
    .select({ email: notificationPrefs.email, off: notificationPrefs.off })
    .from(notificationPrefs)
    .where(inArray(notificationPrefs.email, list));
  return new Map(rows.map((r) => [r.email, new Set(r.off.filter(isNotificationKind))]));
}

/**
 * Writes the notifications people still want: a kind someone turned off is not written for
 * them, and the same event written twice stays one row. Returns how many were written.
 */
export async function writeNotifications(
  db: DbOrTx,
  drafts: readonly NotificationDraft[],
): Promise<number> {
  if (!drafts.length) return 0;
  let keep = [...drafts];
  if (
    keep.some((d) => d.kind === 'work.assigned') &&
    !(await notificationSettings(db)).workAssigned
  )
    keep = keep.filter((d) => d.kind !== 'work.assigned');
  const off = await kindsTurnedOff(
    db,
    keep.map((d) => d.recipientEmail),
  );
  keep = keep.filter((d) => !off.get(d.recipientEmail.toLowerCase())?.has(d.kind));
  if (!keep.length) return 0;
  const rows = await db
    .insert(notifications)
    .values(
      keep.map((d) => ({
        recipientEmail: d.recipientEmail.toLowerCase(),
        requestId: d.requestId,
        kind: d.kind,
        title: d.title.slice(0, 300),
        body: d.body?.slice(0, 1000) ?? null,
        href: d.href,
        actorEmail: d.actorEmail,
        data: d.data,
        dedupeKey: d.dedupeKey,
      })),
    )
    .onConflictDoNothing({ target: [notifications.recipientEmail, notifications.dedupeKey] })
    .returning({ id: notifications.id });
  return rows.length;
}

const list = (value: string | undefined) =>
  (value ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

/**
 * Admins: ADMIN_EMAILS and the accounts made admin. Empty while nobody is (then everyone counts
 * as one), so a notification for admins does not go to everybody.
 */
export async function adminEmails(db: DbOrTx): Promise<string[]> {
  const rows = await db.select({ email: users.email }).from(users).where(eq(users.role, 'admin'));
  return [
    ...new Set([...list(process.env.ADMIN_EMAILS), ...rows.map((r) => r.email.toLowerCase())]),
  ];
}

/** The people around a request, as the notification rules need them. */
export async function requestAudience(
  db: DbOrTx,
  requestId: string,
  actorEmail: string | null = null,
): Promise<RequestAudience | null> {
  const [row] = await db
    .select({
      request: requests,
      brief: briefVersions.data,
      requesterName: users.name,
      linkOwner: publicLinks.createdByEmail,
      itemName: teamStatuses.itemName,
    })
    .from(requests)
    .leftJoin(
      briefVersions,
      and(eq(briefVersions.requestId, requests.id), eq(briefVersions.version, 1)),
    )
    .leftJoin(users, eq(users.email, requests.requesterEmail))
    .leftJoin(publicLinks, eq(publicLinks.id, requests.publicLinkId))
    .leftJoin(teamStatuses, eq(teamStatuses.requestId, requests.id))
    .where(eq(requests.id, requestId))
    .limit(1);
  if (!row) return null;
  const data = (row.brief ?? row.request.draft ?? {}) as {
    values?: Record<string, unknown>;
    contact?: { name?: string };
  };
  const typedTitle = data.values?.[F.title];
  const own =
    row.request.title?.trim() || (typeof typedTitle === 'string' ? typedTitle.trim() : '') || null;
  // Renamed on the team's board: their name, as the request's page and card show it.
  const title = renamedOnBoard(row.itemName, own) ?? own;
  const approvers = list(process.env.URGENT_APPROVERS);
  return {
    requestId,
    title,
    requesterEmail: row.request.requesterEmail.toLowerCase(),
    requesterName:
      data.contact?.name?.trim() || row.requesterName?.trim() || row.request.requesterEmail,
    involvedEmail: involvedPerson(data.values?.[F.contact])?.email ?? null,
    linkOwnerEmail: row.linkOwner?.toLowerCase() ?? null,
    approverEmails: approvers,
    adminEmails: await adminEmails(db),
    actorEmail,
  };
}

/** Writes what one event on a request tells its people. */
export async function notifyRequestEvent(
  db: DbOrTx,
  requestId: string,
  event: RequestEvent,
  actorEmail: string | null = null,
  /** The people on the team's Monday item, for what happens there. */
  itemPeople: RequestAudience['itemPeople'] = [],
): Promise<number> {
  const audience = await requestAudience(db, requestId, actorEmail);
  if (!audience) return 0;
  return writeNotifications(db, notificationsFor(event, { ...audience, itemPeople }));
}
