import 'server-only';

import {
  buildBrief,
  resolveWorkType,
  lookupIds,
  statusInstructions,
  statusLookupSchema,
  statusReplySchema,
  type OtherRequest,
  plainSlackText,
  slackDigestLines,
  teamStatusForAssistant,
  teamStatusLine,
  type TeamPhase,
  todayInTexas,
  type RequestMode,
  type RequestStatus,
  type RequestStatusFacts,
  renamedOnBoard,
  type ItemWatch,
} from '@creative-hub/core';
import { schema } from '@creative-hub/db';
import { and, asc, count, desc, eq, gt, inArray, isNull, ne, type SQL } from 'drizzle-orm';

import { listDriveFiles, readSlackChannelPeople, readSlackMessage } from '@creative-hub/connectors';

import { getAiClient, logAiCall } from '../ai';
import { latestApproval } from '../approvals';
import { getApprovers } from '../approvers';
import { getBrands } from '../brands';
import { getDb } from '../db';
import { env } from '../env';
import { freshSlackDigest, freshTeamStatus } from '../jobs';
import { placesFromOperations, readFormData } from './data';

const {
  requests,
  projects,
  operations,
  statusMessages,
  teamStatuses,
  approvals,
  events,
  slackDigests,
} = schema;

/** Messages one person may send the status assistant per day. */
const DAILY_LIMIT = 30;
/** Earlier messages the assistant reads with each question. */
const HISTORY = 12;
/** Newest requests whose brief the assistant reads in full; older ones keep the short facts. */
const BRIEFS = 10;
const BRIEF_CHARS = 6000;

/** Setup steps in words, for the assistant. */
const STEP_NAMES: Record<string, string> = {
  'drive.folder': 'Drive folder',
  'monday.item': 'Monday item',
  'slack.channel': 'Slack channel',
};
const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : 'unknown date');

export interface TrackedRequest extends RequestStatusFacts {
  id: string;
  /** One line from the team's Monday item, e.g. "In production · with Florence". */
  teamLine: string | null;
  waitingOnYou: boolean;
  /** The team's last comment in one sentence. */
  teamSummary: string | null;
  /** The item's name on Monday when the team renamed it (without number and brand). */
  renamedTo: string | null;
  /** Time logged in the board's time tracker; null until the item is read. */
  timeTracked: { seconds: number; running: boolean } | null;
  /** Why it was not approved, when it wasn't. */
  rejectedBecause: string | null;
  /** Files of its Drive folder, once read (see `withDocuments`). */
  files?: { id: string; name: string }[];
}

/** Requests sent with this email (drafts left out), newest first, with what we know of each. */
export async function listTrackedRequests(email: string): Promise<TrackedRequest[]> {
  return loadTracked(
    and(eq(requests.requesterEmail, email), ne(requests.status, 'draft'))!,
    BRIEFS,
  );
}

/**
 * One request with everything we know of it, for its own page and chat. The caller has already
 * checked that the person may see it.
 */
export async function getTrackedRequest(requestId: string): Promise<TrackedRequest | null> {
  return (await loadTracked(eq(requests.id, requestId), 1))[0] ?? null;
}

/** `detailedCount`: how many of the newest get their brief, approval, setup steps and history. */
async function loadTracked(where: SQL, detailedCount: number): Promise<TrackedRequest[]> {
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
    .where(where)
    .orderBy(desc(requests.submittedAt))
    .limit(50);
  const rejected = rows.filter((x) => x.request.status === 'rejected').map((x) => x.request.id);
  const why = new Map(
    await Promise.all(
      rejected.map(async (id) => [id, (await latestApproval(id))?.comment ?? null] as const),
    ),
  );
  const ids = rows.map((x) => x.request.id);
  // Full detail only for the newest ones; see BRIEFS.
  const detailed = ids.slice(0, detailedCount);
  const [steps, decisions, history, brands, people] = await Promise.all([
    ids.length
      ? db
          .select({
            requestId: operations.requestId,
            operation: operations.operation,
            status: operations.status,
            externalId: operations.externalId,
            response: operations.response,
            error: operations.error,
          })
          .from(operations)
          .where(inArray(operations.requestId, ids))
      : [],
    detailed.length
      ? db
          .select()
          .from(approvals)
          .where(inArray(approvals.requestId, detailed))
          .orderBy(asc(approvals.decidedAt))
      : [],
    detailed.length
      ? db
          .select({
            requestId: events.requestId,
            from: events.fromStatus,
            to: events.toStatus,
            by: events.actorEmail,
            at: events.createdAt,
          })
          .from(events)
          .where(and(inArray(events.requestId, detailed), eq(events.type, 'request.transition')))
          .orderBy(asc(events.id))
      : [],
    getBrands(),
    getApprovers(),
  ]);
  const done = steps.filter((o) => o.status === 'succeeded');
  // The daily read of each project's Slack channel: what was said there and what is open.
  const digests = new Map(
    (detailed.length
      ? await db
          .select({
            requestId: slackDigests.requestId,
            summary: slackDigests.summary,
            open: slackDigests.open,
            checkedAt: slackDigests.checkedAt,
          })
          .from(slackDigests)
          .where(inArray(slackDigests.requestId, detailed))
      : []
    ).map((d) => [d.requestId, slackDigestLines(d)]),
  );
  const mondayAccountUrl = env().MONDAY_ACCOUNT_URL || undefined;
  return rows.map(({ request: r, projectNumber, mondayStatus, team }, index) => {
    const data = readFormData(r.draft);
    const type = resolveWorkType(r.workType, data);
    const places = placesFromOperations(
      done.filter((o) => o.requestId === r.id),
      mondayAccountUrl,
    );
    // The brief in words, so the assistant can say what was asked for and who signs it off.
    const brief =
      type && index < detailedCount
        ? buildBrief(type, r.mode as RequestMode, data, r.requesterEmail, brands, people)
            .flatMap((s) => s.rows)
            .filter((row) => row.value)
            .map((row) => `${row.label}: ${row.value.replaceAll('\n', ' / ')}`)
            .join('\n')
            .slice(0, BRIEF_CHARS)
        : null;
    const details =
      index < detailedCount
        ? [
            `kind of work: ${r.mode === 'update' ? 'update of an existing asset' : 'new work'}`,
            data.contact && `sent by: ${data.contact.name} (${data.contact.email})`,
            ...decisions
              .filter((d) => d.requestId === r.id)
              .map(
                (d) =>
                  `${d.decision} by ${d.approverEmail} on ${day(d.decidedAt)}${d.urgent ? ' (needed because the deadline was under 5 working days)' : ''}${d.comment ? `: "${d.comment}"` : ''}`,
              ),
            ...steps
              .filter((o) => o.requestId === r.id && STEP_NAMES[o.operation])
              .map(
                (o) =>
                  `setting up the ${STEP_NAMES[o.operation]}: ${o.status === 'succeeded' ? 'done' : o.status === 'failed' ? `failed${o.error ? ` (${o.error.slice(0, 200)})` : ''}` : 'in progress'}`,
              ),
            team?.groupTitle && `group on the team's board: ${team.groupTitle}`,
            ...watchLines(team?.watch),
            team?.draftDue && `draft due on the team's board: ${team.draftDue}`,
            team?.finalDeadline && `final deadline on the team's board: ${team.finalDeadline}`,
            team?.lastComment &&
              `last comment on the team's board, in full, by ${team.lastComment.author} on ${team.lastComment.at.slice(0, 10)}: "${team.lastComment.text.slice(0, 1200)}"`,
            ...(digests.get(r.id) ?? []),
            ...history
              .filter((h) => h.requestId === r.id)
              .map(
                (h) =>
                  `history: ${h.from ?? 'new'} → ${h.to} on ${day(h.at)}${h.by ? ` by ${h.by}` : ''}`,
              ),
          ].filter((line): line is string => !!line)
        : [];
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
      links: { monday: places.mondayUrl, drive: places.driveUrl, slack: places.slackUrl },
      brief,
      details,
      teamStatus: team
        ? teamStatusForAssistant({
            phase: team.phase as TeamPhase,
            people: team.people,
            statusLabel: team.statusLabel,
            finalDeadline: team.finalDeadline,
            draftDue: team.draftDue,
            timeTracked:
              team.timeTrackedSeconds === null
                ? null
                : { seconds: team.timeTrackedSeconds, running: team.timeRunning },
            lastComment: team.lastComment ?? null,
            commentSummary: team.commentSummary,
          })
        : null,
      timeTracked:
        team && team.timeTrackedSeconds !== null
          ? { seconds: team.timeTrackedSeconds, running: team.timeRunning }
          : null,
      teamLine: team
        ? teamStatusLine({
            phase: team.phase as TeamPhase,
            people: team.people,
            statusLabel: team.statusLabel,
          })
        : null,
      waitingOnYou: team?.phase === 'waiting_on_you',
      teamSummary: team?.commentSummary ?? null,
      renamedTo: renamedOnBoard(team?.itemName, r.title),
      rejectedBecause: why.get(r.id) ?? null,
      ...(why.get(r.id) && { teamStatus: `not approved; the PM said: ${why.get(r.id)}` }),
    };
  });
}

/**
 * What else the team's item says, as last read: its name, priority, the people in each role
 * and every step (subitem) with its status, so the assistant can answer about them.
 */
function watchLines(watch: Record<string, unknown> | null | undefined): string[] {
  if (!watch) return [];
  const w = watch as unknown as ItemWatch;
  const who = (list: string[] | undefined) => (list?.length ? list.join(', ') : 'nobody');
  return [
    w.name && `name of the item on the team's board: ${w.name}`,
    w.priority && `priority on the team's board: ${w.priority}`,
    `approver on the team's board: ${who(w.approver)}`,
    `owner on the team's board: ${who(w.owner)}`,
    `responsible on the team's board: ${who(w.responsible)}`,
    w.subitems?.length
      ? `steps (subitems) on the team's board, in order: ${w.subitems
          .map((st) => `${st.name}: ${st.status || 'no status'}`)
          .join('; ')}`
      : "steps (subitems) on the team's board: none",
  ].filter((line): line is string => !!line);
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

/** The thread of one request, or the person's general thread when no request is given. */
const inThread = (email: string, requestId?: string) =>
  and(
    eq(statusMessages.email, email),
    requestId ? eq(statusMessages.requestId, requestId) : isNull(statusMessages.requestId),
  );

export async function listStatusMessages(email: string, requestId?: string) {
  return getDb()
    .select({ id: statusMessages.id, role: statusMessages.role, content: statusMessages.content })
    .from(statusMessages)
    .where(inThread(email, requestId))
    .orderBy(asc(statusMessages.id))
    .limit(200);
}

/** The kickoff message does not change once posted, so it is read from Slack once. */
const kickoffs = new Map<string, string>();

/** The text of the message the app posted when it opened the project's Slack channel. */
async function kickoffText(requestId: string): Promise<string | null> {
  if (kickoffs.has(requestId)) return kickoffs.get(requestId)!;
  if (!process.env.SLACK_BOT_TOKEN) return null;
  try {
    const steps = await getDb()
      .select({ operation: operations.operation, externalId: operations.externalId })
      .from(operations)
      .where(
        and(
          eq(operations.requestId, requestId),
          inArray(operations.operation, ['slack.channel', 'slack.post']),
          eq(operations.status, 'succeeded'),
        ),
      );
    const channel = steps.find((s) => s.operation === 'slack.channel')?.externalId;
    const ts = steps.find((s) => s.operation === 'slack.post')?.externalId;
    if (!channel || !ts) return null;
    const message = await readSlackMessage(channel, ts);
    const text = message?.text ? plainSlackText(message.text, new Map()).slice(0, 2000) : '';
    if (!text) return null;
    kickoffs.set(requestId, text);
    return text;
  } catch (error) {
    console.error('kickoff message not read', error);
    return null;
  }
}

/**
 * Who is in the project's Slack channel, as a line for the assistant: the members right now
 * when the bot may read them, else the people the app invited when it opened the channel.
 */
async function channelPeopleLine(requestId: string): Promise<string | null> {
  if (!process.env.SLACK_BOT_TOKEN) return null;
  try {
    const steps = await getDb()
      .select({
        operation: operations.operation,
        externalId: operations.externalId,
        response: operations.response,
      })
      .from(operations)
      .where(
        and(
          eq(operations.requestId, requestId),
          inArray(operations.operation, ['slack.channel', 'slack.invite']),
          eq(operations.status, 'succeeded'),
        ),
      );
    const channel = steps.find((s) => s.operation === 'slack.channel')?.externalId;
    if (!channel) return null;
    const now = await readSlackChannelPeople(channel);
    if (now)
      return `people in the Slack channel right now (${now.length}): ${now.join(', ') || 'nobody'}`;
    const invited = steps.find((s) => s.operation === 'slack.invite')?.response?.invited;
    return Array.isArray(invited) && invited.length
      ? `people Creative Hub invited to the Slack channel when it opened it (${invited.length}; who joined or left since cannot be read): ${invited.join(', ')}`
      : null;
  } catch (error) {
    console.error('channel people not read', error);
    return null;
  }
}

/**
 * One request with everything an assistant may say about it: what `getTrackedRequest` knows,
 * the files in its Drive folder, who is in its Slack channel and the kickoff message the app
 * posted there, word for word. The caller has checked the person may see it. Shared by a
 * request's own chat and the project chat, so both know the same.
 */
export async function requestFactsFor(
  requestId: string,
  fileBase: FileBase = APP_FILES,
): Promise<TrackedRequest | null> {
  const found = await getTrackedRequest(requestId);
  if (!found) return null;
  const [r, kickoff, channelPeople] = await Promise.all([
    withDocuments(found, fileBase),
    kickoffText(requestId),
    channelPeopleLine(requestId),
  ]);
  if (kickoff || channelPeople)
    r.details = [
      ...(r.details ?? []),
      ...(channelPeople ? [channelPeople] : []),
      ...(kickoff
        ? [
            `the automatic kickoff message Creative Hub posted in the Slack channel, in full: "${kickoff}"`,
          ]
        : []),
    ];
  return r;
}

/**
 * Answers one question and keeps both messages. With `requestId` the chat is about that request
 * only (the caller has checked the person may see it); without, about all the person's requests.
 */
export async function askStatus(
  email: string,
  question: string,
  requestId?: string,
  /** Where file links point: the signed-in app or the guest status page (see `FileBase`). */
  fileBase: FileBase = APP_FILES,
): Promise<{ ok: true; reply: string } | { ok: false; error: string }> {
  const db = getDb();
  // One daily limit per person, across all their threads.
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

  // The Slack channels are read now too, not only once a day: this request's, or in the
  // general chat the person's newest requests (freshSlackDigest reads three at most).
  const ids = requestId ? [requestId] : await trackedRequestIds(email);
  await Promise.all([freshTeamStatus(ids), freshSlackDigest(ids)]);
  const [tracked, history, others] = await Promise.all([
    requestId
      ? requestFactsFor(requestId, fileBase).then((r) => (r ? [r] : []))
      : listTrackedRequests(email),
    db
      .select({ role: statusMessages.role, content: statusMessages.content })
      .from(statusMessages)
      .where(inThread(email, requestId))
      .orderBy(desc(statusMessages.id))
      .limit(HISTORY),
    requestId ? listOtherRequests(email, requestId) : [],
  ]);
  if (requestId && !tracked.length) return { ok: false, error: 'This request was not found.' };
  // Older answers may hold Drive links; the model copies what it sees, so it sees app links.
  const current = requestId ? tracked[0] : undefined;
  const toApp = (text: string) =>
    current?.files ? appFileLinks(text, current.id, current.files, fileBase) : text;
  const messages = [
    ...history
      .reverse()
      .map((m) => ({ role: m.role as 'user' | 'assistant', content: toApp(m.content) })),
    { role: 'user' as const, content: question },
  ];
  const base = {
    requesterEmail: email,
    today: todayInTexas(),
    requests: tracked,
    single: !!requestId,
    others,
  };
  try {
    let reply: string;
    if (!requestId) {
      const res = await ai.structured({
        name: 'status_reply',
        instructions: statusInstructions(base),
        messages,
        schema: statusReplySchema,
      });
      await logAiCall(res.usage, email, 'status_reply');
      reply = res.data.reply;
    } else {
      // A request's own chat: other requests are listed by name, and their details are only
      // loaded when the question needs them.
      const first = await ai.structured({
        name: 'status_reply',
        instructions: statusInstructions(base),
        messages,
        schema: statusLookupSchema,
      });
      await logAiCall(first.usage, email, 'status_reply');
      const wanted = lookupIds(
        first.data.lookup,
        others.map((o) => o.id),
      );
      if (!wanted.length) reply = first.data.reply;
      else {
        await freshTeamStatus(wanted);
        const lookedUp = await Promise.all(
          wanted.map(async (id) => {
            const r = await getTrackedRequest(id);
            return r && withDocuments(r, fileBase);
          }),
        );
        const second = await ai.structured({
          name: 'status_reply_lookup',
          instructions: statusInstructions({
            ...base,
            lookedUp: lookedUp.filter((r): r is TrackedRequest => !!r),
          }),
          messages,
          schema: statusReplySchema,
        });
        await logAiCall(second.usage, email, 'status_reply_lookup');
        reply = second.data.reply;
      }
    }
    if (!reply.trim()) throw new Error('empty status reply');
    reply = toApp(reply);
    await db.insert(statusMessages).values([
      { email, requestId: requestId ?? null, role: 'user', content: question },
      { email, requestId: requestId ?? null, role: 'assistant', content: reply },
    ]);
    return { ok: true, reply };
  } catch (err) {
    console.error('status_reply failed', err);
    return { ok: false, error: 'The assistant didn’t answer. Try again.' };
  }
}

/** The person's other sent requests, by name only: what a request's chat may look up. */
async function listOtherRequests(
  email: string,
  requestId: string,
): Promise<(OtherRequest & { id: string })[]> {
  const rows = await getDb()
    .select({ request: requests, projectNumber: projects.number })
    .from(requests)
    .leftJoin(projects, eq(projects.requestId, requests.id))
    .where(
      and(
        eq(requests.requesterEmail, email),
        ne(requests.status, 'draft'),
        ne(requests.id, requestId),
      ),
    )
    .orderBy(desc(requests.submittedAt))
    .limit(50);
  return rows.map(({ request: r, projectNumber }) => ({
    id: r.id,
    title: r.title ?? 'Untitled request',
    projectNumber: projectNumber ?? null,
    type: resolveWorkType(r.workType, readFormData(r.draft))?.name ?? r.workType,
    status: r.status as RequestStatus,
    sentOn: r.submittedAt ? r.submittedAt.toISOString().slice(0, 10) : null,
  }));
}

/**
 * The files in a request's Drive folder (brief, uploads), so its chat can list them with links.
 * Read only, on each question; left out when Drive is not connected or cannot be read.
 */
async function withDocuments(r: TrackedRequest, fileBase: FileBase): Promise<TrackedRequest> {
  const folderId = /\/folders\/([\w-]+)/.exec(r.links?.drive ?? '')?.[1];
  if (!folderId || !process.env.GOOGLE_SERVICE_ACCOUNT_JSON) return r;
  try {
    const files = await listDriveFiles(folderId);
    return {
      ...r,
      files: files.map((f) => ({ id: f.id, name: f.name })),
      documents: files.map((f) => ({
        name: f.name,
        // Through the app, so people without Drive access can open it too.
        url: requestFileUrl(r.id, f.id, f.name, fileBase),
        folder: f.folder,
        modified: f.modifiedTime?.slice(0, 10) ?? null,
      })),
    };
  } catch (error) {
    console.error('[status] could not list Drive files', error);
    return r;
  }
}

/**
 * Where a request's files are served: `/api/requests` for signed-in people, `/track` for guests
 * (their sign-in cookie is only sent there). Both routes use `serveRequestFile`.
 */
export type FileBase = '/api/requests' | '/track';
export const APP_FILES: FileBase = '/api/requests';
export const GUEST_FILES: FileBase = '/track';

/** Where one file of a request's Drive folder is served. */
export function requestFileUrl(
  requestId: string,
  fileId: string,
  name: string,
  base: FileBase = APP_FILES,
) {
  return `${base}/${requestId}/files/${fileId}/${encodeURIComponent(name)}`;
}

/** A link to one Drive file: drive.google.com/file/d/…, docs.google.com/document/d/…, open?id=… */
const DRIVE_FILE_LINK =
  /https:\/\/(?:drive|docs)\.google\.com\/(?:(?:file|document|spreadsheets|presentation)\/d\/|open\?id=)([\w-]+)[^\s)<>"]*/g;

/** Drive links to files of this request become links through the app; other links stay. */
export function appFileLinks(
  text: string,
  requestId: string,
  files: readonly { id: string; name: string }[],
  base: FileBase = APP_FILES,
) {
  return text.replace(DRIVE_FILE_LINK, (link, id: string) => {
    const file = files.find((f) => f.id === id);
    return file ? requestFileUrl(requestId, file.id, file.name, base) : link;
  });
}

/** A request's thread for its page, with Drive links of its files shown as the files. */
export async function listRequestMessages(
  email: string,
  requestId: string,
  driveUrl?: string,
  base: FileBase = APP_FILES,
) {
  const messages = await listStatusMessages(email, requestId);
  const folderId = /\/folders\/([\w-]+)/.exec(driveUrl ?? '')?.[1];
  // Only older answers have Drive links; the folder is read only then.
  if (!folderId || !process.env.GOOGLE_SERVICE_ACCOUNT_JSON) return messages;
  if (!messages.some((m) => /https:\/\/(drive|docs)\.google\.com\//.test(m.content)))
    return messages;
  try {
    const files = await listDriveFiles(folderId);
    return messages.map((m) => ({
      ...m,
      content: appFileLinks(m.content, requestId, files, base),
    }));
  } catch {
    return messages;
  }
}
