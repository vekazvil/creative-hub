import 'server-only';

import {
  activeTeamRequestIds,
  FOLLOW_CLOSED_MS,
  refreshTeamStatuses,
  syncBoard,
  syncPastWork,
} from '@creative-hub/jobs';
import { schema } from '@creative-hub/db';
import { and, eq, gt, isNotNull, isNull, max, notInArray, or } from 'drizzle-orm';
import { after } from 'next/server';

import { getDb } from './db';
import { env } from './env';
import { workBoardId, workOn } from './my-work';
import { notifyFromTeamStatus } from './notify';
import { visibleTo } from './requests/data';

const { requests, operations, teamStatuses, boardTasks } = schema;

/** A request read this recently is not read again, however often the button is pressed. */
const ITEM_FLOOR_MS = 20_000;
/** The same for the whole board, which is a much bigger read. */
const BOARD_FLOOR_MS = 60_000;
/** How long the button waits for Monday before it answers; the rest finishes after. */
const WAIT_MS = 10_000;

/** The person's sent requests still in progress on Monday, or delivered in the last 30 days. */
async function myActiveRequestIds(email: string) {
  const rows = await getDb()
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
        visibleTo(email),
        notInArray(requests.status, ['draft', 'cancelled']),
        or(
          isNull(teamStatuses.phase),
          notInArray(teamStatuses.phase, ['delivered', 'cancelled']),
          gt(teamStatuses.closedAt, new Date(Date.now() - FOLLOW_CLOSED_MS)),
        ),
      ),
    )
    .limit(50);
  return rows.map((r) => r.id);
}

/**
 * "Check now" next to the bell: reads Monday for this person right away instead of waiting for
 * the 5-minute run (read only). Their requests in progress, then the team's board for task
 * assignments. Notifications are written as the reads land; the status emails follow after the
 * answer, as when a page reads Monday.
 */
export async function checkMondayNow(email: string) {
  if (!process.env.MONDAY_API_TOKEN) return { checked: false as const };
  const db = getDb();
  const ids = await myActiveRequestIds(email);

  const team = ids.length
    ? refreshTeamStatuses(db, ids, { staleMs: ITEM_FLOOR_MS }).catch((error) => {
        console.error('[check now] team status failed', error);
        return { read: 0 };
      })
    : Promise.resolve({ read: 0 });

  const board = (async () => {
    if (!workOn()) return;
    const [row] = await db.select({ at: max(boardTasks.syncedAt) }).from(boardTasks);
    if (row?.at && Date.now() - row.at.getTime() < BOARD_FLOOR_MS) return;
    await syncBoard(db, workBoardId()).catch((error) =>
      console.error('[check now] board failed', error),
    );
  })();

  const all = Promise.all([team, board]);
  const done = await Promise.race([
    all.then(() => true),
    new Promise<false>((resolve) => setTimeout(() => resolve(false), WAIT_MS)),
  ]);
  after(async () => {
    if (!done) await all;
    try {
      await notifyFromTeamStatus(ids);
    } catch (error) {
      console.error('[check now] status emails failed', error);
    }
  });
  return { checked: true as const, done };
}

/** How long the admin's button waits for Monday before it answers; the rest finishes after. */
const FULL_WAIT_MS = 40_000;
/** One full read at a time per instance: a second press joins the read already running. */
let fullRead: Promise<{
  requests: number;
  projects: number;
  board: number;
  failed: string[];
}> | null = null;

/**
 * The admin's "Sync with Monday" in the top bar: everything the app reads from Monday, now and
 * for everyone, whatever was read a moment ago (read only: nothing is written to Monday). The
 * team status of every request in progress, the open projects with who is responsible for
 * what, and the copy of the whole board with the delivered projects. Each read on its own, so
 * one failing does not stop the others. Notifications and status emails go out as they do
 * after the background run.
 */
export async function syncMondayNow() {
  if (!process.env.MONDAY_API_TOKEN) return { synced: false as const };
  const db = getDb();
  let ids: string[] = [];

  fullRead ??= (async () => {
    const failed: string[] = [];
    const step = async <T>(name: string, run: () => Promise<T>, empty: T) => {
      try {
        return await run();
      } catch (error) {
        console.error(`[sync now] ${name} failed`, error);
        failed.push(name);
        return empty;
      }
    };
    const historyBoard = env().MONDAY_HISTORY_BOARD_ID;
    const [team, open, all] = await Promise.all([
      step(
        'request statuses',
        async () => {
          ids = await activeTeamRequestIds(db, 500);
          return refreshTeamStatuses(db, ids, { staleMs: 0 });
        },
        { read: 0 },
      ),
      step('open projects', async () => (workOn() ? syncBoard(db, workBoardId()) : { tasks: 0 }), {
        tasks: 0,
      }),
      step(
        'whole board',
        async () => (historyBoard ? syncPastWork(db, historyBoard) : { items: 0 }),
        { items: 0 },
      ),
    ]);
    return { requests: team.read, projects: open.tasks, board: all.items, failed };
  })().finally(() => {
    fullRead = null;
  });

  const read = fullRead;
  const result = await Promise.race([
    read,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), FULL_WAIT_MS)),
  ]);
  after(async () => {
    if (!result) await read;
    try {
      await notifyFromTeamStatus(ids);
    } catch (error) {
      console.error('[sync now] status emails failed', error);
    }
  });
  return result
    ? { synced: true as const, done: true as const, ...result }
    : { synced: true as const, done: false as const };
}
