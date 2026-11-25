import 'server-only';

import { downloadDriveFile, listDriveFiles } from '@creative-hub/connectors';
import { NextResponse } from 'next/server';

import { getRequestPlaces } from './data';

/** Types a browser can show by itself; anything else is always downloaded. */
const SHOWN = /^(image\/(png|jpe?g|gif|webp|avif)|application\/pdf|text\/plain)$/;

/**
 * One file of a request's Drive folder, served through the app so people without Drive access
 * can open it. Only files inside that request's folder are served. The caller has checked that
 * the viewer may see the request. `?download=1` saves it instead of showing it.
 */
export async function serveRequestFile(request: Request, requestId: string, fileId: string) {
  const folderId = /\/folders\/([\w-]+)/.exec(
    (await getRequestPlaces(requestId)).driveUrl ?? '',
  )?.[1];
  if (!folderId || !process.env.GOOGLE_SERVICE_ACCOUNT_JSON)
    return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  try {
    if (!(await listDriveFiles(folderId)).some((f) => f.id === fileId))
      return NextResponse.json({ error: 'Not found.' }, { status: 404 });
    const file = await downloadDriveFile(fileId);
    const download =
      new URL(request.url).searchParams.get('download') === '1' || !SHOWN.test(file.mimeType);
    return new Response(file.body, {
      headers: {
        'content-type': file.mimeType,
        'content-disposition': `${download ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
        ...(file.size !== null && { 'content-length': String(file.size) }),
        'cache-control': 'private, max-age=300',
        'x-content-type-options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('Drive file failed', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Could not open the file.' }, { status: 502 });
  }
}
