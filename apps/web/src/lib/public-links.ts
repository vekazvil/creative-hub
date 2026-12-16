import 'server-only';

import { schema } from '@creative-hub/db';
import { and, count, desc, eq, inArray, isNull, max, ne, or, sql } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { randomBytes } from 'node:crypto';

import { getDb } from './db';

const { publicLinks, requests, reporters, users } = schema;

export type PublicLink = (typeof publicLinks)['$inferSelect'];

const ALPHABET = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** 12 characters from a 56-letter alphabet: about 70 bits, not guessable. */
export function newToken(length = 12): string {
  const bytes = randomBytes(length * 2);
  let out = '';
  for (let i = 0; i < bytes.length && out.length < length; i++) {
    // Skip bytes that would bias the pick (256 is not a multiple of 56).
    if (bytes[i]! < 224) out += ALPHABET[bytes[i]! % ALPHABET.length];
  }
  return out.length === length ? out : newToken(length);
}

const TOKEN_RE = /^[A-Za-z0-9]{8,32}$/;

export interface ReporterInput {
  name: string;
  email: string;
  company?: string | null;
}

/**
 * The reporter with this email, made if new. An existing one keeps their record; a name or
 * company given now only fills what was empty.
 */
export async function ensureReporter(by: string, input: ReporterInput) {
  const db = getDb();
  const email = input.email.trim().toLowerCase();
  const [found] = await db
    .select()
    .from(reporters)
    .where(sql`lower(${reporters.email}) = ${email}`)
    .limit(1);
  if (found) {
    if (!found.company && input.company?.trim())
      await db
        .update(reporters)
        .set({ company: input.company.trim() })
        .where(eq(reporters.id, found.id));
    return found;
  }
  const [row] = await db
    .insert(reporters)
    .values({
      name: input.name.trim(),
      email,
      company: input.company?.trim() || null,
      createdByEmail: by,
    })
    .returning();
  return row!;
}

/**
 * Whoever sends a request through a public link is kept as a reporter, so the team has a record
 * of the people outside Creative Hub who ask for work, also on a shared link made for nobody in
 * particular. Someone with an account is not a reporter.
 */
export async function rememberSender(linkOwnerEmail: string, input: ReporterInput) {
  const email = input.email.trim().toLowerCase();
  if (!email || !input.name.trim()) return;
  const [account] = await getDb()
    .select({ id: users.id })
    .from(users)
    .where(sql`lower(${users.email}) = ${email}`)
    .limit(1);
  if (account) return;
  await ensureReporter(linkOwnerEmail, { name: input.name, email });
}

export async function createPublicLink(email: string, label: string, reporter: ReporterInput) {
  const who = await ensureReporter(email, reporter);
  const [row] = await getDb()
    .insert(publicLinks)
    .values({
      token: newToken(),
      createdByEmail: email,
      label: label.trim() || null,
      reporterId: who.id,
    })
    .returning();
  return row!;
}

/** Names who an older link is for. Only its owner can. */
export async function setLinkReporter(id: string, email: string, reporter: ReporterInput) {
  const who = await ensureReporter(email, reporter);
  await getDb()
    .update(publicLinks)
    .set({ reporterId: who.id })
    .where(and(eq(publicLinks.id, id), eq(publicLinks.createdByEmail, email)));
}

/** Who a link was made for, if anyone. */
export async function reporterOfLink(linkId: string | null) {
  if (!linkId) return null;
  const [row] = await getDb()
    .select({ name: reporters.name, email: reporters.email, company: reporters.company })
    .from(publicLinks)
    .innerJoin(reporters, eq(reporters.id, publicLinks.reporterId))
    .where(eq(publicLinks.id, linkId))
    .limit(1);
  return row ?? null;
}

/**
 * Every reporter, for admins: their links (how many are on) and the requests sent through
 * them, with the latest one.
 */
export async function listReporters() {
  const db = getDb();
  // A reporter's requests: through a link made for them, or sent with their email through any
  // public link (a shared link names nobody, the sender gives name and email when sending).
  const sentBy = or(
    eq(publicLinks.reporterId, reporters.id),
    sql`lower(${requests.requesterEmail}) = lower(${reporters.email})`,
  );
  const [people, links, sent, latest] = await Promise.all([
    db.select().from(reporters).orderBy(reporters.name),
    db
      .select({
        reporterId: publicLinks.reporterId,
        n: count(),
        on: sql<number>`count(*) filter (where ${publicLinks.revokedAt} is null)`.mapWith(Number),
        owners: sql<string[]>`array_agg(distinct ${publicLinks.createdByEmail})`,
      })
      .from(publicLinks)
      .groupBy(publicLinks.reporterId),
    db
      .select({ reporterId: reporters.id, n: count(), last: max(requests.submittedAt) })
      .from(requests)
      .innerJoin(publicLinks, eq(publicLinks.id, requests.publicLinkId))
      .innerJoin(reporters, sentBy)
      .where(and(ne(requests.status, 'draft'), ne(requests.status, 'cancelled')))
      .groupBy(reporters.id),
    db
      .selectDistinctOn([reporters.id], {
        reporterId: reporters.id,
        id: requests.id,
        title: requests.title,
      })
      .from(requests)
      .innerJoin(publicLinks, eq(publicLinks.id, requests.publicLinkId))
      .innerJoin(reporters, sentBy)
      .where(and(ne(requests.status, 'draft'), ne(requests.status, 'cancelled')))
      .orderBy(reporters.id, desc(requests.submittedAt)),
  ]);
  return people.map((p) => {
    const l = links.find((x) => x.reporterId === p.id);
    const s = sent.find((x) => x.reporterId === p.id);
    const last = latest.find((x) => x.reporterId === p.id);
    return {
      id: p.id,
      name: p.name,
      email: p.email,
      company: p.company,
      links: l?.n ?? 0,
      linksOn: l?.on ?? 0,
      linkOwners: l?.owners ?? [],
      sent: s?.n ?? 0,
      lastSentAt: s?.last ?? null,
      lastRequest: last ? { id: last.id, title: last.title } : null,
    };
  });
}

/** Turns a link off or back on. Only its owner can. */
export async function setPublicLinkActive(id: string, email: string, active: boolean) {
  await getDb()
    .update(publicLinks)
    .set({ revokedAt: active ? null : new Date() })
    .where(and(eq(publicLinks.id, id), eq(publicLinks.createdByEmail, email)));
}

/** The link behind /l/<token>, if it exists and is on. Anything else is a 404. */
export async function getActiveLink(token: string): Promise<PublicLink> {
  if (!TOKEN_RE.test(token)) notFound();
  const [row] = await getDb()
    .select()
    .from(publicLinks)
    .where(and(eq(publicLinks.token, token), isNull(publicLinks.revokedAt)))
    .limit(1);
  if (!row) notFound();
  return row;
}

/**
 * Whether a link is there and still on, without throwing: for the sign-in page, which offers
 * GUEST_LINK_TOKEN only when it would open (the token may belong to another database).
 */
export async function isActiveLink(token: string): Promise<boolean> {
  if (!TOKEN_RE.test(token)) return false;
  try {
    const [row] = await getDb()
      .select({ id: publicLinks.id })
      .from(publicLinks)
      .where(and(eq(publicLinks.token, token), isNull(publicLinks.revokedAt)))
      .limit(1);
    return !!row;
  } catch (error) {
    console.error('[public-links] link not checked', error);
    return false;
  }
}

/** The owner's links, newest first, with the requests that came through each. */
export async function listPublicLinks(email: string) {
  const db = getDb();
  const links = await db
    .select({
      id: publicLinks.id,
      token: publicLinks.token,
      label: publicLinks.label,
      revokedAt: publicLinks.revokedAt,
      createdAt: publicLinks.createdAt,
      reporterName: reporters.name,
      reporterEmail: reporters.email,
      reporterCompany: reporters.company,
    })
    .from(publicLinks)
    .leftJoin(reporters, eq(reporters.id, publicLinks.reporterId))
    .where(eq(publicLinks.createdByEmail, email))
    .orderBy(desc(publicLinks.createdAt))
    .limit(100);
  if (links.length === 0) return [];

  const ids = links.map((l) => l.id);
  const [byStatus, recent] = await Promise.all([
    db
      .select({ linkId: requests.publicLinkId, status: requests.status, n: count() })
      .from(requests)
      .where(inArray(requests.publicLinkId, ids))
      .groupBy(requests.publicLinkId, requests.status),
    db
      .select({
        id: requests.id,
        linkId: requests.publicLinkId,
        title: requests.title,
        workType: requests.workType,
        status: requests.status,
        updatedAt: requests.updatedAt,
      })
      .from(requests)
      .where(inArray(requests.publicLinkId, ids))
      .orderBy(desc(requests.updatedAt))
      .limit(500),
  ]);

  return links.map((link) => {
    const counts = byStatus.filter((r) => r.linkId === link.id);
    const total = counts.reduce((n, r) => n + r.n, 0);
    const drafts = counts
      .filter((r) => r.status === 'draft' || r.status === 'cancelled')
      .reduce((n, r) => n + r.n, 0);
    return {
      ...link,
      started: total,
      sent: total - drafts,
      requests: recent.filter((r) => r.linkId === link.id && r.status !== 'cancelled').slice(0, 20),
    };
  });
}
