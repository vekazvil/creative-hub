import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { getBrands } from '@/lib/brands';
import { chatKind, getOwnChat } from '@/lib/chats';
import { getGeneralChat } from '@/lib/general-chat';
import { getProjectChat, projectHeader, sidebarData } from '@/lib/project-chats';
import { requireSession } from '@/lib/session';

import { Chat } from '../chat';
import { GeneralChat } from '../general-chat';
import { ProjectChat } from '../project-chat';

export const metadata: Metadata = { title: 'Chat' };

/**
 * A saved chat (a new request, a project or a general question), continued where it was left.
 * Only its owner can open it; a project chat also only while they may still see the project.
 */
export default async function SavedChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await requireSession();
  const kind = await chatKind(id, user.email);
  if (!kind) notFound();

  if (kind === 'general') {
    const [{ chat, messages }, sidebar] = await Promise.all([
      getGeneralChat(user, id),
      sidebarData(user),
    ]);
    return (
      <GeneralChat key={chat.id} chatId={chat.id} initialMessages={messages} sidebar={sidebar} />
    );
  }

  if (kind === 'project') {
    const { chat, messages } = await getProjectChat(user, id);
    const [header, sidebar] = await Promise.all([
      projectHeader(user, chat.mondayItemId!),
      sidebarData(user),
    ]);
    return (
      <ProjectChat
        key={chat.id}
        project={header}
        chatId={chat.id}
        initialMessages={messages}
        sidebar={sidebar}
      />
    );
  }

  const [{ chat, state, messages }, brands, sidebar] = await Promise.all([
    getOwnChat(id, user.email),
    getBrands(),
    sidebarData(user),
  ]);
  return (
    <Chat
      // A different chat is a fresh component, not the previous one's state.
      key={chat.id}
      firstName={user.name.split(' ')[0] ?? user.name}
      brands={brands}
      sidebar={sidebar}
      chatId={chat.id}
      initialMessages={messages}
      initialState={state}
      initialReady={chat.ready}
    />
  );
}
