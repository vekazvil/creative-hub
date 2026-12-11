import { NextResponse } from 'next/server';
import { z } from 'zod';

import { canSeeProject, itemOfRequest } from '@/lib/project-chats';
import { getOwnRequest } from '@/lib/requests/data';
import { serveRequestFile } from '@/lib/requests/files';
import { getSession } from '@/lib/session';

/**
 * A file of a request's Drive folder for a signed-in person who may see the request, or who
 * may see the project it became (the project chat links its files too).
 * `name` is in the path only so the browser saves it under its own name.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string; fileId: string; name: string }> },
) {
  const { id, fileId } = await context.params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Sign in to open files.' }, { status: 401 });
  try {
    await getOwnRequest(id, session.user.email);
  } catch (error) {
    // notFound() means "not theirs"; anything else is a fault worth seeing in the log.
    if (!String((error as { digest?: unknown })?.digest ?? '').includes('404'))
      console.error('request file check failed', error);
    if (!(await mayOpenThroughProject(id, session.user)))
      return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  }
  return serveRequestFile(request, id, fileId);
}

/** Someone on the team who sees the request's project in the Chat tab. */
async function mayOpenThroughProject(requestId: string, user: { email: string; name: string }) {
  if (!z.uuid().safeParse(requestId).success) return false;
  try {
    const itemId = await itemOfRequest(requestId);
    return !!itemId && (await canSeeProject(user, itemId));
  } catch (error) {
    console.error('project file check failed', error);
    return false;
  }
}
