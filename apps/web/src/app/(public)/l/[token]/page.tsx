import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { getActiveLink } from '@/lib/public-links';

export const metadata: Metadata = { title: 'Start a request' };

/**
 * A public link opens straight on "What do you need?", like a request in the app: one start and
 * one flow. A form built by AI is offered there, under "Nothing fits?".
 */
export default async function StartPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  await getActiveLink(token);
  redirect(`/l/${token}/forms`);
}
