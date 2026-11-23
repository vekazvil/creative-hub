'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';

import {
  ACCESS_COOKIE,
  ACCESS_DAYS,
  accessCookieValue,
  keyMatches,
  safeAccessNext,
} from '@/lib/access-key';

// Wrong keys allowed per visitor before a pause. The key itself is long and random, so this
// only keeps guessing slow and noisy; it is not what makes the key safe.
const WINDOW_MS = 15 * 60_000;
const MAX_WRONG = 5;
const wrong = new Map<string, number[]>();

async function visitor(): Promise<string> {
  const h = await headers();
  return h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'unknown';
}

export type UnlockResult = { ok: false; error: string };

export async function unlockWithKey(key: string, next: string): Promise<UnlockResult> {
  const ip = await visitor();
  const now = Date.now();
  const tries = (wrong.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (tries.length >= MAX_WRONG)
    return { ok: false, error: 'Too many wrong keys. Try again in 15 minutes.' };

  if (typeof key !== 'string' || key.length > 200 || !(await keyMatches(key))) {
    tries.push(now);
    wrong.set(ip, tries);
    // Same slow answer for every wrong key.
    await new Promise((r) => setTimeout(r, 800));
    return { ok: false, error: 'That key isn’t right.' };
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
  redirect(safeAccessNext(next));
}
