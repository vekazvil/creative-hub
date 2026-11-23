import 'server-only';

import {
  resolveWorkType,
  statusInstructions,
  statusReplySchema,
  teamStatusForAssistant,
  teamStatusLine,
  type TeamPhase,
  todayInTexas,
  type RequestStatus,
  type RequestStatusFacts,
} from '@creative-hub/core';
import { schema } from '@creative-hub/db';
import { and, asc, count, desc, eq, gt, ne } from 'drizzle-orm';

import { getAiClient, logAiCall } from '../ai';
import { latestApproval } from '../approvals';
import { getDb } from '../db';
import { freshTeamStatus } from '../jobs';
import { readFormData } from './data';

const { requests, projects, operations, statusMessages, teamStatuses } = schema;

/** Messages one person may send the status assistant per day. */
const DAILY_LIMIT = 30;
/** Earlier messages the assistant reads with each question. */
const HISTORY = 12;

export interface TrackedRequest extends RequestStatusFacts {
  id: string;
  /** One line from the team's Monday item, e.g. "In production · with Florence". */
  teamLine: string | null;
  waitingOnYou: boolean;
  /** The team's last comment in one sentence. */
  teamSummary: string | null;
  /** Why it was not approved, when it wasn't. */
  rejectedBecause: string | null;
}

/** Requests sent with this email (drafts left out), newest first, with what we know of each. */
export async function listTrackedRequests(email: string): Promise<TrackedRequest[]> {
  const db = getDb();
  const rows = await db
    .select({
      request: requests,
      projectNumber: projects.number,
      mondayStatus: operations.status,
      team: teamStatuses,
    })
    .from(requests)
    .leftJoin(projects, eq(projects.requestId, requests.id))
    .leftJoin(
      operations,
      and(eq(operations.requestId, requests.id), eq(operations.operation, 'monday.item')),
    )
    .leftJoin(teamStatuses, eq(teamStatuses.requestId, requests.id))
    .where(and(eq(requests.requesterEmail, email), ne(requests.status, 'draft')))
    .orderBy(desc(requests.submittedAt))
    .limit(50);
  const rejected = rows.filter((x) => x.request.status === 'rejected').map((x) => x.request.id);
  const why = new Map(
    await Promise.all(
      rejected.map(async (id) => [id, (await latestApproval(id))?.comment ?? null] as const),
    ),
  );
  return rows.map(({ request: r, projectNumber, mondayStatus, team }) => {
    const type = resolveWorkType(r.workType, readFormData(r.draft));
    return {
      id: r.id,
      title: r.title ?? 'Untitled request',
      type: type?.name ?? r.workType,
      status: r.status as RequestStatus,
      sentOn: r.submittedAt ? r.submittedAt.toISOString().slice(0, 10) : null,
      projectNumber: projectNumber ?? null,
      firstDraftOn: r.firstDraftOn,
      finalFilesOn: r.finalFilesOn,
      onMonday: mondayStatus === 'succeeded',
      teamStatus: team
        ? teamStatusForAssistant({
            phase: team.phase as TeamPhase,
            people: team.people,
            statusLabel: team.statusLabel,
            finalDeadline: team.finalDeadline,
            draftDue: team.draftDue,
            lastComment: team.lastComment ?? null,
            commentSummary: team.commentSummary,
          })
        : null,
      teamLine: team
        ? teamStatusLine({ phase: team.phase as TeamPhase, people: team.people })
        : null,
      waitingOnYou: team?.phase === 'waiting_on_you',
      teamSummary: team?.commentSummary ?? null,
      rejectedBecause: why.get(r.id) ?? null,
      ...(why.get(r.id) && { teamStatus: `not approved; the PM said: ${why.get(r.id)}` }),
    };
  });
}

/** Ids of the requests sent with this email, for reading their Monday state first. */
export async function trackedRequestIds(email: string) {
  const rows = await getDb()
    .select({ id: requests.id })
    .from(requests)
    .where(and(eq(requests.requesterEmail, email), ne(requests.status, 'draft')))
    .orderBy(desc(requests.submittedAt))
    .limit(50);
  return rows.map((r) => r.id);
}

export async function listStatusMessages(email: string) {
  return getDb()
    .select({ id: statusMessages.id, role: statusMessages.role, content: statusMessages.content })
    .from(statusMessages)
    .where(eq(statusMessages.email, email))
    .orderBy(asc(statusMessages.id))
    .limit(200);
}

/** Answers one question about the person's own requests and keeps both messages. */
export async function askStatus(
  email: string,
  question: string,
): Promise<{ ok: true; reply: string } | { ok: false; error: string }> {
  const db = getDb();
  const [today] = await db
    .select({ n: count() })
    .from(statusMessages)
    .where(
      and(
        eq(statusMessages.email, email),
        eq(statusMessages.role, 'user'),
        gt(statusMessages.createdAt, new Date(Date.now() - 86_400_000)),
      ),
    );
  if ((today?.n ?? 0) >= DAILY_LIMIT)
    return { ok: false, error: 'That’s a lot of questions for one day. Try again tomorrow.' };

  const ai = getAiClient();
  if (ai.isFake) return { ok: false, error: 'The assistant isn’t connected right now.' };

  await freshTeamStatus(await trackedRequestIds(email));
  const [tracked, history] = await Promise.all([
    listTrackedRequests(email),
    db
      .select({ role: statusMessages.role, content: statusMessages.content })
      .from(statusMessages)
      .where(eq(statusMessages.email, email))
      .orderBy(desc(statusMessages.id))
      .limit(HISTORY),
  ]);
  try {
    const res = await ai.structured({
      name: 'status_reply',
      instructions: statusInstructions({
        requesterEmail: email,
        today: todayInTexas(),
        requests: tracked,
      }),
      messages: [
        ...history
          .reverse()
          .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content })),
        { role: 'user', content: question },
      ],
      schema: statusReplySchema,
    });
    await logAiCall(res.usage, email, 'status_reply');
    await db.insert(statusMessages).values([
      { email, role: 'user', content: question },
      { email, role: 'assistant', content: res.data.reply },
    ]);
    return { ok: true, reply: res.data.reply };
  } catch (err) {
    console.error('status_reply failed', err);
    return { ok: false, error: 'The assistant didn’t answer. Try again.' };
  }
}
