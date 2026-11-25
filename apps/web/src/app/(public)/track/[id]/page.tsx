import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { RequestDetail } from '@/components/request/request-detail';
import { getGuestEmail } from '@/lib/guest';
import { getGuestRequest } from '@/lib/requests/data';
import { GUEST_FILES } from '@/lib/requests/status';

import { askAboutGuestRequest } from '../actions';

export const metadata: Metadata = { title: 'Request' };

/** One of the guest's sent requests, the same view signed-in people get, with its own chat. */
export default async function TrackedRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const email = await getGuestEmail();
  if (!email) redirect('/track');
  const { request, type, mode, data } = await getGuestRequest(id, email);
  return (
    <RequestDetail
      request={request}
      type={type}
      mode={mode}
      data={data}
      viewerEmail={email}
      ask={askAboutGuestRequest.bind(null, id)}
      back={{ href: '/track', label: 'Your requests' }}
      fileBase={GUEST_FILES}
    />
  );
}
