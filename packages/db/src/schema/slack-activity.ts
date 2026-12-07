import { boolean, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { requests } from './requests';

/**
 * What was last written in a request's Slack channel, for the line on its card ("Florence asks
 * you to confirm the copy"). Read only from the project channels the bot opened itself, while
 * someone looks at their requests. One row per request that has a channel.
 */
export const slackActivity = pgTable('slack_activity', {
  requestId: uuid()
    .primaryKey()
    .references(() => requests.id, { onDelete: 'cascade' }),
  channelId: text().notNull(),
  /** The newest message read, of any kind: the next read starts after it. */
  lastTs: text(),
  /** The newest message from a person who is not the requester. */
  noticeTs: text(),
  noticeAuthorId: text(),
  noticeAuthorName: text(),
  /** Its text as plain words, cut at 4000 characters. */
  noticeText: text(),
  /** One-sentence summary of that message, and which message it was made from. */
  summary: text(),
  summaryOfTs: text(),
  /** The requester in Slack: null until looked up, empty when they are not in the workspace. */
  requesterSlackId: text(),
  /** The requester was added to the channel (older channels were opened without them). */
  requesterInvited: boolean().notNull().default(false),
  /** The newest message the requester wrote; a message before it has been answered. */
  requesterLastTs: text(),
  syncedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/** Up to which message a person has opened the channel from a card. */
export const slackSeen = pgTable(
  'slack_seen',
  {
    requestId: uuid()
      .notNull()
      .references(() => requests.id, { onDelete: 'cascade' }),
    /** Lowercase email of the signed-in person. */
    email: text().notNull(),
    seenTs: text().notNull(),
    seenAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.requestId, t.email] })],
);
