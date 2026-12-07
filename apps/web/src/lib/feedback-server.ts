import 'server-only';

import { ensureDriveFolder, getDriveFile } from '@creative-hub/connectors';
import { schema } from '@creative-hub/db';
import { desc, eq } from 'drizzle-orm';

import { getDb } from './db';
import { getEmailSender } from './email';
import {
  formatBytes,
  type FeedbackAttachment,
  type FeedbackContext,
  type FeedbackRow,
  type FeedbackStatus,
} from './feedback';

const { feedback } = schema;

/** The button shows on every signed-in page unless FEEDBACK_ENABLED is "false". */
export function feedbackEnabled() {
  return process.env.FEEDBACK_ENABLED !== 'false';
}

/** Attachments need Google Drive; without it the form takes the message only. */
export function feedbackFilesOn() {
  return !!(
    process.env.GOOGLE_SERVICE_ACCOUNT_JSON &&
    (process.env.FEEDBACK_DRIVE_FOLDER_ID || process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID)
  );
}

let folderId: string | undefined;

/** The folder the attachments go to: FEEDBACK_DRIVE_FOLDER_ID, else "Creative Hub feedback". */
export async function feedbackFolderId() {
  if (folderId) return folderId;
  folderId =
    process.env.FEEDBACK_DRIVE_FOLDER_ID ||
    (await ensureDriveFolder('Creative Hub feedback', process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID!)).id;
  return folderId;
}

export const safeName = (name: string) => name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100);

/** Files are named "<user id>-<random>-<name>", so a report can only attach its sender's files. */
export const ownerPrefix = (userId: string) => `${userId}-`;

/** True when the Drive file sits in the feedback folder and was uploaded by this user. */
export async function ownsFeedbackFile(fileId: string, userId: string) {
  try {
    const file = await getDriveFile(fileId);
    return (
      !!file.parents?.includes(await feedbackFolderId()) &&
      file.name.startsWith(ownerPrefix(userId))
    );
  } catch {
    return false;
  }
}

function recipients(): string[] {
  return (process.env.FEEDBACK_TO ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

const appUrl = () => (process.env.APP_URL || process.env.BETTER_AUTH_URL || '').replace(/\/$/, '');

/** Mails one report. Never throws: the row is saved already, a mail problem is kept on it. */
export async function sendFeedbackEmail(input: {
  name: string;
  email: string;
  message: string;
  pageUrl: string | null;
  pagePath: string | null;
  context: FeedbackContext;
  attachments: FeedbackAttachment[];
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const to = recipients();
  if (!to.length) return { ok: false, error: 'FEEDBACK_TO is not set' };
  const c = input.context;
  const lines = [
    `${input.name} <${input.email}> wrote:`,
    '',
    input.message,
    '',
    input.pageUrl && `Page: ${input.pageUrl}`,
    c.section && `Section: ${c.section}`,
    c.role && `Role: ${c.role}`,
    c.viewport && `Viewport: ${c.viewport}`,
    c.theme && `Theme: ${c.theme}`,
    c.userAgent && `Browser: ${c.userAgent}`,
    c.deployment && `Build: ${c.deployment}`,
    input.attachments.length ? '' : null,
    ...input.attachments.map(
      (a) =>
        `${a.kind === 'video' ? 'Video' : 'Image'}: ${a.filename} (${formatBytes(a.size)}) https://drive.google.com/file/d/${a.fileId}/view`,
    ),
    '',
    appUrl() && `All feedback: ${appUrl()}/feedback`,
  ].filter((l): l is string => typeof l === 'string');
  try {
    const sender = getEmailSender();
    for (const address of to)
      await sender.send({
        to: address,
        subject: `Feedback from ${input.name}${input.pagePath ? ` — ${input.pagePath}` : ''}`,
        text: lines.join('\n'),
      });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

export async function listFeedback(): Promise<FeedbackRow[]> {
  const rows = await getDb().select().from(feedback).orderBy(desc(feedback.createdAt)).limit(200);
  return rows.map((r) => ({
    id: r.id,
    createdAt: r.createdAt.toISOString(),
    name: r.name,
    email: r.email,
    message: r.message,
    pageUrl: r.pageUrl,
    pagePath: r.pagePath,
    context: r.context as FeedbackContext,
    attachments: r.attachments,
    status: r.status as FeedbackStatus,
    emailError: r.emailError,
  }));
}

export async function openFeedbackCount() {
  const rows = await getDb()
    .select({ id: feedback.id })
    .from(feedback)
    .where(eq(feedback.status, 'new'));
  return rows.length;
}

/** Whether any report carries this Drive file: only those are shown through the app. */
export async function isFeedbackFile(fileId: string) {
  const rows = await getDb().select({ attachments: feedback.attachments }).from(feedback);
  return rows.some((r) => r.attachments.some((a) => a.fileId === fileId));
}
