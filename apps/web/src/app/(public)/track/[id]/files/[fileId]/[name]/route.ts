import { NextResponse } from 'next/server';

import { getGuestEmail } from '@/lib/guest';
import { getGuestRequest } from '@/lib/requests/data';
import { serveRequestFile } from '@/lib/requests/files';

/**
 * A file of a request's Drive folder for a guest signed in on the status page. Served under
 * /track because the guest's sign-in cookie is only sent there.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string; fileId: string; name: string }> },
) {
  const { id, fileId } = await context.params;
  const email = await getGuestEmail();
  if (!email) return NextResponse.json({ error: 'Sign in to open files.' }, { status: 401 });
  try {
    await getGuestRequest(id, email);
  } catch (error) {
    // notFound() means "not theirs"; anything else is a fault worth seeing in the log.
    if (!String((error as { digest?: unknown })?.digest ?? '').includes('404'))
      console.error('request file check failed', error);
    return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  }
  return serveRequestFile(request, id, fileId);
}
