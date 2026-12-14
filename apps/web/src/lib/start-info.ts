import 'server-only';

import {
  ensureDriveFolder,
  findDriveChild,
  getDriveFile,
  moveDriveFile,
} from '@creative-hub/connectors';
import {
  answerPmQuestions,
  buildSections,
  datesToDecide,
  F,
  formatDate,
  infoCompleteNotifications,
  infoDatesNotification,
  openItems,
  todayInTexas,
  updateStartInfo,
  waitingOnInfo,
  type FieldDef,
  type FieldValue,
  type RequestFormData,
  type StartInfo,
  type StartItem,
  type UploadedFileRef,
} from '@creative-hub/core';
import { schema } from '@creative-hub/db';
import {
  adminEmails,
  mondayDatesDecided,
  mondayInfoArrived,
  writeNotifications,
} from '@creative-hub/jobs';
import { and, eq, inArray } from 'drizzle-orm';
import { after } from 'next/server';
import { z } from 'zod';

import { urgentApprovers } from './approvals';
import { getDb } from './db';
import { reviseEmailDrafts } from './outbound-emails';
import { isAdmin } from './roles';
import type { withType } from './requests/data';
import { FORM_VERSION } from './requests/mutations';

const { requests, briefVersions, events, operations } = schema;

/*
 * A request sent with details still missing ("submit now, start later"): the requester fills
 * in what is open from the request's page, the board hears what arrived, and when all of it is
 * in the project manager decides on the new dates. Rules in core (`start-later.ts`).
 */

type Own = ReturnType<typeof withType>;

export const startInfoOf = (request: { startInfo: unknown }): StartInfo | null =>
  (request.startInfo ?? null) as StartInfo | null;

/** Whose request it is: only they fill in what is missing. */
export const ownsRequest = (
  request: { requesterEmail: string; submittedByEmail: string },
  email: string,
) =>
  [request.requesterEmail, request.submittedByEmail].some(
    (e) => e.toLowerCase() === email.toLowerCase(),
  );

const emailsIn = (value: FieldValue | undefined) =>
  [value ?? []].flat().flatMap((v) => (v.includes('@') ? [v.trim().toLowerCase()] : []));

/** Who decides on the suggested dates: the project's owners, the approvers, the admins. */
async function dateDeciders(data: RequestFormData): Promise<string[]> {
  return [
    ...new Set([
      ...emailsIn(data.values[F.owner]),
      ...urgentApprovers(),
      ...(await adminEmails(getDb())),
    ]),
  ];
}

export async function canDecideDates(data: RequestFormData, email: string): Promise<boolean> {
  const me = email.toLowerCase();
  return (
    emailsIn(data.values[F.owner]).includes(me) ||
    (urgentApprovers().length > 0 && urgentApprovers().includes(me)) ||
    (await isAdmin(email))
  );
}

/** An open item with the question it is the answer to, for the form on the request's page. */
export interface OpenStartField {
  item: StartItem;
  /** The question as the form asks it; none for a project manager's question (free text). */
  field?: FieldDef;
  value?: FieldValue;
}

/** The open items with their questions, in the order they were listed when the request was sent. */
export function openStartFields({ request, type, mode, data }: Own): OpenStartField[] {
  const sections = buildSections(type, mode, data);
  return openItems(startInfoOf(request)).map((item) => {
    if (item.kind !== 'field') return { item };
    const section = sections.find((s) => s.id === item.sectionId);
    const field = section?.fields.find((f) => f.id === item.fieldId);
    const value =
      section?.pieceIndex === undefined
        ? data.values[item.fieldId!]
        : data.pieces?.[section.pieceIndex]?.values[item.fieldId!];
    return { item, field, value };
  });
}

const answersSchema = z.object({
  /** By item id: the answer to a form question, or the text for a project manager's question. */
  answers: z
    .record(
      z.string().max(200),
      z.union([z.string().max(20_000), z.array(z.string().max(2_000)).max(100)]),
    )
    .refine((r) => Object.keys(r).length <= 60),
  uploads: z
    .array(
      z.object({
        id: z.string().max(200),
        name: z.string().max(255),
        parentId: z.string().max(200),
        fieldId: z.string().max(200),
        mimeType: z.string().max(200),
        size: z.number().int().nonnegative(),
      }),
    )
    .max(40)
    .optional(),
});

export type StartAnswers = z.infer<typeof answersSchema>;

/** The Monday item and board of a request's project, when it has one. */
async function mondayItemOf(requestId: string) {
  const [op] = await getDb()
    .select({ itemId: operations.externalId, response: operations.response })
    .from(operations)
    .where(
      and(
        eq(operations.requestId, requestId),
        eq(operations.operation, 'monday.item'),
        eq(operations.status, 'succeeded'),
      ),
    )
    .limit(1);
  const boardId =
    (op?.response as { boardId?: string } | null)?.boardId ?? process.env.MONDAY_BOARD_ID;
  return op?.itemId && boardId && process.env.MONDAY_API_TOKEN
    ? { itemId: op.itemId, boardId: String(boardId) }
    : null;
}

/**
 * Files added after sending are staged like a draft's: only ones that really are in this
 * request's staging folder are taken, then moved next to the brief in the project folder.
 */
async function lateUploads(requestId: string, refs: UploadedFileRef[]): Promise<UploadedFileRef[]> {
  const root = process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID;
  if (!refs.length || !root || !process.env.GOOGLE_SERVICE_ACCOUNT_JSON) return [];
  const uploadsRoot = await ensureDriveFolder('Creative Hub Uploads', root);
  const staging = await findDriveChild(uploadsRoot.id, `draft-${requestId}`);
  if (!staging) return [];
  const kept: UploadedFileRef[] = [];
  for (const ref of refs) {
    const file = await getDriveFile(ref.id).catch(() => null);
    if (file?.parents?.includes(staging.id)) kept.push({ ...ref, parentId: staging.id });
  }
  return kept;
}

async function moveToProject(requestId: string, refs: UploadedFileRef[]) {
  if (!refs.length) return;
  const [op] = await getDb()
    .select({ folderId: operations.externalId })
    .from(operations)
    .where(
      and(
        eq(operations.requestId, requestId),
        eq(operations.operation, 'drive.folder'),
        eq(operations.status, 'succeeded'),
      ),
    )
    .limit(1);
  if (!op?.folderId) return; // no project folder yet: the project's creation moves them
  const assets = await findDriveChild(op.folderId, 'Briefing and Assets');
  if (!assets) return;
  for (const ref of refs) await moveDriveFile(ref.id, assets.id);
}

/**
 * The requester's answers to what was missing. Only open items are taken, so nothing else in
 * the brief changes; each save is a new version of the brief (the sent one is never touched).
 * What follows on Monday and in notifications runs after the response.
 */
export async function saveStartAnswers(
  own: Own,
  user: { email: string; name: string },
  input: unknown,
) {
  const { request, type, mode } = own;
  const info = startInfoOf(request);
  if (!waitingOnInfo(info) || !ownsRequest(request, user.email))
    return { ok: false as const, error: 'There is nothing to fill in on this request.' };
  const parsed = answersSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: 'Check your answers and try again.' };

  const open = openStartFields(own);
  const sections = buildSections(type, mode, own.data);
  let data: RequestFormData = { ...own.data, values: { ...own.data.values } };
  const filled = (v: FieldValue | undefined) =>
    v !== undefined && (Array.isArray(v) ? v.length > 0 : v.trim().length > 0);
  const pmAnswers: Record<string, string> = {};
  for (const { item, field } of open) {
    const answer = parsed.data.answers[item.id];
    if (!filled(answer)) continue;
    if (item.kind === 'question') {
      if (typeof answer === 'string') pmAnswers[item.id.replace(/^pm:/, '')] = answer;
      continue;
    }
    if (!field) continue;
    const section = sections.find((s) => s.id === item.sectionId);
    if (section?.pieceIndex === undefined) data.values[field.id] = answer!;
    else {
      const pieces = [...(data.pieces ?? [])];
      const piece = pieces[section.pieceIndex];
      if (!piece) continue;
      pieces[section.pieceIndex] = { ...piece, values: { ...piece.values, [field.id]: answer! } };
      data = { ...data, pieces };
    }
  }
  if (Object.keys(pmAnswers).length) data = answerPmQuestions(data, pmAnswers);
  // Files: only for file questions that were open, and only files staged for this request.
  const fileFields = new Set(open.flatMap((o) => (o.field?.kind === 'file' ? [o.field.id] : [])));
  const added = await lateUploads(
    request.id,
    (parsed.data.uploads ?? []).filter(
      (u) => fileFields.has(u.fieldId) && !(data.uploads ?? []).some((have) => have.id === u.id),
    ),
  ).catch((error) => {
    console.error('[start info] late uploads not checked', error);
    return [] as UploadedFileRef[];
  });
  if (added.length) data = { ...data, uploads: [...(data.uploads ?? []), ...added] };

  const now = new Date();
  const next = updateStartInfo(info, type, mode, data, now, todayInTexas());
  const arrived = next.items.filter(
    (i) => i.doneAt && !info.items.find((was) => was.id === i.id)?.doneAt,
  );
  if (!arrived.length)
    return { ok: false as const, error: 'Add at least one of the missing details.' };

  const version = request.currentBriefVersion + 1;
  const saved = await getDb().transaction(async (tx) => {
    // Two saves at once: only the one that still sees the version it read goes through.
    const [row] = await tx
      .update(requests)
      .set({
        draft: data as unknown as Record<string, unknown>,
        currentBriefVersion: version,
        startInfo: next as unknown as Record<string, unknown>,
      })
      .where(
        and(
          eq(requests.id, request.id),
          eq(requests.currentBriefVersion, request.currentBriefVersion),
        ),
      )
      .returning({ id: requests.id });
    if (!row) return false;
    await tx.insert(briefVersions).values({
      requestId: request.id,
      version,
      formVersion: FORM_VERSION,
      data: data as unknown as Record<string, unknown>,
      createdByEmail: user.email,
    });
    await tx.insert(events).values({
      requestId: request.id,
      actorEmail: user.email,
      type: 'request.info',
      briefVersion: version,
      data: {
        arrived: arrived.map((i) => i.label),
        complete: !!next.completeAt,
        ...(next.suggestion && { suggestion: next.suggestion }),
      },
    });
    return true;
  });
  if (!saved)
    return { ok: false as const, error: 'The request changed meanwhile. Reload and try again.' };

  after(async () => {
    const title = request.title ?? 'a request';
    try {
      await moveToProject(request.id, added);
    } catch (error) {
      console.error('[start info] files not moved to the project folder', error);
    }
    try {
      const monday = await mondayItemOf(request.id);
      if (monday)
        await mondayInfoArrived({
          ...monday,
          arrived: arrived.map((i) => i.label),
          by: user.name || user.email,
          complete: !!next.completeAt,
          suggestion: next.suggestion,
        });
    } catch (error) {
      console.error('[start info] Monday not updated', error);
    }
    try {
      // Drafts asking for what has arrived meanwhile are withdrawn; nobody approves a stale ask.
      await reviseEmailDrafts(request.id, openItems(next));
    } catch (error) {
      console.error('[start info] email drafts not revised', error);
    }
    if (!next.completeAt) return;
    try {
      await writeNotifications(
        getDb(),
        infoCompleteNotifications({
          to: await dateDeciders(data),
          requestId: request.id,
          title,
          actorEmail: user.email,
          suggestion: next.suggestion,
        }),
      );
    } catch (error) {
      console.error('[start info] notifications failed', error);
    }
  });
  return { ok: true as const, left: openItems(next).length, complete: !!next.completeAt };
}

/**
 * The project manager's decision on the dates suggested when the info arrived late. Accepting
 * moves the request's dates (a new brief version) and the item's date columns on Monday;
 * nothing moves without this.
 */
export async function decideStartDates(
  own: Own,
  user: { email: string; name: string },
  accept: boolean,
) {
  const { request, data } = own;
  const info = startInfoOf(request);
  if (!info || !datesToDecide(info) || !info.suggestion)
    return { ok: false as const, error: 'There are no dates to decide on.' };
  if (!(await canDecideDates(data, user.email)))
    return { ok: false as const, error: 'Only the project’s owner or an approver decides this.' };
  const to = info.suggestion;
  const next: StartInfo = {
    ...info,
    decision: { accepted: accept, byEmail: user.email, at: new Date().toISOString() },
  };
  const moved: RequestFormData = accept
    ? {
        ...data,
        values: {
          ...data.values,
          ...(to.firstDraft && { [F.firstDraft]: to.firstDraft }),
          ...(to.finalFiles && { [F.finalFiles]: to.finalFiles }),
        },
      }
    : data;
  const version = request.currentBriefVersion + (accept ? 1 : 0);
  const saved = await getDb().transaction(async (tx) => {
    const [row] = await tx
      .update(requests)
      .set({
        startInfo: next as unknown as Record<string, unknown>,
        ...(accept && {
          draft: moved as unknown as Record<string, unknown>,
          currentBriefVersion: version,
          ...(to.firstDraft && { firstDraftOn: to.firstDraft }),
          ...(to.finalFiles && { finalFilesOn: to.finalFiles }),
        }),
      })
      .where(
        and(
          eq(requests.id, request.id),
          eq(requests.currentBriefVersion, request.currentBriefVersion),
        ),
      )
      .returning({ id: requests.id });
    if (!row) return false;
    if (accept)
      await tx.insert(briefVersions).values({
        requestId: request.id,
        version,
        formVersion: FORM_VERSION,
        data: moved as unknown as Record<string, unknown>,
        createdByEmail: user.email,
      });
    await tx.insert(events).values({
      requestId: request.id,
      actorEmail: user.email,
      type: 'request.dates',
      briefVersion: version,
      data: { accepted: accept, from: info.dates, to },
    });
    return true;
  });
  if (!saved)
    return { ok: false as const, error: 'The request changed meanwhile. Reload and try again.' };

  after(async () => {
    try {
      const monday = await mondayItemOf(request.id);
      if (monday)
        await mondayDatesDecided({
          ...monday,
          accepted: accept,
          by: user.name || user.email,
          from: info.dates,
          to,
        });
    } catch (error) {
      console.error('[start info] Monday dates not updated', error);
    }
    try {
      const dates = [
        to.firstDraft &&
          `First draft ${formatDate(accept ? to.firstDraft : (info.dates.firstDraft ?? to.firstDraft))}`,
        to.finalFiles &&
          `Final files ${formatDate(accept ? to.finalFiles : (info.dates.finalFiles ?? to.finalFiles))}`,
      ]
        .filter(Boolean)
        .join(' · ');
      await writeNotifications(
        getDb(),
        infoDatesNotification({
          to: request.requesterEmail,
          requestId: request.id,
          title: request.title ?? 'your request',
          actorEmail: user.email,
          accepted: accept,
          dates,
        }),
      );
    } catch (error) {
      console.error('[start info] notification failed', error);
    }
  });
  return { ok: true as const };
}

/** Requests of these ids still waiting on info, for a mark on their cards. */
export async function waitingOnInfoIds(ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const rows = await getDb()
    .select({ id: requests.id, startInfo: requests.startInfo })
    .from(requests)
    .where(inArray(requests.id, ids));
  return new Set(rows.filter((r) => waitingOnInfo(startInfoOf(r))).map((r) => r.id));
}
