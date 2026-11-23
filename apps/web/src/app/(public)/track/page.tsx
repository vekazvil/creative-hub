import type { Metadata } from 'next';

import { getGuestEmail } from '@/lib/guest';
import { freshTeamStatus } from '@/lib/jobs';
import { listStatusMessages, listTrackedRequests, trackedRequestIds } from '@/lib/requests/status';

import { StatusSignIn } from './sign-in';
import { StatusView } from './status-view';

export const metadata: Metadata = { title: 'Your requests' };

/** Status of your requests: sign in with your email and a code, then see and ask. */
export default async function TrackPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string }>;
}) {
  const email = await getGuestEmail();
  if (!email) {
    const { email: prefill } = await searchParams;
    return <StatusSignIn initialEmail={typeof prefill === 'string' ? prefill.slice(0, 320) : ''} />;
  }
  await freshTeamStatus(await trackedRequestIds(email));
  const [requests, messages] = await Promise.all([
    listTrackedRequests(email),
    listStatusMessages(email),
  ]);
  return <StatusView email={email} requests={requests} messages={messages} />;
}
