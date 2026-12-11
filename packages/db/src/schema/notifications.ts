import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

import { createdAt, updatedAt } from './_shared';
import { requests } from './requests';

/**
 * What the bell in the header lists: something happened on a request or a task that this person
 * is part of (sent, approved, draft ready…). Kept by email, not account, so the person involved
 * in a request finds theirs once they register. Nothing is deleted; read ones stay.
 */
export const notifications = pgTable(
  'notifications',
  {
    id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    /** Lowercase. */
    recipientEmail: text().notNull(),
    /** Null for a task on the team's board that did not come from Creative Hub. */
    requestId: uuid().references(() => requests.id, { onDelete: 'cascade' }),
    /** `NotificationKind`, e.g. "request.approved". */
    kind: text().notNull(),
    title: text().notNull(),
    body: text(),
    /** Path in the app the notification opens; always made by the server. */
    href: text().notNull(),
    /** Who did it; null for the system (worker, the team's board). */
    actorEmail: text(),
    data: jsonb()
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    /** The same event written twice (a retried job, two reads at once) stays one row. */
    dedupeKey: text().notNull(),
    readAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    unique('notifications_recipient_dedupe_uq').on(t.recipientEmail, t.dedupeKey),
    index('notifications_recipient_idx').on(t.recipientEmail, t.id),
    index('notifications_unread_idx')
      .on(t.recipientEmail)
      .where(sql`${t.readAt} is null`),
  ],
);

/** Kinds of notification a person turned off. Without a row everything is on. */
export const notificationPrefs = pgTable('notification_prefs', {
  /** Lowercase. */
  email: text().primaryKey(),
  off: text().array().notNull().default([]),
  updatedAt: updatedAt(),
});

/**
 * Who is responsible for which task on the team's board, as last read, to tell who is new on a
 * task. Rows are never deleted: someone taken off a task is `active = false`, and put back on
 * it is a new assignment from `since`.
 */
export const workAssignments = pgTable(
  'work_assignments',
  {
    mondayItemId: text().notNull(),
    /** Monday user id. */
    personId: text().notNull(),
    itemName: text().notNull(),
    active: boolean().notNull().default(true),
    since: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.mondayItemId, t.personId] })],
);
