import { index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { createdAt } from './_shared';
import { requests } from './requests';

/**
 * Feedback at close: one short survey per delivered request, sent to the requester with a link
 * (/s/<token>) that works without signing in. The answers are also written on the project's
 * Monday item. Not the in-app `feedback` table, which holds reports about Creative Hub itself.
 */
export const projectSurveys = pgTable(
  'project_surveys',
  {
    id: uuid().primaryKey().defaultRandom(),
    /** One survey per request. */
    requestId: uuid()
      .notNull()
      .unique()
      .references(() => requests.id, { onDelete: 'cascade' }),
    /** The unguessable part of the URL. */
    token: text().notNull().unique(),
    recipientEmail: text().notNull(),
    /** When the email went out; null while it is not sent (it is tried again). */
    sentAt: timestamp({ withTimezone: true }),
    answeredAt: timestamp({ withTimezone: true }),
    /** "Did we deliver what you needed?", 1 to 5. */
    delivered: integer(),
    /** "How easy was it to work with us?", 1 to 5. */
    ease: integer(),
    /** "One thing we could do better". */
    improve: text(),
    /** When the answers were written on the Monday item; null until then. */
    mondayPostedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index('project_surveys_sent_idx').on(t.sentAt)],
);
