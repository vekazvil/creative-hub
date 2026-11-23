import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { getBrands } from '@/lib/brands';
import { listChats } from '@/lib/chats';
import { requireSession } from '@/lib/session';

import { Chat } from './chat';

export const metadata: Metadata = { title: 'Chat' };

/**
 * The Chat tab. It opens the last conversation, so it does not repeat the start page; a new
 * chat starts from Home (?q=) or from New in the list (?new=1). A new chat is saved, and gets
 * its own address, with the first message.
 */
export default async function ChatPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; new?: string | string[] }>;
}) {
  const { user } = await requireSession();
  const { q, new: fresh } = await searchParams;
  const [brands, chats] = await Promise.all([getBrands(), listChats(user.email)]);
  if (typeof q !== 'string' && fresh === undefined && chats[0]) redirect(`/chat/${chats[0].id}`);
  return (
    <Chat
      key="new"
      firstName={user.name.split(' ')[0] ?? user.name}
      brands={brands}
      chats={chats}
      initialMessage={typeof q === 'string' ? q.trim().slice(0, 6000) || undefined : undefined}
    />
  );
}
