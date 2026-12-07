import 'server-only';

import {
  CHAT_HISTORY_WINDOW,
  formAssistChanges,
  getWorkType,
  type FieldMeta,
  type FieldValue,
  type FormAssistChange,
  type IntakeQuestion,
  type IntakeState,
  type RequestMode,
  type WorkType,
} from '@creative-hub/core';
import { schema } from '@creative-hub/db';
import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';

import { readIntakeState } from './chats';
import { getDb } from './db';
import { runIntakeTurn } from './intake-turn';

const { chats, chatMessages } = schema;

/** Messages one form's assistant takes; a public link has no account to limit by day. */
const MAX_MESSAGES = 60;

export const formAssistSchema = z.object({
  text: z.string().trim().min(1).max(6000),
  values: z.record(
    z.string(),
    z.union([z.string().max(20_000), z.array(z.string().max(2_000)).max(100)]),
  ),
  meta: z
    .record(
      z.string(),
      z.object({
        source: z.enum(['chat', 'notes', 'ai']),
        note: z.string().max(2000).optional(),
        checked: z.boolean().optional(),
        original: z.string().max(20_000).optional(),
      }),
    )
    .default({}),
});
export type FormAssistInput = z.input<typeof formAssistSchema>;

export type FormAssistResult =
  | {
      ok: true;
      reply: string;
      ask: IntakeQuestion | null;
      changes: Record<string, FormAssistChange>;
      demo: boolean;
    }
  | { ok: false; error: string };

/** Owner of the assistant's conversation on a public link's draft (no account there). */
export function publicAssistOwner(requestId: string) {
  return `link:${requestId}`;
}

/** A form the assistant can fill: one of our work types (a form built by AI has its own flow). */
export function formAssistAvailable(type: WorkType) {
  return !!getWorkType(type.id);
}

/** The form's conversation so far: the chat it was opened from, or the one started on it. */
async function formChat(requestId: string, ownerEmail: string) {
  const db = getDb();
  const [chat] = await db
    .select()
    .from(chats)
    .where(
      and(
        eq(chats.requestId, requestId),
        eq(chats.ownerEmail, ownerEmail),
        isNull(chats.deletedAt),
      ),
    )
    .orderBy(desc(chats.lastMessageAt))
    .limit(1);
  if (!chat) return { chat: undefined, messages: [] };
  const messages = await db
    .select({ role: chatMessages.role, content: chatMessages.content })
    .from(chatMessages)
    .where(eq(chatMessages.chatId, chat.id))
    .orderBy(asc(chatMessages.id));
  return { chat, messages };
}

/** The conversation to show on the form, oldest first, and the open question. */
export async function formAssistHistory(requestId: string, ownerEmail: string) {
  const { chat, messages } = await formChat(requestId, ownerEmail);
  return {
    messages: messages.slice(-20),
    ask: chat ? (readIntakeState(chat.state).ask ?? null) : null,
  };
}

/**
 * One turn of the assistant on top of a form. The form's current answers come from the page
 * (they may be ahead of the saved draft); what the assistant fills comes back as changes, with
 * the "From the chat" or "AI suggestion" mark. Answers the requester gave by hand are never
 * replaced. The conversation is kept as the request's chat.
 */
export async function runFormAssist(opts: {
  requestId: string;
  ownerEmail: string;
  user: { email: string; name: string };
  type: WorkType;
  mode: RequestMode;
  input: z.output<typeof formAssistSchema>;
}): Promise<FormAssistResult> {
  const { requestId, ownerEmail, user, type, mode, input } = opts;
  if (!formAssistAvailable(type))
    return { ok: false, error: 'The assistant is not available on this form.' };
  const { chat, messages } = await formChat(requestId, ownerEmail);
  if (messages.length >= MAX_MESSAGES)
    return {
      ok: false,
      error: 'This form’s assistant has reached its limit. Fill in the rest by hand.',
    };

  const before = {
    values: input.values as Record<string, FieldValue>,
    meta: input.meta as Record<string, FieldMeta>,
  };
  const state: IntakeState = {
    workType: type.id,
    mode,
    values: { ...before.values },
    meta: { ...before.meta },
  };
  const msgs = [...messages, { role: 'user' as const, content: input.text }].slice(
    -CHAT_HISTORY_WINDOW,
  );
  let turn;
  try {
    turn = await runIntakeTurn({
      state,
      messages: msgs,
      user,
      fixedType: type.id,
      notes: [
        `The requester is on the ${type.name} form and talks to you to fill it faster. The work type is chosen: never change it or ask about it. Answers already in the form are listed as "current answer": do not ask for them again, and do not change an answer the requester did not bring up. Ask only for what is still missing.`,
      ],
    });
  } catch (err) {
    console.error('form assistant failed', err);
    return { ok: false, error: 'The assistant didn’t answer. Try again in a moment.' };
  }
  const changes = formAssistChanges(before, turn.state);
  // The draft keeps notes up to 500 characters; a longer one would stop the autosave.
  for (const c of Object.values(changes))
    if (c.meta.note && c.meta.note.length > 500)
      c.meta = { ...c.meta, note: `${c.meta.note.slice(0, 499)}…` };

  // Kept as the request's chat, so it continues where it stopped, also from the chat page.
  const kept: IntakeState = {
    ...turn.state,
    meta: Object.fromEntries(
      Object.entries(turn.state.meta).filter(([, m]) => m.source === 'chat' || m.source === 'ai'),
    ),
  };
  await getDb().transaction(async (tx) => {
    let id = chat?.id;
    if (!id) {
      const [row] = await tx
        .insert(chats)
        .values({ ownerEmail, requestId, title: type.name })
        .returning({ id: chats.id });
      id = row!.id;
    }
    await tx.insert(chatMessages).values([
      { chatId: id, role: 'user', content: input.text },
      { chatId: id, role: 'assistant', content: turn.reply },
    ]);
    await tx
      .update(chats)
      .set({
        state: kept as unknown as Record<string, unknown>,
        ready: turn.ready,
        lastMessageAt: new Date(),
      })
      .where(eq(chats.id, id));
  });
  return { ok: true, reply: turn.reply, ask: turn.state.ask ?? null, changes, demo: turn.demo };
}
