'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { createPublicLink, setLinkReporter, setPublicLinkActive } from '@/lib/public-links';
import { requireSession } from '@/lib/session';

const reporterSchema = z.object({
  name: z.string().trim().min(1, 'Add the reporter’s name.').max(80),
  email: z.email('Add the reporter’s email.').trim().max(200),
  company: z.string().trim().max(80).optional(),
});

export type ReporterForm = z.input<typeof reporterSchema>;

export async function createLink(label: string, reporter: ReporterForm) {
  const { user } = await requireSession();
  const who = reporterSchema.safeParse(reporter);
  if (!who.success) return { error: who.error.issues[0]!.message };
  const link = await createPublicLink(user.email, z.string().trim().max(80).parse(label), who.data);
  revalidatePath('/links');
  revalidatePath('/people');
  return { token: link.token };
}

export async function setLinkActive(id: string, active: boolean) {
  const { user } = await requireSession();
  await setPublicLinkActive(z.uuid().parse(id), user.email, active);
  revalidatePath('/links');
}

export async function setReporter(id: string, reporter: ReporterForm) {
  const { user } = await requireSession();
  const who = reporterSchema.safeParse(reporter);
  if (!who.success) return { error: who.error.issues[0]!.message };
  await setLinkReporter(z.uuid().parse(id), user.email, who.data);
  revalidatePath('/links');
  revalidatePath('/people');
  return { ok: true as const };
}
