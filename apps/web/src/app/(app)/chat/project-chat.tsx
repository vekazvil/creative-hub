'use client';

import type { TeamPhase } from '@creative-hub/core';
import { ExternalLink, FolderOpen, MessageSquarePlus, PackageCheck, Plus } from 'lucide-react';
import { motion } from 'motion/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { LogoMark } from '@/components/brand/logo';
import { Formatted } from '@/components/request/status-chat';
import { Button } from '@/components/ui/button';
import type { ProjectHeader } from '@/lib/project-chats';
import { cn } from '@/lib/utils';

import { deleteChat } from './actions';
import {
  ChatSidebar,
  ChatSidebarSpacer,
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
  production: 'bg-accent text-accent-foreground',
  waiting_on_you: 'bg-[#fff1df] text-[#8a4b00] dark:bg-[#3a2a12] dark:text-[#ffb35c]',
  review: 'bg-[#f3ecfd] text-[#6b3fc9] dark:bg-[#271b40] dark:text-[#b79bf5]',
  on_hold: 'bg-muted text-muted-foreground',
  delivered: 'bg-success/10 text-success',
  planning: 'bg-muted text-muted-foreground',
  cancelled: 'bg-muted text-muted-foreground',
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
function useSidebar(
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

const mainClass =
  'mx-auto flex h-[calc(100dvh-var(--header-h)-var(--footer-h)-1px)] max-w-6xl gap-4 2xl:max-w-7xl px-4 py-4 sm:px-6 sm:py-6';

/** The Chat tab before the person has any chat: pick a project, or describe new work. */
export function ChatHome({ sidebar }: { sidebar: SidebarData }) {
  const { props } = useSidebar(sidebar, {});
  const count = sidebar.nodes.length;
  return (
    <main className={mainClass}>
      <ChatSidebar {...props} />
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center px-2 text-center">
        <div className="absolute top-0 left-0 lg:hidden">
          <MobileChats {...props} />
        </div>
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease }}
          className="flex max-w-md flex-col items-center"
        >
          <span className="flex size-12 items-center justify-center rounded-2xl bg-accent text-primary">
            <FolderOpen className="size-6" aria-hidden />
          </span>
          <h1 className="mt-5 text-[26px] font-semibold tracking-[-0.02em]">
            Pick a project to start
          </h1>
          <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">
            {count
              ? 'Choose a project on the left to ask where it is, what is blocking it or what is due next.'
              : 'Projects you are on show up on the left as soon as the team’s board lists them.'}
          </p>
          <Button asChild variant="secondary" className="mt-6">
            <Link href="/chat?new=1">
              <Plus aria-hidden />
              Describe new work
            </Link>
          </Button>
        </motion.div>
      </div>
      <ChatSidebarSpacer />
    </main>
  );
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
      if (id === chatId) router.push(`/chat/p/${project.itemId}?new=1`);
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
    <main className={mainClass}>
      <ChatSidebar {...props} />
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-40 left-1/2 h-80 w-[min(56rem,100%)] -translate-x-1/2 rounded-full bg-primary/10 blur-3xl"
        />

        {/* The project */}
        <header className="relative border-b border-black/[0.06] px-1 pb-3 sm:px-2 dark:border-white/10">
          <div className="flex items-start gap-3">
            <MobileChats {...props} />
            <div className="min-w-0 flex-1">
              <h1
                className="truncate text-[19px] font-semibold tracking-[-0.01em]"
                title={project.name}
              >
                {project.name}
              </h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-muted-foreground">
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-[12px] font-medium',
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
                      className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                    >
                      {l.label}
                      <ExternalLink className="size-3" aria-hidden />
                    </a>
                  ))}
                  {project.links.request && (
                    <Link
                      href={project.links.request}
                      className="font-medium text-primary hover:underline"
                    >
                      Request in Creative Hub
                    </Link>
                  )}
                </div>
              )}
            </div>
            <Button asChild variant="secondary" size="sm" className="shrink-0">
              <Link href={`/chat/p/${project.itemId}?new=1`}>
                <MessageSquarePlus aria-hidden />
                <span className="hidden sm:inline">New chat</span>
              </Link>
            </Button>
          </div>
        </header>

        {project.finished && (
          <p className="relative mt-3 flex items-center gap-2 rounded-xl bg-success/10 px-3 py-2 text-[13px] text-success">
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
              <LogoMark className="size-10" />
              <p className="mt-4 text-[17px] font-medium">Ask anything about this project</p>
              <p className="mt-1 text-[14px] text-muted-foreground">
                Answers come from the team’s board, the Slack channel and the request.
              </p>
              <ul className="mt-6 flex flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((s) => (
                  <li key={s}>
                    <button
                      type="button"
                      disabled={thinking}
                      onClick={() => void send(s)}
                      className="rounded-full bg-card px-3.5 py-1.5 text-[13.5px] shadow-[0_1px_2px_rgb(0_0_0/0.05)] transition-all hover:-translate-y-0.5 hover:shadow-(--shadow-card) disabled:opacity-50"
                    >
                      {s}
                    </button>
                  </li>
                ))}
              </ul>
            </motion.div>
          ) : (
            <ol className="mx-auto max-w-3xl space-y-8 px-1 py-8 sm:px-2">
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
                      <LogoMark className="mt-0.5 size-7 shrink-0" />
                      <div className="min-w-0 flex-1 pt-0.5 text-[16px] leading-[1.7] text-foreground/90">
                        <span className="sr-only">Creative Hub:</span>
                        <Formatted text={m.content} />
                      </div>
                    </>
                  ) : (
                    <div className="max-w-[80%] rounded-[22px] bg-card px-4 py-2.5 text-[16px] leading-relaxed whitespace-pre-wrap shadow-[0_1px_2px_rgb(0_0_0/0.05)]">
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
                  <LogoMark className="size-7 shrink-0" />
                  <span className="shimmer-text text-[15px] font-medium">Checking…</span>
                </motion.li>
              )}
            </ol>
          )}
        </div>

        <div className="relative px-1 pt-2 sm:px-2">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 -top-8 h-8 bg-gradient-to-t from-surface to-transparent"
          />
          <div className="mx-auto max-w-3xl">
            {error && (
              <p role="alert" className="mb-2 px-3 text-sm text-destructive">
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
            <p className="mt-3 text-center text-xs text-muted-foreground">
              Read only: nothing is changed on Monday, Drive or Slack. Answers can be wrong.
            </p>
          </div>
        </div>
      </div>
      <ChatSidebarSpacer />
    </main>
  );
}
