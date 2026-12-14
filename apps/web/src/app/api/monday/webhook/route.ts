import { readMondayWebhook } from '@creative-hub/core';
import { after, NextResponse, type NextRequest } from 'next/server';

import { handleMondayEvent, webhookKeyOk } from '@/lib/monday-webhook';

// Monday posts here when something changes on the team's board. The key in the address proves
// the sender (Monday does not sign these). Monday gets its answer at once; the reads the event
// sets off run after it, so a slow Monday never makes Monday retry.
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  // Without the key the address does not exist for the caller.
  if (!webhookKeyOk(request.nextUrl.searchParams.get('key')))
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const body: unknown = await request.json().catch(() => null);
  const read = readMondayWebhook(body);
  // Adding the webhook: Monday wants its own token back.
  if (read.kind === 'challenge') return NextResponse.json({ challenge: read.challenge });
  if (read.kind === 'event')
    after(() =>
      handleMondayEvent(read).catch((error) => console.error('[monday webhook] failed', error)),
    );
  return NextResponse.json({ ok: true });
}
