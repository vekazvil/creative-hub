import 'server-only';

import {
  emptyIntakeState,
  formatReply,
  merchCatalogSchema,
  type IntakeState,
} from '@creative-hub/core';
import { schema } from '@creative-hub/db';
import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { z } from 'zod';

import { getDb } from './db';

const { chats, chatMessages } = schema;

export const intakeStateSchema = z.object({
  workType: z.string().nullable(),
  mode: z.enum(['new', 'update']),
  values: z.record(z.string(), z.union([z.string(), z.array(z.string())])),
  meta: z.record(
    z.string(),
    z.object({ source: z.enum(['chat', 'ai']), note: z.string().optional() }),
  ),
  // The open question with its tappable answers; chats saved before it existed have none.
  ask: z
    .object({
      fieldId: z.string(),
      label: z.string(),
      kind: z.string(),
      multi: z.boolean(),
      why: z.string().optional(),
      options: z.array(
        z.object({
          value: z.string(),
          label: z.string(),
          hint: z.string().optional(),
          recommended: z.boolean().optional(),
        }),
      ),
      usual: z
        .object({
          draftDays: z.number().nullable(),
          finalDays: z.number(),
          samples: z.number(),
          label: z.string(),
        })
        .optional(),
    })
    .nullish(),
  // The team's merch list as of the last turn (see `RequestFormData.merch`).
  merch: merchCatalogSchema.optional(),
});

export function readIntakeState(raw: unknown): IntakeState {
  const parsed = intakeStateSchema.safeParse(raw);
  return parsed.success ? (parsed.data as IntakeState) : emptyIntakeState();
}

export type ChatListItem = {
  id: string;
  title: string;
  workType: string | null;
  lastMessageAt: string;
};

/** Chats about describing new work; project chats live in `project-chats.ts`. */
const intake = eq(chats.kind, 'intake');

/** The owner's newest chat of any kind, with its kind: where the Chat tab opens. */
export async function latestChat(email: string) {
  const [row] = await getDb()
    .select({ id: chats.id, kind: chats.kind })
    .from(chats)
    .where(and(eq(chats.ownerEmail, email), isNull(chats.deletedAt)))
    .orderBy(desc(chats.lastMessageAt))
    .limit(1);
  return row ?? null;
}

/** The kind of one of the owner's chats, or null when it is not theirs (or hidden). */
export async function chatKind(
  id: string,
  email: string,
): Promise<'intake' | 'project' | 'general' | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const [row] = await getDb()
    .select({ kind: chats.kind })
    .from(chats)
    .where(and(eq(chats.id, id), eq(chats.ownerEmail, email), isNull(chats.deletedAt)))
    .limit(1);
  if (!row) return null;
  return row.kind === 'project' || row.kind === 'general' ? row.kind : 'intake';
}

/** The owner's intake chats, most recent first. */
export async function listChats(email: string, limit = 50): Promise<ChatListItem[]> {
  const rows = await getDb()
    .select({
      id: chats.id,
      title: chats.title,
      state: chats.state,
      lastMessageAt: chats.lastMessageAt,
    })
    .from(chats)
    .where(and(eq(chats.ownerEmail, email), isNull(chats.deletedAt), intake))
    .orderBy(desc(chats.lastMessageAt))
    .limit(limit);
  return rows.map((r) => ({
    id: r.id,
    title: r.title ?? 'New chat',
    workType: readIntakeState(r.state).workType,
    lastMessageAt: r.lastMessageAt.toISOString(),
  }));
}

/** An intake chat and its messages, only for its owner. Anyone else gets a 404. */
export async function getOwnChat(id: string, email: string) {
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const [chat] = await db
    .select()
    .from(chats)
    .where(and(eq(chats.id, id), eq(chats.ownerEmail, email), isNull(chats.deletedAt), intake))
    .limit(1);
  if (!chat) notFound();
  const messages = await db
    .select({ role: chatMessages.role, content: chatMessages.content })
    .from(chatMessages)
    .where(eq(chatMessages.chatId, id))
    .orderBy(asc(chatMessages.id));
  return {
    chat,
    state: readIntakeState(chat.state),
    // Older replies were saved before numbered questions were split into lines.
    messages: messages.map((m) =>
      m.role === 'assistant' ? { ...m, content: formatReply(m.content) } : m,
    ),
  };
}

/** The person's general chats, newest first, for the list on the side. */
export async function listGeneralChats(email: string) {
  const rows = await getDb()
    .select({ id: chats.id, title: chats.title, lastMessageAt: chats.lastMessageAt })
    .from(chats)
    .where(and(eq(chats.ownerEmail, email), eq(chats.kind, 'general'), isNull(chats.deletedAt)))
    .orderBy(desc(chats.lastMessageAt))
    .limit(50);
  return rows.map((r) => ({
    id: r.id,
    title: r.title ?? 'New chat',
    lastMessageAt: r.lastMessageAt.toISOString(),
  }));
}

export type GeneralChatRef = Awaited<ReturnType<typeof listGeneralChats>>[number];
