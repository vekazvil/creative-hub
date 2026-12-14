import { cardDates, cardFlag, formatDate, initials, todayInTexas } from '@creative-hub/core';
import Link from 'next/link';

import { HubIcon } from '@/components/app/hub-icon';
import { requestName, StatusPill } from '@/components/request/request-bits';
import type { RequestCardRow } from '@/components/request/request-card';
import { canApprove, listApprovalCards } from '@/lib/approvals';
import { getBrands } from '@/lib/brands';
import { freshSlackActivity, freshTeamStatus } from '@/lib/jobs';
import { listOwnRequests, ownTabCounts, sentRequestIds } from '@/lib/requests/data';
import { requireSession } from '@/lib/session';
import { cn } from '@/lib/utils';

import { DescribeBox } from './describe-box';

const TZ = 'America/Chicago';

function greeting(date = new Date()) {
  const h = Number(
    new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: TZ }).format(
      date,
    ),
  );
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

/** "Wednesday, December 2", in Texas. */
const longDay = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  timeZone: TZ,
});
const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: TZ });
/** "Fri, Nov 13, 2026" → "Nov 13". */
const shortDate = (iso: string) => formatDate(iso).split(', ')[1] ?? iso;

/** How many of the newest requests Home lists; the rest are on My requests. */
const RECENT = 5;

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const percent = (n: number, total: number) => (total > 0 ? Math.round((n / total) * 100) : 0);

export default async function HomePage() {
  const { user } = await requireSession();
  // What the team's Monday items say now, before the rows are read.
  const sent = await sentRequestIds(user.email);
  await Promise.all([freshTeamStatus(sent), freshSlackActivity(sent)]);
  const [rows, counts, brands, approvals] = await Promise.all([
    listOwnRequests(user.email),
    ownTabCounts(user.email),
    getBrands(),
    // Urgent requests of others that wait for this person's approval.
    canApprove(user.email) ? listApprovalCards() : [],
  ]);
  const today = todayInTexas();
  const brandName = (code: string | null) => brands.find((b) => b.code === code)?.name;

  // The same three tabs as My requests: with the team, not sent yet, and closed.
  const open = counts.active;
  const drafts = counts.drafts;
  const closed = counts.archived;
  const total = open + drafts + closed;

  // What waits on this person: their own requests the team flagged, and others' to approve.
  const flagged = rows.filter((r) => cardFlag(r)).length;
  const toApprove = approvals.filter((a) => !rows.some((r) => r.id === a.id)).length;
  const needYou = flagged + toApprove;

  const recent = [...rows].sort((a, b) => +b.updatedAt - +a.updatedAt).slice(0, RECENT);

  return (
    <main className="mx-auto w-full max-w-[1192px] px-4 pb-12 sm:px-6 lg:px-10">
      <section
        aria-label="Overview"
        className="grid gap-9 rounded-[18px] border border-hairline bg-white p-7 lg:grid-cols-2"
      >
        <div className="flex min-h-[260px] flex-col">
          <p className="text-[13px] leading-4 text-subtle">{longDay.format(new Date())}</p>
          <h1 className="mt-8 text-[34px] leading-[1.12] font-light tracking-[-0.03em] text-faint sm:text-[46px]">
            <span className="flex items-center gap-2.5">
              {greeting()}
              <span
                aria-hidden
                className="inline-flex size-[42px] shrink-0 items-center justify-center rounded-full bg-sky text-base font-semibold tracking-normal text-ink"
              >
                {initials(user.name)}
              </span>
            </span>
            <span className="mt-0.5 block">
              {open > 0 ? (
                <>
                  you have{' '}
                  <span className="font-normal text-ink">
                    {open} {open === 1 ? 'request' : 'requests'}
                  </span>{' '}
                  with the creative team.
                </>
              ) : (
                <>
                  <span className="font-normal text-ink">nothing is open</span> with the creative
                  team.
                </>
              )}
            </span>
          </h1>
          <div className="mt-auto flex flex-wrap items-center gap-3 pt-6">
            <Link
              href="/requests"
              className="rounded-sm text-sm font-medium text-foreground underline underline-offset-2 outline-none hover:text-ink/70 focus-visible:ring-4 focus-visible:ring-ink/15"
            >
              See all requests
            </Link>
            {needYou > 0 && (
              <Link
                href={flagged > 0 ? '/requests' : '/approvals'}
                className="inline-flex h-[25px] items-center gap-1.5 rounded-full bg-peach px-[11px] text-xs font-medium text-ink outline-none hover:bg-peach/80 focus-visible:ring-4 focus-visible:ring-ink/15"
              >
                <span aria-hidden className="size-1.5 rounded-full bg-current" />
                {needYou} {needYou === 1 ? 'needs' : 'need'} you
              </Link>
            )}
          </div>
        </div>

        <StatusMap open={open} drafts={drafts} closed={closed} total={total} />
      </section>

      <div className="mt-7 grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
        <Link
          href="/requests/new"
          className="group flex min-h-[340px] flex-col rounded-[18px] bg-peach p-[26px] outline-none focus-visible:ring-4 focus-visible:ring-ink/20"
        >
          <span className="flex items-start justify-between">
            <span className="text-[13px] leading-4 font-medium text-foreground">
              Start a request
            </span>
            <span className="flex size-10 items-center justify-center rounded-[10px] bg-tangerine text-ink transition-transform duration-300 ease-(--ease-apple) group-hover:rotate-90">
              <HubIcon name="plus" box={20} />
            </span>
          </span>
          <span className="mt-auto block pt-8">
            <span className="block text-[40px] leading-none font-light tracking-[-0.035em] text-foreground">
              New request
            </span>
            <span className="mt-4 block text-sm leading-[1.45] text-ink">
              Pick what you need, or describe it and we’ll suggest the form.
            </span>
            <span className="mt-4 inline-flex h-[41px] items-center gap-2 rounded-full bg-ink px-5 text-sm font-medium text-white transition-colors group-hover:bg-ink/90">
              Start a request
              <HubIcon
                name="arrow"
                box={15}
                className="transition-transform group-hover:translate-x-0.5"
              />
            </span>
          </span>
        </Link>

        <DescribeBox />
      </div>

      <hr className="mt-[58px] border-line" />

      <section
        aria-labelledby="recent-title"
        className="mt-[58px] rounded-[18px] border border-hairline bg-white px-7 pt-2 pb-3"
      >
        <div className="flex h-[54px] items-center justify-between gap-4">
          <h2 id="recent-title" className="text-lg font-medium text-foreground">
            Recent requests
            {recent.length > 0 && (
              <span className="ml-2 text-[13px] font-normal text-subtle">({recent.length})</span>
            )}
          </h2>
          <Link
            href="/requests"
            className="rounded-sm text-sm font-medium text-foreground underline underline-offset-2 outline-none hover:text-ink/70 focus-visible:ring-4 focus-visible:ring-ink/15"
          >
            See all
          </Link>
        </div>
        {recent.length === 0 ? (
          <p className="border-t border-hairline py-8 text-sm text-subtle">
            No requests yet. Start one above, and it will show up here.
          </p>
        ) : (
          <ul>
            {recent.map((r) => (
              <li key={r.id}>
                <RecentRow request={r} brandName={brandName(r.brandCode)} today={today} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

/**
 * The requests by where they stand, as blocks sized by their share: with the creative team, not
 * sent yet, and closed. Each block opens that tab of My requests. The sizes stay within limits
 * so a small share still has room for its label.
 */
function StatusMap({
  open,
  drafts,
  closed,
  total,
}: {
  open: number;
  drafts: number;
  closed: number;
  total: number;
}) {
  const left = total > 0 ? clamp(percent(open, total), 46, 62) : 56;
  const rest = drafts + closed;
  const top = rest > 0 ? clamp(percent(drafts, rest), 42, 66) : 60;
  // The label sits bottom left and the share bottom right, in one row so they never overlap; the
  // share's size follows the block's width (a container), so "100%" fits a narrow block too.
  const block =
    '@container relative flex min-h-0 flex-col justify-between overflow-hidden outline-none transition-[filter] duration-200 hover:brightness-[0.97] focus-visible:brightness-[0.94]';
  const bottom = 'flex items-end justify-between gap-3';
  const share = 'shrink-0 leading-none font-medium tabular-nums';
  return (
    <div className="flex h-[260px] gap-1 overflow-hidden rounded-xl">
      <Link
        href="/requests?tab=active"
        className={cn(block, 'bg-sky-strong pt-3 pr-2.5 pb-[7px] pl-3.5')}
        style={{ width: `${left}%` }}
      >
        <span className="text-[13px] leading-4 font-semibold text-foreground">In progress</span>
        <span className={bottom}>
          <span className="mb-[5px] text-[13px] leading-4 text-ink">
            {open}
            <br />
            {open === 1 ? 'request' : 'requests'}
          </span>
          <span
            className={cn(
              share,
              'text-[clamp(36px,26cqw,64px)] tracking-[-0.04em] text-iris xl:text-[clamp(36px,26cqw,87px)]',
            )}
          >
            {percent(open, total)}%
          </span>
        </span>
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Link
          href="/requests?tab=drafts"
          className={cn(block, 'bg-plum p-2.5')}
          style={{ height: `${top}%` }}
        >
          <span className="text-[13px] leading-4 font-semibold text-white">Drafts</span>
          <span className={bottom}>
            <span className="text-[13px] leading-4 text-white">
              {drafts} not
              <br />
              sent yet
            </span>
            <span
              className={cn(
                share,
                'mb-0.5 text-[clamp(26px,22cqw,44px)] tracking-[-0.035em] text-rose',
              )}
            >
              {percent(drafts, total)}%
            </span>
          </span>
        </Link>
        <Link href="/requests?tab=archived" className={cn(block, 'flex-1 bg-pine p-2.5')}>
          <span className="text-[13px] leading-4 font-semibold text-white">Closed</span>
          <span className={bottom}>
            <span className="mb-0.5 text-[13px] leading-4 text-white">
              {closed} {closed === 1 ? 'project' : 'projects'}
            </span>
            <span
              className={cn(share, 'text-[clamp(22px,16cqw,32px)] tracking-[-0.035em] text-mint')}
            >
              {percent(closed, total)}%
            </span>
          </span>
        </Link>
      </div>
    </div>
  );
}

/** One request as a line: its type, name, brand, final files date and status. Opens the request. */
function RecentRow({
  request: r,
  brandName,
  today,
}: {
  request: RequestCardRow;
  brandName?: string;
  /** Today in Texas (YYYY-MM-DD), to mark an overdue date. */
  today: string;
}) {
  const { name: title, typeName, code } = requestName(r);
  const sent = r.status !== 'draft' && r.submittedAt;
  const when = sent ? `sent ${day.format(r.submittedAt!)}` : `edited ${day.format(r.updatedAt)}`;
  const finalFiles = cardDates(r, today).finalFiles;
  return (
    <Link
      href={`/requests/${r.id}`}
      className="group grid min-h-[66px] grid-cols-[minmax(0,1fr)_auto_16px] items-center gap-x-4 border-t border-hairline py-3 outline-none focus-visible:bg-field sm:grid-cols-[90px_minmax(0,1fr)_auto_16px] md:grid-cols-[90px_minmax(0,1fr)_150px_110px_170px_16px]"
    >
      <span className="hidden truncate text-[11px] font-semibold tracking-[0.06em] text-subtle uppercase sm:block">
        {code}
      </span>
      <span className="min-w-0">
        <span
          className={cn(
            'block truncate text-[15px] leading-[18px] font-medium text-foreground group-hover:underline',
            !r.title && 'text-subtle',
          )}
        >
          {title}
        </span>
        <span className="mt-[3px] block truncate text-[13px] leading-4 text-subtle">
          {typeName} · {when}
        </span>
      </span>
      <span className="hidden min-w-0 md:block">
        <span className="block text-[11px] leading-[13px] text-subtle">Brand</span>
        <span className="mt-[3px] block truncate text-sm leading-[17px] text-foreground">
          {brandName ?? 'Not set'}
        </span>
      </span>
      <span className="hidden min-w-0 md:block">
        <span className="block text-[11px] leading-[13px] text-subtle">Final files</span>
        <span
          className={cn(
            'mt-[3px] block truncate text-sm leading-[17px] text-foreground tabular-nums',
            !finalFiles && 'text-subtle',
            finalFiles?.late && 'text-alert',
          )}
        >
          {finalFiles ? shortDate(finalFiles.date) : 'Not set'}
          {finalFiles?.late && <span className="sr-only"> (overdue)</span>}
        </span>
      </span>
      <span className="flex min-w-0">
        <StatusPill request={r} />
      </span>
      <HubIcon name="chev" box={16} className="text-subtle" />
    </Link>
  );
}
