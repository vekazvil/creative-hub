import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { getBrands } from '@/lib/brands';
import { sidebarData } from '@/lib/project-chats';
import { requireSession } from '@/lib/session';

import { Chat } from './chat';

export const metadata: Metadata = { title: 'Chat' };

/**
 * The Chat tab. Without parameters it opens the chat this person used last, so they pick up
 * where they left off; with none yet, a new one. A new request chat starts from Home (?q=) or
 * from "+ New" in the list (?new=1); it is saved, and gets its own address, with the first
 * message.
 */
export default async function ChatPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; new?: string | string[] }>;
}) {
  const { user } = await requireSession();
  const { q, new: fresh } = await searchParams;
  const startNew = typeof q === 'string' || fresh !== undefined;
  const sidebar = await sidebarData(user);
  if (!startNew) {
    // Every kind of chat together, the one with the latest message first.
    const latest = [
      ...sidebar.intake,
      ...sidebar.general,
      ...sidebar.nodes.flatMap((n) => n.chats),
    ].sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt))[0];
    if (latest) redirect(`/chat/${latest.id}`);
  }
  return (
    <Chat
      key="new"
      firstName={user.name.split(' ')[0] ?? user.name}
      brands={await getBrands()}
      sidebar={sidebar}
      initialMessage={typeof q === 'string' ? q.trim().slice(0, 6000) || undefined : undefined}
    />
  );
}
