'use client';

import type { TeamPhase } from '@creative-hub/core';
import { ExternalLink, MessageSquarePlus, PackageCheck } from 'lucide-react';
import { motion } from 'motion/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { startNavigationProgress } from '@/components/app/navigation-progress';
import { AssistantMark } from '@/components/app/assistant-mark';
import { Formatted } from '@/components/request/status-chat';
import { Button } from '@/components/ui/button';
import type { ProjectHeader } from '@/lib/project-chats';
import { cn } from '@/lib/utils';

import { deleteChat } from './actions';
import {
  chatMainClass,
  chatPanelClass,
  ChatSidebar,
  MobileChats,
  useSidebarData,
  type SidebarData,
  type SidebarProps,
} from './chat-sidebar';
import { Composer } from './composer';
import { askProjectAction, renameChatAction } from './project-actions';

type Msg = { role: 'user' | 'assistant'; content: string };

const ease = [0.32, 0.72, 0, 1] as const;

const SUGGESTIONS = [
  'Where is this project?',
  'What is blocking it?',
  'What is due next?',
  'Summarize the Slack channel',
];

const PHASE_BADGE: Record<TeamPhase, string> = {
  production: 'bg-peach text-ink',
  waiting_on_you: 'bg-tangerine text-ink',
  review: 'bg-rose text-white',
  on_hold: 'bg-field text-subtle',
  delivered: 'bg-pine text-white',
  planning: 'bg-field text-subtle',
  cancelled: 'bg-field text-subtle',
};

const PHASE_LABEL: Record<TeamPhase, string> = {
  production: 'In production',
  waiting_on_you: 'Waiting on you',
  review: 'In review',
  on_hold: 'On hold',
  delivered: 'Delivered',
  planning: 'Planning',
  cancelled: 'Cancelled',
};

const dateFmt = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
const day = (date: string | null) => (date ? dateFmt.format(new Date(`${date}T12:00:00Z`)) : null);

/** The side list's handlers for a page that is not an intake chat. */
export function useSidebar(
  initial: SidebarData,
  active: SidebarProps['active'],
  onGone?: (id: string) => void,
) {
  const side = useSidebarData(initial);
  const props: SidebarProps = {
    data: side.data,
    active,
    onDeleteIntake: (id) => {
      side.setIntake((list) => list.filter((c) => c.id !== id));
      void deleteChat(id);
    },
    onDeleteProjectChat: (id) => {
      side.removeProjectChat(id);
      void deleteChat(id).then(() => onGone?.(id));
    },
    onRenameProjectChat: (id, title) => {
      side.renameProjectChat(id, title);
      void renameChatAction(id, title);
    },
  };
  return { side, props };
}

/**
 * A chat about one project: header with the board's facts and links, the conversation, and
 * the question box. A new chat is saved with its first message and then gets its own address.
 */
export function ProjectChat({
  project,
  chatId: initialChatId,
  initialMessages,
  sidebar,
}: {
  project: ProjectHeader;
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
    { chatId, itemId: project.itemId },
    // The open chat was deleted: back to the project.
    (id) => {
      if (id !== chatId) return;
      startNavigationProgress();
      router.push(`/chat/p/${project.itemId}?new=1`);
    },
  );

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
    const res = await askProjectAction(project.itemId, chatId ?? null, question);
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
    side.touchProjectChat(project.itemId, {
      id: res.chatId,
      title: res.title,
      projectName: project.name,
      lastMessageAt: new Date().toISOString(),
    });
    inputRef.current?.focus();
  }

  const started = messages.length > 0;
  const dates = [
    project.draftDue && `First draft ${day(project.draftDue)}`,
    project.finalDeadline && `Final ${day(project.finalDeadline)}`,
  ].filter(Boolean);
  const links = [
    project.links.monday && { href: project.links.monday, label: 'Monday' },
    project.links.drive && { href: project.links.drive, label: 'Drive' },
    project.links.slack && { href: project.links.slack, label: 'Slack' },
  ].filter((l): l is { href: string; label: string } => !!l);

  return (
    <main className={chatMainClass}>
      <ChatSidebar {...props} />
      <div className={chatPanelClass}>
        {/* The project */}
        <header className="border-b border-hairline px-4 pt-5 pb-4 sm:px-7">
          <div className="flex items-start gap-3">
            <MobileChats {...props} />
            <div className="min-w-0 flex-1">
              <h1
                className="truncate text-[22px] leading-[1.2] font-normal tracking-[-0.02em] text-ink"
                title={project.name}
              >
                {project.name}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-subtle">
                <span
                  className={cn(
                    'rounded-full px-[11px] py-[5px] text-xs leading-[15px] font-medium',
                    PHASE_BADGE[project.phase],
                  )}
                >
                  {project.statusLabel || PHASE_LABEL[project.phase]}
                </span>
                {dates.map((d) => (
                  <span key={d as string} className="tabular-nums">
                    {d}
                  </span>
                ))}
                {project.responsible.length > 0 && (
                  <span className="truncate">{project.responsible.join(', ')}</span>
                )}
              </div>
              {(links.length > 0 || project.links.request) && (
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
                  {links.map((l) => (
                    <a
                      key={l.label}
                      href={l.href}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-ink underline underline-offset-2 hover:text-ink/70"
                    >
                      {l.label}
                      <ExternalLink className="size-3" aria-hidden />
                    </a>
                  ))}
                  {project.links.request && (
                    <Link
                      href={project.links.request}
                      className="font-medium text-ink underline underline-offset-2 hover:text-ink/70"
                    >
                      Request in Creative Hub
                    </Link>
                  )}
                </div>
              )}
            </div>
            <Button
              asChild
              variant="secondary"
              size="sm"
              className="shrink-0 bg-field text-ink hover:bg-hairline"
            >
              <Link href={`/chat/p/${project.itemId}?new=1`}>
                <MessageSquarePlus aria-hidden />
                <span className="hidden sm:inline">New chat</span>
              </Link>
            </Button>
          </div>
        </header>

        {project.finished && (
          <p className="mx-4 mt-3 flex items-center gap-2 rounded-xl bg-pine px-3 py-2 text-[13px] text-white sm:mx-7">
            <PackageCheck className="size-4 shrink-0" aria-hidden />
            This project is delivered. You can still ask about it.
          </p>
        )}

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
                Ask anything about this project
              </p>
              <p className="mt-2 text-[15px] text-subtle">
                Answers come from the team’s board, the Slack channel and the request.
              </p>
              <ul className="mt-6 flex flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((s) => (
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
              placeholder={`Ask about ${project.name}…`}
              label={`Ask about ${project.name}`}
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
