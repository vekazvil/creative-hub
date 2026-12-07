import type { PastWorkFacts } from '@creative-hub/core';
import { date, index, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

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
    /**
     * What was asked for, in the team's own words: the first update on the item (where they
     * paste the brief) and the names of its subitems. The chat reads it to say what was done
     * last time. Null when the item has neither.
     */
    brief: text(),
    /**
     * The specs AI read out of the brief (formats, lengths, channels, pieces…), and the md5 of
     * the brief they were read from: a brief that changed on the board is read again, the rest
     * never twice. Not written by the board sync.
     */
    facts: jsonb().$type<PastWorkFacts>(),
    factsOf: text(),
    syncedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('past_work_type_idx').on(t.workType, t.brandCode)],
);
