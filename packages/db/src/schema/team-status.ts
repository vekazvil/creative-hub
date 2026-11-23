import { date, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { requests } from './requests';

/**
 * What the creative team's Monday item says about a request, read every few minutes (read only;
 * nothing is written to Monday). One row per request that has a Monday item.
 */
export const teamStatuses = pgTable('team_statuses', {
  requestId: uuid()
    .primaryKey()
    .references(() => requests.id, { onDelete: 'cascade' }),
  mondayItemId: text().notNull(),
  /** `TeamPhase`: planning, production, waiting_on_you, review, on_hold, delivered, cancelled. */
  phase: text().notNull(),
  groupTitle: text(),
  statusLabel: text(),
  /** Names in "🙋 Responsible". */
  people: text().array().notNull().default([]),
  finalDeadline: date(),
  draftDue: date(),
  /** The newest comment a person wrote: { id, author, at, text }. */
  lastComment: jsonb().$type<{ id: string; author: string; at: string; text: string }>(),
  /** One-sentence summary of `lastComment`, and which comment it was made from. */
  commentSummary: text(),
  summaryOfCommentId: text(),
  syncedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
