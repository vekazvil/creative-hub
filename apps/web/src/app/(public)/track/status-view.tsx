'use client';

import { formatDate } from '@creative-hub/core';
import { ArrowUp, Bot, LogOut } from 'lucide-react';
import { useEffect, useRef, useState, useTransition } from 'react';

import { StatusBadge } from '@/components/request/status-badge';
import { Button } from '@/components/ui/button';
import type { TrackedRequest } from '@/lib/requests/status';
import { cn } from '@/lib/utils';

import { askAboutStatus, signOutStatus } from './actions';

type Msg = { role: 'user' | 'assistant'; content: string };

const SUGGESTIONS = ['Where is my latest request?', 'When is the first draft due?'];

export function StatusView({
  email,
  requests,
  messages,
}: {
  email: string;
  requests: TrackedRequest[];
  messages: Msg[];
}) {
  const [thread, setThread] = useState<Msg[]>(messages);
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [thread.length, pending]);

  function ask(question: string) {
    const q = question.trim();
    if (!q || pending) return;
    setError(undefined);
    setText('');
    setThread((t) => [...t, { role: 'user', content: q }]);
    start(async () => {
      const res = await askAboutStatus(q);
      if (res.ok) setThread((t) => [...t, { role: 'assistant', content: res.reply }]);
      else {
        setError(res.error);
        setThread((t) => t.slice(0, -1));
        setText(q);
      }
    });
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[30px] leading-tight font-semibold">Your requests</h1>
          <p className="mt-1 text-[15px] text-muted-foreground">Signed in as {email}</p>
        </div>
        <form action={signOutStatus}>
          <Button type="submit" variant="ghost" size="sm">
            <LogOut aria-hidden />
            Sign out
          </Button>
        </form>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <section aria-labelledby="requests-heading" className="space-y-3">
          <h2 id="requests-heading" className="sr-only">
            Requests
          </h2>
          {requests.length === 0 ? (
            <p className="rounded-3xl bg-card p-6 text-[15px] text-muted-foreground shadow-(--shadow-card)">
              No requests sent with this email yet.
            </p>
          ) : (
            requests.map((r) => (
              <article key={r.id} className="rounded-3xl bg-card p-5 shadow-(--shadow-card)">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      {r.type}
                      {r.projectNumber && ` · ${r.projectNumber}`}
                    </div>
                    <h3 className="mt-0.5 text-[17px] font-semibold">{r.title}</h3>
                  </div>
                  <StatusBadge status={r.status} />
                </div>
                <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
                  {[
                    ['Sent', r.sentOn],
                    ['First draft', r.firstDraftOn],
                    ['Final files', r.finalFilesOn],
                  ].map(([label, date]) => (
                    <div key={label}>
                      <dt className="text-muted-foreground">{label}</dt>
                      <dd>{date ? formatDate(date) : '—'}</dd>
                    </div>
                  ))}
                </dl>
                {r.teamLine ? (
                  <p
                    className={cn(
                      'mt-3 rounded-xl px-3 py-2 text-sm',
                      r.waitingOnYou
                        ? 'bg-[#fff1df] font-medium text-[#8a4b00] dark:bg-[#3a2a12] dark:text-[#ffb35c]'
                        : 'bg-secondary text-muted-foreground',
                    )}
                  >
                    {r.teamLine}
                    {r.teamSummary && (
                      <span className="mt-0.5 block font-normal">{r.teamSummary}</span>
                    )}
                  </p>
                ) : (
                  <p className="mt-3 text-sm text-muted-foreground">
                    {r.status === 'pending_approval'
                      ? 'The deadline is under 5 working days, so the PM or creative manager approves it before the team starts.'
                      : r.status === 'rejected'
                        ? r.rejectedBecause
                          ? `Not approved: “${r.rejectedBecause}”`
                          : 'The PM or creative manager didn’t approve it. They’ll follow up with you.'
                        : r.onMonday
                          ? 'The creative team has it on their board.'
                          : 'Being set up for the creative team.'}
                  </p>
                )}
              </article>
            ))
          )}
        </section>

        <section
          aria-labelledby="ask-heading"
          className="flex max-h-[640px] min-h-[420px] flex-col rounded-3xl bg-card shadow-(--shadow-card) lg:sticky lg:top-20"
        >
          <h2
            id="ask-heading"
            className="flex items-center gap-2 border-b border-border px-5 py-4 text-[17px] font-semibold"
          >
            <Bot className="size-5 text-primary" aria-hidden />
            Ask about your requests
          </h2>
          <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4" aria-live="polite">
            {thread.length === 0 && (
              <div className="space-y-2">
                <p className="text-[15px] text-muted-foreground">
                  Ask where a request is, when it’s due, or what happens next.
                </p>
                <div className="flex flex-wrap gap-2">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => ask(s)}
                      className="rounded-full border border-input px-3 py-1 text-sm hover:bg-muted"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {thread.map((m, i) => (
              <div
                key={i}
                className={cn(
                  'max-w-[85%] rounded-2xl px-4 py-2.5 text-[15px] whitespace-pre-wrap',
                  m.role === 'user'
                    ? 'ml-auto bg-primary text-primary-foreground'
                    : 'bg-secondary text-secondary-foreground',
                )}
              >
                {m.content}
              </div>
            ))}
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
              ask(text);
            }}
          >
            {error && <p className="px-2 pb-2 text-sm text-destructive">{error}</p>}
            <div className="flex items-end gap-2">
              <label htmlFor="status-question" className="sr-only">
                Your question
              </label>
              <textarea
                id="status-question"
                rows={1}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    ask(text);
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
      </div>
    </main>
  );
}
