import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { getBrands } from '@/lib/brands';
import { latestChat } from '@/lib/chats';
import { sidebarData } from '@/lib/project-chats';
import { requireSession } from '@/lib/session';

import { Chat } from './chat';
import { ChatHome } from './project-chat';

export const metadata: Metadata = { title: 'Chat' };

/**
 * The Chat tab. Without parameters it opens the person's last chat of any kind, so it does not
 * repeat a start page; with none yet, it asks them to pick a project. A new request chat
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
  if (!startIntake) {
    const last = await latestChat(user.email);
    if (last) redirect(`/chat/${last.id}`);
  }
  const [brands, sidebar] = await Promise.all([
    startIntake ? getBrands() : Promise.resolve([]),
    sidebarData(user),
  ]);
  if (!startIntake) return <ChatHome sidebar={sidebar} />;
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
