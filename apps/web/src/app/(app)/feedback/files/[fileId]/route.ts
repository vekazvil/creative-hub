import { downloadDriveFile } from '@creative-hub/connectors';
import { NextResponse } from 'next/server';

import { isFeedbackFile } from '@/lib/feedback-server';
import { isAdmin } from '@/lib/roles';
import { getSession } from '@/lib/session';

/** An attachment of a feedback report, for admins only (they need no Drive access). */
export async function GET(_request: Request, context: { params: Promise<{ fileId: string }> }) {
  const session = await getSession();
  if (!session || !(await isAdmin(session.user.email)))
    return NextResponse.json({ error: 'Not allowed.' }, { status: 403 });
  const { fileId } = await context.params;
  if (!(await isFeedbackFile(fileId)))
    return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  try {
    const file = await downloadDriveFile(fileId);
    return new Response(file.body, {
      headers: {
        'content-type': file.mimeType,
        'cache-control': 'private, max-age=3600',
        ...(file.size !== null && { 'content-length': String(file.size) }),
      },
    });
  } catch (error) {
    console.error('[feedback] file read failed', error);
    return NextResponse.json({ error: 'Could not read the file.' }, { status: 502 });
  }
}
