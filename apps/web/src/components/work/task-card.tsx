import { formatDate } from '@creative-hub/core';
import { AlertTriangle, ExternalLink, MessagesSquare } from 'lucide-react';
import Link from 'next/link';

import { AskAboutTask } from '@/components/work/work-scope';
import type { WorkCard } from '@/lib/my-work';
import { cn } from '@/lib/utils';

/** One task from the team's Monday board: status, dates, the person's part, what blocks it. */
export function TaskCard({ card, today }: { card: WorkCard; today: string }) {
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
        <Link
          href={`/chat/p/${card.id}`}
          className="inline-flex items-center gap-1 text-[14px] font-medium text-primary hover:underline"
        >
          Open in Chat <MessagesSquare className="size-3.5" aria-hidden />
        </Link>
        <AskAboutTask task={{ id: card.id, name: card.name }} />
      </div>
    </li>
  );
}
