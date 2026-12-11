import { listMondayUsers, readMondayWork } from '@creative-hub/connectors';
import {
  matchPerson,
  newAssignments,
  taskDone,
  toWorkTask,
  workAssignedNotification,
  type Assignment,
  type NotificationDraft,
  type WorkTask,
} from '@creative-hub/core';
import { schema, type Database } from '@creative-hub/db';
import { and, eq, notInArray, sql } from 'drizzle-orm';

import { notificationSettings, writeNotifications } from './notifications';

const { workAssignments, users, boardTasks } = schema;

/**
 * Reads the team's board once (read only) and uses that read twice: the snapshot the Chat tab
 * lists projects from (`board_tasks`), and the task assignments behind notifications. A failed
 * read throws before anything is written; an empty one closes nothing, so a bad answer from
 * Monday never empties the list.
 */
export async function syncBoard(
  db: Database,
  boardId: string,
): Promise<{ tasks: number; notified: number; first: boolean }> {
  if (!process.env.MONDAY_API_TOKEN || !boardId) return { tasks: 0, notified: 0, first: false };
  const tasks = (await readMondayWork(boardId)).map(toWorkTask);
  await saveBoardSnapshot(db, tasks);
  const { notified, first } = await syncAssignments(db, tasks);
  return { tasks: tasks.length, notified, first };
}

/** Most items one board read returns (`readMondayWork`'s default). */
const BOARD_READ_CAP = 600;

/** Writes the board as read; items not in this read are closed (never deleted). */
async function saveBoardSnapshot(db: Database, tasks: readonly WorkTask[]) {
  if (!tasks.length) return;
  const now = new Date();
  for (let i = 0; i < tasks.length; i += 200) {
    const rows = tasks.slice(i, i + 200).map((t) => ({
      mondayItemId: t.id,
      name: t.name.slice(0, 500),
      task: t as unknown as Record<string, unknown>,
      open: !taskDone(t),
      syncedAt: now,
    }));
    await db
      .insert(boardTasks)
      .values(rows)
      .onConflictDoUpdate({
        target: boardTasks.mondayItemId,
        set: {
          name: sql`excluded.name`,
          task: sql`excluded.task`,
          open: sql`excluded.open`,
          syncedAt: sql`excluded.synced_at`,
        },
      });
  }
  // A read cut at the item cap is not the whole board: what it left out is not closed.
  if (tasks.length >= BOARD_READ_CAP) return;
  await db
    .update(boardTasks)
    .set({ open: false, syncedAt: now })
    .where(
      and(
        eq(boardTasks.open, true),
        notInArray(
          boardTasks.mondayItemId,
          tasks.map((t) => t.id),
        ),
      ),
    );
}

/**
 * Task assignments only: tells each person made responsible for a task since the last read.
 * Kept for callers that only want that; reads the board like `syncBoard`.
 */
export async function syncWorkAssignments(
  db: Database,
  boardId: string,
): Promise<{ notified: number; first: boolean }> {
  const { notified, first } = await syncBoard(db, boardId);
  return { notified, first };
}

/**
 * Tells each person made responsible for a task since the last read. The very first read only
 * remembers who is on what, so nobody is told about tasks they already had. The list is kept
 * even while the notification is off for everyone, so turning it on later does not report
 * every assignment made meanwhile.
 */
async function syncAssignments(
  db: Database,
  tasks: readonly WorkTask[],
): Promise<{ notified: number; first: boolean }> {
  const board = tasks
    .filter((t) => !taskDone(t))
    .map((t) => ({ itemId: t.id, itemName: t.name, personIds: t.responsible }));
  const known = await db
    .select({
      mondayItemId: workAssignments.mondayItemId,
      personId: workAssignments.personId,
      active: workAssignments.active,
    })
    .from(workAssignments);

  const { added, returned, gone } = newAssignments(known, board);
  const now = new Date();
  const row = (a: Assignment) => ({
    mondayItemId: a.itemId,
    personId: a.personId,
    itemName: a.itemName.slice(0, 500),
    active: true,
    since: now,
  });

  // Only rows this run actually wrote are told about: two runs at once notify once.
  const fresh: Assignment[] = [];
  for (let i = 0; i < added.length; i += 500) {
    const chunk = added.slice(i, i + 500);
    const rows = await db
      .insert(workAssignments)
      .values(chunk.map(row))
      .onConflictDoNothing()
      .returning({ itemId: workAssignments.mondayItemId, personId: workAssignments.personId });
    const wrote = new Set(rows.map((r) => `${r.itemId}\u0000${r.personId}`));
    fresh.push(...chunk.filter((a) => wrote.has(`${a.itemId}\u0000${a.personId}`)));
  }
  for (const a of returned) {
    const [back] = await db
      .update(workAssignments)
      .set({ active: true, since: now, itemName: a.itemName.slice(0, 500) })
      .where(
        and(
          eq(workAssignments.mondayItemId, a.itemId),
          eq(workAssignments.personId, a.personId),
          eq(workAssignments.active, false),
        ),
      )
      .returning({ itemId: workAssignments.mondayItemId });
    if (back) fresh.push(a);
  }
  for (const a of gone)
    await db
      .update(workAssignments)
      .set({ active: false })
      .where(
        and(eq(workAssignments.mondayItemId, a.itemId), eq(workAssignments.personId, a.personId)),
      );

  // First read: remember only.
  if (!known.length) return { notified: 0, first: true };
  if (!fresh.length || !(await notificationSettings(db)).workAssigned)
    return { notified: 0, first: false };

  const mondayUsers = new Map((await listMondayUsers()).map((u) => [String(u.id), u]));
  const ids = [...new Set(fresh.map((a) => a.personId))];
  const people = ids.flatMap((id) => mondayUsers.get(id) ?? []);
  if (!people.length) return { notified: 0, first: false };
  // Few accounts: compare against all of them, by email or else by one exact name.
  const accounts = await db.select({ email: users.email, name: users.name }).from(users);

  const drafts: NotificationDraft[] = [];
  for (const a of fresh) {
    const person = mondayUsers.get(a.personId);
    const account = person && matchPerson(person, accounts);
    if (!account) continue; // no Creative Hub account: nowhere to show it
    drafts.push(
      workAssignedNotification({
        email: account.email,
        itemId: a.itemId,
        itemName: a.itemName,
        since: now.toISOString(),
      }),
    );
  }
  return { notified: await writeNotifications(db, drafts), first: false };
}
