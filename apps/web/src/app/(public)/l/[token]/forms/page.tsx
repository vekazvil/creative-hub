import type { Metadata } from 'next';

import { freshPastWork } from '@/lib/past-work';
import { getActiveLink } from '@/lib/public-links';

import { PickForm } from './pick-form';

export const metadata: Metadata = { title: 'Pick a form' };

export default async function PickFormPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  // The board copy behind suggested dates and past work; refreshed in the background.
  await freshPastWork();
  await getActiveLink(token);
  return <PickForm token={token} />;
}
