import 'server-only';

import { FOLLOW_CLOSED_MS, refreshTeamStatuses, syncBoard } from '@creative-hub/jobs';
import { schema } from '@creative-hub/db';
import { and, eq, gt, isNotNull, isNull, max, notInArray, or } from 'drizzle-orm';
import { after } from 'next/server';

import { getDb } from './db';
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
