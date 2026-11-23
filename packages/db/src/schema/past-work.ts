import { date, index, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

/**
 * Earlier projects from the creative team's Master Board on Monday (read only), so "What do you
 * need?" can show past work of the same kind as the requester types. A copy, refreshed while
 * people use the page; Monday stays the source.
 */
export const pastWork = pgTable(
  'past_work',
  {
    mondayItemId: text().primaryKey(),
    name: text().notNull(),
    /** Two-digit brand code from the project number ("01-.255 – LC – …" → "01"), if any. */
    brandCode: text(),
    brandLabel: text(),
    category: text(),
    /** Our work type, guessed from the category and name; null when nothing matched. */
    workType: text(),
    groupTitle: text(),
    statusLabel: text(),
    draftDue: date(),
    finalDeadline: date(),
    mondayCreatedAt: timestamp({ withTimezone: true }),
    deliverableUrl: text(),
    driveUrl: text(),
    syncedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('past_work_type_idx').on(t.workType, t.brandCode)],
);
