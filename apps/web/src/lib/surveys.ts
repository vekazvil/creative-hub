import 'server-only';

import {
  F,
  resolveWorkType,
  surveyAnsweredNotifications,
  surveyEmail,
  surveyRequestedNotification,
  surveyUpdateHtml,
  type RequestFormData,
  type SurveyAnswer,
} from '@creative-hub/core';
import { createMondayUpdate } from '@creative-hub/connectors';
import { schema } from '@creative-hub/db';
import { adminEmails, writeNotifications } from '@creative-hub/jobs';
import { and, desc, eq, gt, inArray, isNull } from 'drizzle-orm';

import { getDb } from './db';
import { getEmailSender } from './email';
import { newToken } from './public-links';

const { projectSurveys, requests, briefVersions, teamStatuses, operations, users, events } = schema;

/**
 * Only work delivered this recently gets a survey, so turning the survey on does not write to
 * everyone whose project closed weeks ago.
 */
const DELIVERED_WITHIN_MS = 7 * 24 * 60 * 60 * 1000;

/** The survey at close is sent only when CLOSE_SURVEY is "true". */
export function closeSurveyOn() {
  return process.env.CLOSE_SURVEY === 'true';
}

const appUrl = () => (process.env.APP_URL || process.env.BETTER_AUTH_URL || '').replace(/\/$/, '');

const isEmail = (text: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text);

/**
 * Sends the survey for requests the team's board shows as delivered: once per request, to the
 * requester. An email that failed is tried again on the next read of the board.
 */
export async function sendCloseSurveys(requestIds: string[]) {
  if (!closeSurveyOn() || !requestIds.length || !appUrl()) return 0;
  const db = getDb();
  const delivered = await db
    .select({
      id: requests.id,
      requesterEmail: requests.requesterEmail,
      title: requests.title,
      requesterName: users.name,
      data: briefVersions.data,
    })
    .from(teamStatuses)
    .innerJoin(requests, eq(requests.id, teamStatuses.requestId))
    .innerJoin(
      briefVersions,
      and(eq(briefVersions.requestId, requests.id), eq(briefVersions.version, 1)),
    )
    .leftJoin(users, eq(users.email, requests.requesterEmail))
    .where(
      and(
        inArray(teamStatuses.requestId, requestIds.slice(0, 100)),
        eq(teamStatuses.phase, 'delivered'),
        gt(teamStatuses.closedAt, new Date(Date.now() - DELIVERED_WITHIN_MS)),
      ),
    );
  let sent = 0;
  for (const r of delivered) {
    const email = r.requesterEmail.trim().toLowerCase();
    if (!isEmail(email)) continue;
    await db
      .insert(projectSurveys)
      .values({ requestId: r.id, token: newToken(24), recipientEmail: email })
      .onConflictDoNothing({ target: projectSurveys.requestId });
    // Claimed before sending, so two reads of the board at once never send it twice.
    const [claimed] = await db
      .update(projectSurveys)
      .set({ sentAt: new Date() })
      .where(and(eq(projectSurveys.requestId, r.id), isNull(projectSurveys.sentAt)))
      .returning({ id: projectSurveys.id, token: projectSurveys.token });
    if (!claimed) continue;
    const contact = (r.data as unknown as RequestFormData).contact;
    const title = r.title || 'Your creative request';
    // In the app too, for a requester with an account: the bell opens the same survey.
    try {
      await writeNotifications(db, [
        surveyRequestedNotification({ email, requestId: r.id, title, token: claimed.token }),
      ]);
    } catch (error) {
      console.error('[survey] notification failed', error);
    }
    try {
      await getEmailSender().send(
        surveyEmail({
          to: { name: contact?.name || r.requesterName || null, email },
          title,
          link: `${appUrl()}/s/${claimed.token}`,
        }),
      );
      await db
        .insert(events)
        .values({ requestId: r.id, type: 'email.sent', data: { kind: 'survey', to: [email] } });
      sent++;
    } catch (error) {
      // Not sent after all: free it for the next read.
      await db
        .update(projectSurveys)
        .set({ sentAt: null })
        .where(eq(projectSurveys.id, claimed.id));
      console.error('[survey] email failed', error);
    }
  }
  return sent;
}

const TOKEN_RE = /^[A-Za-z0-9]{16,40}$/;

/** The survey behind /s/<token> with the name of its request, or null. */
export async function getSurvey(token: string) {
  if (!TOKEN_RE.test(token)) return null;
  const [row] = await getDb()
    .select({
      id: projectSurveys.id,
      answeredAt: projectSurveys.answeredAt,
      title: requests.title,
    })
    .from(projectSurveys)
    .innerJoin(requests, eq(requests.id, projectSurveys.requestId))
    .where(eq(projectSurveys.token, token))
    .limit(1);
  return row ? { ...row, title: row.title || 'Your creative request' } : null;
}

/** Saves the answers, once. Returns the request, or null when already answered or unknown. */
export async function answerSurvey(token: string, answer: SurveyAnswer) {
  if (!TOKEN_RE.test(token)) return null;
  const db = getDb();
  const [row] = await db
    .update(projectSurveys)
    .set({
      answeredAt: new Date(),
      delivered: answer.delivered,
      ease: answer.ease,
      improve: answer.improve || null,
    })
    .where(and(eq(projectSurveys.token, token), isNull(projectSurveys.answeredAt)))
    .returning({
      id: projectSurveys.id,
      requestId: projectSurveys.requestId,
      recipientEmail: projectSurveys.recipientEmail,
    });
  if (!row) return null;
  await db.insert(events).values({
    requestId: row.requestId,
    actorEmail: row.recipientEmail,
    type: 'survey.answered',
    data: { delivered: answer.delivered, ease: answer.ease },
  });
  // The admins hear in the app; a failure here never loses the answers.
  try {
    const [request] = await db
      .select({ title: requests.title })
      .from(requests)
      .where(eq(requests.id, row.requestId))
      .limit(1);
    await writeNotifications(
      db,
      surveyAnsweredNotifications({
        adminEmails: await adminEmails(db),
        requestId: row.requestId,
        title: request?.title || 'a creative request',
        from: row.recipientEmail,
        delivered: answer.delivered,
        ease: answer.ease,
      }),
    );
  } catch (error) {
    console.error('[survey] notification failed', error);
  }
  return row;
}

/**
 * Writes the answers as a comment on the project's Monday item, once. Without Monday or without
 * an item the answers stay in Creative Hub only.
 */
export async function postSurveyToMonday(surveyId: string) {
  if (!process.env.MONDAY_API_TOKEN) return false;
  const db = getDb();
  const [row] = await db
    .select({ survey: projectSurveys, itemId: operations.externalId })
    .from(projectSurveys)
    .innerJoin(
      operations,
      and(
        eq(operations.requestId, projectSurveys.requestId),
        eq(operations.operation, 'monday.item'),
        eq(operations.status, 'succeeded'),
      ),
    )
    .where(eq(projectSurveys.id, surveyId))
    .limit(1);
  const s = row?.survey;
  if (!row?.itemId || !s?.answeredAt || s.delivered === null || s.ease === null) return false;
  const [claimed] = await db
    .update(projectSurveys)
    .set({ mondayPostedAt: new Date() })
    .where(and(eq(projectSurveys.id, surveyId), isNull(projectSurveys.mondayPostedAt)))
    .returning({ id: projectSurveys.id });
  if (!claimed) return false;
  try {
    await createMondayUpdate(
      row.itemId,
      surveyUpdateHtml({
        from: s.recipientEmail,
        answer: { delivered: s.delivered, ease: s.ease, improve: s.improve ?? '' },
      }),
    );
    return true;
  } catch (error) {
    await db
      .update(projectSurveys)
      .set({ mondayPostedAt: null })
      .where(eq(projectSurveys.id, surveyId));
    console.error('[survey] Monday update failed', error);
    return false;
  }
}

/** Every survey sent, newest first, with its request: for the team's "Project feedback" page. */
export async function listSurveys() {
  const rows = await getDb()
    .select({
      id: projectSurveys.id,
      requestId: projectSurveys.requestId,
      recipientEmail: projectSurveys.recipientEmail,
      sentAt: projectSurveys.sentAt,
      answeredAt: projectSurveys.answeredAt,
      delivered: projectSurveys.delivered,
      ease: projectSurveys.ease,
      improve: projectSurveys.improve,
      title: requests.title,
      workType: requests.workType,
      data: briefVersions.data,
    })
    .from(projectSurveys)
    .innerJoin(requests, eq(requests.id, projectSurveys.requestId))
    .leftJoin(
      briefVersions,
      and(eq(briefVersions.requestId, requests.id), eq(briefVersions.version, 1)),
    )
    .orderBy(desc(projectSurveys.createdAt))
    .limit(1000);
  return rows.map(({ data, workType, ...r }) => {
    const brief = data as unknown as RequestFormData | null;
    const title =
      r.title || (typeof brief?.values[F.title] === 'string' ? brief.values[F.title] : '');
    return {
      ...r,
      title: (title as string) || 'Untitled request',
      typeName: (brief && resolveWorkType(workType, brief)?.name) || workType,
      sentAt: r.sentAt?.toISOString() ?? null,
      answeredAt: r.answeredAt?.toISOString() ?? null,
    };
  });
}
