import 'server-only';

import {
  boardSummary,
  chatTitleFrom,
  deliveredByMonth,
  describeRequests,
  describeTask,
  filterDelivered,
  peopleNamed,
  personFocus,
  generalInstructions,
  generalLookups,
  generalReplySchema,
  getWorkType,
  projectLine,
  projectSections,
  rolesOn,
  sortForChat,
  STATUS_MEANING,
  stripRefs,
  todayInTexas,
  type DeliveredProject,
  type RequestStatus,
  type WorkTask,
} from '@creative-hub/core';
import { schema } from '@creative-hub/db';
import { and, asc, count, desc, eq, gt, inArray, isNull, max, ne, or, sql } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { z } from 'zod';

import { getChatAiClient, logAiCall } from './ai';
import { getBrands } from './brands';
import { getDb } from './db';
import { env } from './env';
import { freshSlackDigest, freshTeamStatus } from './jobs';
import { openBoardTask, slackContext } from './my-work';
import { freshPastWork } from './past-work';
import { projectAccess, type ProjectAccess } from './project-chats';
import { visibleTo } from './requests/data';
import { appFileLinks, requestFactsFor } from './requests/status';

const { chats, chatMessages, requests, projects, operations, teamStatuses, users, pastWork } =
  schema;

type User = { email: string; name: string };

/** Questions one person may ask in general chats per day. */
const DAILY_LIMIT = 40;
/** Earlier messages of the same chat the assistant reads with each question. */
const HISTORY = 12;
/** Requests listed for the assistant, newest first. */
const MAX_REQUESTS = 200;
/** Delivered projects listed when the assistant asks for them, newest first. */
const MAX_DELIVERED = 700;
/** Times the assistant is asked for one question: the lists, then what it wanted read. */
const MAX_PASSES = 3;
/** How much of a delivered project's brief is read in full. */
const BRIEF_CHARS = 4000;

/*
 * The general chat: questions about the work as a whole. What a person may ask about is decided
 * here, in `generalScope`, from the same rule as the Chat tab's list (`projectAccess`): an admin
 * gets every open project, every request and every account; anyone else the projects in their
 * own list and their own requests. A look-up only ever reads something from that scope.
 */

/** One of the listed projects or requests, by its ref (P1…, R1…, D1…). */
type Ref =
  | { kind: 'project'; task: WorkTask; requestId: string | null }
  | { kind: 'request'; requestId: string; itemId: string | null }
  | { kind: 'delivered'; itemId: string; requestId: string | null };

interface Scope {
  access: ProjectAccess;
  today: string;
  /** The open projects behind `projects`, in the same order. */
  tasks: WorkTask[];
  summary: string[];
  projects: string[];
  requests: string[];
  people?: string[];
  /** Admins: the delivered projects, newest first; the assistant gets them only when it asks. */
  delivered?: { ref: string; project: DeliveredProject }[];
  refs: Map<string, Ref>;
}

/** Done on the board: in the Delivered group, or with a closing status (as `taskDone`). */
const finished = (c: { status: string | null; group: string | null }) =>
  /delivered/i.test(c.group ?? '') ||
  /^(done|approved|delivered|canceled\/rejected|cancelled)$/i.test((c.status ?? '').trim());

/** The Monday item of each of these requests, and the request of each item. */
async function itemLinks(requestIds: string[], itemIds: string[]) {
  if (!requestIds.length && !itemIds.length) return [];
  const rows = await getDb()
    .select({ requestId: operations.requestId, itemId: operations.externalId })
    .from(operations)
    .where(
      and(
        eq(operations.operation, 'monday.item'),
        eq(operations.status, 'succeeded'),
        or(
          requestIds.length ? inArray(operations.requestId, requestIds) : undefined,
          itemIds.length ? inArray(operations.externalId, itemIds) : undefined,
        ),
      ),
    );
  return rows.flatMap((r) => (r.itemId ? [{ requestId: r.requestId, itemId: r.itemId }] : []));
}

async function generalScope(user: User): Promise<Scope> {
  const access = await projectAccess(user);
  const admin = access.role === 'admin';
  const db = getDb();

  // The projects: every open one for an admin, else the ones in their own list.
  const today = todayInTexas();
  const tasks = sortForChat(
    admin
      ? [...access.known.values()].flatMap((k) => (k.open && k.task ? [k.task] : []))
      : access.nodes
          .filter((n) => n.section === 'mine' && !n.finished)
          .flatMap((n) => access.known.get(n.itemId)?.task ?? []),
    today,
  );
  const itemIds = tasks.map((t) => t.id);
  const openIds = new Set(itemIds);

  // Their requests: their own and the ones behind the projects in their list.
  const ofTheirItems = admin ? [] : await itemLinks([], itemIds);
  const rows = await db
    .select({
      id: requests.id,
      title: requests.title,
      workType: requests.workType,
      status: requests.status,
      requesterEmail: requests.requesterEmail,
      requesterName: users.name,
      brandCode: requests.brandCode,
      submittedAt: requests.submittedAt,
      firstDraftOn: requests.firstDraftOn,
      finalFilesOn: requests.finalFilesOn,
      number: projects.number,
      teamStatus: teamStatuses.statusLabel,
      teamGroup: teamStatuses.groupTitle,
    })
    .from(requests)
    .leftJoin(users, eq(users.email, requests.requesterEmail))
    .leftJoin(projects, eq(projects.requestId, requests.id))
    .leftJoin(teamStatuses, eq(teamStatuses.requestId, requests.id))
    .where(
      and(
        ne(requests.status, 'draft'),
        admin
          ? undefined
          : or(
              visibleTo(user.email),
              ofTheirItems.length
                ? inArray(
                    requests.id,
                    ofTheirItems.map((l) => l.requestId),
                  )
                : undefined,
            ),
      ),
    )
    .orderBy(desc(requests.submittedAt))
    .limit(MAX_REQUESTS);

  const links = admin
    ? await itemLinks(
        rows.map((r) => r.id),
        itemIds,
      )
    : ofTheirItems;
  const itemOf = new Map(links.map((l) => [l.requestId, l.itemId]));
  const requestOf = new Map(links.map((l) => [l.itemId, l.requestId]));
  // Creative Hub's copy of the whole board: brand, type and Drive folder of the open projects,
  // and, for an admin, every project that is no longer open.
  const [slack, brands, copy] = await Promise.all([
    slackContext(itemIds),
    getBrands(),
    admin
      ? db
          .select({
            id: pastWork.mondayItemId,
            name: pastWork.name,
            brand: pastWork.brandLabel,
            category: pastWork.category,
            status: pastWork.statusLabel,
            group: pastWork.groupTitle,
            finalDeadline: pastWork.finalDeadline,
            createdAt: pastWork.mondayCreatedAt,
            driveUrl: pastWork.driveUrl,
          })
          .from(pastWork)
          .orderBy(sql`${pastWork.finalDeadline} desc nulls last`, desc(pastWork.mondayCreatedAt))
      : itemIds.length
        ? db
            .select({
              id: pastWork.mondayItemId,
              name: pastWork.name,
              brand: pastWork.brandLabel,
              category: pastWork.category,
              status: pastWork.statusLabel,
              group: pastWork.groupTitle,
              finalDeadline: pastWork.finalDeadline,
              createdAt: pastWork.mondayCreatedAt,
              driveUrl: pastWork.driveUrl,
            })
            .from(pastWork)
            .where(inArray(pastWork.mondayItemId, itemIds))
        : [],
  ]);
  const copyOf = new Map(copy.map((c) => [c.id, c]));
  const brandName = (code: string | null) =>
    (code && brands.find((b) => b.code === code)?.name) || code;

  const refs = new Map<string, Ref>();
  const pRef = new Map<string, string>();
  const projectLines = tasks.map((t, i) => {
    const ref = `P${i + 1}`;
    pRef.set(t.id, ref);
    refs.set(ref, { kind: 'project', task: t, requestId: requestOf.get(t.id) ?? null });
    const more = copyOf.get(t.id);
    return projectLine(ref, t, today, access.nameOf, {
      brand: more?.brand,
      category: more?.category,
      driveUrl: more?.driveUrl,
      slack: slack.get(t.id),
    });
  });
  const delivered = admin
    ? copy
        // Finished ones only: when the copy is of another board than the open projects, an item
        // that is still being worked on there is not "delivered".
        .filter((c) => !openIds.has(c.id) && finished(c))
        .slice(0, MAX_DELIVERED)
        .map((c, i) => {
          const ref = `D${i + 1}`;
          refs.set(ref, {
            kind: 'delivered',
            itemId: c.id,
            requestId: requestOf.get(c.id) ?? null,
          });
          return {
            ref,
            project: {
              name: c.name,
              brand: c.brand,
              category: c.category,
              status: c.status,
              finalDeadline: c.finalDeadline,
              createdOn: c.createdAt?.toISOString().slice(0, 10) ?? null,
            },
          };
        })
    : undefined;
  const requestLines = rows.map((r, i) => {
    const ref = `R${i + 1}`;
    const itemId = itemOf.get(r.id) ?? null;
    refs.set(ref, { kind: 'request', requestId: r.id, itemId });
    const onBoard = itemId && pRef.get(itemId);
    return [
      `- [${ref}] "${r.title ?? 'Untitled request'}" (${getWorkType(r.workType)?.name ?? r.workType})`,
      r.number && `project ${r.number}`,
      `from ${r.requesterName ? `${r.requesterName} <${r.requesterEmail}>` : r.requesterEmail}`,
      `status: ${STATUS_MEANING[r.status as RequestStatus] ?? r.status}`,
      r.submittedAt && `sent ${r.submittedAt.toISOString().slice(0, 10)}`,
      r.brandCode && `brand ${brandName(r.brandCode)}`,
      r.firstDraftOn && `first draft ${r.firstDraftOn}`,
      r.finalFilesOn && `final files ${r.finalFilesOn}`,
      (r.teamStatus || r.teamGroup) &&
        `on the team's board: ${[r.teamStatus, r.teamGroup].filter(Boolean).join(', ')}`,
      onBoard && `the project is ${onBoard}`,
    ]
      .filter(Boolean)
      .join('; ');
  });

  return {
    access,
    today,
    tasks,
    summary: boardSummary(tasks, today, access.nameOf, (id) => pRef.get(id)),
    projects: projectSections(tasks, projectLines, today),
    requests: requestLines,
    ...(admin && { people: await peopleLines(), delivered }),
    refs,
  };
}

/** Admins: every account, with its role and how many requests it sent. */
async function peopleLines(): Promise<string[]> {
  const db = getDb();
  const [accounts, sent] = await Promise.all([
    db
      .select({ name: users.name, email: users.email, role: users.role })
      .from(users)
      .orderBy(asc(users.name)),
    db
      .select({ email: requests.requesterEmail, n: count(), last: max(requests.submittedAt) })
      .from(requests)
      .where(ne(requests.status, 'draft'))
      .groupBy(requests.requesterEmail),
  ]);
  const byEmail = new Map(sent.map((s) => [s.email.toLowerCase(), s]));
  return accounts.map((a) => {
    const s = byEmail.get(a.email.toLowerCase());
    return `- ${a.name} <${a.email}>: ${a.role}; ${s ? `${s.n} sent, last on ${s.last?.toISOString().slice(0, 10) ?? 'unknown'}` : 'no requests sent'}`;
  });
}

/** The delivered projects the assistant asked for, as lines by month, with what they were narrowed to. */
function narrowDelivered(
  all: NonNullable<Scope['delivered']>,
  asked: { deliveredWords: string[]; deliveredFrom: string | null; deliveredTo: string | null },
) {
  const filter = {
    words: asked.deliveredWords.slice(0, 3),
    from: asked.deliveredFrom,
    to: asked.deliveredTo,
  };
  const { found, loose } = filterDelivered(
    all.map((d) => ({ ...d.project, ref: d.ref })),
    filter,
  );
  const words = filter.words.map((w) => `"${w}"`).join(', ');
  const period =
    filter.from || filter.to
      ? ` with a final deadline ${filter.from ? `from ${filter.from}` : ''}${filter.from && filter.to ? ' ' : ''}${filter.to ? `to ${filter.to}` : ''}`
      : '';
  const note = [
    words
      ? loose
        ? `: NO delivered project has all of ${words} together. Say that plainly first. For reference only, these have at least one of the words; mention the closest two or three at most`
        : `with ${words} in the name, brand or type`
      : '',
    period,
    `(exactly ${found.length} of ${all.length} delivered projects fit; count and give all ${found.length})`,
  ]
    .filter(Boolean)
    .join(' ');
  return {
    lines: deliveredByMonth(found.map(({ ref, ...project }) => ({ ref, project }))),
    note,
    key: JSON.stringify(filter),
  };
}

/** A project or request read in full: the board now, its request, Drive files and Slack. */
async function readInFull(ref: string, target: Ref, access: ProjectAccess) {
  if (target.kind === 'delivered') return readDelivered(ref, target);
  const itemId = target.kind === 'project' ? target.task.id : target.itemId;
  const requestId = target.requestId;
  const live = itemId
    ? await openBoardTask(itemId).catch((error) => {
        console.error('[general-chat] board not read', error);
        return null;
      })
    : null;
  const task =
    live ??
    (target.kind === 'project' ? target.task : null) ??
    (itemId ? (access.known.get(itemId)?.task ?? null) : null);
  if (requestId) await Promise.all([freshSlackDigest([requestId]), freshTeamStatus([requestId])]);
  const facts = requestId ? await requestFactsFor(requestId) : null;
  const parts = [
    `${ref}:`,
    task &&
      `On the team's board:\n${describeTask(
        task,
        access.personId && rolesOn(task, access.personId).length ? access.personId : null,
        access.nameOf,
      )}`,
    facts && `In Creative Hub:\n${describeRequests([facts])}`,
  ].filter(Boolean);
  return {
    text: parts.join('\n'),
    files: facts?.files && requestId ? { requestId, files: facts.files } : null,
  };
}

/** A delivered project in full: what the copy of the board kept, and its request if it had one. */
async function readDelivered(ref: string, target: Extract<Ref, { kind: 'delivered' }>) {
  const [row] = await getDb()
    .select()
    .from(pastWork)
    .where(eq(pastWork.mondayItemId, target.itemId))
    .limit(1);
  const facts = target.requestId ? await requestFactsFor(target.requestId) : null;
  const { MONDAY_ACCOUNT_URL, MONDAY_HISTORY_BOARD_ID } = env();
  const parts = [
    `${ref}:`,
    row &&
      [
        `- "${row.name}" (delivered)`,
        row.brandLabel && `   brand: ${row.brandLabel}`,
        row.category && `   type: ${row.category}`,
        `   status on the board: ${row.statusLabel ?? 'none'} (group ${row.groupTitle ?? 'none'})`,
        `   first draft was due: ${row.draftDue ?? 'not set'}, final deadline: ${row.finalDeadline ?? 'not set'}`,
        row.mondayCreatedAt && `   started: ${row.mondayCreatedAt.toISOString().slice(0, 10)}`,
        MONDAY_ACCOUNT_URL &&
          MONDAY_HISTORY_BOARD_ID &&
          `   Monday link: ${MONDAY_ACCOUNT_URL.replace(/\/$/, '')}/boards/${MONDAY_HISTORY_BOARD_ID}/pulses/${row.mondayItemId}`,
        row.driveUrl && `   Drive folder: ${row.driveUrl}`,
        row.deliverableUrl && `   deliverable: ${row.deliverableUrl}`,
        row.brief && `   brief:\n${row.brief.slice(0, BRIEF_CHARS).replace(/^/gm, '     ')}`,
      ]
        .filter(Boolean)
        .join('\n'),
    facts && `In Creative Hub:\n${describeRequests([facts])}`,
  ].filter(Boolean);
  return {
    text: parts.join('\n'),
    files:
      facts?.files && target.requestId ? { requestId: target.requestId, files: facts.files } : null,
  };
}

/** A general chat with its messages, for its owner only. */
export async function getGeneralChat(user: User, chatId: string) {
  if (!z.uuid().safeParse(chatId).success) notFound();
  const db = getDb();
  const [chat] = await db
    .select({ id: chats.id, title: chats.title })
    .from(chats)
    .where(
      and(
        eq(chats.id, chatId),
        eq(chats.ownerEmail, user.email),
        eq(chats.kind, 'general'),
        isNull(chats.deletedAt),
      ),
    )
    .limit(1);
  if (!chat) notFound();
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

export type AskGeneralResult =
  { ok: true; chatId: string; title: string; reply: string } | { ok: false; error: string };

/**
 * One question in a general chat: lists what the person may ask about, lets the assistant read
 * up to three of those in full, answers and keeps both messages. Without `chatId` the chat is
 * made with this first message.
 */
export async function askGeneral(
  user: User,
  chatId: string | null,
  question: string,
): Promise<AskGeneralResult> {
  const db = getDb();
  let chat: { id: string; title: string } | null = null;
  if (chatId) {
    const [row] = await db
      .select({ id: chats.id, title: chats.title })
      .from(chats)
      .where(
        and(
          eq(chats.id, chatId),
          eq(chats.ownerEmail, user.email),
          eq(chats.kind, 'general'),
          isNull(chats.deletedAt),
        ),
      )
      .limit(1);
    if (!row) return { ok: false, error: 'This chat was not found.' };
    chat = { id: row.id, title: row.title ?? 'New chat' };
  }

  const [today] = await db
    .select({ n: count() })
    .from(chatMessages)
    .innerJoin(chats, eq(chats.id, chatMessages.chatId))
    .where(
      and(
        eq(chats.ownerEmail, user.email),
        eq(chats.kind, 'general'),
        eq(chatMessages.role, 'user'),
        gt(chatMessages.createdAt, new Date(Date.now() - 86_400_000)),
      ),
    );
  if ((today?.n ?? 0) >= DAILY_LIMIT)
    return { ok: false, error: 'That’s a lot of questions for one day. Try again tomorrow.' };
  const ai = getChatAiClient();
  if (ai.isFake) return { ok: false, error: 'The assistant isn’t connected right now.' };

  try {
    // Creative Hub's copy of the whole board is read again after the response when it is old.
    await freshPastWork();
    const scope = await generalScope(user);
    const history = chat
      ? await db
          .select({ role: chatMessages.role, content: chatMessages.content })
          .from(chatMessages)
          .where(eq(chatMessages.chatId, chat.id))
          .orderBy(desc(chatMessages.id))
          .limit(HISTORY)
      : [];
    const messages = [
      ...history
        .reverse()
        .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content })),
      { role: 'user' as const, content: question },
    ];
    // A person named in the question (or in the one before, for a follow-up): everything they
    // have, project by project, so the answer about them is read off and not searched for.
    const onBoard = [
      ...new Set(
        scope.tasks.flatMap((t) => [
          ...t.responsible,
          ...t.owners,
          ...t.approvers,
          ...t.steps.flatMap((s) => s.owners),
        ]),
      ),
    ]
      .map((id) => ({ id, name: scope.access.nameOf(id) }))
      .filter((p) => p.name !== 'someone');
    const asked = messages.filter((m) => m.role === 'user').map((m) => m.content);
    const named =
      [asked.at(-1), asked.at(-2)]
        .map((q) => (q ? peopleNamed(q, onBoard) : []))
        .find((list) => list.length) ?? [];
    const focus = named.flatMap((p) => personFocus(p, scope.tasks, scope.today));

    const ask = async (more: {
      details: string[];
      delivered?: { lines: string[]; note: string };
      final: boolean;
    }) => {
      const res = await ai.structured({
        name: 'general_reply',
        instructions: generalInstructions({
          person: user,
          role: scope.access.role,
          today: scope.today,
          summary: scope.summary,
          projects: scope.projects,
          projectCount: scope.tasks.length,
          requests: scope.requests,
          people: scope.people,
          deliveredCount: scope.delivered?.length,
          delivered: more.delivered?.lines,
          deliveredNote: more.delivered?.note,
          details: more.details,
          focus,
          final: more.final,
        }),
        messages,
        schema: generalReplySchema,
      });
      await logAiCall(res.usage, user.email, 'general_reply');
      return res.data;
    };

    // The lists first. When they are not enough, the assistant names what to read in full, or
    // asks for the delivered projects, and is asked again; the last time it has to answer.
    const known = new Set(scope.refs.keys());
    const details = new Map<string, string>();
    const fileSets: { requestId: string; files: { id: string; name: string }[] }[] = [];
    let delivered: { lines: string[]; note: string; key: string } | undefined;
    let answer = await ask({ details: [], final: false });
    for (let pass = 2; pass <= MAX_PASSES; pass++) {
      const wanted = generalLookups(answer.lookup, known).filter((ref) => !details.has(ref));
      // The delivered projects, narrowed as it asked; asked again only for another narrowing.
      const narrowed =
        answer.delivered && scope.delivered ? narrowDelivered(scope.delivered, answer) : null;
      const fresh = narrowed && narrowed.key !== delivered?.key ? narrowed : null;
      // Nothing new to read: the answer stands, unless there is none.
      if (!wanted.length && !fresh && answer.reply.trim()) break;
      const read = await Promise.all(
        wanted.map(async (ref) => ({
          ref,
          ...(await readInFull(ref, scope.refs.get(ref)!, scope.access)),
        })),
      );
      for (const r of read) {
        details.set(r.ref, r.text);
        if (r.files) fileSets.push(r.files);
      }
      delivered = fresh ?? delivered;
      answer = await ask({
        details: [...details.values()],
        delivered,
        final: pass === MAX_PASSES || (!wanted.length && !fresh),
      });
    }
    // Drive links of a request's files open through the app, for people without Drive access.
    const reply = stripRefs(
      fileSets.reduce((text, s) => appFileLinks(text, s.requestId, s.files), answer.reply),
    ).trim();
    if (!reply) throw new Error('empty general reply');

    const saved = await db.transaction(async (tx) => {
      let current = chat;
      if (!current) {
        const title = chatTitleFrom(question);
        const [row] = await tx
          .insert(chats)
          .values({ ownerEmail: user.email, kind: 'general', title })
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
    console.error('general_reply failed', error);
    return { ok: false, error: 'The assistant didn’t answer. Try again.' };
  }
}
