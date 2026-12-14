import 'server-only';

import {
  chatTitleFrom,
  describeRequests,
  describeTask,
  projectInstructions,
  projectReplySchema,
  projectTree,
  rolesOn,
  todayInTexas,
  visibleProjects,
  type ProjectNode,
  type WorkTask,
} from '@creative-hub/core';
import { schema } from '@creative-hub/db';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  notInArray,
  or,
  sql,
} from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { z } from 'zod';

import { getAiClient, logAiCall } from './ai';
import { listChats, listGeneralChats } from './chats';
import { getDb } from './db';
import { env } from './env';
import { freshBoard, freshSlackDigest, freshTeamStatus } from './jobs';
import { mondayPerson, openBoardTask, workBoardId, workOn } from './my-work';
import { getRequestPlaces, visibleTo } from './requests/data';
import { appFileLinks, requestFactsFor } from './requests/status';
import { roleOf, type Role } from './roles';

const { chats, chatMessages, boardTasks, operations, requests, briefVersions } = schema;

type User = { email: string; name: string };

/** Questions one person may ask about projects per day, across all their project chats. */
const DAILY_LIMIT = 40;
/** Earlier messages of the same chat the assistant reads with each question. */
const HISTORY = 12;

/*
 * Chat by project. Who may see which project is decided in one place, `projectAccess`; every
 * page, action and file link of a project goes through it. Chats are private to their owner.
 */

/**
 * Monday items of the requests this person may see: they asked for it, sent it, it came
 * through their public link, or they are named in it as the person involved. Sent ones only.
 */
async function linkedItemIds(email: string): Promise<string[]> {
  const e = email.trim().toLowerCase();
  // The person involved is stored as the email, or as "Name <email>".
  const involved = sql`(
    lower(coalesce(${briefVersions.data}->'values'->>'point_of_contact', '')) = ${e}
    or right(lower(coalesce(${briefVersions.data}->'values'->>'point_of_contact', '')), ${e.length + 2}) = ${`<${e}>`}
  )`;
  const rows = await getDb()
    .select({ itemId: operations.externalId })
    .from(operations)
    .innerJoin(requests, eq(requests.id, operations.requestId))
    .leftJoin(
      briefVersions,
      and(eq(briefVersions.requestId, requests.id), eq(briefVersions.version, 1)),
    )
    .where(
      and(
        eq(operations.operation, 'monday.item'),
        eq(operations.status, 'succeeded'),
        isNotNull(operations.externalId),
        notInArray(requests.status, ['draft', 'cancelled']),
        or(visibleTo(email), involved),
      ),
    );
  return [...new Set(rows.flatMap((r) => r.itemId ?? []))];
}

/** The person's project chats, newest first. */
async function ownProjectChats(email: string) {
  const rows = await getDb()
    .select({
      id: chats.id,
      mondayItemId: chats.mondayItemId,
      projectName: chats.projectName,
      title: chats.title,
      lastMessageAt: chats.lastMessageAt,
    })
    .from(chats)
    .where(
      and(
        eq(chats.ownerEmail, email),
        eq(chats.kind, 'project'),
        isNull(chats.deletedAt),
        isNotNull(chats.mondayItemId),
      ),
    )
    .orderBy(desc(chats.lastMessageAt))
    .limit(500);
  return rows.map((r) => ({
    id: r.id,
    mondayItemId: r.mondayItemId!,
    projectName: r.projectName,
    title: r.title ?? 'New chat',
    lastMessageAt: r.lastMessageAt.toISOString(),
  }));
}

export interface ProjectAccess {
  role: Role;
  personId: string | null;
  nameOf: (id: string) => string;
  /** The list on the side, in order. */
  nodes: ProjectNode[];
  byId: Map<string, ProjectNode>;
  /** Every item in the board snapshot, open or not. */
  known: Map<string, { open: boolean; task: WorkTask | null }>;
}

/**
 * What this person may see in the Chat tab: the projects from the board snapshot (read again
 * when older than 5 minutes), theirs and, for an admin, everyone's, with their own chats in
 * them. Works from the snapshot alone when Monday cannot be reached; then only the projects of
 * their requests count as theirs, since who they are on Monday cannot be read.
 */
export function projectAccess(user: User): Promise<ProjectAccess> {
  // Keyed by strings: React's cache compares arguments by identity, and each session read
  // returns a new user object.
  return accessFor(user.email, user.name);
}

const accessFor = cache(async (email: string, name: string): Promise<ProjectAccess> => {
  const user = { email, name };
  const boardId = workOn() ? workBoardId() : null;
  await freshBoard(boardId);
  const [rows, person, role, linked, ownChats] = await Promise.all([
    getDb()
      .select({ id: boardTasks.mondayItemId, open: boardTasks.open, task: boardTasks.task })
      .from(boardTasks),
    workOn()
      ? mondayPerson(user).catch((error) => {
          console.error('[project-chats] Monday people not read', error);
          return null;
        })
      : null,
    roleOf(user.email),
    linkedItemIds(user.email),
    ownProjectChats(user.email),
  ]);
  const known = new Map(
    rows.map((r) => [r.id, { open: r.open, task: r.task as unknown as WorkTask }]),
  );
  const open = rows.filter((r) => r.open).map((r) => r.task as unknown as WorkTask);
  const projects = visibleProjects({ role, personId: person?.personId ?? null }, open, linked);
  const nodes = projectTree(projects, ownChats, known);
  return {
    role,
    personId: person?.personId ?? null,
    nameOf: person?.nameOf ?? (() => 'someone'),
    nodes,
    byId: new Map(nodes.map((n) => [n.itemId, n])),
    known,
  };
});

/** Everything the list on the side of the Chat tab shows. */
export async function sidebarData(user: User) {
  const [access, intake, general] = await Promise.all([
    projectAccess(user),
    listChats(user.email),
    listGeneralChats(user.email),
  ]);
  return { nodes: access.nodes, intake, general, admin: access.role === 'admin' };
}

/** True when the person may see this project (also a finished one they have chats in). */
export async function canSeeProject(user: User, itemId: string) {
  return (await projectAccess(user)).byId.has(itemId);
}

/** A project the person may see, or a 404. */
export async function requireProject(user: User, itemId: string) {
  if (!/^\d{1,20}$/.test(itemId)) notFound();
  const access = await projectAccess(user);
  const node = access.byId.get(itemId);
  if (!node) notFound();
  return { access, node };
}

/** The request a Monday item was made for, if it came from Creative Hub. */
export async function requestOfItem(itemId: string): Promise<string | null> {
  const [row] = await getDb()
    .select({ requestId: operations.requestId })
    .from(operations)
    .where(
      and(
        eq(operations.operation, 'monday.item'),
        eq(operations.status, 'succeeded'),
        eq(operations.externalId, itemId),
      ),
    )
    .limit(1);
  return row?.requestId ?? null;
}

/** The Monday item made for a request, if there is one. */
export async function itemOfRequest(requestId: string): Promise<string | null> {
  const [row] = await getDb()
    .select({ itemId: operations.externalId })
    .from(operations)
    .where(
      and(
        eq(operations.operation, 'monday.item'),
        eq(operations.status, 'succeeded'),
        eq(operations.requestId, requestId),
      ),
    )
    .limit(1);
  return row?.itemId ?? null;
}

/** The person's newest chat in a project, if any. */
export async function latestProjectChat(user: User, itemId: string) {
  const { node } = await requireProject(user, itemId);
  return node.chats[0]?.id ?? null;
}

/** A project chat with its messages, for its owner while they may still see the project. */
export async function getProjectChat(user: User, chatId: string) {
  if (!z.uuid().safeParse(chatId).success) notFound();
  const db = getDb();
  const [chat] = await db
    .select()
    .from(chats)
    .where(
      and(
        eq(chats.id, chatId),
        eq(chats.ownerEmail, user.email),
        eq(chats.kind, 'project'),
        isNull(chats.deletedAt),
      ),
    )
    .limit(1);
  if (!chat?.mondayItemId || !(await canSeeProject(user, chat.mondayItemId))) notFound();
  const messages = await db
    .select({ role: chatMessages.role, content: chatMessages.content })
    .from(chatMessages)
    .where(eq(chatMessages.chatId, chatId))
    .orderBy(asc(chatMessages.id));
  return {
    chat,
    messages: messages.map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content })),
  };
}

/** What the header of a project's chat shows. */
export interface ProjectHeader {
  itemId: string;
  name: string;
  phase: ProjectNode['phase'];
  statusLabel: string | null;
  draftDue: string | null;
  finalDeadline: string | null;
  responsible: string[];
  finished: boolean;
  links: { monday?: string; drive?: string; slack?: string; request?: string };
}

export async function projectHeader(user: User, itemId: string): Promise<ProjectHeader> {
  const { access, node } = await requireProject(user, itemId);
  const task = access.known.get(itemId)?.task ?? null;
  const requestId = await requestOfItem(itemId);
  const places = requestId
    ? await getRequestPlaces(requestId, env().MONDAY_ACCOUNT_URL || undefined)
    : null;
  return {
    itemId,
    name: node.name,
    phase: node.phase,
    statusLabel: task?.status || null,
    draftDue: task?.draftDue ?? null,
    finalDeadline: task?.finalDeadline ?? null,
    responsible: (task?.responsible ?? []).map(access.nameOf).filter((n) => n !== 'someone'),
    finished: node.finished,
    links: {
      monday: task?.url ?? places?.mondayUrl,
      drive: places?.driveUrl,
      slack: places?.slackUrl,
      // Only for someone who may open the request page itself.
      request:
        requestId && (await ownsRequest(user.email, requestId))
          ? `/requests/${requestId}`
          : undefined,
    },
  };
}

async function ownsRequest(email: string, requestId: string) {
  const [row] = await getDb()
    .select({ id: requests.id })
    .from(requests)
    .where(and(eq(requests.id, requestId), visibleTo(email)))
    .limit(1);
  return !!row;
}

export type AskProjectResult =
  { ok: true; chatId: string; title: string; reply: string } | { ok: false; error: string };

/**
 * One question in a project's chat: checks the person may see the project, reads it fresh
 * (board, Slack, the request it came from), answers from those facts only and keeps both
 * messages. Without `chatId` the chat is made with this first message.
 */
export async function askProject(
  user: User,
  target: { itemId: string; chatId: string | null },
  question: string,
): Promise<AskProjectResult> {
  const db = getDb();
  const access = await projectAccess(user);
  const node = access.byId.get(target.itemId);
  if (!node) return { ok: false, error: 'This project was not found.' };

  let chat: { id: string; title: string } | null = null;
  if (target.chatId) {
    const [row] = await db
      .select({ id: chats.id, title: chats.title, itemId: chats.mondayItemId })
      .from(chats)
      .where(
        and(
          eq(chats.id, target.chatId),
          eq(chats.ownerEmail, user.email),
          eq(chats.kind, 'project'),
          isNull(chats.deletedAt),
        ),
      )
      .limit(1);
    if (!row || row.itemId !== target.itemId)
      return { ok: false, error: 'This chat was not found.' };
    chat = { id: row.id, title: row.title ?? 'New chat' };
  }

  const [today] = await db
    .select({ n: count() })
    .from(chatMessages)
    .innerJoin(chats, eq(chats.id, chatMessages.chatId))
    .where(
      and(
        eq(chats.ownerEmail, user.email),
        eq(chats.kind, 'project'),
        eq(chatMessages.role, 'user'),
        gt(chatMessages.createdAt, new Date(Date.now() - 86_400_000)),
      ),
    );
  if ((today?.n ?? 0) >= DAILY_LIMIT)
    return { ok: false, error: 'That’s a lot of questions for one day. Try again tomorrow.' };
  const ai = getAiClient();
  if (ai.isFake) return { ok: false, error: 'The assistant isn’t connected right now.' };

  try {
    // The board as it is now when it can be read, else the stored snapshot.
    const live = node.finished
      ? null
      : await openBoardTask(target.itemId).catch((error) => {
          console.error('[project-chats] board not read', error);
          return null;
        });
    const task = live ?? access.known.get(target.itemId)?.task ?? null;
    const requestId = await requestOfItem(target.itemId);
    let facts: Awaited<ReturnType<typeof requestFactsFor>> = null;
    if (requestId) {
      // Its Slack channel and team status are read now, not only once a day.
      await Promise.all([freshSlackDigest([requestId]), freshTeamStatus([requestId])]);
      facts = await requestFactsFor(requestId);
    }
    const toApp = (text: string) =>
      facts?.files && requestId ? appFileLinks(text, requestId, facts.files) : text;

    const history = chat
      ? await db
          .select({ role: chatMessages.role, content: chatMessages.content })
          .from(chatMessages)
          .where(eq(chatMessages.chatId, chat.id))
          .orderBy(desc(chatMessages.id))
          .limit(HISTORY)
      : [];
    const res = await ai.structured({
      name: 'project_reply',
      instructions: projectInstructions({
        person: user,
        today: todayInTexas(),
        projectName: node.name,
        task: task
          ? describeTask(
              task,
              // "Their part" only when they are on the task.
              access.personId && rolesOn(task, access.personId).length ? access.personId : null,
              access.nameOf,
            )
          : null,
        request: facts ? describeRequests([facts]) : null,
        finished: node.finished,
      }),
      messages: [
        ...history
          .reverse()
          .map((m) => ({ role: m.role as 'user' | 'assistant', content: toApp(m.content) })),
        { role: 'user' as const, content: question },
      ],
      schema: projectReplySchema,
    });
    await logAiCall(res.usage, user.email, 'project_reply');
    const reply = toApp(res.data.reply.trim());
    if (!reply) throw new Error('empty project reply');

    const saved = await db.transaction(async (tx) => {
      let current = chat;
      if (!current) {
        const title = chatTitleFrom(question);
        const [row] = await tx
          .insert(chats)
          .values({
            ownerEmail: user.email,
            kind: 'project',
            mondayItemId: target.itemId,
            projectName: node.name.slice(0, 500),
            title,
          })
          .returning({ id: chats.id });
        current = { id: row!.id, title };
      }
      await tx.insert(chatMessages).values([
        { chatId: current.id, role: 'user', content: question },
        { chatId: current.id, role: 'assistant', content: reply },
      ]);
      await tx.update(chats).set({ lastMessageAt: new Date() }).where(eq(chats.id, current.id));
      return current;
    });
    return { ok: true, chatId: saved.id, title: saved.title, reply };
  } catch (error) {
    console.error('project_reply failed', error);
    return { ok: false, error: 'The assistant didn’t answer. Try again.' };
  }
}

/** Renames one of the person's project or general chats. */
export async function renameChat(user: User, chatId: string, title: string) {
  const clean = title.replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!clean || !z.uuid().safeParse(chatId).success) return false;
  const rows = await getDb()
    .update(chats)
    .set({ title: clean })
    .where(
      and(
        eq(chats.id, chatId),
        eq(chats.ownerEmail, user.email),
        inArray(chats.kind, ['project', 'general']),
        isNull(chats.deletedAt),
      ),
    )
    .returning({ id: chats.id });
  return rows.length > 0;
}
