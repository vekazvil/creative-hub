import 'server-only';

import {
  buildBrief,
  noticeCheck,
  resolveWorkType,
  type RequestFormData,
  type RequestMode,
} from '@creative-hub/core';
import { schema } from '@creative-hub/db';
import { notifyRequestEvent } from '@creative-hub/jobs';
import { and, asc, count, desc, eq } from 'drizzle-orm';

import { getApprovers } from './approvers';
import { getBrands } from './brands';
import { getDb } from './db';
import { env } from './env';
import { processJobsAfterResponse } from './jobs';

const { requests, briefVersions, approvals, events, outbox } = schema;

/** Who may approve urgent requests: URGENT_APPROVERS, or anyone signed in when it is empty. */
export function urgentApprovers(): string[] {
  return (env().URGENT_APPROVERS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function canApprove(email: string) {
  const list = urgentApprovers();
  return list.length === 0 || list.includes(email.toLowerCase());
}

/** Counts what the list shows: a request without its sent brief cannot be decided on. */
export async function pendingApprovalCount() {
  const [row] = await getDb()
    .select({ n: count() })
    .from(requests)
    .innerJoin(
      briefVersions,
      and(
        eq(briefVersions.requestId, requests.id),
        eq(briefVersions.version, requests.currentBriefVersion),
      ),
    )
    .where(eq(requests.status, 'pending_approval'));
  return row?.n ?? 0;
}

/**
 * Urgent requests waiting for a decision, as cards for the approver's Home: closest final date
 * first. The same rows the Approvals page lists, without the brief.
 */
export async function listApprovalCards() {
  const rows = await getDb()
    .select({
      id: requests.id,
      title: requests.title,
      workType: requests.workType,
      mode: requests.mode,
      status: requests.status,
      brandCode: requests.brandCode,
      updatedAt: requests.updatedAt,
      submittedAt: requests.submittedAt,
      firstDraftOn: requests.firstDraftOn,
      finalFilesOn: requests.finalFilesOn,
      publicLinkId: requests.publicLinkId,
      requesterEmail: requests.requesterEmail,
      data: briefVersions.data,
    })
    .from(requests)
    .innerJoin(
      briefVersions,
      and(
        eq(briefVersions.requestId, requests.id),
        eq(briefVersions.version, requests.currentBriefVersion),
      ),
    )
    .where(eq(requests.status, 'pending_approval'))
    .orderBy(asc(requests.finalFilesOn), asc(requests.submittedAt))
    .limit(30);
  return rows.map(({ data, requesterEmail, ...row }) => ({
    ...row,
    from: (data as unknown as RequestFormData).contact?.name?.trim() || requesterEmail,
  }));
}

/** Urgent requests waiting for a decision, oldest first, with their brief as sent. */
export async function listPendingApprovals() {
  const db = getDb();
  const rows = await db
    .select({ request: requests, version: briefVersions })
    .from(requests)
    .innerJoin(
      briefVersions,
      and(
        eq(briefVersions.requestId, requests.id),
        eq(briefVersions.version, requests.currentBriefVersion),
      ),
    )
    .where(eq(requests.status, 'pending_approval'))
    .orderBy(asc(requests.submittedAt))
    .limit(100);
  const [brands, approvers] = await Promise.all([getBrands(), getApprovers()]);
  return rows.flatMap(({ request: r, version }) => {
    const data = version.data as unknown as RequestFormData;
    const type = resolveWorkType(r.workType, data);
    if (!type) return [];
    const notice = noticeCheck([r.firstDraftOn ?? undefined, r.finalFilesOn ?? undefined]);
    const requester = data.contact?.name
      ? `${data.contact.name} (${r.requesterEmail})`
      : r.requesterEmail;
    return [
      {
        id: r.id,
        title: r.title ?? 'Untitled request',
        typeName: type.name,
        brand: brands.find((b) => b.code === r.brandCode)?.name ?? null,
        requester,
        sentAt: r.submittedAt,
        firstDraftOn: r.firstDraftOn,
        finalFilesOn: r.finalFilesOn,
        workingDays: notice?.workingDays ?? null,
        brief: buildBrief(type, r.mode as RequestMode, data, requester, brands, approvers),
      },
    ];
  });
}

/**
 * Approve: the request goes on to the creative team (project number, Monday, Drive), like a
 * normal send. Reject: it stops here, with the comment for the requester.
 */
export async function decideApproval(opts: {
  requestId: string;
  approverEmail: string;
  decision: 'approved' | 'rejected';
  comment?: string;
}) {
  const { requestId, approverEmail, decision } = opts;
  const comment = opts.comment?.trim().slice(0, 2000) || null;
  const db = getDb();
  const done = await db.transaction(async (tx) => {
    const [r] = await tx
      .update(requests)
      .set({ status: decision })
      .where(and(eq(requests.id, requestId), eq(requests.status, 'pending_approval')))
      .returning({ id: requests.id, version: requests.currentBriefVersion });
    if (!r) return false; // already decided by someone else
    await tx.insert(approvals).values({
      requestId,
      briefVersion: r.version,
      decision,
      approverEmail,
      urgent: true,
      comment,
    });
    await tx.insert(events).values({
      requestId,
      actorEmail: approverEmail,
      type: 'request.transition',
      fromStatus: 'pending_approval',
      toStatus: decision,
      briefVersion: r.version,
      data: comment ? { comment } : {},
    });
    await notifyRequestEvent(
      tx,
      requestId,
      decision === 'approved'
        ? { kind: 'request.approved', briefVersion: r.version }
        : { kind: 'request.rejected', briefVersion: r.version, comment },
      approverEmail,
    );
    if (decision === 'approved') {
      await tx
        .insert(outbox)
        .values({ requestId, kind: 'project.create', payload: { briefVersion: r.version } });
    }
    return true;
  });
  if (done && decision === 'approved') processJobsAfterResponse();
  return done;
}

/** The latest decision on a request, for the requester's views. */
export async function latestApproval(requestId: string) {
  const [row] = await getDb()
    .select({
      decision: approvals.decision,
      comment: approvals.comment,
      by: approvals.approverEmail,
    })
    .from(approvals)
    .where(eq(approvals.requestId, requestId))
    .orderBy(desc(approvals.decidedAt))
    .limit(1);
  return row ?? null;
}
