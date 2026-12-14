'use client';

import { MessageSquarePlus } from 'lucide-react';
import { motion } from 'motion/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { AssistantMark } from '@/components/app/assistant-mark';
import { startNavigationProgress } from '@/components/app/navigation-progress';
import { Formatted } from '@/components/request/status-chat';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import {
  chatMainClass,
  chatPanelClass,
  ChatSidebar,
  MobileChats,
  type SidebarData,
} from './chat-sidebar';
import { Composer } from './composer';
import { askGeneralAction } from './project-actions';
import { useSidebar } from './project-chat';

type Msg = { role: 'user' | 'assistant'; content: string };

const ease = [0.32, 0.72, 0, 1] as const;

const ADMIN_SUGGESTIONS = [
  'What is late?',
  'Who has the most work right now?',
  'What is waiting on the requester?',
  'What was sent this week?',
];
const SUGGESTIONS = [
  'What is due this week?',
  'Is anything blocking my projects?',
  'Where is my latest request?',
  'What happened in Slack lately?',
];

/**
 * A chat about the work as a whole ("Ask about projects"): an admin asks about any project,
 * request or person; anyone else about their own projects and requests. A new chat is saved with
 * its first message and then gets its own address.
 */
export function GeneralChat({
  chatId: initialChatId,
  initialMessages,
  sidebar,
}: {
  chatId?: string;
  initialMessages: Msg[];
  sidebar: SidebarData;
}) {
  const router = useRouter();
  const [chatId, setChatId] = useState(initialChatId);
  const [messages, setMessages] = useState<Msg[]>(initialMessages);
  const [draft, setDraft] = useState('');
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState<string>();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { side, props } = useSidebar(
    sidebar,
    { chatId },
    // The open chat was deleted: a new one.
    (id) => {
      if (id !== chatId) return;
      startNavigationProgress();
      router.push('/chat/ask');
    },
  );
  const admin = sidebar.admin;

  useEffect(() => {
    if (!messages.length) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const id = requestAnimationFrame(() => {
      const el = scrollRef.current;
      el?.scrollTo({ top: el.scrollHeight, behavior: reduce ? 'auto' : 'smooth' });
    });
    return () => cancelAnimationFrame(id);
  }, [messages, thinking]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [draft]);

  async function send(text = draft) {
    const question = text.trim();
    if (!question || thinking) return;
    setError(undefined);
    setDraft('');
    setMessages((m) => [...m, { role: 'user', content: question }]);
    setThinking(true);
    const res = await askGeneralAction(chatId ?? null, question);
    setThinking(false);
    if (!res.ok) {
      setMessages((m) => m.slice(0, -1));
      setDraft(question);
      setError(res.error);
      return;
    }
    setMessages((m) => [...m, { role: 'assistant', content: res.reply }]);
    if (!chatId) {
      setChatId(res.chatId);
      // Saved now: its own address, so a refresh or the back button finds it.
      window.history.replaceState(null, '', `/chat/${res.chatId}`);
    }
    side.touchGeneralChat({
      id: res.chatId,
      title: res.title,
      lastMessageAt: new Date().toISOString(),
    });
    inputRef.current?.focus();
  }

  const started = messages.length > 0;
  const title = admin ? 'All projects' : 'Your projects';

  return (
    <main className={chatMainClass}>
      <ChatSidebar {...props} />
      <div className={chatPanelClass}>
        <header className="border-b border-hairline px-4 pt-5 pb-4 sm:px-7">
          <div className="flex items-start gap-3">
            <MobileChats {...props} />
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-[22px] leading-[1.2] font-normal tracking-[-0.02em] text-ink">
                {title}
              </h1>
              <p className="mt-1.5 text-[13px] text-subtle">
                {admin
                  ? 'Every project, request and person. From Monday, Slack, Drive and Creative Hub.'
                  : 'The projects in your list and your requests. From Monday, Slack, Drive and Creative Hub.'}
              </p>
            </div>
            <Button
              asChild
              variant="secondary"
              size="sm"
              className="shrink-0 bg-field text-ink hover:bg-hairline"
            >
              <Link href="/chat/ask">
                <MessageSquarePlus aria-hidden />
                <span className="hidden sm:inline">New chat</span>
              </Link>
            </Button>
          </div>
        </header>

        <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {!started ? (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease }}
              className="mx-auto flex h-full max-w-xl flex-col items-center justify-center px-2 py-10 text-center"
            >
              <AssistantMark size="lg" />
              <p className="mt-5 text-[28px] leading-[1.15] font-light tracking-[-0.02em] text-ink">
                {admin ? 'Ask about any project or person' : 'Ask about your projects'}
              </p>
              <p className="mt-2 text-[15px] text-subtle">
                Answers come from the team’s board, Slack, Drive and Creative Hub.
              </p>
              <ul className="mt-6 flex flex-wrap justify-center gap-2">
                {(admin ? ADMIN_SUGGESTIONS : SUGGESTIONS).map((s) => (
                  <li key={s}>
                    <button
                      type="button"
                      disabled={thinking}
                      onClick={() => void send(s)}
                      className="h-8 rounded-full border border-line px-3 text-[13px] leading-none text-subtle transition-colors outline-none hover:border-ink/40 hover:text-ink focus-visible:ring-4 focus-visible:ring-ink/15 disabled:opacity-50"
                    >
                      {s}
                    </button>
                  </li>
                ))}
              </ul>
            </motion.div>
          ) : (
            <ol className="mx-auto max-w-3xl space-y-8 px-4 py-8 sm:px-7">
              {messages.map((m, i) => (
                <motion.li
                  key={i}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, ease }}
                  className={cn('flex gap-4', m.role === 'user' && 'justify-end')}
                >
                  {m.role === 'assistant' ? (
                    <>
                      <AssistantMark className="mt-0.5" />
                      <div className="min-w-0 flex-1 pt-0.5 text-[16px] leading-[1.7] text-ink">
                        <span className="sr-only">Creative Hub:</span>
                        <Formatted text={m.content} />
                      </div>
                    </>
                  ) : (
                    <div className="max-w-[80%] rounded-[22px] bg-field px-4 py-2.5 text-[16px] leading-relaxed whitespace-pre-wrap text-ink">
                      <span className="sr-only">You:</span>
                      {m.content}
                    </div>
                  )}
                </motion.li>
              ))}
              {thinking && (
                <motion.li
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="flex items-center gap-4"
                  aria-live="polite"
                >
                  <AssistantMark />
                  <span className="shimmer-text text-[15px] font-medium">Checking…</span>
                </motion.li>
              )}
            </ol>
          )}
        </div>

        <div className="relative px-4 pt-2 pb-6 sm:px-7">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 -top-8 h-8 bg-gradient-to-t from-white to-transparent"
          />
          <div className="mx-auto max-w-3xl">
            {error && (
              <p role="alert" className="mb-2 px-3 text-sm text-alert">
                {error}
              </p>
            )}
            <Composer
              inputRef={inputRef}
              value={draft}
              onChange={setDraft}
              onSend={() => void send()}
              disabled={thinking}
              placeholder={admin ? 'Ask about any project or person…' : 'Ask about your projects…'}
              label="Ask about projects"
            />
            <p className="mt-3 text-xs text-subtle">
              Read only: nothing is changed on Monday, Drive or Slack. Answers can be wrong.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
