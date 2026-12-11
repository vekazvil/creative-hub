import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { latestProjectChat, projectHeader, sidebarData } from '@/lib/project-chats';
import { requireSession } from '@/lib/session';

import { ProjectChat } from '../../project-chat';

export const metadata: Metadata = { title: 'Chat' };

/**
 * One project in the Chat tab. Opens the person's last chat about it, or a new empty one (also
 * with ?new=1). The empty chat is saved with its first message. Projects the person may not
 * see are a 404.
 */
export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ itemId: string }>;
  searchParams: Promise<{ new?: string | string[] }>;
}) {
  const { itemId } = await params;
  const { new: fresh } = await searchParams;
  const { user } = await requireSession();
  // Checks access first: a 404 for a project they may not see.
  const last = await latestProjectChat(user, itemId);
  if (fresh === undefined && last) redirect(`/chat/${last}`);
  const [header, sidebar] = await Promise.all([projectHeader(user, itemId), sidebarData(user)]);
  return (
    <ProjectChat key={`${itemId}-new`} project={header} initialMessages={[]} sidebar={sidebar} />
  );
}
