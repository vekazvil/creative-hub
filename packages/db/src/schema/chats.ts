import { sql } from 'drizzle-orm';
import { bigint, boolean, index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { createdAt, updatedAt } from './_shared';
import { chatRole } from './enums';
import { requests } from './requests';

/**
 * One conversation in the Chat tab, private to its owner. Two kinds:
 * - `intake`: describing new work. Starts before the work type is known, so it lives apart
 *   from `requests` and links to the draft (`requestId`) once the form is opened.
 * - `project`: questions about one project on the team's Monday board (`mondayItemId`). A
 *   project can have several; its request, if it came from one, is found through `operations`.
 */
export const chats = pgTable(
  'chats',
  {
    id: uuid().primaryKey().defaultRandom(),
    ownerEmail: text().notNull(),
    /** `intake` or `project`. */
    kind: text().notNull().default('intake'),
    /** The Monday item a `project` chat is about. */
    mondayItemId: text(),
    /** The project's name when the chat was opened, so the list still names it once the item is gone. */
    projectName: text(),
    /** Shown in the chat list: the brief's title, else the work type, else the first message. */
    title: text(),
    /** The brief so far (`IntakeState`): work type, mode, answers and where each came from. */
    state: jsonb()
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    /** Every required question that can be asked in chat is answered. */
    ready: boolean().notNull().default(false),
    /** The draft request made from this chat, once the requester opened the form. */
    requestId: uuid().references(() => requests.id, { onDelete: 'set null' }),
    lastMessageAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    /** Hidden from the owner; removed for good by a cleanup job (retention to be agreed). */
    deletedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('chats_owner_recent_idx').on(t.ownerEmail, t.lastMessageAt),
    index('chats_owner_item_idx').on(t.ownerEmail, t.mondayItemId),
  ],
);

/** Messages of a chat, in order. Appended, never edited. */
export const chatMessages = pgTable(
  'chat_messages',
  {
    id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    chatId: uuid()
      .notNull()
      .references(() => chats.id, { onDelete: 'cascade' }),
    role: chatRole().notNull(),
    content: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('chat_messages_chat_idx').on(t.chatId, t.id)],
);
