import { jsonb, pgTable, text } from 'drizzle-orm/pg-core';

import { updatedAt } from './_shared';

/**
 * Lists the team keeps themselves, one row per list: `merch_catalog` is the merch items with
 * their print methods (the "Merch items" page). Without a row the built-in list is used.
 */
export const settings = pgTable('settings', {
  key: text().primaryKey(),
  value: jsonb().notNull(),
  updatedByEmail: text().notNull(),
  updatedAt: updatedAt(),
});
