'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';

import { getGuestEmail, requestStatusCode, signOutGuest, verifyStatusCode } from '@/lib/guest';
import { getGuestRequest } from '@/lib/requests/data';
import { askStatus, GUEST_FILES } from '@/lib/requests/status';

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

/** A question in the chat of one of the guest's own requests. */
export async function askAboutGuestRequest(requestId: string, question: string) {
  const email = await getGuestEmail();
  if (!email) return { ok: false as const, error: 'Your sign-in has expired. Sign in again.' };
  const id = z.uuid().safeParse(requestId);
  if (!id.success) return { ok: false as const, error: 'This request was not found.' };
  const q = z.string().trim().min(1).max(2000).safeParse(question);
  if (!q.success) return { ok: false as const, error: 'Ask a question first.' };
  try {
    await getGuestRequest(id.data, email);
  } catch {
    return { ok: false as const, error: 'This request was not found.' };
  }
  return askStatus(email, q.data, id.data, GUEST_FILES);
}

export async function signOutStatus() {
  await signOutGuest();
  redirect('/track');
}
