'use server';

import { z } from 'zod';

import { askWork } from '@/lib/my-work';
import { requireSession } from '@/lib/session';

/** One question to the work assistant, about the signed-in person's own tasks. */
export async function askAboutWork(question: string) {
  const { user } = await requireSession();
  const parsed = z.string().trim().min(1).max(2000).safeParse(question);
  if (!parsed.success) return { ok: false as const, error: 'Write a question first.' };
  return askWork({ email: user.email, name: user.name }, parsed.data);
}
