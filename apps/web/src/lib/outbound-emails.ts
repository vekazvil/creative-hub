import 'server-only';

import { createMondayUpdate } from '@creative-hub/connectors';
import {
  brandCodes,
  contactEmailInstructions,
  contactEmailSchema,
  emailApprovalNotifications,
  emailApprovers,
  emailRecipients,
  findBrand,
  formatDate,
  normalizeContactEmail,
  openItems,
  plainContactEmail,
  readWorkflowPeople,
  resolveWorkType,
  WORKFLOW_PEOPLE_KEY,
  workflowNeededNotifications,
  workflowRoles,
  type RequestFormData,
  type StartInfo,
  type StartItem,
  type WorkflowPeople,
} from '@creative-hub/core';
import { schema } from '@creative-hub/db';
import { writeNotifications } from '@creative-hub/jobs';
import { and, desc, eq, inArray, lt, or } from 'drizzle-orm';
import { after } from 'next/server';
import { z } from 'zod';

import { getAiClient, logAiCall } from './ai';
import { getBrands } from './brands';
import { getDb } from './db';
import { getEmailSender } from './email';
import { agentEmailsOn, tailoredPlanOn } from './flags';
import { readFormData } from './requests/data';
import { isAdmin } from './roles';

const { outboundEmails, requests, events, operations, settings, users } = schema;

/*
 * Emails to a request's point of contact, written by the agent for what the team still needs
 * to start. Every one is a draft until the project's owner (or, without an owner, the fallback
 * approvers) approves it; only then is it sent, and written on the project's Monday item.
 * Rules in core (`contact-email.ts`).
 */

/** Finance, legal and the fallback email approvers, as the admins keep them. */
export async function getWorkflowPeople(): Promise<WorkflowPeople> {
  const [row] = await getDb()
    .select({ value: settings.value })
    .from(settings)
    .where(eq(settings.key, WORKFLOW_PEOPLE_KEY))
    .limit(1);
  return readWorkflowPeople(row?.value);
}

export async function saveWorkflowPeople(value: unknown, byEmail: string) {
  const clean = readWorkflowPeople(value);
  await getDb()
    .insert(settings)
    .values({ key: WORKFLOW_PEOPLE_KEY, value: clean, updatedByEmail: byEmail })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value: clean, updatedByEmail: byEmail, updatedAt: new Date() },
    });
  return clean;
}

/** A send that never finished (the server stopped mid-way) can be tried again after this. */
const SEND_LOST_MS = 10 * 60_000;
/** Drafts, failed sends, and sends that were started and never finished. */
const waiting = () =>
  or(
    inArray(outboundEmails.status, ['draft', 'failed']),
    and(
      eq(outboundEmails.status, 'sending'),
      lt(outboundEmails.updatedAt, new Date(Date.now() - SEND_LOST_MS)),
    ),
  );

const startInfo = (request: { startInfo: unknown }) =>
  (request.startInfo ?? null) as StartInfo | null;

/**
 * After a request is sent with details missing: one draft per point of contact, asking only for
 * what that person can provide. A contact who already has an email on this request gets no
 * second one, so it can run again safely. Does nothing unless AGENT_EMAILS is on.
 */
export async function draftContactEmails(requestId: string) {
  if (!agentEmailsOn()) return 0;
  const db = getDb();
  const [row] = await db
    .select({ request: requests, requesterName: users.name })
    .from(requests)
    .leftJoin(users, eq(users.email, requests.requesterEmail))
    .where(eq(requests.id, requestId))
    .limit(1);
  if (!row) return 0;
  const { request } = row;
  const items = openItems(startInfo(request));
  if (!items.length) return 0;
  const data = readFormData(request.draft);
  const had = new Set(
    (
      await db
        .select({ to: outboundEmails.toEmail })
        .from(outboundEmails)
        .where(eq(outboundEmails.requestId, requestId))
    ).map((r) => r.to),
  );
  const recipients = emailRecipients(data).filter((r) => !had.has(r.email));
  if (!recipients.length) return 0;

  const brands = await getBrands();
  const brandCode = request.brandCode ?? brandCodes(data.values.brand)[0];
  const title = request.title ?? 'a new project';
  const ai = getAiClient();
  const approvers = emailApprovers(data, await getWorkflowPeople());
  let drafted = 0;
  for (const recipient of recipients) {
    const facts = {
      recipient,
      items,
      project: title,
      typeName: request.workType,
      brand: (brandCode && findBrand(brands, brandCode)?.name) || null,
      requesterName: data.contact?.name || row.requesterName || request.requesterEmail,
      firstDraft: request.firstDraftOn ? formatDate(request.firstDraftOn) : null,
      finalFiles: request.finalFilesOn ? formatDate(request.finalFilesOn) : null,
    };
    let email = plainContactEmail(facts);
    if (!ai.isFake) {
      try {
        const res = await ai.structured({
          name: 'contact_email',
          instructions: contactEmailInstructions(facts),
          messages: [{ role: 'user', content: 'Write the email.' }],
          schema: contactEmailSchema,
        });
        await logAiCall(res.usage, 'system', 'contact_email', requestId);
        const normal = normalizeContactEmail(res.data, items);
        // Nothing on the list is this person's to answer: no email for them.
        if (!normal) continue;
        email = normal;
      } catch (error) {
        console.error('[emails] draft by AI failed, plain draft kept', error);
      }
    }
    const [saved] = await db
      .insert(outboundEmails)
      .values({
        requestId,
        toEmail: recipient.email,
        toName: recipient.name,
        subject: email.subject,
        body: email.body,
        items: email.asks,
      })
      .returning({ id: outboundEmails.id });
    if (!saved) continue;
    drafted++;
    await writeNotifications(
      db,
      emailApprovalNotifications({
        to: approvers,
        requestId,
        emailId: saved.id,
        title,
        recipient: recipient.name,
      }),
    );
  }
  return drafted;
}

/** Drafts that ask only for what has arrived meanwhile are withdrawn: nobody sends a stale ask. */
export async function reviseEmailDrafts(requestId: string, open: readonly StartItem[]) {
  const db = getDb();
  const stillOpen = new Set(open.map((i) => i.id));
  const drafts = await db
    .select({ id: outboundEmails.id, items: outboundEmails.items })
    .from(outboundEmails)
    .where(and(eq(outboundEmails.requestId, requestId), eq(outboundEmails.status, 'draft')));
  const stale = drafts.filter((d) => !d.items.some((id) => stillOpen.has(id))).map((d) => d.id);
  if (stale.length)
    await db
      .update(outboundEmails)
      .set({ status: 'withdrawn', updatedAt: new Date() })
      .where(and(inArray(outboundEmails.id, stale), eq(outboundEmails.status, 'draft')));
  return stale.length;
}

export interface EmailDraftView {
  id: string;
  requestId: string;
  requestTitle: string;
  toEmail: string;
  toName: string | null;
  subject: string;
  body: string;
  /** "draft", or "failed" when a send did not go through and can be tried again. */
  status: string;
  error: string | null;
  createdAt: Date;
}

async function mayApprove(
  data: RequestFormData,
  people: WorkflowPeople,
  email: string,
  admin: boolean,
) {
  return admin || emailApprovers(data, people).includes(email.toLowerCase());
}

/** The emails waiting for this person: their projects', the ownerless ones for the fallback people, all for admins. */
export async function listEmailDrafts(viewerEmail: string): Promise<EmailDraftView[]> {
  const db = getDb();
  const rows = await db
    .select({ email: outboundEmails, draft: requests.draft, title: requests.title })
    .from(outboundEmails)
    .innerJoin(requests, eq(requests.id, outboundEmails.requestId))
    .where(waiting())
    .orderBy(desc(outboundEmails.createdAt))
    .limit(100);
  if (!rows.length) return [];
  const [people, admin] = await Promise.all([getWorkflowPeople(), isAdmin(viewerEmail)]);
  const mine: EmailDraftView[] = [];
  for (const r of rows)
    if (await mayApprove(readFormData(r.draft), people, viewerEmail, admin))
      mine.push({
        id: r.email.id,
        requestId: r.email.requestId,
        requestTitle: r.title ?? 'Untitled',
        toEmail: r.email.toEmail,
        toName: r.email.toName,
        subject: r.email.subject,
        body: r.email.body,
        status: r.email.status,
        error: r.email.error,
        createdAt: r.email.createdAt,
      });
  return mine;
}

export async function pendingEmailCount(viewerEmail: string): Promise<number> {
  if (!agentEmailsOn()) return 0;
  return (await listEmailDrafts(viewerEmail)).length;
}

const decisionSchema = z.object({
  id: z.uuid(),
  decision: z.enum(['send', 'reject']),
  subject: z.string().trim().min(3).max(150),
  body: z.string().trim().min(20).max(3000),
});

const esc = (value: string) =>
  value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/**
 * Approve (with the text as the approver left it) or reject one draft. Approved: it is sent
 * right away, replies go to the approver, and the email is written on the project's Monday
 * item after the response. One person's decision wins; a second one finds nothing to decide.
 */
export async function decideEmail(user: { email: string; name: string }, input: unknown) {
  const parsed = decisionSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false as const, error: 'The email needs a subject and a message.' };
  const { id, decision, subject, body } = parsed.data;
  const db = getDb();
  const [row] = await db
    .select({ email: outboundEmails, draft: requests.draft })
    .from(outboundEmails)
    .innerJoin(requests, eq(requests.id, outboundEmails.requestId))
    .where(eq(outboundEmails.id, id))
    .limit(1);
  if (!row) return { ok: false as const, error: 'This email is gone.' };
  const [people, admin] = await Promise.all([getWorkflowPeople(), isAdmin(user.email)]);
  if (!(await mayApprove(readFormData(row.draft), people, user.email, admin)))
    return { ok: false as const, error: 'Only the project’s owner approves this email.' };

  // Claimed in one statement, so two people cannot both send it.
  const [claimed] = await db
    .update(outboundEmails)
    .set({
      status: decision === 'send' ? 'sending' : 'rejected',
      subject,
      body,
      decidedByEmail: user.email,
      decidedAt: new Date(),
      error: null,
      updatedAt: new Date(),
    })
    .where(and(eq(outboundEmails.id, id), waiting()))
    .returning({ id: outboundEmails.id });
  if (!claimed) return { ok: false as const, error: 'Someone already decided on this email.' };
  const requestId = row.email.requestId;
  if (decision === 'reject') {
    await db.insert(events).values({
      requestId,
      actorEmail: user.email,
      type: 'email.rejected',
      data: { emailId: id, to: row.email.toEmail },
    });
    return { ok: true as const, sent: false };
  }

  try {
    await getEmailSender().send({
      to: row.email.toEmail,
      subject,
      text: body,
      // Until replies can be received by the app, they go to the person who approved it.
      replyTo: user.email,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await db
      .update(outboundEmails)
      .set({ status: 'failed', error: message.slice(0, 500), updatedAt: new Date() })
      .where(eq(outboundEmails.id, id));
    return { ok: false as const, error: 'The email was not sent. Try again in a moment.' };
  }
  await db
    .update(outboundEmails)
    .set({ status: 'sent', sentAt: new Date(), updatedAt: new Date() })
    .where(eq(outboundEmails.id, id));
  await db.insert(events).values({
    requestId,
    actorEmail: user.email,
    type: 'email.sent',
    data: { kind: 'contact.followup', to: [row.email.toEmail], emailId: id, subject },
  });

  after(async () => {
    try {
      if (!process.env.MONDAY_API_TOKEN) return;
      const [op] = await db
        .select({ itemId: operations.externalId })
        .from(operations)
        .where(
          and(
            eq(operations.requestId, requestId),
            eq(operations.operation, 'monday.item'),
            eq(operations.status, 'succeeded'),
          ),
        )
        .limit(1);
      if (!op?.itemId) return;
      await createMondayUpdate(
        op.itemId,
        `<p><strong>Email sent to ${esc(row.email.toName ?? row.email.toEmail)}</strong> (${esc(row.email.toEmail)}), approved by ${esc(user.name || user.email)}.</p><p><strong>${esc(subject)}</strong></p><p>${esc(body).replaceAll('\n', '<br>')}</p><p>Replies go to ${esc(user.email)}. Sent by Creative Hub.</p>`,
      );
      await db
        .update(outboundEmails)
        .set({ mondayPostedAt: new Date() })
        .where(eq(outboundEmails.id, id));
    } catch (error) {
      console.error('[emails] not written on the Monday item', error);
    }
  });
  return { ok: true as const, sent: true };
}

/** The emails of one request, newest first, for its page. */
export async function listRequestEmails(requestId: string) {
  return getDb()
    .select({
      id: outboundEmails.id,
      toEmail: outboundEmails.toEmail,
      toName: outboundEmails.toName,
      subject: outboundEmails.subject,
      status: outboundEmails.status,
      sentAt: outboundEmails.sentAt,
      createdAt: outboundEmails.createdAt,
    })
    .from(outboundEmails)
    .where(eq(outboundEmails.requestId, requestId))
    .orderBy(desc(outboundEmails.createdAt));
}

const ROLE_TASK = { finance: 'Budget approval', legal: 'Legal review', packaging: 'Legal review' };
const appUrl = () => (process.env.APP_URL || process.env.BETTER_AUTH_URL || '').replace(/\/$/, '');

/**
 * Finance and legal hear that a project needs them: in the app when they have an account, and
 * by email, once per request. Only with TAILORED_PLAN, which is also what adds their tasks.
 */
export async function bringInWorkflowPeople(requestId: string, actorEmail: string | null) {
  if (!tailoredPlanOn()) return 0;
  const db = getDb();
  const [request] = await db.select().from(requests).where(eq(requests.id, requestId)).limit(1);
  if (!request || request.status === 'draft') return 0;
  const data = readFormData(request.draft);
  const type = resolveWorkType(request.workType, data);
  if (!type) return 0;
  const people = await getWorkflowPeople();
  const needed = workflowRoles(type, data).flatMap((role) => {
    const person = people[role];
    return person ? [{ ...person, task: ROLE_TASK[role] }] : [];
  });
  if (!needed.length) return 0;
  const [told] = await db
    .select({ id: events.id })
    .from(events)
    .where(and(eq(events.requestId, requestId), eq(events.type, 'workflow.needed')))
    .limit(1);
  if (told) return 0;
  const title = request.title ?? 'a new project';
  await writeNotifications(
    db,
    workflowNeededNotifications({ to: needed, requestId, title, actorEmail }),
  );
  const link = appUrl() ? `${appUrl()}/requests/${requestId}` : null;
  const sent: string[] = [];
  for (const person of needed) {
    try {
      await getEmailSender().send({
        to: person.email,
        subject: `${person.task} needed: ${title}`,
        text: `Hi ${person.name.split(/\s+/)[0]},\n\nA new creative project needs you: ${title}.\nYour part: ${person.task}.${link ? `\n\nThe brief: ${link}` : ''}\n\nVilore Foods creative team`,
      });
      sent.push(person.email);
    } catch (error) {
      console.error('[workflow] email not sent', error);
    }
  }
  await db.insert(events).values({
    requestId,
    actorEmail,
    type: 'workflow.needed',
    data: { people: needed.map((p) => ({ email: p.email, task: p.task })), emailed: sent },
  });
  return needed.length;
}

/** What follows a sent request, after the response: who is brought in and what is asked for. */
export function afterRequestSent(requestId: string, actorEmail: string | null) {
  after(async () => {
    try {
      await bringInWorkflowPeople(requestId, actorEmail);
    } catch (error) {
      console.error('[workflow] bringing people in failed', error);
    }
    try {
      await draftContactEmails(requestId);
    } catch (error) {
      console.error('[emails] drafting failed', error);
    }
  });
}
