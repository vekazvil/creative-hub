import {
  CUSTOM_TYPE_ID,
  formatDate,
  getWorkType,
  teamStatusLine,
  type TeamPhase,
  type RequestMode,
  type RequestStatus,
} from '@creative-hub/core';
import { CalendarDays, Hourglass, Users } from 'lucide-react';
import Link from 'next/link';

import { cn } from '@/lib/utils';

import { StatusBadge } from './status-badge';

/** Generated forms aren't in the catalog; cards name them by their origin. */
const AI_FORM = { code: 'AI', name: 'Form built by AI' };
export const listType = (id: string) =>
  getWorkType(id) ?? (id === CUSTOM_TYPE_ID ? AI_FORM : undefined);

/** "Fri, Nov 13, 2026" → "Nov 13". */
const shortDate = (iso: string) => formatDate(iso).split(', ')[1] ?? iso;
const edited = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });

export interface RequestCardRow {
  id: string;
  title: string | null;
  workType: string;
  mode: RequestMode | string;
  status: RequestStatus;
  brandCode: string | null;
  updatedAt: Date;
  submittedAt: Date | null;
  finalFilesOn: string | null;
  publicLinkId: string | null;
  /** From the team's Monday item, once it has been read. */
  teamPhase?: string | null;
  /** The status as the team has it on their board, e.g. "Not started". */
  teamStatusLabel?: string | null;
  teamPeople?: string[] | null;
  teamSummary?: string | null;
}

/** One request as a small card: type, title, brand, due date and status. */
export function RequestCard({
  request: r,
  brandName,
  today,
}: {
  request: RequestCardRow;
  brandName?: string;
  /** Today in Texas (YYYY-MM-DD), to mark overdue dates. */
  today: string;
}) {
  const type = listType(r.workType);
  const open = r.status !== 'draft' && r.status !== 'rejected' && r.status !== 'cancelled';
  const overdue = open && !!r.finalFilesOn && r.finalFilesOn < today;
  const tags = [
    type?.name ?? r.workType,
    brandName,
    r.mode === 'update' ? 'Update' : undefined,
    r.publicLinkId ? 'Public link' : undefined,
  ].filter(Boolean);

  return (
    <Link
      href={`/requests/${r.id}`}
      className="group flex h-full flex-col rounded-2xl bg-card p-4 shadow-(--shadow-card) transition-all duration-300 ease-(--ease-apple) hover:-translate-y-0.5 hover:shadow-(--shadow-float) focus-visible:ring-4 focus-visible:ring-ring/25 focus-visible:outline-none"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex h-6 items-center rounded-md bg-secondary px-1.5 text-[10px] font-semibold tracking-wide text-muted-foreground">
          {type?.code ?? '-'}
        </span>
        <StatusBadge status={r.status} />
      </div>
      <h3
        className={cn(
          'mt-3 line-clamp-2 text-[15px] leading-snug font-medium group-hover:text-primary',
          !r.title && 'text-muted-foreground',
        )}
      >
        {r.title ||
          (r.workType === CUSTOM_TYPE_ID
            ? 'Untitled AI form'
            : `New ${type?.name.toLowerCase() ?? 'request'}`)}
      </h3>
      <ul className="mt-2 flex flex-1 flex-wrap content-start gap-1.5">
        {tags.map((t) => (
          <li
            key={t}
            className="rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground"
          >
            {t}
          </li>
        ))}
      </ul>
      {r.teamPhase && <TeamLine row={r} />}
      <div className="mt-3 flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span
          className={cn(
            'inline-flex items-center gap-1',
            overdue && 'font-medium text-destructive',
          )}
        >
          <CalendarDays className="size-3.5" aria-hidden />
          {r.finalFilesOn
            ? `${overdue ? 'Was due' : 'Due'} ${shortDate(r.finalFilesOn)}`
            : 'No date yet'}
        </span>
        <span className="tabular-nums">
          {r.submittedAt ? 'Sent' : 'Edited'} {edited.format(r.submittedAt ?? r.updatedAt)}
        </span>
      </div>
    </Link>
  );
}

/** "Waiting on you: Nabor asks you to confirm the copy" or "In production · with Florence". */
function TeamLine({ row }: { row: RequestCardRow }) {
  const phase = row.teamPhase as TeamPhase;
  const waiting = phase === 'waiting_on_you';
  const line = teamStatusLine({
    phase,
    people: row.teamPeople ?? [],
    statusLabel: row.teamStatusLabel,
  });
  return (
    <p
      className={cn(
        'mt-3 flex items-start gap-1.5 rounded-xl px-2.5 py-1.5 text-xs',
        waiting
          ? 'bg-[#fff1df] font-medium text-[#8a4b00] dark:bg-[#3a2a12] dark:text-[#ffb35c]'
          : 'bg-secondary text-muted-foreground',
      )}
    >
      {waiting ? (
        <Hourglass className="mt-px size-3.5 shrink-0" aria-hidden />
      ) : (
        <Users className="mt-px size-3.5 shrink-0" aria-hidden />
      )}
      <span className="line-clamp-2">
        {line}
        {waiting && row.teamSummary ? `: ${row.teamSummary}` : ''}
      </span>
    </p>
  );
}
