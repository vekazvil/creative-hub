import { randomUUID } from 'node:crypto';

import { uploadDriveFile } from '@creative-hub/connectors';
import { NextResponse } from 'next/server';

import { FEEDBACK_DIRECT_BYTES, FEEDBACK_TYPES, kindOf } from '@/lib/feedback';
import {
  feedbackEnabled,
  feedbackFilesOn,
  feedbackFolderId,
  ownerPrefix,
  safeName,
} from '@/lib/feedback-server';
import { getSession } from '@/lib/session';

/**
 * Attachments of a feedback report up to 4 MB (screenshots and photos): through our server to
 * the feedback folder on Drive. Larger files (video) go straight to Drive, see
 * `createFeedbackUpload`.
 */
export async function POST(request: Request) {
  if (!feedbackEnabled() || !feedbackFilesOn())
    return NextResponse.json({ error: 'Attachments are not set up here.' }, { status: 503 });
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 });
  if (Number(request.headers.get('content-length') ?? 0) > FEEDBACK_DIRECT_BYTES + 64_000)
    return NextResponse.json({ error: 'That file is too large.' }, { status: 413 });
  const file = (await request.formData()).get('file');
  if (!(file instanceof File) || file.size === 0)
    return NextResponse.json({ error: 'No file.' }, { status: 400 });
  const kind = FEEDBACK_TYPES.includes(file.type) ? kindOf(file.type) : null;
  if (!kind) return NextResponse.json({ error: 'Images and video only.' }, { status: 415 });
  if (file.size > FEEDBACK_DIRECT_BYTES)
    return NextResponse.json({ error: 'That file is too large.' }, { status: 413 });
  try {
    const saved = await uploadDriveFile({
      name: `${ownerPrefix(session.user.id)}${randomUUID().slice(0, 8)}-${safeName(file.name) || 'upload'}`,
      mimeType: file.type,
      parentId: await feedbackFolderId(),
      bytes: Buffer.from(await file.arrayBuffer()),
    });
    return NextResponse.json({ fileId: saved.id });
  } catch (error) {
    console.error('[feedback] upload failed', error);
    return NextResponse.json({ error: 'The upload failed. Please retry.' }, { status: 502 });
  }
}
