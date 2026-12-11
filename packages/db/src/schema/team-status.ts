import { boolean, date, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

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
  /** The item's name on the board, e.g. "01.08 – LC – Holiday banner"; the team may rename it. */
  itemName: text(),
  statusLabel: text(),
  /** Names in "🙋 Responsible". */
  people: text().array().notNull().default([]),
  /**
   * The same people with their Monday id and small photo, for the card. Photo links are signed
   * and expire, so they are written again on every read; the card falls back to initials.
   */
  peopleInfo: jsonb().$type<{ id: string; name: string; photoUrl: string | null }[]>(),
  /** The colour of `statusLabel` on the team's board, e.g. "#fdab3d". */
  statusColor: text(),
  finalDeadline: date(),
  draftDue: date(),
  /** Seconds logged in the board's "⏲ Time tracking" column; null until it is read. */
  timeTrackedSeconds: integer(),
  /** A timer is running on the item right now. */
  timeRunning: boolean().notNull().default(false),
  /** The newest comment a person wrote: { id, author, at, text }. */
  lastComment: jsonb().$type<{ id: string; author: string; at: string; text: string }>(),
  /** One-sentence summary of `lastComment`, and which comment it was made from. */
  commentSummary: text(),
  summaryOfCommentId: text(),
  /**
   * Everything people notice on the item at the last read (`ItemWatch` in core): name, group,
   * status, priority, people, dates and steps. A change since is one "updated on Monday".
   */
  watch: jsonb().$type<Record<string, unknown>>(),
  /** When the work became delivered or cancelled; followed for 30 days after, then let go. */
  closedAt: timestamp({ withTimezone: true }),
  syncedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
