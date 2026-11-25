import { NextResponse } from 'next/server';

import { getOwnRequest } from '@/lib/requests/data';
import { serveRequestFile } from '@/lib/requests/files';
import { getSession } from '@/lib/session';

/**
 * A file of a request's Drive folder for a signed-in person who may see the request.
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
    return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  }
  return serveRequestFile(request, id, fileId);
}
