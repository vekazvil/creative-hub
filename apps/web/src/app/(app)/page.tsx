import { todayInTexas } from '@creative-hub/core';
import { ArrowRight, Plus } from 'lucide-react';
import Link from 'next/link';

import { RequestCard } from '@/components/request/request-card';
import { getBrands } from '@/lib/brands';
import { freshTeamStatus } from '@/lib/jobs';
import { listOwnRequests, sentRequestIds } from '@/lib/requests/data';
import { groupOpen, OPEN_STATUSES } from '@/lib/requests/groups';
import { requireSession } from '@/lib/session';

import { DescribeBox } from './describe-box';

function greeting(date = new Date()) {
  const h = Number(
    new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      hourCycle: 'h23',
      timeZone: 'America/Chicago',
    }).format(date),
  );
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

/** How many cards a group shows on Home before "See all". Blocked and Pending show in full. */
const PROGRESS_LIMIT = 8;

export default async function HomePage() {
  const { user } = await requireSession();
  const first = user.name.split(' ')[0];
  // What the team's Monday items say now, before the cards are read.
  await freshTeamStatus(await sentRequestIds(user.email));
  const [rows, brands] = await Promise.all([listOwnRequests(user.email), getBrands()]);
  const today = todayInTexas();
  const brandName = (code: string | null) => brands.find((b) => b.code === code)?.name;

  // Most pressing first inside a group: nearest deadline, then no date. Drafts are not open
  // with the team; they are counted on their own line below.
  const byDue = rows
    .filter((r) => OPEN_STATUSES.includes(r.status))
    .sort((a, b) => (a.finalFilesOn ?? '9999').localeCompare(b.finalFilesOn ?? '9999'));
  const groups = groupOpen(byDue).filter((g) => g.rows.length > 0);
  const openCount = groups.reduce((n, g) => n + g.rows.length, 0);
  const drafts = rows.filter((r) => r.status === 'draft').length;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pt-6 pb-10 sm:px-6 sm:pt-7">
      <h1 className="text-[30px] leading-tight font-semibold sm:text-[34px]">
        {greeting()}, {first}.
      </h1>
      <p className="mt-1 text-[17px] text-muted-foreground">
        {openCount > 0
          ? 'Here’s what’s open with the creative team. Check it before you send something new.'
          : 'Nothing is open with the creative team right now.'}
      </p>

      {/* Open requests come before the ways to start a new one. */}
      {groups.length > 0 && (
        <div className="mt-6 space-y-7">
          {groups.map((g) => {
            const shown = g.id === 'progress' ? g.rows.slice(0, PROGRESS_LIMIT) : g.rows;
            return (
              <section key={g.id} aria-labelledby={`home-${g.id}`}>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                  <h2 id={`home-${g.id}`} className="text-[19px] font-semibold">
                    {g.label}
                    <span className="ml-2 text-[15px] font-normal text-muted-foreground tabular-nums">
                      {g.rows.length}
                    </span>
                  </h2>
                  <p className="text-sm text-muted-foreground">{g.hint}</p>
                  {shown.length < g.rows.length && (
                    <Link
                      href="/requests"
                      className="ml-auto inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                    >
                      See all {g.rows.length}
                      <ArrowRight className="size-3.5" aria-hidden />
                    </Link>
                  )}
                </div>
                <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {shown.map((r) => (
                    <li key={r.id}>
                      <RequestCard request={r} brandName={brandName(r.brandCode)} today={today} />
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      {drafts > 0 && (
        <Link
          href="/requests?tab=drafts"
          className="mt-5 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-primary"
        >
          You have {drafts} {drafts === 1 ? 'draft' : 'drafts'} not sent yet
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      )}

      <h2 className="mt-9 text-[22px] font-semibold">Start something new</h2>
      <div className="mt-3 grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Link
          href="/requests/new"
          className="group flex flex-col rounded-3xl bg-card p-5 shadow-(--shadow-card) transition-all duration-300 ease-(--ease-apple) hover:-translate-y-0.5 hover:shadow-(--shadow-float) focus-visible:ring-4 focus-visible:ring-ring/25 focus-visible:outline-none"
        >
          <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Plus className="size-5" aria-hidden />
          </div>
          <h3 className="mt-3 text-[19px] font-semibold">New request</h3>
          <p className="mt-1 flex-1 text-[15px] leading-normal text-muted-foreground">
            You know what you need. Pick the type and fill in the form.
          </p>
          <span className="mt-3 inline-flex items-center gap-1.5 text-[15px] font-medium text-primary">
            Start a request
            <ArrowRight
              className="size-4 transition-transform group-hover:translate-x-0.5"
              aria-hidden
            />
          </span>
        </Link>

        <DescribeBox />
      </div>
    </main>
  );
}
