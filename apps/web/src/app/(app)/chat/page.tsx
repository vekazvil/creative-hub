import type { Metadata } from 'next';

import { getBrands } from '@/lib/brands';
import { sidebarData } from '@/lib/project-chats';
import { WorkOverview } from '@/components/work/work-overview';
import { requireSession } from '@/lib/session';

import { Chat } from './chat';
import { ChatHome } from './project-chat';

export const metadata: Metadata = { title: 'Chat' };

/**
 * The Chat tab. Without parameters it starts on the person's tasks (what was "My work") with
 * the projects on the left to open one for its own chat. A new request chat
 * starts from Home (?q=) or from New request in the list (?new=1); it is saved, and gets its
 * own address, with the first message.
 */
export default async function ChatPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; new?: string | string[] }>;
}) {
  const { user } = await requireSession();
  const { q, new: fresh } = await searchParams;
  const startIntake = typeof q === 'string' || fresh !== undefined;
  const [brands, sidebar] = await Promise.all([
    startIntake ? getBrands() : Promise.resolve([]),
    sidebarData(user),
  ]);
  if (!startIntake)
    return (
      <ChatHome sidebar={sidebar}>
        <WorkOverview user={user} />
      </ChatHome>
    );
  return (
    <Chat
      key="new"
      firstName={user.name.split(' ')[0] ?? user.name}
      brands={brands}
      sidebar={sidebar}
      initialMessage={typeof q === 'string' ? q.trim().slice(0, 6000) || undefined : undefined}
    />
  );
}
