'use server';

import { z } from 'zod';

import { askGeneral, type AskGeneralResult } from '@/lib/general-chat';
import { askProject, renameChat, type AskProjectResult } from '@/lib/project-chats';
import { requireSession } from '@/lib/session';

const itemIdSchema = z.string().regex(/^\d{1,20}$/);

/**
 * One question in a project's chat. Without `chatId` the chat is made with this message.
 * Access is checked again in `askProject`, so a changed id gets nothing.
 */
export async function askProjectAction(
  itemId: string,
  chatId: string | null,
  question: string,
): Promise<AskProjectResult> {
  const { user } = await requireSession();
  const item = itemIdSchema.safeParse(itemId);
  if (!item.success) return { ok: false, error: 'This project was not found.' };
  const chat = z.uuid().nullable().safeParse(chatId);
  if (!chat.success) return { ok: false, error: 'This chat was not found.' };
  const q = z.string().trim().min(1).max(4000).safeParse(question);
  if (!q.success) return { ok: false, error: 'Write a question first.' };
  return askProject(
    { email: user.email, name: user.name },
    { itemId: item.data, chatId: chat.data },
    q.data,
  );
}

/**
 * One question in a general chat ("Ask about projects"). Without `chatId` the chat is made with
 * this message. What the person may ask about is decided again in `askGeneral`.
 */
export async function askGeneralAction(
  chatId: string | null,
  question: string,
): Promise<AskGeneralResult> {
  const { user } = await requireSession();
  const chat = z.uuid().nullable().safeParse(chatId);
  if (!chat.success) return { ok: false, error: 'This chat was not found.' };
  const q = z.string().trim().min(1).max(4000).safeParse(question);
  if (!q.success) return { ok: false, error: 'Write a question first.' };
  return askGeneral({ email: user.email, name: user.name }, chat.data, q.data);
}

/** Renames one of the person's project or general chats. */
export async function renameChatAction(chatId: string, title: string) {
  const { user } = await requireSession();
  const parsed = z
    .object({ chatId: z.uuid(), title: z.string().trim().min(1).max(80) })
    .safeParse({ chatId, title });
  if (!parsed.success) return { ok: false as const };
  const ok = await renameChat(
    { email: user.email, name: user.name },
    parsed.data.chatId,
    parsed.data.title,
  );
  return ok ? { ok: true as const } : { ok: false as const };
}
