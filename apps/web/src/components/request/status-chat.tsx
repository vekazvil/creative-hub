'use client';

import { ArrowUp, Bot, Download, FileText, HelpCircle, X } from 'lucide-react';
import { Fragment, useEffect, useId, useRef, useState, useTransition, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type StatusMsg = { role: 'user' | 'assistant'; content: string };

/** What a chat is about: one named thing (a task), or everything when there is none. */
export type ChatTopic = { id: string; name: string };

export type AskResult =
  | {
      ok: true;
      reply: string;
      /** Chats with a scope: what the answer was about; null for everything. */
      about?: ChatTopic | null;
    }
  | { ok: false; error: string };

const AMBER = 'bg-[#fff1df] text-[#8a4b00] dark:bg-[#3a2a12] dark:text-[#ffb35c]';
const GREEN = 'bg-success/10 text-success';
const BLUE = 'bg-accent text-accent-foreground';
const PURPLE = 'bg-[#f3ecfd] text-[#6b3fc9] dark:bg-[#271b40] dark:text-[#b79bf5]';
const RED = 'bg-destructive/10 text-destructive';
const GREY = 'bg-background text-muted-foreground';

/** Color of a status the assistant names: it says how much the status needs from the reader. */
function statusTone(label: string): string {
  const s = label.toLowerCase();
  if (
    /waiting on you|for feedback|requester review|missing info|needs changes|waiting for approval/.test(
      s,
    )
  )
    return AMBER;
  if (/stuck|not approved|rejected|needs attention|overdue|late/.test(s)) return RED;
  if (/delivered|done|production|in progress|working/.test(s)) return GREEN;
  if (/review/.test(s)) return PURPLE;
  if (/hold|cancel|not started|draft/.test(s)) return GREY;
  return BLUE;
}

/** Inline pieces of a line: [[status]] labels, **bold** and links. */
function inline(text: string, key: string): ReactNode[] {
  return text
    .split(
      /(\[\[.+?\]\]|\*\*.+?\*\*|https:\/\/[^\s<>"]*[^\s<>".,;:!?)\]]|\/(?:api\/requests|track)\/[\w-]+\/files\/[^\s<>"]+)/g,
    )
    .map((part, i) => {
      const k = `${key}-${i}`;
      if (part.startsWith('[[') && part.endsWith(']]')) {
        const label = part.slice(2, -2);
        return (
          <span
            key={k}
            className={cn(
              'inline-block rounded-full px-2 py-px align-baseline text-[13px] font-medium whitespace-nowrap',
              statusTone(label),
            )}
          >
            {label}
          </span>
        );
      }
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4)
        return (
          <strong key={k} className="font-semibold">
            {inline(part.slice(2, -2), k)}
          </strong>
        );
      const appFile = /^\/(api\/requests|track)\//.test(part);
      if (part.startsWith('https://') || appFile)
        return (
          <a
            key={k}
            href={part}
            target="_blank"
            rel="noreferrer"
            className="font-medium break-all text-primary underline underline-offset-2"
          >
            {appFile ? fileName(part) : part}
          </a>
        );
      return <Fragment key={k}>{part}</Fragment>;
    });
}

/** A file of the request, served by the app: `/api/requests/…` or, for guests, `/track/…`. */
const FILE_LINK = /^\/(?:api\/requests|track)\/[\w-]+\/files\/[\w-]+\/[^\s/]+$/;
const IMAGE = /\.(png|jpe?g|gif|webp|avif)$/i;

function fileName(href: string) {
  try {
    return decodeURIComponent(href.split('/').at(-1)!);
  } catch {
    return href.split('/').at(-1)!;
  }
}

/** The file itself in the answer: a picture, or a document to open and download. */
function FileBlock({ href }: { href: string }) {
  const name = fileName(href);
  if (IMAGE.test(name))
    return (
      <figure className="space-y-1.5">
        <a href={href} target="_blank" rel="noreferrer" className="block">
          {/* eslint-disable-next-line @next/next/no-img-element -- served by our own route */}
          <img
            src={href}
            alt={name}
            loading="lazy"
            className="max-h-64 w-auto rounded-xl border border-border bg-background object-contain"
          />
        </a>
        <figcaption className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <span className="min-w-0 truncate">{name}</span>
          <a
            href={`${href}?download=1`}
            className="inline-flex shrink-0 items-center gap-1 font-medium text-primary hover:underline"
          >
            <Download className="size-3.5" aria-hidden />
            Download
          </a>
        </figcaption>
      </figure>
    );
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-background p-2.5">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
        <FileText className="size-5" aria-hidden />
      </span>
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="min-w-0 flex-1 truncate text-[14px] font-medium hover:underline"
      >
        {name}
      </a>
      <a
        href={`${href}?download=1`}
        aria-label={`Download ${name}`}
        className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <Download className="size-4" aria-hidden />
      </a>
    </div>
  );
}

/**
 * The assistant's answer as readable text: a sentence, then one fact per line. Lines that
 * start with "- " become a list; everything else stays a paragraph.
 */
export function Formatted({ text }: { text: string }) {
  const blocks: { list: boolean; lines: string[]; file?: string }[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    // A file link on its own line (also as a list item or in **…**) is shown as the file.
    const href = line
      .replace(/^[-•*]\s+/, '')
      .replace(/^\*\*(.*)\*\*$/, '$1')
      .trim();
    if (FILE_LINK.test(href)) {
      blocks.push({ list: false, lines: [], file: href });
      continue;
    }
    const list = /^[-•*]\s+/.test(line);
    const last = blocks.at(-1);
    if (list && last?.list) last.lines.push(line.replace(/^[-•*]\s+/, ''));
    else blocks.push({ list, lines: [list ? line.replace(/^[-•*]\s+/, '') : line] });
  }
  return (
    // A long address or link has no spaces, so it breaks inside the word and stays in the bubble.
    <div className="space-y-2 wrap-anywhere">
      {blocks.map((b, i) =>
        b.file ? (
          <FileBlock key={i} href={b.file} />
        ) : b.list ? (
          <ul key={i} className="space-y-1.5">
            {b.lines.map((line, k) => (
              <li key={k} className="leading-snug">
                {inline(line, `${i}-${k}`)}
              </li>
            ))}
          </ul>
        ) : (
          <p key={i}>{inline(b.lines[0]!, String(i))}</p>
        ),
      )}
    </div>
  );
}

/**
 * The status assistant's chat: questions about the person's own requests, answered from what
 * the creative team's Monday items say. Used on the public status page and on a sent request.
 */
export function StatusChat({
  messages,
  ask,
  suggestions,
  help,
  scope,
  title = 'Ask about your requests',
  intro = 'Ask where a request is, when it’s due, or what happens next.',
  className,
}: {
  messages: StatusMsg[];
  title?: string;
  /** Shown before the first question. */
  intro?: string;
  /** Server action that answers one question and keeps both messages. */
  ask: (question: string, topicId?: string) => Promise<AskResult>;
  suggestions: string[];
  /** What this chat knows and what to ask elsewhere, behind a small "?" in the header. */
  help?: { can: string[]; elsewhere?: string };
  /**
   * Shows what the conversation is about as a chip above the question: one thing, or
   * `allLabel` when it is general. It follows the answers and the reader can clear it.
   */
  scope?: {
    current: ChatTopic | null;
    allLabel: string;
    onChange: (topic: ChatTopic | null) => void;
  } | null;
  className?: string;
}) {
  const headingId = useId();
  const inputId = useId();
  const [thread, setThread] = useState<StatusMsg[]>(messages);
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const [helpOpen, setHelpOpen] = useState(false);
  const helpId = useId();
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [thread.length, pending]);

  function send(question: string) {
    const q = question.trim();
    if (!q || pending) return;
    setError(undefined);
    setText('');
    setThread((t) => [...t, { role: 'user', content: q }]);
    start(async () => {
      const res = await ask(q, scope?.current?.id);
      if (res.ok) {
        setThread((t) => [...t, { role: 'assistant', content: res.reply }]);
        if (res.about !== undefined) scope?.onChange(res.about);
      } else {
        setError(res.error);
        setThread((t) => t.slice(0, -1));
        setText(q);
      }
    });
  }

  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        'flex max-h-[640px] min-h-[420px] flex-col rounded-3xl bg-card shadow-(--shadow-card) lg:sticky lg:top-20',
        className,
      )}
    >
      <h2
        id={headingId}
        className="flex items-center gap-2 border-b border-border px-5 py-4 text-[17px] font-semibold"
      >
        <Bot className="size-5 text-primary" aria-hidden />
        <span className="min-w-0 flex-1">{title}</span>
        {help && (
          <button
            type="button"
            onClick={() => setHelpOpen((o) => !o)}
            aria-expanded={helpOpen}
            aria-controls={helpId}
            aria-label="What can I ask here?"
            title="What can I ask here?"
            className={cn(
              '-mr-1.5 flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
              helpOpen && 'bg-muted text-foreground',
            )}
          >
            <HelpCircle className="size-[18px]" aria-hidden />
          </button>
        )}
      </h2>
      {help && helpOpen && (
        <div
          id={helpId}
          className="border-b border-border bg-muted/40 px-5 py-3 text-[13px] leading-snug text-muted-foreground"
        >
          <p className="font-medium text-foreground">What you can ask here</p>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
            {help.can.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          {help.elsewhere && <p className="mt-2">{help.elsewhere}</p>}
        </div>
      )}
      <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4" aria-live="polite">
        {thread.length === 0 && (
          <div className="space-y-2">
            <p className="text-[15px] text-muted-foreground">{intro}</p>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => send(s)}
                  className="rounded-full border border-input px-3 py-1 text-left text-sm hover:bg-muted"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {thread.map((m, i) =>
          m.role === 'user' ? (
            <div
              key={i}
              className="ml-auto w-fit max-w-[85%] rounded-2xl bg-primary px-4 py-2.5 text-[15px] whitespace-pre-wrap text-primary-foreground"
            >
              {m.content}
            </div>
          ) : (
            <div
              key={i}
              className="w-fit max-w-[92%] rounded-2xl bg-secondary px-4 py-3 text-[15px] leading-relaxed text-secondary-foreground"
            >
              <Formatted text={m.content} />
            </div>
          ),
        )}
        {pending && (
          <div className="w-fit animate-pulse rounded-2xl bg-secondary px-4 py-2.5 text-[15px] text-muted-foreground">
            Checking…
          </div>
        )}
        <div ref={end} />
      </div>
      <form
        className="border-t border-border p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        {error && <p className="px-2 pb-2 text-sm text-destructive">{error}</p>}
        {scope && (
          <div className="flex items-center gap-2 px-1 pb-2 text-[13px]">
            <span className="shrink-0 text-muted-foreground">About</span>
            {scope.current ? (
              <span className="inline-flex min-w-0 items-center gap-1 rounded-full bg-accent py-0.5 pr-1 pl-2.5 font-medium text-accent-foreground">
                <span className="truncate" title={scope.current.name}>
                  {scope.current.name}
                </span>
                <button
                  type="button"
                  onClick={() => scope.onChange(null)}
                  aria-label={`Stop asking about ${scope.current.name}`}
                  className="flex size-5 shrink-0 items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/15"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              </span>
            ) : (
              <span className="rounded-full bg-muted px-2.5 py-0.5 font-medium text-muted-foreground">
                {scope.allLabel}
              </span>
            )}
          </div>
        )}
        <div className="flex items-end gap-2">
          <label htmlFor={inputId} className="sr-only">
            Your question
          </label>
          <textarea
            id={inputId}
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send(text);
              }
            }}
            placeholder="Where is my project?"
            className="block max-h-32 min-h-11 flex-1 resize-none rounded-2xl border border-input bg-background px-4 py-2.5 text-[15px] outline-none focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/15"
          />
          <Button type="submit" size="icon" aria-label="Ask" disabled={!text.trim() || pending}>
            <ArrowUp aria-hidden />
          </Button>
        </div>
      </form>
    </section>
  );
}
