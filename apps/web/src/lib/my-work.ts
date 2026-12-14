import 'server-only';

import { listMondayUsers, readMondayWork, type MondayUser } from '@creative-hub/connectors';
import {
  blockersOf,
  describeTask,
  MAX_BLOCKERS,
  matchPerson,
  rolesOn,
  slackDigestLines,
  taskDone,
  taskLine,
  tasksOf,
  todayInTexas,
  toWorkTask,
  workInstructions,
  workReplySchema,
  type WorkTask,
} from '@creative-hub/core';
import { schema } from '@creative-hub/db';
import { and, asc, count, desc, eq, gt, inArray } from 'drizzle-orm';

import { getAiClient, logAiCall } from './ai';
import { getDb } from './db';
import { freshSlackDigest } from './jobs';
import { roleOf, type Role } from './roles';

const { workMessages, operations, slackDigests } = schema;

/** Questions one person may ask the work assistant per day. */
const DAILY_LIMIT = 40;
const HISTORY = 12;
/** The board is read again after this long; in between every question uses the same read. */
const BOARD_MS = 2 * 60_000;
const USERS_MS = 15 * 60_000;

/** The team's real board: its own setting, else the Master Board used for past work. */
export function workBoardId() {
  return (
    process.env.MONDAY_WORK_BOARD_ID ||
    process.env.MONDAY_HISTORY_BOARD_ID ||
    process.env.MONDAY_BOARD_ID ||
    ''
  );
}

export function workOn() {
  return !!(process.env.MONDAY_API_TOKEN && workBoardId());
}

let board: { at: number; tasks: WorkTask[] } | undefined;
let people: { at: number; users: MondayUser[] } | undefined;

async function openTasks(): Promise<WorkTask[]> {
  if (!board || Date.now() - board.at > BOARD_MS) {
    const items = await readMondayWork(workBoardId());
    board = { at: Date.now(), tasks: items.map(toWorkTask).filter((t) => !taskDone(t)) };
  }
  return board.tasks;
}

async function mondayUsers(): Promise<MondayUser[]> {
  if (!people || Date.now() - people.at > USERS_MS)
    people = { at: Date.now(), users: await listMondayUsers() };
  return people.users;
}

/**
 * Who the person is on Monday (the same email, else one exact name) and the names of Monday
 * users by id. Without reading the board.
 */
export async function mondayPerson(user: { email: string; name: string }) {
  const users = await mondayUsers();
  const me = matchPerson(user, users);
  const byId = new Map(users.map((u) => [String(u.id), u.name]));
  return {
    personId: me ? String(me.id) : null,
    nameOf: (id: string) => byId.get(id) ?? 'someone',
  };
}

/** One open task as the board says it now (read at most 2 minutes ago); null when not open. */
export async function openBoardTask(id: string): Promise<WorkTask | null> {
  return (await openTasks()).find((t) => t.id === id) ?? null;
}

export interface WorkView {
  role: Role;
  /** False when nobody on Monday has the person's email. */
  onMonday: boolean;
  personId: string | null;
  tasks: WorkTask[];
  /** Admins: every open task on the board. */
  all: WorkTask[] | null;
  nameOf: (id: string) => string;
}

/** What the person may see: their own open tasks, and for an admin the whole board. */
export async function loadWork(user: { email: string; name: string }): Promise<WorkView> {
  const [tasks, users, role] = await Promise.all([openTasks(), mondayUsers(), roleOf(user.email)]);
  const byId = new Map(users.map((u) => [String(u.id), u.name]));
  // The same email, or the same person under another email: an exact, single name match.
  const me = matchPerson(user, users);
  const personId = me ? String(me.id) : null;
  return {
    role,
    onMonday: !!me,
    personId,
    tasks: personId ? tasksOf(tasks, personId) : [],
    all: role === 'admin' ? tasks : null,
    nameOf: (id) => byId.get(id) ?? 'someone',
  };
}

/** A task as the page shows it. */
export interface WorkCard {
  id: string;
  name: string;
  url: string | null;
  status: string;
  group: string;
  priority: string;
  draftDue: string | null;
  finalDeadline: string | null;
  responsible: string[];
  /** Everyone on the task in any role (responsible, owner, approver, a step), for the filter. */
  people: string[];
  part: string[];
  blockers: { what: string; who: string[] }[];
  /** Open steps in the way beyond the ones listed. */
  moreBlockers: number;
}

export function toCard(view: WorkView, task: WorkTask, own: boolean): WorkCard {
  const all = blockersOf(task, own ? view.personId : null);
  return {
    id: task.id,
    name: task.name,
    url: task.url,
    status: task.status,
    group: task.group,
    priority: task.priority,
    draftDue: task.draftDue,
    finalDeadline: task.finalDeadline,
    responsible: task.responsible.map(view.nameOf),
    people: [
      ...new Set(
        [
          ...task.responsible,
          ...task.owners,
          ...task.approvers,
          ...task.steps.flatMap((s) => s.owners),
        ].map(view.nameOf),
      ),
    ].filter((n) => n !== 'someone'),
    part: own && view.personId ? rolesOn(task, view.personId) : [],
    blockers: all.slice(0, MAX_BLOCKERS).map((b) => ({
      what: b.what,
      who: b.who.map(view.nameOf),
    })),
    moreBlockers: Math.max(0, all.length - MAX_BLOCKERS),
  };
}

/** What was said in the Slack channels of these Monday items (the daily read), by item id. */
export async function slackContext(itemIds: string[]): Promise<Map<string, string[]>> {
  if (!itemIds.length) return new Map();
  const rows = await getDb()
    .select({
      itemId: operations.externalId,
      summary: slackDigests.summary,
      open: slackDigests.open,
      checkedAt: slackDigests.checkedAt,
    })
    .from(operations)
    .innerJoin(slackDigests, eq(slackDigests.requestId, operations.requestId))
    .where(and(eq(operations.operation, 'monday.item'), inArray(operations.externalId, itemIds)));
  return new Map(rows.map((r) => [r.itemId!, slackDigestLines(r)]));
}

export async function listWorkMessages(email: string) {
  return getDb()
    .select({ role: workMessages.role, content: workMessages.content })
    .from(workMessages)
    .where(eq(workMessages.email, email))
    .orderBy(asc(workMessages.id))
    .limit(200);
}

/** Answers one question about the person's work and keeps both messages. */
export async function askWork(
  user: { email: string; name: string },
  question: string,
  /** The task the chat is about right now (the chip); ignored when they may not see it. */
  topicId?: string,
): Promise<
  | { ok: true; reply: string; about: { id: string; name: string } | null }
  | { ok: false; error: string }
> {
  if (!workOn()) return { ok: false, error: 'Monday isn’t connected.' };
  const db = getDb();
  const [today] = await db
    .select({ n: count() })
    .from(workMessages)
    .where(
      and(
        eq(workMessages.email, user.email),
        eq(workMessages.role, 'user'),
        gt(workMessages.createdAt, new Date(Date.now() - 86_400_000)),
      ),
    );
  if ((today?.n ?? 0) >= DAILY_LIMIT)
    return { ok: false, error: 'That’s a lot of questions for one day. Try again tomorrow.' };
  const ai = getAiClient();
  if (ai.isFake) return { ok: false, error: 'The assistant isn’t connected right now.' };

  try {
    const view = await loadWork(user);
    const visible = view.all ?? view.tasks;
    const focus = topicId ? visible.find((t) => t.id === topicId) : undefined;
    // The task in focus: its Slack channel is read now, not only once a day.
    if (focus) {
      const [made] = await db
        .select({ requestId: operations.requestId })
        .from(operations)
        .where(and(eq(operations.operation, 'monday.item'), eq(operations.externalId, focus.id)))
        .limit(1);
      if (made) await freshSlackDigest([made.requestId]);
    }
    const slack = await slackContext(visible.map((t) => t.id));
    const history = await db
      .select({ role: workMessages.role, content: workMessages.content })
      .from(workMessages)
      .where(eq(workMessages.email, user.email))
      .orderBy(desc(workMessages.id))
      .limit(HISTORY);
    const res = await ai.structured({
      name: 'work_reply',
      instructions: workInstructions({
        person: user,
        role: view.role,
        today: todayInTexas(),
        onMonday: view.onMonday,
        own: view.tasks.map((t) =>
          describeTask(t, view.personId, view.nameOf, slack.get(t.id) ?? []),
        ),
        ...(focus && {
          focus: describeTask(
            focus,
            view.tasks.includes(focus) ? view.personId : null,
            view.nameOf,
            slack.get(focus.id) ?? [],
          ),
        }),
        ...(view.all && {
          board: view.all.map((t) => taskLine(t, view.nameOf, slack.get(t.id) ?? [])),
        }),
      }),
      messages: [
        ...history
          .reverse()
          .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content })),
        { role: 'user' as const, content: question },
      ],
      schema: workReplySchema,
    });
    await logAiCall(res.usage, user.email, 'work_reply');
    const reply = res.data.reply.trim();
    if (!reply) throw new Error('empty work reply');
    await db.insert(workMessages).values([
      { email: user.email, role: 'user', content: question },
      { email: user.email, role: 'assistant', content: reply },
    ]);
    // The chip follows the answer: the task it named, among the ones they may see.
    const named = res.data.about?.trim().toLowerCase();
    const about = named
      ? (visible.find((t) => t.name.trim().toLowerCase() === named) ??
        visible.find((t) => t.name.toLowerCase().includes(named)))
      : undefined;
    return { ok: true, reply, about: about ? { id: about.id, name: about.name } : null };
  } catch (error) {
    console.error('work_reply failed', error);
    return { ok: false, error: 'The assistant didn’t answer. Try again.' };
  }
}
