import type { Metadata } from 'next';

import { HelpPage } from '@/components/help/help-page';
import { guestHelp } from '@/lib/help/content';
import { getActiveLink } from '@/lib/public-links';

export const metadata: Metadata = { title: 'How it works' };

/** How sending a request through a public link works. Only what a guest does. */
export default async function GuestHelpPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  await getActiveLink(token);
  return <HelpPage pack={guestHelp(token)} guest />;
}
