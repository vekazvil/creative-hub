import {
  CARD_FLAG_LABEL,
  cardDates,
  cardFlag,
  cardStatus,
  CUSTOM_TYPE_ID,
  firstNames,
  formatDate,
  getWorkType,
  renamedOnBoard,
  slackNoticeLine,
  slackNoticeOpen,
  type CardFlag,
  type RequestMode,
  type RequestStatus,
} from '@creative-hub/core';
import { ArrowUpRight, CircleAlert, Eye, Link2, MessageSquareText } from 'lucide-react';
import Link from 'next/link';

import { cn } from '@/lib/utils';

import { PersonAvatar } from './person-avatar';
import { StatusBadge } from './status-badge';

/** Generated forms aren't in the catalog; cards name them by their origin. */
const AI_FORM = { code: 'AI', name: 'Form built by AI' };
export const listType = (id: string) =>
  getWorkType(id) ?? (id === CUSTOM_TYPE_ID ? AI_FORM : undefined);

/** "Fri, Nov 13, 2026" → "Nov 13". */
const shortDate = (iso: string) => formatDate(iso).split(', ')[1] ?? iso;
const day = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'America/Chicago',
});

export interface RequestCardRow {
  id: string;
  title: string | null;
  workType: string;
  mode: RequestMode | string;
  status: RequestStatus;
  brandCode: string | null;
  updatedAt: Date;
  submittedAt: Date | null;
  firstDraftOn: string | null;
  finalFilesOn: string | null;
  publicLinkId: string | null;
  /** Came through the viewer's own public link: its name (may be empty). */
  publicLinkLabel?: string | null;
  /** Who the public link was made for. */
  reporterName?: string | null;
  /** Who filled the form in through a public link: the name and email they gave. */
  sender?: { name?: string; email?: string } | null;
  /** From the team's Monday item, once it has been read. */
  teamPhase?: string | null;
  /** The status as the team has it on their board, e.g. "Not started", and its colour there. */
  teamStatusLabel?: string | null;
  teamStatusColor?: string | null;
  /** Who is responsible on the board: names, and the same people with their photo. */
  teamPeople?: string[] | null;
  teamPeopleInfo?: { id: string; name: string; photoUrl: string | null }[] | null;
  /** Dates as the team planned them on the board. */
  teamDraftDue?: string | null;
  teamFinalDeadline?: string | null;
  teamSummary?: string | null;
  /** The item's name on the team's board; shown when they renamed it. */
  teamItemName?: string | null;
  /** The last message in the project's Slack channel, and what this person has opened. */
  slackNoticeTs?: string | null;
  slackAuthor?: string | null;
  slackSummary?: string | null;
  slackRequesterLastTs?: string | null;
  slackSeenTs?: string | null;
}

const FLAG: Record<CardFlag, { icon: typeof Eye; className: string }> = {
  review: {
    icon: Eye,
    className: 'bg-[#fff1df] text-[#8a4b00] dark:bg-[#3a2a12] dark:text-[#ffb35c]',
  },
  info: {
    icon: CircleAlert,
    className: 'bg-[#f1e8fb] text-[#5b2a91] dark:bg-[#2c1f3d] dark:text-[#c9a3f5]',
  },
  changes: {
    icon: CircleAlert,
    className: 'bg-[#f1e8fb] text-[#5b2a91] dark:bg-[#2c1f3d] dark:text-[#c9a3f5]',
  },
};

/**
 * One request as a card that answers: what is it, who has it, when is it due, and does it need
 * me. Name, type and brand; the responsible people; sent, first draft and final files; the
 * status as on the team's Monday board; and a badge only when the team waits on the requester.
 * When someone wrote in the project's Slack channel, a last line leads to that message.
 *
 * The whole card opens the request through the title's link, stretched over the card; the
 * Slack line is a link of its own on top of it (a link inside a link is not allowed).
 *
 * With `approval`, the card is someone else's urgent request shown to the person who approves
 * it: "Review needed", who sent it, and it opens the Approvals page.
 */
export function RequestCard({
  request: r,
  brandName,
  today,
  approval,
}: {
  request: RequestCardRow;
  brandName?: string;
  /** An urgent request waiting for this person's approval, and who sent it. */
  approval?: { from: string };
  /** Today in Texas (YYYY-MM-DD), to mark overdue dates. */
  today: string;
}) {
  const type = listType(r.workType);
  const typeName = type?.name ?? r.workType;
  const title =
    r.title ||
    (r.workType === CUSTOM_TYPE_ID ? 'Untitled AI form' : `New ${typeName.toLowerCase()}`);
  // Renamed on the team's board: their name leads, the request's own stays underneath.
  const renamed = renamedOnBoard(r.teamItemName, r.title);
  const flag: CardFlag | null = approval ? 'review' : cardFlag(r);
  const status = cardStatus(r);
  const dates = cardDates(r, today);
  const sent = r.status !== 'draft' && r.submittedAt;
  const details = [typeName, brandName, r.mode === 'update' ? 'Update' : undefined].filter(Boolean);
  // Through a public link the request is somebody else's: say whose, and through which link.
  const via = r.publicLinkId
    ? r.publicLinkLabel
      ? `Via public link · ${r.publicLinkLabel}`
      : 'Via public link'
    : null;
  const sender =
    r.publicLinkId && r.sender?.email
      ? r.sender.name?.trim()
        ? `${r.sender.name.trim()} (${r.sender.email})`
        : r.sender.email
      : null;
  const Flag = flag ? FLAG[flag] : null;
  const slack = slackNoticeOpen({
    noticeTs: r.slackNoticeTs,
    requesterLastTs: r.slackRequesterLastTs,
    seenTs: r.slackSeenTs,
  });

  return (
    <article className="group relative flex h-full flex-col rounded-2xl bg-card p-4 shadow-(--shadow-card) transition-all duration-300 ease-(--ease-apple) hover:-translate-y-0.5 hover:shadow-(--shadow-float) has-[a:focus-visible]:ring-4 has-[a:focus-visible]:ring-ring/25">
      <div className="flex min-h-6 items-center justify-between gap-2">
        {flag && Flag ? (
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap',
              Flag.className,
            )}
          >
            <Flag.icon className="size-3.5" aria-hidden />
            {CARD_FLAG_LABEL[flag]}
          </span>
        ) : (
          <span />
        )}
        {status.from === 'team' ? (
          <TeamStatusPill label={status.label} color={status.color} />
        ) : (
          <StatusBadge status={status.status} />
        )}
      </div>

      <h3
        className={cn(
          'mt-3 line-clamp-2 text-[16px] leading-snug font-semibold group-hover:text-primary',
          !r.title && 'font-medium text-muted-foreground',
        )}
      >
        <Link
          href={approval ? '/approvals' : `/requests/${r.id}`}
          className="outline-none after:absolute after:inset-0 after:rounded-2xl"
        >
          {renamed ?? title}
        </Link>
      </h3>
      {renamed && (
        <p className="mt-0.5 truncate text-[13px] text-muted-foreground" title={title}>
          Was “{title}”
        </p>
      )}
      <p className="mt-0.5 truncate text-[13px] text-muted-foreground">{details.join(' · ')}</p>
      {via && (
        <div className="mt-2 space-y-0.5 text-[13px]">
          <p className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
            <Link2 className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">{via}</span>
          </p>
          {r.reporterName && (
            <p className="truncate" title={r.reporterName}>
              <span className="text-muted-foreground">Reporter </span>
              {r.reporterName}
            </p>
          )}
          {sender && (
            <p className="truncate" title={sender}>
              <span className="text-muted-foreground">Sent by </span>
              {sender}
            </p>
          )}
        </div>
      )}

      {flag && r.teamSummary && (
        <p className="mt-2 line-clamp-2 text-[13px] leading-snug text-foreground/80">
          {r.teamSummary}
        </p>
      )}

      <div className="flex-1" />

      {approval ? (
        <p className="mt-3 truncate text-[13px]">
          <span className="text-muted-foreground">From </span>
          {approval.from}
        </p>
      ) : (
        r.status !== 'draft' && <Responsible row={r} />
      )}

      <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-border/70 pt-3 text-xs">
        <DateCell
          label={sent ? 'Sent' : 'Edited'}
          value={day.format(sent ? r.submittedAt! : r.updatedAt)}
        />
        <DateCell
          label="First draft"
          value={dates.firstDraft && shortDate(dates.firstDraft.date)}
        />
        <DateCell
          label="Final files"
          value={dates.finalFiles && shortDate(dates.finalFiles.date)}
          late={dates.finalFiles?.late}
        />
      </dl>

      {slack && (
        // Through our own address, which notes that the message was opened before going on to
        // Slack. A plain link: prefetching it would mark the message as opened.
        <a
          href={`/requests/${r.id}/slack`}
          target="_blank"
          rel="noopener"
          className="relative z-10 -mx-1.5 mt-3 -mb-1.5 flex items-center gap-2 rounded-xl bg-accent/60 px-2.5 py-2 text-[13px] text-accent-foreground transition-colors outline-none hover:bg-accent focus-visible:ring-4 focus-visible:ring-ring/25"
        >
          <MessageSquareText className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1 truncate">
            {slackNoticeLine(r.slackAuthor ?? null, r.slackSummary ?? null)}
          </span>
          <span className="sr-only">Open the message in Slack</span>
          <ArrowUpRight className="size-3.5 shrink-0" aria-hidden />
        </a>
      )}
    </article>
  );
}

/** The status exactly as on the team's Monday board, with the board's colour as a dot. */
function TeamStatusPill({ label, color }: { label: string; color: string | null }) {
  return (
    <span
      title="Status on the creative team's board"
      className="inline-flex min-w-0 items-center gap-1.5 rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium"
    >
      <span
        aria-hidden
        className="size-2 shrink-0 rounded-full bg-muted-foreground/50"
        style={color ? { backgroundColor: color } : undefined}
      />
      <span className="truncate">{label}</span>
    </span>
  );
}

/** Who has it: photos or initials and names; a quiet line while nobody is assigned. */
function Responsible({ row }: { row: RequestCardRow }) {
  const people =
    row.teamPeopleInfo?.length || !row.teamPeople?.length
      ? (row.teamPeopleInfo ?? [])
      : row.teamPeople.map((name) => ({ id: '', name, photoUrl: null }));
  if (!people.length)
    return <p className="mt-3 text-[13px] text-muted-foreground/80">Not assigned yet</p>;
  const names = people.map((p) => p.name);
  const shown = people.slice(0, 3);
  return (
    <div className="mt-3 flex items-center gap-2" title={names.join(', ')}>
      <span className="flex shrink-0 -space-x-1.5">
        {shown.map((p, i) => (
          <PersonAvatar key={`${p.id}-${p.name}-${i}`} name={p.name} photoUrl={p.photoUrl} />
        ))}
        {people.length > shown.length && (
          <span className="inline-flex size-6 items-center justify-center rounded-full bg-secondary text-[10px] font-semibold text-muted-foreground ring-2 ring-card">
            +{people.length - shown.length}
          </span>
        )}
      </span>
      <span className="truncate text-[13px]">
        <span className="sr-only">Responsible: </span>
        {names.length === 1 ? names[0] : firstNames(names)}
      </span>
    </div>
  );
}

function DateCell({
  label,
  value,
  late,
}: {
  label: string;
  value?: string | null | false;
  late?: boolean;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          'mt-0.5 truncate font-medium tabular-nums',
          !value && 'font-normal text-muted-foreground/70',
          late && 'text-destructive',
        )}
      >
        {value || 'Not set'}
        {late && <span className="sr-only"> (overdue)</span>}
      </dd>
    </div>
  );
}
