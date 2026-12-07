import { bigint, index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { createdAt } from './_shared';
import { chatRole } from './enums';
import { requests } from './requests';

/*
 * Status access for people who sent a request without an account (public link). They sign in
 * with their email and a one-time code and see only the requests sent with that email.
 */

/** One-time sign-in codes. Only a hash is stored; a code works once, for 10 minutes. */
export const guestCodes = pgTable(
  'guest_codes',
  {
    id: uuid().primaryKey().defaultRandom(),
    email: text().notNull(),
    codeHash: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    /** Wrong guesses; the code stops working after a few. */
    attempts: integer().notNull().default(0),
    usedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index('guest_codes_email_recent_idx').on(t.email, t.createdAt)],
);

/**
 * The status chat. With a request: that request's own thread, per person. Without one: the
 * person's general thread about all their requests (the public status page).
 */
export const statusMessages = pgTable(
  'status_messages',
  {
    id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    email: text().notNull(),
    requestId: uuid().references(() => requests.id, { onDelete: 'cascade' }),
    role: chatRole().notNull(),
    content: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('status_messages_email_idx').on(t.email, t.id),
    index('status_messages_request_idx').on(t.requestId, t.email, t.id),
  ],
);

/**
 * The work assistant's chat ("My work"): one thread per signed-in person, about their tasks on
 * the creative team's Monday board.
 */
export const workMessages = pgTable(
  'work_messages',
  {
    id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    email: text().notNull(),
    role: chatRole().notNull(),
    content: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('work_messages_email_idx').on(t.email, t.id)],
);
