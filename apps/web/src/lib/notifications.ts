import 'server-only';

import {
  isNotificationKind,
  NOTIFICATION_KINDS,
  renamedOnBoard,
  type NotificationKind,
} from '@creative-hub/core';
import { schema } from '@creative-hub/db';
import { NOTIFICATION_SETTINGS_KEY, notificationSettings } from '@creative-hub/jobs';
import { and, count, desc, eq, isNull, lt } from 'drizzle-orm';

import { getDb } from './db';

const { notifications, notificationPrefs, settings, requests, teamStatuses } = schema;

/*
 * The bell: every read and change is scoped to the signed-in person's own email, so nobody can
 * read or mark another person's notifications.
 */

export interface NotificationItem {
  id: number;
  kind: NotificationKind;
  title: string;
  body: string | null;
  href: string;
  read: boolean;
  createdAt: string;
}

const mine = (email: string) => eq(notifications.recipientEmail, email.toLowerCase());

export async function unreadCount(email: string): Promise<number> {
  const [row] = await getDb()
    .select({ n: count() })
    .from(notifications)
    .where(and(mine(email), isNull(notifications.readAt)));
  return row?.n ?? 0;
}

/** Newest first, `limit` at a time; `before` is the id of the last one already shown. */
/**
 * A notification names the request as it was called when it was written. Renamed on the team's
 * board since, it shows the name the request's page and card show now.
 */
function currentName(text: string, title: string | null, itemName: string | null) {
  const renamed = renamedOnBoard(itemName, title);
  return renamed && title?.trim() ? text.split(title.trim()).join(renamed) : text;
}

export async function listNotifications(
  email: string,
  opts: { limit?: number; before?: number; unreadOnly?: boolean } = {},
): Promise<{ items: NotificationItem[]; more: boolean }> {
  const limit = Math.min(Math.max(opts.limit ?? 20, 1), 100);
  const rows = await getDb()
    .select({
      id: notifications.id,
      kind: notifications.kind,
      title: notifications.title,
      body: notifications.body,
      href: notifications.href,
      readAt: notifications.readAt,
      createdAt: notifications.createdAt,
      requestTitle: requests.title,
      itemName: teamStatuses.itemName,
    })
    .from(notifications)
    .leftJoin(requests, eq(requests.id, notifications.requestId))
    .leftJoin(teamStatuses, eq(teamStatuses.requestId, notifications.requestId))
    .where(
      and(
        mine(email),
        opts.before ? lt(notifications.id, opts.before) : undefined,
        opts.unreadOnly ? isNull(notifications.readAt) : undefined,
      ),
    )
    .orderBy(desc(notifications.id))
    .limit(limit + 1);
  const items = rows.slice(0, limit).flatMap((r) =>
    isNotificationKind(r.kind)
      ? [
          {
            id: r.id,
            kind: r.kind,
            title: currentName(r.title, r.requestTitle, r.itemName),
            body: r.body && currentName(r.body, r.requestTitle, r.itemName),
            href: r.href,
            read: !!r.readAt,
            createdAt: r.createdAt.toISOString(),
          },
        ]
      : [],
  );
  return { items, more: rows.length > limit };
}

export async function markRead(email: string, id: number) {
  await getDb()
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.id, id), mine(email), isNull(notifications.readAt)));
}

export async function markAllRead(email: string) {
  await getDb()
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(mine(email), isNull(notifications.readAt)));
}

/** The kinds this person turned off. */
export async function getPrefs(email: string): Promise<{ off: NotificationKind[] }> {
  const [row] = await getDb()
    .select({ off: notificationPrefs.off })
    .from(notificationPrefs)
    .where(eq(notificationPrefs.email, email.toLowerCase()))
    .limit(1);
  return { off: (row?.off ?? []).filter(isNotificationKind) };
}

export async function setPrefs(email: string, off: readonly string[]) {
  const clean = NOTIFICATION_KINDS.filter((k) => off.includes(k));
  await getDb()
    .insert(notificationPrefs)
    .values({ email: email.toLowerCase(), off: clean })
    .onConflictDoUpdate({ target: notificationPrefs.email, set: { off: clean } });
}

/** Team members hear when they are made responsible for a task (for everyone; admins set it). */
export async function teamAssignmentNotificationsOn() {
  return (await notificationSettings(getDb())).workAssigned;
}

export async function setTeamAssignmentNotifications(on: boolean, byEmail: string) {
  const value = { workAssigned: on };
  await getDb()
    .insert(settings)
    .values({ key: NOTIFICATION_SETTINGS_KEY, value, updatedByEmail: byEmail })
    .onConflictDoUpdate({ target: settings.key, set: { value, updatedByEmail: byEmail } });
}
