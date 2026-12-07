'use server';

import { randomUUID } from 'node:crypto';

import { createDriveUploadSession } from '@creative-hub/connectors';
import { schema } from '@creative-hub/db';
import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { z } from 'zod';

import { getDb } from '@/lib/db';
import {
  FEEDBACK_MAX_FILE_BYTES,
  FEEDBACK_MAX_FILES,
  FEEDBACK_MAX_MESSAGE,
  FEEDBACK_TYPES,
  type FeedbackAttachment,
  type FeedbackStatus,
} from '@/lib/feedback';
import {
  feedbackEnabled,
  feedbackFilesOn,
  feedbackFolderId,
  ownerPrefix,
  ownsFeedbackFile,
  safeName,
  sendFeedbackEmail,
} from '@/lib/feedback-server';
import { requireAdmin, roleOf } from '@/lib/roles';
import { getSession } from '@/lib/session';

const { feedback } = schema;

const ticketSchema = z.object({
  filename: z.string().trim().min(1).max(200),
  contentType: z.string().refine((t) => FEEDBACK_TYPES.includes(t), 'Images and video only.'),
  size: z
    .number()
    .int()
    .positive()
    .max(FEEDBACK_MAX_FILE_BYTES, 'That file is over the 50 MB limit.'),
});

export type UploadTicket = { ok: true; url: string } | { ok: false; error: string };

/**
 * For a large attachment (a video): opens an upload on Google Drive the browser sends the bytes
 * to directly. The server names the file, with the reporter's id in front, so ownership is
 * settled here.
 */
export async function createFeedbackUpload(input: {
  filename: string;
  contentType: string;
  size: number;
}): Promise<UploadTicket> {
  if (!feedbackEnabled() || !feedbackFilesOn())
    return { ok: false, error: 'Attachments are not set up here.' };
  const session = await getSession();
  if (!session) return { ok: false, error: 'Please sign in again.' };
  const parsed = ticketSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Unsupported file.' };
  const h = await headers();
  const origin = h.get('origin') ?? `https://${h.get('host')}`;
  try {
    const url = await createDriveUploadSession({
      name: `${ownerPrefix(session.user.id)}${randomUUID().slice(0, 8)}-${safeName(parsed.data.filename) || 'upload'}`,
      mimeType: parsed.data.contentType,
      parentId: await feedbackFolderId(),
      size: parsed.data.size,
      origin,
    });
    return { ok: true, url };
  } catch (error) {
    console.error('[feedback] upload session failed', error);
    return { ok: false, error: 'Could not prepare the upload. Please retry.' };
  }
}

const attachmentSchema = z.object({
  fileId: z.string().min(1).max(200),
  filename: z.string().min(1).max(200),
  contentType: z.string().min(1).max(120),
  size: z.number().int().nonnegative().max(FEEDBACK_MAX_FILE_BYTES),
  kind: z.enum(['image', 'video']),
});

const feedbackSchema = z.object({
  name: z.string().trim().min(1, 'Add your name.').max(120),
  email: z.email('Enter a valid email.'),
  message: z.string().trim().min(5, 'Tell us a bit more.').max(FEEDBACK_MAX_MESSAGE),
  pageUrl: z.string().trim().max(2000).nullable().optional(),
  pagePath: z.string().trim().max(500).nullable().optional(),
  context: z
    .object({
      viewport: z.string().max(40).optional(),
      screen: z.string().max(40).optional(),
      userAgent: z.string().max(400).optional(),
      language: z.string().max(20).optional(),
      theme: z.string().max(20).optional(),
      section: z.string().max(120).optional(),
    })
    .optional(),
  attachments: z.array(attachmentSchema).max(FEEDBACK_MAX_FILES).optional(),
});

export type FeedbackInput = z.input<typeof feedbackSchema>;
export type FeedbackResult = { ok: true } | { ok: false; error: string };

/**
 * Stores one report and mails it on. The row is written first, so a mail outage costs the
 * mail, not the report: the failure is kept on the row and the admin list still shows it.
 */
export async function submitFeedback(input: FeedbackInput): Promise<FeedbackResult> {
  if (!feedbackEnabled()) return { ok: false, error: 'Feedback is not enabled here.' };
  const session = await getSession();
  if (!session) return { ok: false, error: 'Please sign in again.' };
  const parsed = feedbackSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Please check the form.' };
  const data = parsed.data;
  const attachments = (data.attachments ?? []) as FeedbackAttachment[];
  // A hand-made request must not attach someone else's file, or a file from elsewhere on Drive.
  for (const a of attachments)
    if (!(await ownsFeedbackFile(a.fileId, session.user.id)))
      return { ok: false, error: 'An attachment does not belong to this session.' };

  const context = {
    ...data.context,
    role: await roleOf(session.user.email),
    ...(process.env.VERCEL_GIT_COMMIT_SHA && {
      deployment: process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7),
    }),
  };
  const [row] = await getDb()
    .insert(feedback)
    .values({
      userEmail: session.user.email,
      name: data.name,
      email: data.email,
      message: data.message,
      pageUrl: data.pageUrl ?? null,
      pagePath: data.pagePath ?? null,
      context,
      attachments,
    })
    .returning({ id: feedback.id });
  if (!row) return { ok: false, error: 'Could not save your feedback. Please retry.' };

  const sent = await sendFeedbackEmail({
    name: data.name,
    email: data.email,
    message: data.message,
    pageUrl: data.pageUrl ?? null,
    pagePath: data.pagePath ?? null,
    context,
    attachments,
  });
  await getDb()
    .update(feedback)
    .set(sent.ok ? { emailSentAt: new Date(), emailError: null } : { emailError: sent.error })
    .where(eq(feedback.id, row.id));
  if (!sent.ok) console.error('[feedback] email failed:', sent.error);

  revalidatePath('/feedback');
  // The report is stored either way: the reporter is not asked to send it again.
  return { ok: true };
}

/** Triage from the admin list. */
export async function setFeedbackStatus(
  id: string,
  status: FeedbackStatus,
): Promise<FeedbackResult> {
  const { user } = await requireAdmin();
  const next = z.enum(['new', 'in_progress', 'done']).parse(status);
  await getDb()
    .update(feedback)
    .set({
      status: next,
      handledByEmail: next === 'new' ? null : user.email,
      handledAt: next === 'new' ? null : new Date(),
    })
    .where(eq(feedback.id, z.uuid().parse(id)));
  revalidatePath('/feedback');
  return { ok: true };
}
