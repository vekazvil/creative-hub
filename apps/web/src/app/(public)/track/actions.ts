'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';

import { getGuestEmail, requestStatusCode, signOutGuest, verifyStatusCode } from '@/lib/guest';
import { askStatus } from '@/lib/requests/status';

export async function sendStatusCode(email: string) {
  return requestStatusCode(z.string().max(320).parse(email));
}

export async function checkStatusCode(email: string, code: string) {
  const res = await verifyStatusCode(
    z.string().max(320).parse(email),
    z.string().max(20).parse(code),
  );
  if (res.ok) redirect('/track');
  return res;
}

/** A question to the status assistant, only about the signed-in person's own requests. */
export async function askAboutStatus(question: string) {
  const email = await getGuestEmail();
  if (!email) return { ok: false as const, error: 'Your sign-in has expired. Sign in again.' };
  const q = z.string().trim().min(1).max(2000).safeParse(question);
  if (!q.success) return { ok: false as const, error: 'Ask a question first.' };
  return askStatus(email, q.data);
}

export async function signOutStatus() {
  await signOutGuest();
  redirect('/track');
}
