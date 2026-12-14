'use client';

import { formatDate } from '@creative-hub/core';
import { ChevronRight, LogOut } from 'lucide-react';
import Link from 'next/link';
import { useFormStatus } from 'react-dom';

import { StatusBadge } from '@/components/request/status-badge';
import { StatusChat, type StatusMsg } from '@/components/request/status-chat';
import { Button } from '@/components/ui/button';
import type { TrackedRequest } from '@/lib/requests/status';
import { cn } from '@/lib/utils';

import { askAboutStatus, signOutStatus } from './actions';

const SUGGESTIONS = ['Where is my latest request?', 'When is the first draft due?'];

/** Spins while the sign-out runs, so a slow server does not look like a dead click. */
function SignOutButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="ghost" size="sm" loading={pending}>
      {!pending && <LogOut aria-hidden />}
      Sign out
    </Button>
  );
}

export function StatusView({
  email,
  requests,
  messages,
}: {
  email: string;
  requests: TrackedRequest[];
  messages: StatusMsg[];
}) {
  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[30px] leading-tight font-semibold">Your requests</h1>
          <p className="mt-1 text-[15px] text-muted-foreground">Signed in as {email}</p>
        </div>
        <form action={signOutStatus}>
          <SignOutButton />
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
              <Link
                key={r.id}
                href={`/track/${r.id}`}
                className="group block rounded-3xl bg-card p-5 shadow-(--shadow-card) transition-shadow duration-200 hover:shadow-(--shadow-float) focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
              >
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
                <p className="mt-3 flex items-center gap-1 text-sm font-medium text-primary">
                  Open request, files and chat
                  <ChevronRight
                    className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
                    aria-hidden
                  />
                </p>
              </Link>
            ))
          )}
        </section>

        <StatusChat
          messages={messages}
          ask={askAboutStatus}
          suggestions={SUGGESTIONS}
          title="Ask about all your requests"
          help={{
            can: [
              'Which requests you have and where each one is',
              'What is due soon or late',
              'What was said on Slack lately about your newest requests',
            ],
            elsewhere:
              'For one request in detail (its brief, files, Slack channel and who is in it), open it and use its own chat.',
          }}
          intro="Ask which requests you have and where they are. Open a request for its files and its own chat."
        />
      </div>
    </main>
  );
}
