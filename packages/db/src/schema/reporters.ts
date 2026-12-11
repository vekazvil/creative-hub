import { sql } from 'drizzle-orm';
import { pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

import { createdAt } from './_shared';

/**
 * Reporters: people outside Creative Hub who send requests through a public link made for them.
 * They have no account; the link names them, so we know whose requests came in and they get
 * the request's emails (sent, draft ready, delivered).
 */
export const reporters = pgTable(
  'reporters',
  {
    id: uuid().primaryKey().defaultRandom(),
    name: text().notNull(),
    /** Kept lowercase; one reporter per email. */
    email: text().notNull(),
    /** Optional: their company or team, e.g. "H-E-B". */
    company: text(),
    createdByEmail: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('reporters_email_idx').on(sql`lower(${t.email})`)],
);
