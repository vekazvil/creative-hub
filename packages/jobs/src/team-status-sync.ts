import {
  readMondayItems,
  readMondayPeople,
  type AiClient,
  type MondayPerson,
} from '@creative-hub/connectors';
import {
  commentSummaryInstructions,
  commentSummarySchema,
  readTeamStatus,
  type MondayItemSnapshot,
} from '@creative-hub/core';
import { schema, type Database } from '@creative-hub/db';
import { and, eq, inArray, isNotNull, isNull, lt, notInArray, or, sql } from 'drizzle-orm';

import { COL } from './monday-project';

const { requests, operations, teamStatuses } = schema;

export const RESPONSIBLE_COL = '🙋 Responsible';
/** Stored state younger than this is shown as is; older is read again from Monday. */
const STALE_MS = 5 * 60_000;
/** Finished items are read again once a day, in case they reopen. */
const FINISHED_EVERY_MS = 86_400_000;

const isoDate = (text: string | undefined) => {
  const m = /^\d{4}-\d{2}-\d{2}/.exec(text ?? '');
  return m ? m[0] : null;
};

/** Monday item → what the rules in core read. */
export function toSnapshot(item: Awaited<ReturnType<typeof readMondayItems>>[number]) {
  const c = item.columns;
  const snapshot: MondayItemSnapshot = {
    groupTitle: item.groupTitle,
    statusLabel: c[COL.status]?.trim() || null,
    statusColor: item.statusColors[COL.status] ?? null,
    responsible: (c[RESPONSIBLE_COL] ?? '')
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean),
    finalDeadline: isoDate(c[COL.finalDeadline]),
    draftDue: isoDate(c[COL.draftDue]),
    timeTracked: item.timeTracking,
    updates: item.updates,
  };
  return snapshot;
}

/**
 * Reads the Monday items of the given requests when their stored state is older than `staleMs`,
 * and stores what they say (read only: nothing is written to Monday). Called when a requester
 * opens their requests, so Monday is only asked while someone is looking. A kept summary stays
 * while the last comment is the same; a new comment waits for `summarizeTeamComments`.
 */
export async function refreshTeamStatuses(
  db: Database,
  requestIds: string[],
  opts: { staleMs?: number } = {},
) {
  if (!process.env.MONDAY_API_TOKEN || !requestIds.length) return { read: 0 };
  const staleBefore = new Date(Date.now() - (opts.staleMs ?? STALE_MS));
  const due = await db
    .select({
      requestId: requests.id,
      itemId: operations.externalId,
      phase: teamStatuses.phase,
      syncedAt: teamStatuses.syncedAt,
      summaryOf: teamStatuses.summaryOfCommentId,
      summary: teamStatuses.commentSummary,
    })
    .from(requests)
    .innerJoin(
      operations,
      and(
        eq(operations.requestId, requests.id),
        eq(operations.operation, 'monday.item'),
        eq(operations.status, 'succeeded'),
        isNotNull(operations.externalId),
      ),
    )
    .leftJoin(teamStatuses, eq(teamStatuses.requestId, requests.id))
    .where(
      and(
        inArray(requests.id, requestIds.slice(0, 100)),
        notInArray(requests.status, ['draft', 'cancelled']),
        or(isNull(teamStatuses.syncedAt), lt(teamStatuses.syncedAt, staleBefore)),
      ),
    )
    .limit(100);
  // Finished work is read again at most once a day, in case it reopens.
  const toRead = due.filter(
    (d) =>
      !d.phase ||
      !['delivered', 'cancelled'].includes(d.phase) ||
      d.syncedAt! < new Date(Date.now() - FINISHED_EVERY_MS),
  );
  if (!toRead.length) return { read: 0 };

  const items = new Map(
    (await readMondayItems(toRead.map((d) => d.itemId!))).map((i) => [i.id, i]),
  );
  // Names and photos of everyone responsible, in one call. Without them the card shows the
  // names from the column, with initials.
  const people = new Map<string, MondayPerson>();
  try {
    const ids = [...items.values()].flatMap((i) => i.peopleIds[RESPONSIBLE_COL] ?? []);
    for (const p of await readMondayPeople(ids)) people.set(p.id, p);
  } catch (error) {
    console.error('[team-status] people read failed', error);
  }
  let read = 0;
  for (const row of toRead) {
    const item = items.get(row.itemId!);
    if (!item) continue; // not visible any more (moved or no access); try again next time
    const status = readTeamStatus(toSnapshot(item));
    const known = (item.peopleIds[RESPONSIBLE_COL] ?? []).flatMap((id) => people.get(id) ?? []);
    // Fewer than the column names: someone could not be read, so keep every name as it is shown.
    const peopleInfo =
      known.length === status.people.length
        ? known
        : status.people.map((name) => ({ id: '', name, photoUrl: null }));
    const sameComment = !!status.lastComment && row.summaryOf === status.lastComment.id;
    const values = {
      mondayItemId: item.id,
      phase: status.phase,
      groupTitle: item.groupTitle || null,
      statusLabel: status.statusLabel,
      people: status.people,
      peopleInfo,
      statusColor: status.statusColor ?? null,
      finalDeadline: status.finalDeadline,
      draftDue: status.draftDue,
      timeTrackedSeconds: status.timeTracked?.seconds ?? null,
      timeRunning: status.timeTracked?.running ?? false,
      lastComment: status.lastComment,
      commentSummary: sameComment ? row.summary : null,
      summaryOfCommentId: sameComment ? row.summaryOf : null,
      syncedAt: new Date(),
    };
    await db
      .insert(teamStatuses)
      .values({ requestId: row.requestId, ...values })
      .onConflictDoUpdate({ target: teamStatuses.requestId, set: values });
    read++;
  }
  return { read };
}

/** Summarizes new team comments of these requests (one AI call per new comment). */
export async function summarizeTeamComments(
  db: Database,
  requestIds: string[],
  summarize: (author: string, text: string) => Promise<string>,
) {
  if (!requestIds.length) return { summarized: 0 };
  const rows = await db
    .select({
      requestId: teamStatuses.requestId,
      lastComment: teamStatuses.lastComment,
      summaryOf: teamStatuses.summaryOfCommentId,
    })
    .from(teamStatuses)
    .where(inArray(teamStatuses.requestId, requestIds.slice(0, 100)));
  let summarized = 0;
  for (const row of rows) {
    const c = row.lastComment;
    if (!c || row.summaryOf === c.id) continue;
    try {
      const summary = await summarize(c.author, c.text);
      // Only if the comment is still the latest one when the summary is ready.
      await db
        .update(teamStatuses)
        .set({ commentSummary: summary, summaryOfCommentId: c.id })
        .where(
          and(
            eq(teamStatuses.requestId, row.requestId),
            sql`${teamStatuses.lastComment}->>'id' = ${c.id}`,
          ),
        );
      summarized++;
    } catch (error) {
      console.error('[team-status] summary failed', error);
    }
  }
  return { summarized };
}

/** One-sentence summaries of team comments with the given AI client. */
export function commentSummarizer(ai: AiClient) {
  return async (author: string, text: string) => {
    const res = await ai.structured({
      name: 'comment_summary',
      instructions: commentSummaryInstructions(author),
      messages: [{ role: 'user', content: text.slice(0, 4000) }],
      schema: commentSummarySchema,
    });
    return res.data.summary.trim();
  };
}
