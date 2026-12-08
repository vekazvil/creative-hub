'use server';

import { z } from 'zod';

import { askWork } from '@/lib/my-work';
import { requireSession } from '@/lib/session';

/**
 * One question to the work assistant, about the signed-in person's own tasks. `topicId` is the
 * task the chat is about (the chip), when there is one.
 */
export async function askAboutWork(question: string, topicId?: string) {
  const { user } = await requireSession();
  const parsed = z.string().trim().min(1).max(2000).safeParse(question);
  if (!parsed.success) return { ok: false as const, error: 'Write a question first.' };
  const topic = z.string().max(40).optional().safeParse(topicId);
  return askWork(
    { email: user.email, name: user.name },
    parsed.data,
    topic.success ? topic.data : undefined,
  );
}
