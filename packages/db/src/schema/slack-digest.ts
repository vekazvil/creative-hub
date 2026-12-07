import { sql } from 'drizzle-orm';
import { jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { requests } from './requests';

/**
 * The daily read of a project's Slack channel: a running summary of the conversation and what
 * is still open, as context for the assistants. One row per request that has a channel.
 */
export const slackDigests = pgTable('slack_digests', {
  requestId: uuid()
    .primaryKey()
    .references(() => requests.id, { onDelete: 'cascade' }),
  channelId: text().notNull(),
  /** The newest message read (of any kind): the next read starts after it. */
  lastTs: text(),
  summary: text(),
  open: jsonb()
    .$type<string[]>()
    .notNull()
    .default(sql`'[]'::jsonb`),
  /** The last messages people wrote, newest last, so an assistant can quote who said what. */
  recent: jsonb()
    .$type<{ ts: string; author: string; text: string }[]>()
    .notNull()
    .default(sql`'[]'::jsonb`),
  /** When the channel was last read, also when nothing was new. */
  checkedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  /** When the summary last changed. */
  summarizedAt: timestamp({ withTimezone: true }),
});
