import 'server-only';

import {
  brandCodes,
  projectBrandCode,
  buildSections,
  CUSTOM_TYPE_ID,
  customWorkType,
  F,
  getWorkType,
  missingFor,
  missingRequired,
  startInfoAtSend,
  noticeCheck,
  uncheckedAnswers,
  blockingPmQuestions,
  todayInTexas,
  withCoreSuggestions,
  type GeneratedForm,
  type Priority,
  type RequestFormData,
  type RequestMode,
  type WorkType,
} from '@creative-hub/core';
import { schema } from '@creative-hub/db';
import { notifyRequestEvent } from '@creative-hub/jobs';
import { eq, sql } from 'drizzle-orm';

import { getDb } from '../db';
import { processJobsAfterResponse } from '../jobs';
import { notifyAfterSend } from '../notify';
import { afterRequestSent } from '../outbound-emails';
import { emptyFormData } from './data';
import { prefillFromNotes } from './prefill';

const { requests, briefVersions, events, outbox } = schema;

/** Form version the answers are stored against. Bumped when work types change (gate 2). */
export const FORM_VERSION = 1;

/**
 * A new draft of one of our work types, or of a generated form (`form` given).
 * `via` records where it started: describe box, chat, public link.
 */
export async function insertDraft(opts: {
  email: string;
  typeId: string;
  mode: RequestMode;
  notes?: string;
  via?: string;
  form?: GeneratedForm;
  /** The public link it was started on. */
  publicLinkId?: string;
}) {
  const { email, mode, via, form, publicLinkId } = opts;
  const type = form ? customWorkType(form) : getWorkType(opts.typeId);
  if (!type) throw new Error('Unknown work type');
  const notes = opts.notes?.trim() || undefined;
  const draft = await prefillFromNotes(
    type,
    mode,
    { ...emptyFormData(type.id, notes), ...(form && { form }) },
    email,
  );
  return getDb().transaction(async (tx) => {
    const [row] = await tx
      .insert(requests)
      .values({
        requesterEmail: email,
        submittedByEmail: email,
        workType: form ? CUSTOM_TYPE_ID : type.id,
        mode,
        publicLinkId: publicLinkId ?? null,
        draft: draft as unknown as Record<string, unknown>,
        ...listColumns(draft),
      })
      .returning({ id: requests.id });
    await tx.insert(events).values({
      requestId: row!.id,
      actorEmail: email,
      type: 'request.created',
      toStatus: 'draft',
      data: {
        workType: form ? CUSTOM_TYPE_ID : type.id,
        mode,
        ...(via && { via }),
        ...(form && { generatedForm: { name: form.name, fields: form.fields.length } }),
      },
    });
    return row!.id;
  });
}

const PRIORITY: Record<string, Priority> = {
  Normal: 'normal',
  Urgent: 'urgent',
  Bomberazo: 'bomberazo',
};
const isoOrNull = (v: unknown) =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
const textOrNull = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** The fields we filter and sort by, copied into their own columns. */
function listColumns(data: RequestFormData) {
  const v = data.values;
  return {
    title: textOrNull(v[F.title]),
    brandCode: projectBrandCode(brandCodes(v[F.brand])),
    priority: PRIORITY[String(v[F.priority])] ?? 'normal',
    firstDraftOn: isoOrNull(v[F.firstDraft]),
    finalFilesOn: isoOrNull(v[F.finalFiles]),
  };
}

/** Autosave. Also copies the fields we filter and sort by into their own columns. */
export async function writeDraft(id: string, data: RequestFormData) {
  await getDb()
    .update(requests)
    .set({ draft: data as unknown as Record<string, unknown>, ...listColumns(data) })
    .where(eq(requests.id, id));
}

/**
 * Writes one server-owned key of the draft (the agents' results, the merch list) without touching the rest, so
 * two agents finishing at the same time can't overwrite each other or the requester's answers.
 */
export async function writeDraftKey(id: string, key: 'assist' | 'pm' | 'merch', value: unknown) {
  await getDb()
    .update(requests)
    .set({
      draft: sql`jsonb_set(${requests.draft}, ${`{${key}}`}::text[], ${JSON.stringify(value)}::jsonb)`,
    })
    .where(eq(requests.id, id));
}

/**
 * Turns a complete draft into brief version 1. Under 5 working days it waits for approval,
 * otherwise the project creation job is queued. An admin's own request never waits: with
 * `skipApproval` an urgent one goes straight to the team, and the event says why.
 */
export async function submitDraft(
  r: {
    request: (typeof requests)['$inferSelect'];
    type: WorkType;
    mode: RequestMode;
    data: RequestFormData;
  },
  actorEmail: string,
  /** For a public link: the person who gave their email becomes requester and sender. */
  opts: {
    requesterEmail?: string;
    skipApproval?: boolean;
    /** Submit now, start later: details needed only to start may follow after sending. */
    startLater?: boolean;
  } = {},
) {
  const { request, type, mode } = r;
  // Every project gets a Slack channel. Requests sent while it was a choice keep `false`.
  // Priority, creative freedom and language left empty take the suggestion, as on the form.
  const data: RequestFormData = withCoreSuggestions(
    { ...r.data, slackChannel: true },
    type,
    mode,
    todayInTexas(),
  );
  const sections = buildSections(type, mode, data);
  const missing = opts.startLater
    ? missingFor(sections, data, 'send')
    : missingRequired(sections, data);
  const unchecked = uncheckedAnswers(data);
  // With "start later" the project manager's questions become items the team waits on.
  const pmOpen = opts.startLater ? [] : blockingPmQuestions(data);
  const startInfo = opts.startLater ? startInfoAtSend(type, mode, data, todayInTexas()) : null;
  if (missing.length > 0 || unchecked.length > 0 || pmOpen.length > 0) {
    return {
      ok: false as const,
      missing: [...missing.map((m) => m.label), ...pmOpen.map((q) => q.question)],
      unchecked: unchecked.length,
    };
  }

  const notice = noticeCheck([
    request.firstDraftOn ?? undefined,
    request.finalFilesOn ?? undefined,
  ]);
  const skipped = (notice?.urgent ?? false) && !!opts.skipApproval;
  // From here on "urgent" means: waits for an approver.
  const urgent = (notice?.urgent ?? false) && !skipped;
  const nextStatus = urgent ? 'pending_approval' : 'submitted';

  await getDb().transaction(async (tx) => {
    await tx.insert(briefVersions).values({
      requestId: request.id,
      version: 1,
      formVersion: FORM_VERSION,
      data: data as unknown as Record<string, unknown>,
      createdByEmail: actorEmail,
    });
    await tx
      .update(requests)
      .set({
        status: nextStatus,
        currentBriefVersion: 1,
        submittedAt: new Date(),
        draft: data as unknown as Record<string, unknown>,
        ...(startInfo && { startInfo: startInfo as unknown as Record<string, unknown> }),
        ...(opts.requesterEmail && {
          requesterEmail: opts.requesterEmail,
          submittedByEmail: opts.requesterEmail,
        }),
      })
      .where(eq(requests.id, request.id));
    await tx.insert(events).values({
      requestId: request.id,
      actorEmail,
      type: 'request.transition',
      fromStatus: 'draft',
      toStatus: nextStatus,
      briefVersion: 1,
      data: notice
        ? {
            workingDays: notice.workingDays,
            deadline: notice.deadline,
            ...(skipped && { approvalSkipped: 'admin' }),
            ...(startInfo && { waitingOn: startInfo.items.map((i) => i.label) }),
          }
        : startInfo
          ? { waitingOn: startInfo.items.map((i) => i.label) }
          : {},
    });
    // In-app notifications, with the change they tell: the person involved and the link's
    // owner hear it was sent; for an urgent one the approvers hear it waits for them.
    await notifyRequestEvent(tx, request.id, { kind: 'request.sent' }, actorEmail);
    if (urgent)
      await notifyRequestEvent(
        tx,
        request.id,
        { kind: 'approval.needed', workingDays: notice?.workingDays ?? null },
        actorEmail,
      );
    // Urgent requests wait for approval; the creation job is queued once approved (task 3.5).
    if (!urgent) {
      await tx
        .insert(outbox)
        .values({ requestId: request.id, kind: 'project.create', payload: { briefVersion: 1 } });
    }
  });
  if (!urgent) processJobsAfterResponse();
  notifyAfterSend(request.id, urgent && notice ? { workingDays: notice.workingDays } : null);
  afterRequestSent(request.id, actorEmail);
  return { ok: true as const, waiting: startInfo?.items.length ?? 0 };
}
