/*
 * The access key in front of the public pages (/l/<token>, /track). Until outside requesters
 * are real users, anyone who only finds the app must not reach the forms, the AI or the status
 * assistant (they read our Monday data). A visitor gives their email; when it is on one of the
 * allowed domains (the admins' "Email domains" list) the key, a one-time code, is emailed to
 * them. They type it once and get a signed cookie for 30 days. Sending and checking the code
 * is in `guest.ts`; this file is the cookie.
 *
 * - The cookie holds an expiry and an HMAC over it, signed with BETTER_AUTH_SECRET. It can't
 *   be forged. Without that secret nobody gets in.
 * - GUEST_ACCESS_KEY is no longer typed by anyone. When set, its fingerprint is part of the
 *   signature, so changing it still signs everyone out at once.
 * - Web Crypto only, so the proxy and server actions share this file.
 */

export const ACCESS_COOKIE = 'ch_access';
export const ACCESS_DAYS = 30;

const enc = new TextEncoder();

function b64url(bytes: ArrayBuffer): string {
  let s = '';
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sha256(text: string): Promise<string> {
  return b64url(await crypto.subtle.digest('SHA-256', enc.encode(text)));
}

async function hmac(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(payload)));
}

/** Compares two strings in time that doesn't depend on where they differ. */
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function config() {
  const key = process.env.GUEST_ACCESS_KEY?.trim() ?? '';
  const secret = process.env.BETTER_AUTH_SECRET ?? '';
  return secret.length >= 32 ? { key, secret } : null;
}

/** A cookie value good for ACCESS_DAYS. */
export async function accessCookieValue(now = Date.now()): Promise<string | null> {
  const c = config();
  if (!c) return null;
  const exp = String(now + ACCESS_DAYS * 86_400_000);
  const sig = await hmac(c.secret, `access:${exp}:${await sha256(c.key)}`);
  return `${exp}.${sig}`;
}

/** True when the cookie was signed by us, for the current key, and hasn't expired. */
export async function hasAccess(cookie: string | undefined, now = Date.now()): Promise<boolean> {
  const c = config();
  if (!c || !cookie) return false;
  const [exp, sig, extra] = cookie.split('.');
  if (!exp || !sig || extra !== undefined || !/^\d{13}$/.test(exp)) return false;
  if (Number(exp) < now) return false;
  const want = await hmac(c.secret, `access:${exp}:${await sha256(c.key)}`);
  return sameText(sig, want);
}

/** Where to go after the key: only our own public pages. */
export function safeAccessNext(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return '/';
  return /^\/(l|track)(\/|$|\?)/.test(next) ? next : '/';
}
