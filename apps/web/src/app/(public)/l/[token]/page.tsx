import type { Metadata } from 'next';

import { freshPastWork } from '@/lib/past-work';
import { getActiveLink } from '@/lib/public-links';

import { StartChoice } from './start-choice';

export const metadata: Metadata = { title: 'Start a request' };

export default async function StartPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  // The board copy behind suggested dates and past work; refreshed in the background.
  await freshPastWork();
  await getActiveLink(token);
  return <StartChoice base={`/l/${token}`} />;
}
