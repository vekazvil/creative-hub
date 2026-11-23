import 'server-only';

import {
  classifyPastWork,
  CUSTOM_TYPE_ID,
  getWorkType,
  pastWorkTitle,
  timingFromPast,
  type RequestFormData,
  type TypeTiming,
  type WorkType,
} from '@creative-hub/core';
import { PAST_WORK_STALE_MS, pastWorkSyncedAt, syncPastWork } from '@creative-hub/jobs';
import { schema } from '@creative-hub/db';
import { and, count, desc, eq, sql } from 'drizzle-orm';
import { after } from 'next/server';
import { cache } from 'react';

import { getDb } from './db';
import { env } from './env';

const { pastWork, requests } = schema;

/**
 * Refreshes the copy of the team's board after the response when it is older than 6 hours, so
 * Monday is only read while people use the page, and the page never waits for it.
 */
export async function freshPastWork() {
  const boardId = env().MONDAY_HISTORY_BOARD_ID;
  if (!boardId || !process.env.MONDAY_API_TOKEN) return;
  const syncedAt = await pastWorkSyncedAt(getDb());
  if (syncedAt && Date.now() - syncedAt.getTime() < PAST_WORK_STALE_MS) return;
  after(async () => {
    try {
      await syncPastWork(getDb(), boardId);
    } catch (error) {
      console.error('past work sync failed', error);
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
