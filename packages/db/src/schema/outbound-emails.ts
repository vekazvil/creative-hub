import { sql } from 'drizzle-orm';
import { index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { createdAt, updatedAt } from './_shared';
import { requests } from './requests';

/**
 * Emails the agent writes to a request's point of contact, asking only for what the team still
 * needs to start. Nothing goes out by itself: a draft waits for the project's owner (or the
 * fallback approvers) to approve, edit or reject it. A sent one is also written on the
 * project's Monday item.
 */
export const outboundEmails = pgTable(
  'outbound_emails',
  {
    id: uuid().primaryKey().defaultRandom(),
    requestId: uuid()
      .notNull()
      .references(() => requests.id, { onDelete: 'cascade' }),
    toEmail: text().notNull(),
    toName: text(),
    subject: text().notNull(),
    body: text().notNull(),
    /** draft → sent | rejected; "failed" when the send did not go through (it can be retried). */
    status: text().notNull().default('draft'),
    /** The open start items it asks for, by id (see `StartItem`). */
    items: jsonb()
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    decidedByEmail: text(),
    decidedAt: timestamp({ withTimezone: true }),
    sentAt: timestamp({ withTimezone: true }),
    /** When it was written on the Monday item; null until then. */
    mondayPostedAt: timestamp({ withTimezone: true }),
    error: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('outbound_emails_status_idx').on(t.status),
    index('outbound_emails_request_idx').on(t.requestId),
  ],
);
