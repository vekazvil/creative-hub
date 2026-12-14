'use client';

import {
  getWorkType,
  type ProjectChatRef,
  type ProjectNode,
  type TeamPhase,
} from '@creative-hub/core';
import {
  ChevronRight,
  FilePlus2,
  FolderOpen,
  MessagesSquare,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import { HubIcon } from '@/components/app/hub-icon';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { ChatListItem, GeneralChatRef } from '@/lib/chats';
import { cn } from '@/lib/utils';

/**
 * What the list on the side shows: general chats ("Ask about projects"), projects with the
 * person's chats, and new-request chats. `admin` only changes the words.
 */
export type SidebarData = {
  nodes: ProjectNode[];
  intake: ChatListItem[];
  general: GeneralChatRef[];
  admin: boolean;
};

/** Where the reader is, to mark it in the list. */
export type SidebarActive = { chatId?: string; itemId?: string };

export type SidebarProps = {
  data: SidebarData;
  active: SidebarActive;
  /** A new-request chat is hidden. */
  onDeleteIntake: (id: string) => void;
  /** A project or general chat is hidden. */
  onDeleteProjectChat: (id: string) => void;
  /** A project or general chat is renamed. */
  onRenameProjectChat: (id: string, title: string) => void;
};

const time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
/** Dates on the board are days, not moments: shown as written, whatever the time zone. */
const dueDay = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

/** "2:31 PM" today, "Nov 3" before. */
function when(iso: string) {
  const at = new Date(iso);
  return at.toDateString() === new Date().toDateString() ? time.format(at) : day.format(at);
}

const due = (date: string | null) => (date ? dueDay.format(new Date(`${date}T12:00:00Z`)) : '');

/** The square in front of a project, by where the work stands on the team's board. */
const PHASE_DOT: Record<TeamPhase, string> = {
  production: 'bg-iris',
  waiting_on_you: 'bg-tangerine',
  review: 'bg-rose',
  on_hold: 'bg-faint',
  delivered: 'bg-mint',
  planning: 'bg-line',
  cancelled: 'bg-line',
};

// Kept in a plain module so the loading skeleton (a server component) can read them too.
export { chatMainClass, chatPanelClass } from './chat-classes';

/** "All projects" can be hundreds of rows: this many first, the rest on request. */
const ALL_FIRST = 30;

const sectionTitle =
  'px-2.5 pt-3 pb-1.5 text-[11px] font-semibold tracking-[0.06em] text-subtle uppercase';

function ChatList({ onPick, ...props }: SidebarProps & { onPick?: () => void }) {
  const { data, active } = props;
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);
  const listRef = useRef<HTMLElement>(null);
  const [edges, setEdges] = useState({ top: false, bottom: false });

  const q = query.trim().toLowerCase();
  const filtered: ProjectNode[] = q
    ? data.nodes.flatMap((n) => {
        if (n.name.toLowerCase().includes(q)) return [n];
        const chats = n.chats.filter((c) => c.title.toLowerCase().includes(q));
        return chats.length ? [{ ...n, chats }] : [];
      })
    : data.nodes;
  const mine = filtered.filter((n) => n.section === 'mine');
  const all = filtered.filter((n) => n.section === 'all');
  const allShown = showAll || q ? all : all.slice(0, ALL_FIRST);
  const intake = q
    ? data.intake.filter((c) => {
        const type = c.workType ? getWorkType(c.workType)?.name : '';
        return `${c.title} ${type}`.toLowerCase().includes(q);
      })
    : data.intake;
  const general = q ? data.general.filter((c) => c.title.toLowerCase().includes(q)) : data.general;

  // Fade the list at an edge only when there is more to scroll that way.
  const measure = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    setEdges({
      top: el.scrollTop > 4,
      bottom: el.scrollTop + el.clientHeight < el.scrollHeight - 4,
    });
  }, []);
  useEffect(() => {
    measure();
    const el = listRef.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure, filtered.length, intake.length, general.length, showAll]);

  const nothing = !mine.length && !all.length && !intake.length && !general.length;
  const chatCount =
    data.intake.length +
    data.general.length +
    data.nodes.reduce((n, node) => n + node.chats.length, 0);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[22px] leading-[1.2] font-normal tracking-[-0.02em] text-ink">
          Chats
          <span className="ml-2 text-[13px] tracking-normal text-subtle tabular-nums">
            {chatCount}
          </span>
        </h2>
        <NewChatMenu admin={data.admin} onPick={onPick} />
      </div>

      <label className="relative mt-3 block">
        <span className="sr-only">Search projects and chats</span>
        <HubIcon
          name="search"
          box={16}
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-subtle"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search"
          className="h-[41px] w-full rounded-[14px] bg-field pr-3.5 pl-10 text-sm text-foreground outline-none placeholder:text-subtle focus:ring-4 focus:ring-ink/10 [&::-webkit-search-cancel-button]:appearance-none"
        />
      </label>

      <nav
        ref={listRef}
        onScroll={measure}
        aria-label="Projects and chats"
        className={cn(
          '-mx-2 mt-2 min-h-0 flex-1 overflow-y-auto px-2 pb-2',
          edges.top && edges.bottom
            ? '[mask-image:linear-gradient(to_bottom,transparent,black_24px,black_calc(100%-40px),transparent)]'
            : edges.bottom
              ? '[mask-image:linear-gradient(to_bottom,black_calc(100%-40px),transparent)]'
              : edges.top
                ? '[mask-image:linear-gradient(to_bottom,transparent,black_24px)]'
                : '',
        )}
      >
        {nothing ? (
          <p className="px-2.5 pt-4 text-sm text-subtle">
            {q ? 'Nothing matches.' : 'Your projects and chats show up here.'}
          </p>
        ) : (
          <>
            {general.length > 0 && (
              <Section title="Questions">
                {general.map((c) => (
                  <GeneralRow
                    key={c.id}
                    chat={c}
                    {...props}
                    here={c.id === active.chatId}
                    onPick={onPick}
                  />
                ))}
              </Section>
            )}
            {mine.length > 0 && (
              <Section title="My projects" divider={general.length > 0}>
                {mine.map((n) => (
                  <ProjectRow key={n.itemId} node={n} forceOpen={!!q} onPick={onPick} {...props} />
                ))}
              </Section>
            )}
            {all.length > 0 && (
              <Section title="All projects" divider={general.length + mine.length > 0}>
                {allShown.map((n) => (
                  <ProjectRow key={n.itemId} node={n} forceOpen={!!q} onPick={onPick} {...props} />
                ))}
                {allShown.length < all.length && (
                  <li>
                    <button
                      type="button"
                      onClick={() => setShowAll(true)}
                      className="w-full rounded-[14px] p-2.5 text-left text-[13px] font-medium text-ink underline underline-offset-2 hover:bg-field/70"
                    >
                      Show all ({all.length})
                    </button>
                  </li>
                )}
              </Section>
            )}
            {intake.length > 0 && (
              <Section title="New requests" divider={general.length + mine.length + all.length > 0}>
                {intake.map((c) => (
                  <IntakeRow
                    key={c.id}
                    chat={c}
                    active={c.id === active.chatId}
                    onDelete={props.onDeleteIntake}
                    onPick={onPick}
                  />
                ))}
              </Section>
            )}
          </>
        )}
      </nav>
    </div>
  );
}

function Section({
  title,
  divider,
  children,
}: {
  title: string;
  divider?: boolean;
  children: ReactNode;
}) {
  return (
    <section className={cn(divider && 'mt-2')}>
      <h3 className={sectionTitle}>{title}</h3>
      <ul>{children}</ul>
    </section>
  );
}

const rowBase =
  'block rounded-[14px] p-2.5 transition-colors outline-none focus-visible:ring-4 focus-visible:ring-ink/15';
const rowActive = 'bg-field';
const rowIdle = 'hover:bg-field/70';

/** One project: a row, or a folder of chats once it has two or more. */
function ProjectRow({
  node,
  active,
  forceOpen,
  onPick,
  onDeleteProjectChat,
  onRenameProjectChat,
}: SidebarProps & { node: ProjectNode; forceOpen: boolean; onPick?: () => void }) {
  const folder = node.chats.length >= 2;
  const holdsActive = node.chats.some((c) => c.id === active.chatId);
  const [open, setOpen] = useState(holdsActive);
  const expanded = folder && (open || forceOpen || holdsActive);
  const here = active.itemId === node.itemId && !active.chatId;
  // With one chat, rename and delete show on the row itself: the date makes room for them.
  const trailing = cn(
    'shrink-0 transition-opacity',
    !folder && node.chats.length === 1 && 'group-focus-within:opacity-0 group-hover:opacity-0',
  );

  const label = (
    <>
      <span className="flex items-center gap-2.5">
        <span
          aria-hidden
          className={cn(
            'size-2.5 shrink-0 rounded-[3px]',
            PHASE_DOT[node.phase] ?? PHASE_DOT.planning,
          )}
        />
        <span
          title={node.name}
          className={cn(
            'min-w-0 flex-1 truncate text-sm leading-[17px] font-medium',
            node.finished ? 'text-subtle' : 'text-ink',
          )}
        >
          {node.name}
        </span>
        {node.finished ? (
          <span
            className={cn(
              trailing,
              'rounded-full bg-pine px-1.5 py-px text-[10.5px] font-medium text-white',
            )}
          >
            Delivered
          </span>
        ) : (
          node.due && (
            <span className={cn(trailing, 'text-xs text-subtle tabular-nums')}>
              {due(node.due)}
            </span>
          )
        )}
      </span>
    </>
  );

  if (!folder) {
    const only = node.chats[0];
    const activeRow = here || (!!only && only.id === active.chatId);
    return (
      <li className="group relative">
        <Link
          href={only ? `/chat/${only.id}` : `/chat/p/${node.itemId}`}
          onClick={onPick}
          aria-current={activeRow ? 'page' : undefined}
          className={cn(rowBase, activeRow ? rowActive : rowIdle, node.finished && 'opacity-80')}
        >
          {label}
          {only && (
            <span className="mt-0.5 block truncate pl-5 text-xs leading-[15px] text-subtle">
              {only.title}
            </span>
          )}
        </Link>
        {only && (
          <ChatActions chat={only} onDelete={onDeleteProjectChat} onRename={onRenameProjectChat} />
        )}
      </li>
    );
  }

  return (
    <li>
      <div className={cn('flex items-center rounded-[14px]', node.finished && 'opacity-80')}>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={expanded}
          aria-label={`${expanded ? 'Close' : 'Open'} ${node.name}`}
          className="flex size-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-black/5 hover:text-foreground dark:hover:bg-white/10"
        >
          <ChevronRight
            className={cn('size-3.5 transition-transform duration-200', expanded && 'rotate-90')}
            aria-hidden
          />
        </button>
        <Link
          href={`/chat/${node.chats[0]!.id}`}
          onClick={onPick}
          className={cn('min-w-0 flex-1 rounded-[14px] py-2.5 pr-2.5 pl-1', rowIdle)}
        >
          {label}
        </Link>
      </div>
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.ul
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
            className="ml-4 overflow-hidden border-l border-hairline pl-2"
          >
            {node.chats.map((c) => (
              <li key={c.id} className="group relative">
                <Link
                  href={`/chat/${c.id}`}
                  onClick={onPick}
                  aria-current={c.id === active.chatId ? 'page' : undefined}
                  className={cn(rowBase, 'py-2', c.id === active.chatId ? rowActive : rowIdle)}
                >
                  <span className="flex items-baseline gap-2">
                    <span className="min-w-0 flex-1 truncate text-[13px] text-ink" title={c.title}>
                      {c.title}
                    </span>
                    <span
                      suppressHydrationWarning
                      className="shrink-0 text-xs text-subtle tabular-nums transition-opacity group-hover:opacity-0"
                    >
                      {when(c.lastMessageAt)}
                    </span>
                  </span>
                </Link>
                <ChatActions
                  chat={c}
                  onDelete={onDeleteProjectChat}
                  onRename={onRenameProjectChat}
                />
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </li>
  );
}

/** Rename and delete on hover, with a confirmation before deleting. */
function ChatActions({
  chat,
  onDelete,
  onRename,
}: {
  chat: { id: string; title: string };
  onDelete: (id: string) => void;
  onRename: (id: string, title: string) => void;
}) {
  const [mode, setMode] = useState<'idle' | 'confirm' | 'rename'>('idle');
  const [title, setTitle] = useState(chat.title);

  if (mode === 'rename')
    return (
      <form
        className="absolute inset-0 flex items-center rounded-xl bg-card px-1.5 shadow-sm"
        onSubmit={(e) => {
          e.preventDefault();
          const clean = title.trim();
          if (clean && clean !== chat.title) onRename(chat.id, clean);
          setMode('idle');
        }}
      >
        <label className="sr-only" htmlFor={`rename-${chat.id}`}>
          Chat name
        </label>
        <input
          id={`rename-${chat.id}`}
          autoFocus
          value={title}
          maxLength={80}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => setMode('idle')}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setTitle(chat.title);
              setMode('idle');
            }
          }}
          className="h-7 w-full rounded-lg bg-black/[0.04] px-2 text-[13px] outline-none focus:shadow-[0_0_0_1px_rgb(0_113_227/0.35)] dark:bg-white/[0.06]"
        />
      </form>
    );

  if (mode === 'confirm')
    return (
      <span className="absolute inset-y-1 right-1 flex items-center gap-0.5 rounded-lg bg-card pl-1.5 text-xs shadow-sm">
        <button
          type="button"
          onClick={() => {
            setMode('idle');
            onDelete(chat.id);
          }}
          className="rounded-md px-2 py-1 font-medium text-destructive hover:bg-destructive/10"
        >
          Delete
        </button>
        <button
          type="button"
          aria-label="Keep the chat"
          onClick={() => setMode('idle')}
          className="rounded-md p-1 text-muted-foreground hover:bg-muted"
        >
          <X className="size-3.5" />
        </button>
      </span>
    );

  const button = 'rounded-md p-1.5 text-subtle hover:bg-hairline hover:text-ink';
  return (
    <span className="absolute top-1.5 right-1.5 flex items-center gap-0.5 rounded-lg bg-field opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
      <button
        type="button"
        aria-label={`Rename ${chat.title}`}
        onClick={() => {
          setTitle(chat.title);
          setMode('rename');
        }}
        className={button}
      >
        <Pencil className="size-3.5" />
      </button>
      <button
        type="button"
        aria-label={`Delete ${chat.title}`}
        onClick={() => setMode('confirm')}
        className={button}
      >
        <Trash2 className="size-3.5" />
      </button>
    </span>
  );
}

const SQUARES = ['bg-iris', 'bg-mint', 'bg-tangerine', 'bg-rose', 'bg-ink'];
/** A new-request chat's square: one colour per kind of work, always the same one. */
const squareOf = (c: ChatListItem) =>
  SQUARES[
    [...(c.workType ?? '')].reduce((n, ch) => (n * 31 + ch.codePointAt(0)!) >>> 0, 7) %
      SQUARES.length
  ]!;

/** A chat about new work, as the list showed them before projects. */
function IntakeRow({
  chat: c,
  active,
  onDelete,
  onPick,
}: {
  chat: ChatListItem;
  active: boolean;
  onDelete: (id: string) => void;
  onPick?: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const type = c.workType ? getWorkType(c.workType) : undefined;
  const subtitle = type && type.name !== c.title ? type.name : undefined;
  return (
    <li className="group relative">
      <Link
        href={`/chat/${c.id}`}
        onClick={onPick}
        aria-current={active ? 'page' : undefined}
        className={cn(rowBase, active ? rowActive : rowIdle)}
      >
        <span className="flex items-center gap-2.5">
          <span aria-hidden className={cn('size-2.5 shrink-0 rounded-[3px]', squareOf(c))} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm leading-[17px] font-medium text-ink">
              {c.title}
            </span>
            {subtitle && (
              <span className="mt-0.5 block truncate text-xs leading-[15px] text-subtle">
                {subtitle}
              </span>
            )}
          </span>
          <span
            suppressHydrationWarning
            className="shrink-0 text-xs text-subtle tabular-nums transition-opacity group-hover:opacity-0"
          >
            {when(c.lastMessageAt)}
          </span>
        </span>
      </Link>
      {confirming ? (
        <span className="absolute inset-y-1 right-1 flex items-center gap-0.5 rounded-lg bg-card pl-1.5 text-xs shadow-sm">
          <button
            type="button"
            onClick={() => {
              setConfirming(false);
              onDelete(c.id);
            }}
            className="rounded-md px-2 py-1 font-medium text-destructive hover:bg-destructive/10"
          >
            Delete
          </button>
          <button
            type="button"
            aria-label="Keep the chat"
            onClick={() => setConfirming(false)}
            className="rounded-md p-1 text-muted-foreground hover:bg-muted"
          >
            <X className="size-3.5" />
          </button>
        </span>
      ) : (
        <button
          type="button"
          aria-label={`Delete ${c.title}`}
          onClick={() => setConfirming(true)}
          className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-subtle opacity-0 transition-opacity group-hover:opacity-100 hover:bg-hairline hover:text-ink focus-visible:opacity-100"
        >
          <Trash2 className="size-3.5" />
        </button>
      )}
    </li>
  );
}

/** "+ New": a request to the creative team, or a question about the work as a whole. */
function NewChatMenu({ admin, onPick }: { admin: boolean; onPick?: () => void }) {
  const item = 'items-start gap-3 rounded-[12px] px-3 py-2.5';
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="inline-flex h-[34px] items-center rounded-full bg-ink px-3.5 text-[13px] font-medium text-white transition-all outline-none hover:bg-ink/90 focus-visible:ring-4 focus-visible:ring-ink/20 active:scale-[0.97] data-[state=open]:bg-ink/90">
        + New
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-[280px] rounded-[16px] p-1.5">
        <DropdownMenuItem asChild className={item} onSelect={onPick}>
          <Link href="/chat?new=1">
            <FilePlus2 className="mt-0.5 size-4 text-ink" aria-hidden />
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-medium text-ink">New request</span>
              <span className="text-xs leading-[1.4] text-subtle">
                Describe new work for the creative team.
              </span>
            </span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className={item} onSelect={onPick}>
          <Link href="/chat/ask">
            <MessagesSquare className="mt-0.5 size-4 text-ink" aria-hidden />
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-medium text-ink">Ask about projects</span>
              <span className="text-xs leading-[1.4] text-subtle">
                {admin
                  ? 'Any project, request or person, from Monday, Slack, Drive and Creative Hub.'
                  : 'Your projects and requests, from Monday, Slack, Drive and Creative Hub.'}
              </span>
            </span>
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** A general chat ("Ask about projects"), with rename and delete on hover. */
function GeneralRow({
  chat: c,
  here,
  onPick,
  onDeleteProjectChat,
  onRenameProjectChat,
}: SidebarProps & { chat: GeneralChatRef; here: boolean; onPick?: () => void }) {
  return (
    <li className="group relative">
      <Link
        href={`/chat/${c.id}`}
        onClick={onPick}
        aria-current={here ? 'page' : undefined}
        className={cn(rowBase, here ? rowActive : rowIdle)}
      >
        <span className="flex items-center gap-2.5">
          <MessagesSquare className="size-3.5 shrink-0 text-subtle" aria-hidden />
          <span className="min-w-0 flex-1 truncate text-sm leading-[17px] font-medium text-ink">
            {c.title}
          </span>
          <span
            suppressHydrationWarning
            className="shrink-0 text-xs text-subtle tabular-nums transition-opacity group-focus-within:opacity-0 group-hover:opacity-0"
          >
            {when(c.lastMessageAt)}
          </span>
        </span>
      </Link>
      <ChatActions chat={c} onDelete={onDeleteProjectChat} onRename={onRenameProjectChat} />
    </li>
  );
}

/** The chats as a white panel on the left (wide screens). */
export function ChatSidebar(props: SidebarProps) {
  return (
    <aside className="hidden w-[320px] shrink-0 flex-col rounded-[18px] bg-white p-5 lg:flex">
      <ChatList {...props} />
    </aside>
  );
}

/** "Projects" button that opens the list as a sheet (narrow screens). */
export function MobileChats(props: SidebarProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-field px-3 text-sm font-medium text-ink transition-colors hover:bg-hairline lg:hidden"
      >
        <FolderOpen className="size-4" aria-hidden />
        Chats
      </button>
      <AnimatePresence>
        {open && (
          <div
            className="fixed inset-0 z-50 lg:hidden"
            role="dialog"
            aria-label="Projects and chats"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/30"
              onClick={() => setOpen(false)}
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 380, damping: 38 }}
              className="absolute inset-y-0 left-0 flex w-[88%] max-w-sm flex-col bg-white p-5 shadow-(--shadow-float)"
            >
              <div className="-mt-1 mb-1 flex justify-end">
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setOpen(false)}
                  className="rounded-full p-2 text-muted-foreground hover:bg-black/5"
                >
                  <X className="size-4" />
                </button>
              </div>
              <ChatList {...props} onPick={() => setOpen(false)} />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}

/**
 * The list's data, kept by the page around it so the side list and the mobile sheet always
 * show the same thing: chats hidden or renamed, a project chat just made.
 */
export function useSidebarData(initial: SidebarData) {
  const [data, setData] = useState(initial);
  const [from, setFrom] = useState(initial);
  // New data from the server (after a navigation) replaces what is shown.
  if (from !== initial) {
    setFrom(initial);
    setData(initial);
  }
  const mapChats = (fn: (chats: ProjectChatRef[], node: ProjectNode) => ProjectChatRef[]) =>
    setData((d) => ({ ...d, nodes: d.nodes.map((n) => ({ ...n, chats: fn(n.chats, n) })) }));
  return {
    data,
    setIntake: (fn: (list: ChatListItem[]) => ChatListItem[]) =>
      setData((d) => ({ ...d, intake: fn(d.intake) })),
    // Project and general chats share the delete and rename actions.
    removeProjectChat: (id: string) => {
      mapChats((chats) => chats.filter((c) => c.id !== id));
      setData((d) => ({ ...d, general: d.general.filter((c) => c.id !== id) }));
    },
    renameProjectChat: (id: string, title: string) => {
      mapChats((chats) => chats.map((c) => (c.id === id ? { ...c, title } : c)));
      setData((d) => ({
        ...d,
        general: d.general.map((c) => (c.id === id ? { ...c, title } : c)),
      }));
    },
    /** A general chat got a message: it moves to the top of its list. */
    touchGeneralChat: (chat: GeneralChatRef) =>
      setData((d) => ({ ...d, general: [chat, ...d.general.filter((c) => c.id !== chat.id)] })),
    /** A project chat got a message: it moves to the top of its project, the project to the top. */
    touchProjectChat: (itemId: string, chat: Omit<ProjectChatRef, 'mondayItemId'>) =>
      setData((d) => {
        const node = d.nodes.find((n) => n.itemId === itemId);
        if (!node) return d;
        const moved = {
          ...node,
          chats: [{ ...chat, mondayItemId: itemId }, ...node.chats.filter((c) => c.id !== chat.id)],
        };
        const rest = d.nodes.filter((n) => n.itemId !== itemId);
        // Projects with chats come first in their section, newest first.
        return {
          ...d,
          nodes:
            moved.section === 'mine'
              ? [moved, ...rest]
              : [
                  ...rest.filter((n) => n.section === 'mine'),
                  moved,
                  ...rest.filter((n) => n.section === 'all'),
                ],
        };
      }),
  };
}
