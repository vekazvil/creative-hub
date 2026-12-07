import { sql } from 'drizzle-orm';
import { index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { createdAt } from './_shared';

/**
 * In-app feedback: the floating button on every signed-in page opens a form (name, email,
 * message, screenshots or video). Each report is kept here and mailed to FEEDBACK_TO, so
 * nothing is lost when the mail fails, and admins can track what is still open.
 * Attachments are files in the feedback folder on Google Drive.
 */
export const feedback = pgTable(
  'feedback',
  {
    id: uuid().primaryKey().defaultRandom(),
    createdAt: createdAt(),
    /** The signed-in account; the typed name and email below stay as the record. */
    userEmail: text().notNull(),
    name: text().notNull(),
    email: text().notNull(),
    message: text().notNull(),
    /** Where the reporter was: the full address (with filters or anchor) and the route. */
    pageUrl: text(),
    pagePath: text(),
    /** Viewport, browser, theme, role, build: whatever helps to reproduce. */
    context: jsonb()
      .$type<Record<string, string>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    /** [{ fileId, filename, contentType, size, kind: 'image' | 'video' }] */
    attachments: jsonb()
      .$type<
        {
          fileId: string;
          filename: string;
          contentType: string;
          size: number;
          kind: 'image' | 'video';
        }[]
      >()
      .notNull()
      .default(sql`'[]'::jsonb`),
    /** new, in_progress or done. */
    status: text().notNull().default('new'),
    handledByEmail: text(),
    handledAt: timestamp({ withTimezone: true }),
    emailSentAt: timestamp({ withTimezone: true }),
    emailError: text(),
  },
  (t) => [index('feedback_created_idx').on(t.createdAt)],
);
