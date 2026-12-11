import { boolean, index, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

/**
 * The team's Monday board as last read (read only), one row per item, so the Chat tab can list
 * projects without waiting for Monday. Written by the background run and refreshed when stale.
 * Nothing is deleted: an item no longer on the board, or finished, is `open = false`.
 */
export const boardTasks = pgTable(
  'board_tasks',
  {
    mondayItemId: text().primaryKey(),
    name: text().notNull(),
    /** The whole `WorkTask` as `toWorkTask` makes it. */
    task: jsonb().$type<Record<string, unknown>>().notNull(),
    open: boolean().notNull().default(true),
    syncedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('board_tasks_open_idx').on(t.open)],
);
