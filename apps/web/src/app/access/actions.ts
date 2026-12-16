'use server';

import { normalizeEmail } from '@creative-hub/core';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';

import { ACCESS_COOKIE, ACCESS_DAYS, accessCookieValue, safeAccessNext } from '@/lib/access-key';
import { checkCode, requestAccessCode, signInGuest, type RequestCodeResult } from '@/lib/guest';

// Wrong keys and key emails allowed per visitor before a pause. A key is six digits, good for
// ten minutes and five guesses (see `guest.ts`); this keeps one visitor from trying many emails.
const WINDOW_MS = 15 * 60_000;
const MAX_WRONG = 5;
const MAX_SENDS = 6;
const wrong = new Map<string, number[]>();
const sends = new Map<string, number[]>();

async function visitor(): Promise<string> {
  const h = await headers();
  return h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'unknown';
}

const recent = (log: Map<string, number[]>, ip: string, now: number) =>
  (log.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);

/**
 * Step one: emails the access key when the email is on an allowed domain (the admins' "Email
 * domains" list). Says plainly when it is not, so nobody waits for an email that won't come.
 */
export async function sendAccessKey(email: string): Promise<RequestCodeResult> {
  if (typeof email !== 'string' || email.length > 320)
    return { ok: false, error: 'Enter a valid email.' };
  const ip = await visitor();
  const now = Date.now();
  const sent = recent(sends, ip, now);
  if (sent.length >= MAX_SENDS)
    return { ok: false, error: 'Too many tries. Try again in 15 minutes.' };
  sends.set(ip, [...sent, now]);
  return requestAccessCode(email);
}

export type UnlockResult = { ok: false; error: string };

/** Step two: the key from the email opens the public pages on this device for 30 days. */
export async function unlockWithKey(
  emailInput: string,
  key: string,
  next: string,
): Promise<UnlockResult> {
  const ip = await visitor();
  const now = Date.now();
  const tries = recent(wrong, ip, now);
  if (tries.length >= MAX_WRONG)
    return { ok: false, error: 'Too many wrong keys. Try again in 15 minutes.' };

  const email = typeof emailInput === 'string' ? normalizeEmail(emailInput) : null;
  if (!email || typeof key !== 'string' || key.length > 20 || !(await checkCode(email, key))) {
    wrong.set(ip, [...tries, now]);
    // Same slow answer for every wrong key.
    await new Promise((r) => setTimeout(r, 800));
    return { ok: false, error: 'That key isn’t right or has expired.' };
  }

  const value = await accessCookieValue(now);
  if (!value) return { ok: false, error: 'Access isn’t set up yet. Ask the creative team.' };
  wrong.delete(ip);
  (await cookies()).set(ACCESS_COOKIE, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: ACCESS_DAYS * 86_400,
  });
  // The key confirmed this email, so "Your requests" opens without asking for another code.
  await signInGuest(email, ACCESS_DAYS);
  redirect(safeAccessNext(next));
}
