import { NextResponse } from 'next/server';

import { listNotifications, unreadCount } from '@/lib/notifications';
import { getSession } from '@/lib/session';

/** The bell polls this: the unread count and the newest notifications of whoever is signed in. */
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  const email = session.user.email;
  const [unread, { items }] = await Promise.all([unreadCount(email), listNotifications(email)]);
  return NextResponse.json({ unread, items }, { headers: { 'Cache-Control': 'no-store' } });
}
