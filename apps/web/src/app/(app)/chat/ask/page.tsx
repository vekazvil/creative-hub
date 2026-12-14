import type { Metadata } from 'next';

import { sidebarData } from '@/lib/project-chats';
import { requireSession } from '@/lib/session';

import { GeneralChat } from '../general-chat';

export const metadata: Metadata = { title: 'Ask about projects' };

/**
 * A new general chat ("Ask about projects"), from "+ New" in the chat list. It is saved, and
 * gets its own address, with the first question.
 */
export default async function AskPage() {
  const { user } = await requireSession();
  const sidebar = await sidebarData(user);
  return <GeneralChat key="new" initialMessages={[]} sidebar={sidebar} />;
}
