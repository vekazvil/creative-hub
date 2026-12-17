import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { GuidePlayer } from '@/components/help/guide-player';
import { findGuide, guestHelp } from '@/lib/help/content';
import { getActiveLink } from '@/lib/public-links';

type Props = {
  params: Promise<{ token: string; guide: string }>;
  searchParams: Promise<{ step?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token, guide } = await params;
  return { title: findGuide(guestHelp(token), guide)?.guide.title ?? 'How it works' };
}

/** One of the guest's guides, step by step. */
export default async function GuestHelpGuidePage({ params, searchParams }: Props) {
  const [{ token, guide: slug }, { step }] = await Promise.all([params, searchParams]);
  await getActiveLink(token);
  const pack = guestHelp(token);
  const found = findGuide(pack, slug);
  if (!found) notFound();
  return (
    <GuidePlayer
      key={found.guide.slug}
      guide={found.guide}
      base={pack.base}
      position={found.position}
      total={found.total}
      next={found.next && { slug: found.next.slug, title: found.next.title }}
      initialStep={(Number.parseInt(step ?? '1', 10) || 1) - 1}
    />
  );
}
