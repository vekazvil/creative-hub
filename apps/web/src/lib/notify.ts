import 'server-only';

import {
  approvalNeededEmail,
  brandCodes,
  F,
  findBrand,
  formatDate,
  involvedEmail,
  involvedEmailsDue,
  involvedPerson,
  reporterEmail,
  resolveWorkType,
  type InvolvedEmailKind,
  type RequestFormData,
} from '@creative-hub/core';
import { schema } from '@creative-hub/db';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { after } from 'next/server';

import { urgentApprovers } from './approvals';
import { getApprovers } from './approvers';
import { getBrands } from './brands';
import { getDb } from './db';
import { getEmailSender } from './email';
import { reporterOfLink } from './public-links';
import { sendCloseSurveys } from './surveys';

const { requests, briefVersions, events, teamStatuses, users } = schema;

/** Every email the tool sends about a request is recorded, so none goes twice. */
const EMAIL_EVENT = 'email.sent';

const appUrl = () => (process.env.APP_URL || process.env.BETTER_AUTH_URL || '').replace(/\/$/, '');

async function alreadySent(requestId: string, kind: string) {
  const [row] = await getDb()
    .select({ id: events.id })
    .from(events)
    .where(
      and(
        eq(events.requestId, requestId),
        eq(events.type, EMAIL_EVENT),
        sql`${events.data}->>'kind' = ${kind}`,
      ),
    )
    .limit(1);
  return !!row;
}

async function record(requestId: string, kind: string, to: string[]) {
  await getDb().insert(events).values({ requestId, type: EMAIL_EVENT, data: { kind, to } });
}

/** What the emails say about a request: its sent brief, type, brand and who asked. */
async function requestFacts(requestId: string) {
  const db = getDb();
  const [row] = await db
    .select({ request: requests, data: briefVersions.data, requesterName: users.name })
    .from(requests)
    .innerJoin(
      briefVersions,
      and(eq(briefVersions.requestId, requests.id), eq(briefVersions.version, 1)),
    )
    .leftJoin(users, eq(users.email, requests.requesterEmail))
    .where(eq(requests.id, requestId))
    .limit(1);
  if (!row) return null;
  const data = row.data as unknown as RequestFormData;
  const [brands, people] = await Promise.all([getBrands(), getApprovers()]);
  const brandCode = row.request.brandCode ?? brandCodes(data.values.brand)[0];
  const brand = brandCode ? findBrand(brands, brandCode) : undefined;
  const title = typeof data.values[F.title] === 'string' ? (data.values[F.title] as string) : '';
  const date = (v: string | null) => (v ? formatDate(v) : null);
  return {
    request: row.request,
    involved: involvedPerson(data.values[F.contact], people),
    requester: data.contact?.name || row.requesterName || row.request.requesterEmail,
    title: title || 'Creative request',
    typeName: resolveWorkType(row.request.workType, data)?.name ?? row.request.workType,
    brand: brand?.name ?? null,
    firstDraft: date(row.request.firstDraftOn),
    finalFiles: date(row.request.finalFilesOn),
    link: appUrl() ? `${appUrl()}/requests/${requestId}` : null,
  };
}

async function sendInvolved(requestId: string, kind: InvolvedEmailKind) {
  if (await alreadySent(requestId, `involved.${kind}`)) return;
  const facts = await requestFacts(requestId);
  if (!facts?.involved) return;
  // The requester knows already; naming yourself gets you no email.
  if (facts.involved.email === facts.request.requesterEmail.toLowerCase()) return;
  await getEmailSender().send(involvedEmail(kind, { ...facts, to: facts.involved }));
  await record(requestId, `involved.${kind}`, [facts.involved.email]);
}

/** The same moments for the reporter the public link was made for, if the request came that way. */
async function sendReporter(requestId: string, kind: InvolvedEmailKind) {
  if (await alreadySent(requestId, `reporter.${kind}`)) return;
  const facts = await requestFacts(requestId);
  if (!facts?.request.publicLinkId) return;
  const reporter = await reporterOfLink(facts.request.publicLinkId);
  if (!reporter) return;
  // The link's owner or the person involved already hear about it.
  const email = reporter.email.toLowerCase();
  if (email === facts.request.requesterEmail.toLowerCase() || email === facts.involved?.email)
    return;
  const [owner] = await getDb()
    .select({ name: users.name })
    .from(users)
    .where(eq(users.email, facts.request.requesterEmail))
    .limit(1);
  await getEmailSender().send(
    reporterEmail(kind, {
      ...facts,
      to: { name: reporter.name, email },
      linkOwner: owner?.name || 'the creative team',
    }),
  );
  await record(requestId, `reporter.${kind}`, [email]);
}

async function sendApprovalNeeded(requestId: string, workingDays: number | null) {
  if (await alreadySent(requestId, 'approval.needed')) return;
  const to = urgentApprovers();
  // Without URGENT_APPROVERS everyone may approve: there is nobody in particular to email.
  if (!to.length) return;
  const facts = await requestFacts(requestId);
  if (!facts) return;
  const sender = getEmailSender();
  for (const email of to)
    await sender.send(
      approvalNeededEmail({
        to: email,
        requester: facts.requester,
        title: facts.title,
        typeName: facts.typeName,
        finalFiles: facts.finalFiles,
        workingDays,
        link: appUrl() ? `${appUrl()}/approvals` : null,
      }),
    );
  await record(requestId, 'approval.needed', to);
}

/**
 * After Send, once the response is out: the person involved hears about the request and, for an
 * urgent one, the approvers get an email to decide.
 */
export function notifyAfterSend(requestId: string, urgent: { workingDays: number } | null) {
  after(async () => {
    try {
      await sendInvolved(requestId, 'sent');
      await sendReporter(requestId, 'sent');
      if (urgent) await sendApprovalNeeded(requestId, urgent.workingDays);
    } catch (error) {
      console.error('[notify] emails after send failed', error);
    }
  });
}

/**
 * "Draft ready" and "approved" for the person involved and the reporter, from the team's Monday status as last
 * read. Only requests whose "sent" email went out (sent since these emails exist), so finished
 * older requests do not email anyone. Also sends the survey at close for delivered work.
 */
export async function notifyFromTeamStatus(requestIds: string[]) {
  if (!requestIds.length) return;
  // Delivered work: the requester gets the short survey (only when CLOSE_SURVEY is on).
  try {
    await sendCloseSurveys(requestIds);
  } catch (error) {
    console.error('[notify] close survey failed', error);
  }
  const db = getDb();
  const rows = await db
    .select({
      requestId: teamStatuses.requestId,
      statusLabel: teamStatuses.statusLabel,
      phase: teamStatuses.phase,
    })
    .from(teamStatuses)
    .where(inArray(teamStatuses.requestId, requestIds.slice(0, 100)));
  for (const row of rows) {
    const due = involvedEmailsDue(row);
    if (!due.length) continue;
    // Each only after its "sent" email went out, so older finished requests email nobody.
    for (const [who, send] of [
      ['involved', sendInvolved],
      ['reporter', sendReporter],
    ] as const) {
      if (!(await alreadySent(row.requestId, `${who}.sent`))) continue;
      for (const kind of due) {
        try {
          await send(row.requestId, kind);
        } catch (error) {
          console.error('[notify] status email failed', error);
        }
      }
    }
  }
}
