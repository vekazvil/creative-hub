import {
  listMondayUsers,
  readMondayItems,
  readMondayPeople,
  type AiClient,
  type MondayPerson,
  type MondayUser,
} from '@creative-hub/connectors';
import {
  commentSummaryInstructions,
  commentSummarySchema,
  itemWatchChanges,
  matchPerson,
  readTeamStatus,
  TEAM_STATE_FRESH_MS,
  teamChanges,
  type ItemWatch,
  type MondayItemSnapshot,
  type RequestEvent,
} from '@creative-hub/core';
import { schema, type Database } from '@creative-hub/db';
import { and, asc, eq, gt, inArray, isNotNull, isNull, lt, notInArray, or, sql } from 'drizzle-orm';

import { COL } from './monday-project';
import { notifyRequestEvent } from './notifications';

const { requests, operations, teamStatuses, users } = schema;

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

const names = (text: string | undefined) =>
  (text ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

/** Everything people notice on the item, to compare with the next read. */
export function toWatch(item: Awaited<ReturnType<typeof readMondayItems>>[number]): ItemWatch {
  const c = item.columns;
  return {
    name: item.name,
    group: item.groupTitle,
    status: c[COL.status]?.trim() || null,
    priority: c[COL.priority]?.trim() || null,
    approver: names(c[COL.approver]),
    owner: names(c[COL.owner]),
    responsible: names(c[COL.responsible]),
    draftDue: isoDate(c[COL.draftDue]),
    finalDeadline: isoDate(c[COL.finalDeadline]),
    subitems: item.subitems ?? [],
  };
}

const CLOSED = ['delivered', 'cancelled'];
/** Delivered or cancelled work is still followed this long, then only once a day. */
export const FOLLOW_CLOSED_MS = 30 * 86_400_000;
/** Notifications that say what the move meant: the group line would only repeat them. */
const STATE_KINDS = new Set([
  'team.draft_ready',
  'team.waiting_on_you',
  'team.delivered',
  'team.on_hold',
  'team.cancelled',
]);

/**
 * The people in Approver, Owner and Responsible who have a Creative Hub account: by email on
 * Monday, else one exact name. Monday's user list is read once per run, when it is needed.
 */
function itemPeopleFinder(db: Database) {
  let lists: Promise<{
    monday: Map<string, MondayUser>;
    accounts: { email: string; name: string }[];
  }> | null = null;
  return async (item: Awaited<ReturnType<typeof readMondayItems>>[number]) => {
    lists ??= Promise.all([
      listMondayUsers(),
      db.select({ email: users.email, name: users.name }).from(users),
    ]).then(([monday, accounts]) => ({
      monday: new Map(monday.map((u) => [String(u.id), u])),
      accounts,
    }));
    const { monday, accounts } = await lists;
    const ids = [COL.approver, COL.owner, COL.responsible].flatMap((t) => item.peopleIds[t] ?? []);
    const out = new Map<string, { email: string; name: string }>();
    for (const id of new Set(ids)) {
      const person = monday.get(id);
      const account = person && matchPerson(person, accounts);
      if (account)
        out.set(account.email.toLowerCase(), { email: account.email, name: person.name });
    }
    return [...out.values()];
  };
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
      closedAt: teamStatuses.closedAt,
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
  // Finished work is followed for 30 days after it closed; after that it is read at most once
  // a day, in case it reopens.
  const toRead = due.filter(
    (d) =>
      !d.phase ||
      !CLOSED.includes(d.phase) ||
      (d.closedAt && d.closedAt > new Date(Date.now() - FOLLOW_CLOSED_MS)) ||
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
  const peopleOn = itemPeopleFinder(db);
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
      itemName: item.name?.trim() || null,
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
    // The stored row is locked while it is compared and written, so two reads at once (a page
    // and the background run) cannot both see the same change and notify twice.
    await db.transaction(async (tx) => {
      const [prev] = await tx
        .select({
          phase: teamStatuses.phase,
          statusLabel: teamStatuses.statusLabel,
          lastComment: teamStatuses.lastComment,
          syncedAt: teamStatuses.syncedAt,
          watch: teamStatuses.watch,
          closedAt: teamStatuses.closedAt,
        })
        .from(teamStatuses)
        .where(eq(teamStatuses.requestId, row.requestId))
        .for('update');
      const watch = toWatch(item);
      // When it closed: set as it becomes delivered or cancelled. Not on a first read, and not
      // for work that was closed before this was kept: that is old news.
      const closedNow = CLOSED.includes(status.phase);
      const closedAt = !closedNow
        ? null
        : prev && CLOSED.includes(prev.phase)
          ? prev.closedAt
          : prev
            ? values.syncedAt
            : null;
      const stored = {
        ...values,
        watch: watch as unknown as Record<string, unknown>,
        closedAt,
      };
      await tx
        .insert(teamStatuses)
        .values({ requestId: row.requestId, ...stored })
        .onConflictDoUpdate({ target: teamStatuses.requestId, set: stored });
      const changes: RequestEvent[] = teamChanges(
        prev
          ? {
              ...prev,
              lastComment: prev.lastComment ?? null,
              syncedAt: prev.syncedAt.toISOString(),
            }
          : null,
        { phase: status.phase, statusLabel: status.statusLabel, lastComment: status.lastComment },
        values.syncedAt.toISOString(),
      );
      // Everything else people notice (name, priority, people, dates, steps), in one line each.
      // Only against a recent read that kept it: older news is not sent as new.
      const recent =
        prev && values.syncedAt.getTime() - prev.syncedAt.getTime() <= TEAM_STATE_FRESH_MS;
      if (recent && prev.watch) {
        const lines = itemWatchChanges(prev.watch as unknown as ItemWatch, watch, {
          status: changes.some((e) => e.kind !== 'team.comment'),
          group: changes.some((e) => STATE_KINDS.has(e.kind)),
        });
        if (lines.length)
          changes.push({ kind: 'team.updated', at: values.syncedAt.toISOString(), changes: lines });
      }
      if (!changes.length) return;
      // In a savepoint: a failed notification must not lose the status just read.
      try {
        const itemPeople = await peopleOn(item).catch((error) => {
          console.error('[team-status] people on the item not read', error);
          return [];
        });
        await tx.transaction(async (sp) => {
          for (const event of changes)
            await notifyRequestEvent(sp, row.requestId, event, null, itemPeople);
        });
      } catch (error) {
        console.error('[team-status] notifications failed', error);
      }
    });
    read++;
  }
  return { read };
}

/**
 * Requests whose team item is still in progress, the longest unread first: what the background
 * run reads, so a draft ready or a new comment is noticed without anyone opening the page.
 */
export async function activeTeamRequestIds(db: Database, limit = 100): Promise<string[]> {
  const rows = await db
    .select({ id: requests.id })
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
        notInArray(requests.status, ['draft', 'cancelled']),
        or(
          isNull(teamStatuses.phase),
          notInArray(teamStatuses.phase, CLOSED),
          // Delivered or cancelled lately: still followed, in case the team changes something.
          gt(teamStatuses.closedAt, new Date(Date.now() - FOLLOW_CLOSED_MS)),
        ),
      ),
    )
    .orderBy(sql`${teamStatuses.syncedAt} asc nulls first`, asc(requests.submittedAt))
    .limit(limit);
  return rows.map((r) => r.id);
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
