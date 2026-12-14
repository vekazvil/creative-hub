'use client';

import {
  brandCodes,
  emptyIntakeState,
  findBrand,
  type Brand,
  getWorkType,
  summarizeIntake,
  type IntakeState,
  type IntakeSummary,
} from '@creative-hub/core';
import { ArrowRight, FileCheck2, RotateCcw } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';

import { startNavigationProgress } from '@/components/app/navigation-progress';
import { AssistantMark } from '@/components/app/assistant-mark';
import { HubIcon, type HubIconName } from '@/components/app/hub-icon';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { deleteChat, openFormFromChat, sendChatMessage } from './actions';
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
import { renameChatAction } from './project-actions';
import { QuestionCards } from './question-cards';

type Msg = { role: 'user' | 'assistant'; content: string };

/** Ways to start, as cards: the words go in as if typed. */
const EXAMPLES: {
  label: string;
  title: string;
  text: string;
  icon: HubIconName;
  card: string;
  tile: string;
}[] = [
  {
    label: 'Sell sheet',
    title: 'Update a sell sheet',
    text: 'Update our Crispy Jalapeños foodservice sell sheet with the new 2 lb bag.',
    icon: 'doc',
    card: 'bg-peach text-ink',
    tile: 'bg-tangerine text-ink',
  },
  {
    label: 'Event',
    title: 'Trade show banner',
    text: 'We need a retractable banner for Pizza Expo in Las Vegas in March.',
    icon: 'flag',
    card: 'bg-periwinkle text-ink',
    tile: 'bg-iris text-white',
  },
  {
    label: 'Social',
    title: 'Social posts',
    text: 'Fiestas Patrias posts for Instagram and Facebook.',
    icon: 'heart',
    card: 'bg-pine text-white',
    tile: 'bg-mint text-white',
  },
];

/** A dark button, as the new design has them. */
const inkButton = 'bg-ink text-white shadow-none hover:bg-ink/90';

const ease = [0.32, 0.72, 0, 1] as const;

export function Chat({
  firstName,
  brands,
  initialMessage,
  chatId: initialChatId,
  initialMessages = [],
  initialState,
  initialReady = false,
  sidebar: initialSidebar,
}: {
  firstName: string;
  brands: Brand[];
  /** Written on the home page; sent as the first message. */
  initialMessage?: string;
  /** Set when continuing a saved chat. */
  chatId?: string;
  initialMessages?: Msg[];
  initialState?: IntakeState;
  initialReady?: boolean;
  /** Projects and chats for the list on the side. */
  sidebar: SidebarData;
}) {
  const router = useRouter();
  const [chatId, setChatId] = useState(initialChatId);
  const side = useSidebarData(initialSidebar);
  const [messages, setMessages] = useState<Msg[]>(initialMessages);
  const [state, setState] = useState<IntakeState>(initialState ?? emptyIntakeState());
  const [ready, setReady] = useState(initialReady);
  const [demo, setDemo] = useState(false);
  const [draft, setDraft] = useState('');
  const [thinking, setThinking] = useState(false);
  const [creating, startCreate] = useTransition();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const type = state.workType ? getWorkType(state.workType) : undefined;
  const summary = summarizeIntake(state);
  const brandNames = brandCodes(state.values.brand)
    .map((c) => findBrand(brands, c)?.name)
    .filter(Boolean)
    .join(', ');
  const started = messages.length > 0;

  // Keep the newest message (or the typing dots, or the brief card) in view inside the panel.
  const showCard = ready && !!type && !!summary && !thinking;
  useEffect(() => {
    if (!started) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Wait a frame so the new message is laid out before measuring.
    const id = requestAnimationFrame(() => {
      const el = scrollRef.current;
      el?.scrollTo({ top: el.scrollHeight, behavior: reduce ? 'auto' : 'smooth' });
    });
    return () => cancelAnimationFrame(id);
  }, [messages, thinking, showCard, started]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [draft]);

  const sentInitial = useRef(false);
  useEffect(() => {
    if (!initialMessage || sentInitial.current) return;
    sentInitial.current = true;
    window.history.replaceState(null, '', '/chat?new=1');
    void send(initialMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, []);

  async function send(text = draft) {
    const content = text.trim();
    if (!content || thinking) return;
    const next: Msg[] = [...messages, { role: 'user', content }];
    setMessages(next);
    setDraft('');
    setThinking(true);
    const res = await sendChatMessage(chatId ?? null, content);
    setThinking(false);
    if (!res.ok) {
      toast.error(res.error);
      setMessages(messages);
      setDraft(content);
      return;
    }
    setMessages([...next, { role: 'assistant', content: res.reply }]);
    if (!chatId) {
      setChatId(res.chatId);
      // Saved now: give the chat its own address so a refresh or the back button finds it.
      window.history.replaceState(null, '', `/chat/${res.chatId}`);
    }
    side.setIntake((list) => [
      {
        id: res.chatId,
        title: res.title,
        workType: res.state.workType,
        lastMessageAt: new Date().toISOString(),
      },
      ...list.filter((c) => c.id !== res.chatId),
    ]);
    setState(res.state);
    setReady(res.ready);
    setDemo(res.demo);
    inputRef.current?.focus();
  }

  function openForm() {
    if (!chatId) return;
    startCreate(async () => {
      await openFormFromChat(chatId);
    });
  }

  /** Back to an empty chat. */
  function reset() {
    // Opened as a saved chat: its page is a different route, so navigate.
    if (initialChatId) {
      startNavigationProgress();
      router.push('/chat?new=1');
      return;
    }
    // Started here on /chat (the address was only swapped in place): clear in place.
    window.history.replaceState(null, '', '/chat?new=1');
    setChatId(undefined);
    setMessages([]);
    setState(emptyIntakeState());
    setReady(false);
    setDraft('');
  }

  async function remove(id: string) {
    side.setIntake((list) => list.filter((c) => c.id !== id));
    await deleteChat(id);
    if (id === chatId) reset();
  }

  const sidebar: SidebarProps = {
    data: side.data,
    active: { chatId },
    onDeleteIntake: (id) => void remove(id),
    onDeleteProjectChat: (id) => {
      side.removeProjectChat(id);
      void deleteChat(id);
    },
    onRenameProjectChat: (id, title) => {
      side.renameProjectChat(id, title);
      void renameChatAction(id, title);
    },
  };

  const composer = (
    <Composer
      inputRef={inputRef}
      value={draft}
      onChange={setDraft}
      onSend={() => void send()}
      disabled={thinking}
      placeholder={started ? 'Reply…' : 'Describe what you need…'}
    />
  );

  const footnote = (
    <p className="mt-3 flex flex-wrap items-start justify-between gap-x-4 gap-y-1 text-xs text-subtle">
      <span>
        {demo
          ? 'Demo mode: AI isn’t connected.'
          : 'Creative Hub can get things wrong. You check every answer before anything is sent.'}
      </span>
      <Link
        href="/requests/new"
        className="rounded-sm font-medium text-ink underline underline-offset-2 outline-none hover:text-ink/70 focus-visible:ring-4 focus-visible:ring-ink/15"
      >
        Prefer a form? Pick the type
      </Link>
    </p>
  );

  return (
    <main className={chatMainClass}>
      <ChatSidebar {...sidebar} />
      <div className={chatPanelClass}>
        {!started ? (
          <div className="flex min-h-0 flex-1 flex-col justify-between gap-10 overflow-y-auto px-5 pt-8 pb-7 sm:px-12 sm:pt-14">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease }}
              className="flex flex-col gap-7"
            >
              <div className="flex items-center justify-between gap-3">
                <AssistantMark size="lg" />
                <MobileChats {...sidebar} />
              </div>
              <h1 className="text-[36px] leading-[1.02] font-light tracking-[-0.035em] text-ink sm:text-[56px]">
                What are you working on, {firstName}?
              </h1>
              <p className="text-lg leading-[1.45] text-subtle">
                Tell me in your own words. I’ll ask only what’s missing and fill in the form for
                you.
              </p>
              <ul className="grid items-start gap-3 sm:grid-cols-3">
                {EXAMPLES.map((e, i) => (
                  <motion.li
                    key={e.title}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, ease, delay: 0.15 + i * 0.06 }}
                  >
                    <button
                      type="button"
                      onClick={() => send(e.text)}
                      className={cn(
                        'relative flex w-full flex-col rounded-2xl px-[18px] pt-[18px] pb-5 text-left transition-transform duration-300 ease-(--ease-apple) outline-none hover:-translate-y-0.5 focus-visible:ring-4 focus-visible:ring-ink/20',
                        e.card,
                      )}
                    >
                      <span className="text-xs leading-[15px] font-semibold tracking-[0.06em] uppercase">
                        {e.label}
                      </span>
                      <span
                        className={cn(
                          'absolute top-3 right-3 flex size-[34px] items-center justify-center rounded-[10px]',
                          e.tile,
                        )}
                      >
                        <HubIcon name={e.icon} />
                      </span>
                      <span className="mt-[26px] text-[17px] leading-[21px] font-medium">
                        {e.title}
                      </span>
                      <span className="mt-2 text-[13px] leading-[1.4]">{e.text}</span>
                    </button>
                  </motion.li>
                ))}
              </ul>
            </motion.div>
            <div>
              {composer}
              {footnote}
            </div>
          </div>
        ) : (
          <>
            {/* Brief status */}
            <div className="flex items-center gap-3 border-b border-hairline px-4 py-3 sm:px-7">
              <MobileChats {...sidebar} />
              <div className="flex min-w-0 flex-1 items-center gap-2 text-sm">
                <Status on={!!type} label={type ? type.name : 'Working out the type'} />
                <span className="text-line">/</span>
                <Status on={!!brandNames} label={brandNames || 'Brand not set'} />
                {state.mode === 'update' && (
                  <span className="hidden rounded-full bg-field px-2 py-0.5 text-xs text-subtle sm:inline">
                    Update
                  </span>
                )}
              </div>
              <Button variant="ghost" size="sm" onClick={reset} className="text-subtle lg:hidden">
                <RotateCcw aria-hidden />
                <span className="hidden sm:inline">New chat</span>
              </Button>
              {type && (
                <Button
                  size="sm"
                  variant={ready ? 'default' : 'secondary'}
                  className={ready ? inkButton : 'bg-field text-ink hover:bg-hairline'}
                  onClick={openForm}
                  loading={creating}
                >
                  {ready ? 'Check the form' : 'Open the form'}
                </Button>
              )}
            </div>

            <div
              ref={scrollRef}
              className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain"
            >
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
                        <div className="min-w-0 flex-1 pt-0.5 text-[16px] leading-[1.7] whitespace-pre-wrap text-ink">
                          <span className="sr-only">Creative Hub:</span>
                          {m.content}
                          {/* Answers to tap, only under the question that is still open. */}
                          {i === messages.length - 1 && state.ask && !ready && (
                            <QuestionCards
                              key={`${i}-${state.ask.fieldId}`}
                              question={state.ask}
                              disabled={thinking}
                              onAnswer={(text) => void send(text)}
                            />
                          )}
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
                    <span className="shimmer-text text-[15px] font-medium">Thinking…</span>
                  </motion.li>
                )}
              </ol>

              <AnimatePresence>
                {showCard && type && summary && (
                  <motion.div
                    initial={{ opacity: 0, y: 12, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.5, ease }}
                    className="mx-auto max-w-3xl px-4 pt-2 pb-10 sm:px-7"
                  >
                    <BriefCard
                      code={type.code}
                      title={
                        typeof state.values.title === 'string' && state.values.title
                          ? state.values.title
                          : type.name
                      }
                      summary={summary}
                      onOpen={openForm}
                      opening={creating}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="relative px-4 pt-2 pb-6 sm:px-7">
              {/* Messages fade out under the composer */}
              <div
                aria-hidden
                className="pointer-events-none absolute inset-x-0 -top-8 h-8 bg-gradient-to-t from-white to-transparent"
              />
              <div className="mx-auto max-w-3xl">
                {composer}
                {footnote}
              </div>
            </div>
          </>
        )}
      </div>
    </main>
  );
}

function BriefCard({
  code,
  title,
  summary,
  onOpen,
  opening,
}: {
  code: string;
  title: string;
  summary: IntakeSummary;
  onOpen: () => void;
  opening: boolean;
}) {
  const answeredRequired = Math.max(summary.required - summary.missing, 0);
  const pct = summary.required ? Math.round((answeredRequired / summary.required) * 100) : 100;
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

  return (
    <div className="ml-11 rounded-2xl border border-hairline bg-white p-5">
      <div className="flex items-start gap-3.5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sky text-ink">
          <FileCheck2 className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs text-subtle">
            <span className="font-semibold tracking-wide text-iris uppercase">Brief ready</span>
            <span aria-hidden>·</span>
            <span className="font-medium tracking-wide uppercase">{code}</span>
          </div>
          <div className="mt-0.5 truncate text-[16px] font-semibold">{title}</div>
        </div>
      </div>

      <div className="mt-4">
        <div className="flex items-baseline justify-between text-[13px]">
          <span className="text-muted-foreground">
            <span className="font-medium text-foreground tabular-nums">
              {answeredRequired} of {summary.required}
            </span>{' '}
            required answered
          </span>
          <span className="text-muted-foreground tabular-nums">{pct}%</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-hairline">
          <motion.div
            className="h-full rounded-full bg-iris"
            initial={{ width: 0 }}
            animate={{ width: `${pct}%` }}
            transition={{ duration: 0.8, ease, delay: 0.15 }}
          />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-muted-foreground">
          {plural(summary.suggestions, 'AI suggestion')} to confirm
          {summary.missing > 0 && <> · the rest you add in the form</>}
        </p>
        <Button size="sm" className={inkButton} onClick={onOpen} loading={opening}>
          Check the form
          <ArrowRight aria-hidden />
        </Button>
      </div>
    </div>
  );
}

function Status({ on, label }: { on: boolean; label: string }) {
  return (
    <motion.span layout className="flex min-w-0 items-center gap-1.5">
      <span
        className={cn(
          'size-1.5 shrink-0 rounded-full transition-colors',
          on ? 'bg-mint' : 'bg-line',
        )}
      />
      <span className={cn('truncate', on ? 'font-medium' : 'text-muted-foreground')}>{label}</span>
    </motion.span>
  );
}
