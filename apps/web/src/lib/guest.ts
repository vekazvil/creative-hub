import 'server-only';

import { createHash, createHmac, randomInt, timingSafeEqual } from 'node:crypto';

import { ConsoleEmailSender } from '@creative-hub/connectors';
import { isEmailAllowed, normalizeEmail } from '@creative-hub/core';
import { schema } from '@creative-hub/db';
import { and, count, desc, eq, gt, isNull, ne } from 'drizzle-orm';
import { cookies } from 'next/headers';

import { getDb } from './db';
import { getEmailSender } from './email';
import { getAllowedDomains } from './email-domains';
import { env } from './env';
import { codeEmail } from './guest-emails';

/*
 * Status access without an account. Someone who sent a request gives their email, gets a
 * 6-digit code, and is then signed in to /track for a week, seeing only requests sent with
 * that email. The access key signs in the same way, for 30 days. Besides /track, the sign-in
 * only lets a public link send without another code for that same email; nothing else opens.
 */

const { guestCodes, requests } = schema;

const COOKIE = 'ch_guest';
const CODE_MINUTES = 10;
const MAX_GUESSES = 5;
/** Codes one email may ask for in 15 minutes. */
const MAX_CODES = 3;
const SESSION_DAYS = 7;

const hashCode = (email: string, code: string) =>
  createHash('sha256').update(`${env().BETTER_AUTH_SECRET}:${email}:${code}`).digest('hex');

function sign(payload: string) {
  return createHmac('sha256', env().BETTER_AUTH_SECRET)
    .update(`guest:${payload}`)
    .digest('base64url');
}

/**
 * Until real email is connected (task 3.8) codes only reach the server console, so they are
 * shown on screen, in every environment (agreed 23 Nov). Once a real sender is configured the
 * code is only emailed.
 */
export function codeShownOnScreen() {
  return getEmailSender() instanceof ConsoleEmailSender;
}

export type RequestCodeResult =
  /** `confirmed`: the email is already confirmed on this browser, so no code was sent. */
  { ok: true; demoCode?: string; confirmed?: true } | { ok: false; error: string };
export type CodePurpose = 'status' | 'send' | 'access';

/** Makes a code for this email and sends it, within the per-email limit. */
async function issueCode(email: string, purpose: CodePurpose): Promise<RequestCodeResult> {
  const db = getDb();
  const [recent] = await db
    .select({ n: count() })
    .from(guestCodes)
    .where(
      and(
        eq(guestCodes.email, email),
        gt(guestCodes.createdAt, new Date(Date.now() - 15 * 60_000)),
      ),
    );
  if ((recent?.n ?? 0) >= MAX_CODES)
    return { ok: false, error: 'Too many codes asked for. Try again in 15 minutes.' };

  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const [row] = await db
    .insert(guestCodes)
    .values({
      email,
      codeHash: hashCode(email, code),
      expiresAt: new Date(Date.now() + CODE_MINUTES * 60_000),
    })
    .returning({ id: guestCodes.id });
  try {
    await getEmailSender().send(codeEmail(email, code, CODE_MINUTES, purpose));
  } catch (error) {
    // The email provider refused (e.g. Resend still in test mode, or the sending domain not
    // verified). Say so on the form instead of crashing the page, and drop the code nobody got,
    // so it neither works nor counts towards the limit.
    console.error('[guest] code email not sent', error);
    if (row) await db.delete(guestCodes).where(eq(guestCodes.id, row.id));
    return {
      ok: false,
      error: 'We couldn’t send the email right now. Try again later, or ask the creative team.',
    };
  }
  return { ok: true, ...(codeShownOnScreen() && { demoCode: code }) };
}

/**
 * /track: sends a code when this email has sent at least one request. The answer is the same
 * either way, so the page never tells anyone whether an email is known.
 */
export async function requestStatusCode(input: string): Promise<RequestCodeResult> {
  const email = normalizeEmail(input);
  if (!email) return { ok: false, error: 'Enter a valid email.' };
  const [sent] = await getDb()
    .select({ n: count() })
    .from(requests)
    .where(and(eq(requests.requesterEmail, email), ne(requests.status, 'draft')));
  if (!sent?.n) return { ok: true };
  return issueCode(email, 'status');
}

/** Public link: a code to confirm the sender's email before the request is sent. */
export async function requestSendCode(email: string): Promise<RequestCodeResult> {
  return issueCode(email, 'send');
}

/**
 * /access: emails the access key (a one-time code) when the email is on one of the domains the
 * admins keep on the "Email domains" page. With no list at all nobody gets one: the public
 * pages stay locked rather than open.
 */
export async function requestAccessCode(input: string): Promise<RequestCodeResult> {
  const email = normalizeEmail(input);
  if (!email) return { ok: false, error: 'Enter a valid email.' };
  const { domains } = await getAllowedDomains();
  if (!domains.length)
    return { ok: false, error: 'Access isn’t set up yet. Ask the creative team.' };
  if (!isEmailAllowed(email, domains))
    return {
      ok: false,
      error: 'This email can’t get an access key. Use your work email, or ask the creative team.',
    };
  return issueCode(email, 'access');
}

/** Checks a code; a right one is used up, a wrong one counts as a guess. */
export async function checkCode(email: string, codeInput: string): Promise<boolean> {
  const code = codeInput.replace(/\D/g, '');
  if (code.length !== 6) return false;
  const db = getDb();
  const [row] = await db
    .select()
    .from(guestCodes)
    .where(
      and(
        eq(guestCodes.email, email),
        isNull(guestCodes.usedAt),
        gt(guestCodes.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(guestCodes.createdAt))
    .limit(1);
  if (!row || row.attempts >= MAX_GUESSES) return false;
  const expected = Buffer.from(row.codeHash, 'hex');
  const given = Buffer.from(hashCode(email, code), 'hex');
  if (!timingSafeEqual(expected, given)) {
    await db
      .update(guestCodes)
      .set({ attempts: row.attempts + 1 })
      .where(eq(guestCodes.id, row.id));
    return false;
  }
  await db.update(guestCodes).set({ usedAt: new Date() }).where(eq(guestCodes.id, row.id));
  return true;
}

/**
 * Signs the browser in to /track as this email, for a week, or for `days` when the email was
 * confirmed for longer (the access key, 30 days).
 */
export async function signInGuest(email: string, days = SESSION_DAYS) {
  const expires = Date.now() + days * 86_400_000;
  const payload = `${Buffer.from(email).toString('base64url')}.${expires}`;
  (await cookies()).set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    secure: env().NODE_ENV === 'production',
    sameSite: 'lax',
    // The whole site: /track reads it, and a public link's send step skips the code with it.
    path: '/',
    expires: new Date(expires),
  });
}

/** /track: checks the code and, when right, signs the browser in for a week. */
export async function verifyStatusCode(
  input: string,
  codeInput: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const email = normalizeEmail(input);
  if (!email || !(await checkCode(email, codeInput)))
    return { ok: false, error: 'That code isn’t right or has expired.' };
  await signInGuest(email);
  return { ok: true };
}

/** The signed-in requester's email, or null. */
export async function getGuestEmail(): Promise<string | null> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const [emailPart, expires, mac] = raw.split('.');
  if (!emailPart || !expires || !mac) return null;
  const payload = `${emailPart}.${expires}`;
  const good = Buffer.from(sign(payload));
  const got = Buffer.from(mac);
  if (good.length !== got.length || !timingSafeEqual(good, got)) return null;
  if (Number(expires) < Date.now()) return null;
  return normalizeEmail(Buffer.from(emailPart, 'base64url').toString());
}

export async function signOutGuest() {
  const jar = await cookies();
  jar.delete({ name: COOKIE, path: '/' });
  // Sign-ins from before the cookie covered the whole site.
  jar.delete({ name: COOKIE, path: '/track' });
}
