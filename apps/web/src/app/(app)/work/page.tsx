import { formatDate, todayInTexas } from '@creative-hub/core';
import { AlertTriangle, ExternalLink } from 'lucide-react';
import type { Metadata } from 'next';

import { AskAboutTask, WorkChat, WorkScope } from '@/components/work/work-scope';
import { listWorkMessages, loadWork, toCard, workOn, type WorkCard } from '@/lib/my-work';
import { requireSession } from '@/lib/session';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'My work' };

function Task({ card, today }: { card: WorkCard; today: string }) {
  const due = card.finalDeadline ?? card.draftDue;
  const late = !!due && due < today;
  return (
    <li className="rounded-3xl bg-card p-5 shadow-(--shadow-card)">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h3 className="min-w-0 text-[16px] leading-snug font-semibold">{card.name}</h3>
        {card.status && (
          <span className="shrink-0 rounded-full bg-accent px-2.5 py-0.5 text-[13px] font-medium text-accent-foreground">
            {card.status}
          </span>
        )}
      </div>
      <dl className="mt-3 grid gap-x-6 gap-y-1 text-[14px] sm:grid-cols-2">
        <div className="flex gap-2">
          <dt className="text-muted-foreground">First draft</dt>
          <dd>{card.draftDue ? formatDate(card.draftDue) : 'Not set'}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">Final</dt>
          <dd className={cn(late && 'font-medium text-destructive')}>
            {card.finalDeadline ? formatDate(card.finalDeadline) : 'Not set'}
            {late && ' · late'}
          </dd>
        </div>
        {card.part.length > 0 ? (
          <div className="flex gap-2 sm:col-span-2">
            <dt className="text-muted-foreground">Your part</dt>
            <dd>{card.part.join(', ')}</dd>
          </div>
        ) : (
          <div className="flex gap-2 sm:col-span-2">
            <dt className="text-muted-foreground">Responsible</dt>
            <dd>{card.responsible.join(', ') || 'Nobody yet'}</dd>
          </div>
        )}
      </dl>
      {card.blockers.length > 0 && (
        <ul className="mt-3 space-y-1.5 rounded-2xl bg-[#fff4e5] p-3 text-[14px] text-[#8a4b00] dark:bg-[#3a2a12] dark:text-[#ffb35c]">
          {card.blockers.map((b, i) => (
            <li key={i} className="flex gap-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                {b.what}
                {b.who.length > 0 && (
                  <>
                    {' '}
                    · waiting on <strong className="font-semibold">{b.who.join(', ')}</strong>
                  </>
                )}
              </span>
            </li>
          ))}
          {card.moreBlockers > 0 && (
            <li className="pl-6">And {card.moreBlockers} more open steps before yours.</li>
          )}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1">
        {card.url && (
          <a
            href={card.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[14px] font-medium text-primary hover:underline"
          >
            Open on Monday <ExternalLink className="size-3.5" aria-hidden />
          </a>
        )}
        <AskAboutTask task={{ id: card.id, name: card.name }} />
      </div>
    </li>
  );
}

export default async function WorkPage() {
  const { user } = await requireSession();
  if (!workOn())
    return (
      <main className="mx-auto max-w-3xl px-4 pt-10 pb-24 sm:px-6">
        <h1 className="text-[34px] leading-tight font-semibold">My work</h1>
        <p className="mt-3 text-[17px] text-muted-foreground">
          Monday isn’t connected here, so there are no tasks to show.
        </p>
      </main>
    );

  let view: Awaited<ReturnType<typeof loadWork>> | undefined;
  try {
    view = await loadWork(user);
  } catch (error) {
    console.error('my work: board read failed', error);
  }
  const today = todayInTexas();
  const own = view ? view.tasks.map((t) => toCard(view, t, true)) : [];
  const ownIds = new Set(own.map((c) => c.id));
  const rest = view?.all
    ? view.all.filter((t) => !ownIds.has(t.id)).map((t) => toCard(view, t, false))
    : [];
  const blocked = own.filter((c) => c.blockers.length).length;

  return (
    <main className="mx-auto max-w-6xl px-4 pt-10 pb-24 sm:px-6">
      <h1 className="text-[34px] leading-tight font-semibold sm:text-[40px]">My work</h1>
      <p className="mt-2 max-w-2xl text-[17px] text-muted-foreground">
        {!view
          ? 'The board could not be read right now. Try again in a moment.'
          : !view.onMonday
            ? 'Nobody on Monday has your email, so your tasks can’t be found. An admin can check that your Monday account uses the same email.'
            : own.length
              ? `${own.length} open ${own.length === 1 ? 'task' : 'tasks'} on the team’s board${blocked ? `, ${blocked} waiting on someone` : ''}.`
              : 'Nothing open with your name on the team’s board.'}
      </p>

      <WorkScope>
        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
          <div className="space-y-10">
            {own.length > 0 && (
              <ul className="space-y-3">
                {own.map((c) => (
                  <Task key={c.id} card={c} today={today} />
                ))}
              </ul>
            )}
            {view?.all && (
              <section>
                <h2 className="text-[22px] font-semibold">Everyone’s open tasks</h2>
                <p className="mt-1 text-[15px] text-muted-foreground">
                  You see these because you are an admin: {rest.length} more on the board.
                </p>
                <ul className="mt-4 space-y-3">
                  {rest.slice(0, 60).map((c) => (
                    <Task key={c.id} card={c} today={today} />
                  ))}
                </ul>
                {rest.length > 60 && (
                  <p className="mt-3 text-[14px] text-muted-foreground">
                    And {rest.length - 60} more. Ask the assistant about any of them.
                  </p>
                )}
              </section>
            )}
          </div>
          <WorkChat
            messages={(await listWorkMessages(user.email)).map((m) => ({
              role: m.role as 'user' | 'assistant',
              content: m.content,
            }))}
            title="Ask about your work"
            intro="Ask what is on your plate, what is due first, or who you are waiting on."
            suggestions={[
              'What do I have this week?',
              'Who is blocking me?',
              'What should I do first?',
              ...(view?.role === 'admin' ? ['What is late on the board?'] : []),
            ]}
          />
        </div>
      </WorkScope>
    </main>
  );
}
