import { cardFlag, sortCards, todayInTexas } from '@creative-hub/core';
import { ArrowRight, Plus } from 'lucide-react';
import Link from 'next/link';

import { RequestCard } from '@/components/request/request-card';
import { canApprove, listApprovalCards } from '@/lib/approvals';
import { getBrands } from '@/lib/brands';
import { freshSlackActivity, freshTeamStatus } from '@/lib/jobs';
import { listOwnRequests, sentRequestIds } from '@/lib/requests/data';
import { OPEN_STATUSES } from '@/lib/requests/groups';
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

/**
 * Home is one short list, so nobody is met by everything at once (the client, Dec 2026): every
 * card that needs this person, then the closest due dates until the list has this many cards.
 * The rest, and the groups, are on My requests.
 */
const HOME_CARDS = 6;

export default async function HomePage() {
  const { user } = await requireSession();
  const first = user.name.split(' ')[0];
  // What the team's Monday items say now, before the cards are read.
  const sent = await sentRequestIds(user.email);
  await Promise.all([freshTeamStatus(sent), freshSlackActivity(sent)]);
  const [rows, brands, approvals] = await Promise.all([
    listOwnRequests(user.email),
    getBrands(),
    // Urgent requests of others that wait for this person's approval.
    canApprove(user.email) ? listApprovalCards() : [],
  ]);
  const today = todayInTexas();
  const brandName = (code: string | null) => brands.find((b) => b.code === code)?.name;

  // What needs this person first ("Review needed" on top), then the closest due date, then no
  // date. Drafts are not open with the team; they are counted on their own line below.
  const toApprove = approvals.filter((a) => !rows.some((r) => r.id === a.id));
  const open = sortCards(
    rows.filter((r) => OPEN_STATUSES.includes(r.status)),
    today,
  );
  const flagged = open.filter((r) => cardFlag(r));
  const needYou = flagged.length + toApprove.length;
  const shown = open.slice(0, Math.max(flagged.length, HOME_CARDS - toApprove.length));
  const openCount = open.length;
  const drafts = rows.filter((r) => r.status === 'draft').length;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pt-6 pb-10 sm:px-6 sm:pt-7">
      <h1 className="text-[30px] leading-tight font-semibold sm:text-[34px]">
        {greeting()}, {first}.
      </h1>
      <p className="mt-1 text-[17px] text-muted-foreground">
        {needYou > 0
          ? `${needYou} ${needYou === 1 ? 'request needs' : 'requests need'} you.${openCount > flagged.length ? ' The rest is with the creative team.' : ''}`
          : openCount > 0
            ? 'Here’s what’s open with the creative team. Nothing needs you right now.'
            : 'Nothing is open with the creative team right now.'}
      </p>

      {/* Open requests come before the ways to start a new one. */}
      {(toApprove.length > 0 || shown.length > 0) && (
        <section aria-label="Your requests" className="mt-6">
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {toApprove.map((r) => (
              <li key={r.id}>
                <RequestCard
                  request={r}
                  brandName={brandName(r.brandCode)}
                  today={today}
                  approval={{ from: r.from }}
                />
              </li>
            ))}
            {shown.map((r) => (
              <li key={r.id}>
                <RequestCard request={r} brandName={brandName(r.brandCode)} today={today} />
              </li>
            ))}
          </ul>
          {openCount > 0 && (
            <Link
              href="/requests"
              className="mt-4 inline-flex items-center gap-1 text-[15px] font-medium text-primary hover:underline"
            >
              {shown.length < openCount ? `See all ${openCount} requests` : 'Open My requests'}
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          )}
        </section>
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
