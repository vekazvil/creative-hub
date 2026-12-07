import 'server-only';

import {
  classifyPastWork,
  CUSTOM_TYPE_ID,
  getWorkType,
  pastProjectLine,
  pastWorkFactsLine,
  pastWorkTitle,
  timingFromPast,
  type RequestFormData,
  type TypeTiming,
  type WorkType,
} from '@creative-hub/core';
import {
  extractPastWorkFacts,
  PAST_WORK_STALE_MS,
  pastWorkSyncedAt,
  syncPastWork,
} from '@creative-hub/jobs';
import { schema } from '@creative-hub/db';
import { and, count, desc, eq, inArray, sql } from 'drizzle-orm';
import { after } from 'next/server';
import { cache } from 'react';

import { getAiClient, logAiCall } from './ai';
import { getDb } from './db';
import { env } from './env';

const { pastWork, requests } = schema;

/**
 * Refreshes the copy of the team's board after the response when it is older than 6 hours, so
 * Monday is only read while people use the page, and the page never waits for it. Then AI reads
 * the specs out of a batch of briefs it has not read yet (see `extractPastWorkFacts`): a new
 * database catches up over a number of page views, after that only changed briefs are read.
 */
export async function freshPastWork() {
  const boardId = env().MONDAY_HISTORY_BOARD_ID;
  if (!boardId || !process.env.MONDAY_API_TOKEN) return;
  const syncedAt = await pastWorkSyncedAt(getDb());
  const stale = !syncedAt || Date.now() - syncedAt.getTime() >= PAST_WORK_STALE_MS;
  after(async () => {
    try {
      if (stale) await syncPastWork(getDb(), boardId);
    } catch (error) {
      console.error('past work sync failed', error);
    }
    try {
      await extractPastWorkFacts(getDb(), getAiClient(), {
        onUsage: (usage) => logAiCall(usage, 'system', 'past_work_facts').catch(() => {}),
      });
    } catch (error) {
      console.error('past work facts failed', error);
    }
  });
}

export interface PastWorkCard {
  id: string;
  title: string;
  brand: string | null;
  date: string | null;
  url: string | null;
  urlLabel: string | null;
}

/** Past work of this type, the given brand first, newest first. */
export async function findPastWork(typeId: string, brandCode?: string, limit = 6) {
  const db = getDb();
  const sameType = eq(pastWork.workType, typeId);
  const [rows, [total]] = await Promise.all([
    db
      .select()
      .from(pastWork)
      .where(sameType)
      .orderBy(
        // Their brand first; no date last (Postgres would put nulls first when descending).
        ...(brandCode ? [desc(sql`coalesce(${pastWork.brandCode} = ${brandCode}, false)`)] : []),
        sql`coalesce(${pastWork.finalDeadline}::timestamptz, ${pastWork.mondayCreatedAt}) desc nulls last`,
      )
      .limit(limit),
    db.select({ n: count() }).from(pastWork).where(and(sameType)),
  ]);
  const account = env().MONDAY_ACCOUNT_URL?.replace(/\/$/, '');
  const boardId = env().MONDAY_HISTORY_BOARD_ID;
  const cards: PastWorkCard[] = rows.map((r) => {
    const monday =
      account && boardId ? `${account}/boards/${boardId}/pulses/${r.mondayItemId}` : null;
    const [url, urlLabel] = r.deliverableUrl
      ? [r.deliverableUrl, 'Open files']
      : r.driveUrl
        ? [r.driveUrl, 'Drive folder']
        : monday
          ? [monday, 'On Monday']
          : [null, null];
    return {
      id: r.mondayItemId,
      title: pastWorkTitle(r.name),
      brand: r.brandLabel,
      date: r.finalDeadline ?? r.mondayCreatedAt?.toISOString().slice(0, 10) ?? null,
      url,
      urlLabel,
    };
  });
  return { cards, total: total?.n ?? 0 };
}

/**
 * Past projects of this type as lines for the chat, so it can say what was done last time: the
 * requester's brands first, then projects that have a brief, newest first. Empty when the board
 * copy has none (or was never read).
 */
export async function pastProjectsForChat(
  typeId: string,
  brandCodes: readonly string[],
  limit = 3,
): Promise<{ lines: string[]; files: { title: string; url: string; hint?: string }[] }> {
  const rows = await getDb()
    .select()
    .from(pastWork)
    .where(eq(pastWork.workType, typeId))
    .orderBy(
      ...(brandCodes.length
        ? [desc(sql`coalesce(${inArray(pastWork.brandCode, [...brandCodes])}, false)`)]
        : []),
      desc(sql`${pastWork.brief} is not null`),
      sql`coalesce(${pastWork.finalDeadline}::timestamptz, ${pastWork.mondayCreatedAt}) desc nulls last`,
    )
    // A few more than the chat reads, to find ones that have files or specs.
    .limit(limit + 9);
  // The newest ones, but always one whose brief gave shapes, sizes or lengths when there is
  // one: most briefs do not, and those specs are what the chat can offer as "same as last time".
  const hasSpecs = (r: (typeof rows)[number]) =>
    !!(r.facts?.formats?.length || r.facts?.lengths?.length);
  const picked = rows.slice(0, limit);
  const withSpecs = rows.slice(limit).find(hasSpecs);
  if (withSpecs && picked.length === limit && !picked.some(hasSpecs)) picked[limit - 1] = withSpecs;
  const dateOf = (r: (typeof rows)[number]) =>
    r.finalDeadline ?? r.mondayCreatedAt?.toISOString().slice(0, 10) ?? null;
  const urlOf = (r: (typeof rows)[number]) => r.deliverableUrl ?? r.driveUrl;
  return {
    lines: picked.map((r) =>
      pastProjectLine({
        name: r.name,
        brandLabel: r.brandLabel,
        date: dateOf(r),
        draftDue: r.draftDue,
        finalDeadline: r.finalDeadline,
        brief: r.brief,
        url: urlOf(r),
        facts: pastWorkFactsLine(r.facts),
      }),
    ),
    // "The last version" only makes sense for the requester's own brand.
    files: rows
      .filter((r) => urlOf(r) && r.brandCode && brandCodes.includes(r.brandCode))
      .slice(0, 3)
      .map((r) => {
        const date = dateOf(r);
        return {
          title: pastWorkTitle(r.name),
          url: urlOf(r)!,
          hint: [date?.slice(0, 7), r.deliverableUrl ? 'final files' : 'working folder']
            .filter(Boolean)
            .join(' · '),
        };
      }),
  };
}

/**
 * The brand to suggest when someone names the work but not the brand ("sell sheet" → "for La
 * Costeña"): the brand they asked for most for this type, else most overall, else the brand the
 * team made most of this type for. Only a suggestion; they accept it with Tab or a click.
 */
export async function likelyBrandCode(email: string, typeId: string): Promise<string | null> {
  const db = getDb();
  const own = (sameType: boolean) =>
    db
      .select({ code: requests.brandCode, n: count() })
      .from(requests)
      .where(
        and(
          eq(requests.requesterEmail, email),
          sql`${requests.brandCode} is not null`,
          ...(sameType && typeId !== '*' ? [eq(requests.workType, typeId)] : []),
        ),
      )
      .groupBy(requests.brandCode)
      .orderBy(desc(count()))
      .limit(1);
  const [mineForType] = await own(true);
  if (mineForType?.code) return mineForType.code;
  const [mine] = await own(false);
  if (mine?.code) return mine.code;
  return teamBrandCode(typeId);
}

/** The brand the team made most of this type of work for (no person to go by on a public link). */
export async function teamBrandCode(typeId: string): Promise<string | null> {
  const [team] = await getDb()
    .select({ code: pastWork.brandCode, n: count() })
    .from(pastWork)
    .where(
      and(
        ...(typeId === '*' ? [] : [eq(pastWork.workType, typeId)]),
        sql`${pastWork.brandCode} is not null`,
      ),
    )
    .groupBy(pastWork.brandCode)
    .orderBy(desc(count()))
    .limit(1);
  return team?.code ?? null;
}

/**
 * How long the team usually takes for this type of work, from the board copy; null when it
 * has too few projects of the type to say.
 */
export const getTypeTiming = cache(async (typeId: string): Promise<TypeTiming | null> => {
  const type = getWorkType(typeId);
  if (!type) return null;
  const rows = await getDb()
    .select({
      createdAt: pastWork.mondayCreatedAt,
      draftDue: pastWork.draftDue,
      finalDeadline: pastWork.finalDeadline,
    })
    .from(pastWork)
    .where(eq(pastWork.workType, typeId));
  return timingFromPast(
    rows.map((r) => ({
      createdOn: r.createdAt ? r.createdAt.toISOString().slice(0, 10) : null,
      draftDue: r.draftDue,
      finalDeadline: r.finalDeadline,
    })),
    type.name.toLowerCase(),
  );
});

/**
 * Timing for a request's form. A form built by AI has no work type of ours, so it is compared
 * with the closest one, guessed from its name and the requester's description (the same way
 * past work is sorted), and the advice says "similar" work.
 */
export async function getTimingFor(
  type: WorkType,
  data: RequestFormData,
): Promise<TypeTiming | null> {
  if (type.id !== CUSTOM_TYPE_ID) return getTypeTiming(type.id);
  const closest = classifyPastWork(
    data.form?.name ?? null,
    `${data.form?.name ?? ''} ${data.notes ?? ''}`,
  );
  if (!closest) return null;
  const timing = await getTypeTiming(closest);
  const name = getWorkType(closest)?.name.toLowerCase();
  return timing && { ...timing, label: `similar (${name})` };
}
