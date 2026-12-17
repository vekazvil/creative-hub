import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { GuidePlayer } from '@/components/help/guide-player';
import { findGuide } from '@/lib/help/content';
import { sessionHelp } from '@/lib/help/viewer';

type Props = {
  params: Promise<{ guide: string }>;
  searchParams: Promise<{ step?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { guide } = await params;
  // A guide this reader may not see has no name to show either.
  return { title: findGuide(await sessionHelp(), guide)?.guide.title ?? 'Help' };
}

/** One guide, step by step. A guide for another role does not exist for this reader. */
export default async function HelpGuidePage({ params, searchParams }: Props) {
  const [{ guide: slug }, { step }, pack] = await Promise.all([
    params,
    searchParams,
    sessionHelp(),
  ]);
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
