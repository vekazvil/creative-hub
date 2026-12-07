import { slackPermalink } from '@creative-hub/core';
import { NextResponse } from 'next/server';

import { getOwnRequest, getSlackTarget, markSlackSeen } from '@/lib/requests/data';
import { getSession } from '@/lib/session';

/**
 * The Slack line on a card leads here: remember that this person opened the message, then send
 * them to it in Slack. That is how the line disappears afterwards; the bot cannot see what
 * someone has read in Slack itself.
 */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL('/login', request.url));
  // Only for a request this person may see; anyone else gets a 404.
  await getOwnRequest(id, session.user.email);
  const target = await getSlackTarget(id);
  if (!target) return NextResponse.redirect(new URL(`/requests/${id}`, request.url));
  if (target.seenUpTo) await markSlackSeen(id, session.user.email, target.seenUpTo);
  return NextResponse.redirect(
    target.noticeTs ? slackPermalink(target.channelUrl, target.noticeTs) : target.channelUrl,
  );
}
