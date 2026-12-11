import { sortCards, todayInTexas } from '@creative-hub/core';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { ActiveFilters, RequestFilterMenu } from '@/components/request/request-filters';
import { listType, RequestCard } from '@/components/request/request-card';
import { getBrands } from '@/lib/brands';
import { freshSlackActivity, freshTeamStatus } from '@/lib/jobs';
import { queryOwnRequests, sentRequestIds } from '@/lib/requests/data';
import {
  activeFilterCount,
  filtersQuery,
  PAGE_SIZE,
  parseFilters,
  parsePage,
  parseTab,
  TABS,
} from '@/lib/requests/filters';
import { groupOpen } from '@/lib/requests/groups';
import { requireSession } from '@/lib/session';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'My requests' };

const cardGrid = 'mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3';

export default async function RequestsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user } = await requireSession();
  const params = await searchParams;
  const tab = parseTab(params.tab);
  const filters = parseFilters(params);
  const today = todayInTexas();

  // Filtering, counting and paging all happen in the database.
  const sent = await sentRequestIds(user.email);
  await Promise.all([freshTeamStatus(sent), freshSlackActivity(sent)]);
  const [result, brands] = await Promise.all([
    queryOwnRequests(user.email, {
      tab,
      filters,
      page: parsePage(params.page),
      today,
    }),
    getBrands(),
  ]);
  const { rows, total, page, pages, tabCounts, groupCounts } = result;
  const brandName = (code: string | null) => brands.find((b) => b.code === code)?.name;
  const current = TABS.find((t) => t.id === tab)!;
  const filtering = activeFilterCount(filters) > 0;
  const hasAny = result.typeIds.length > 0;

  // The filter menu offers only what the requester actually has.
  const typeOptions = result.typeIds
    .map((id) => ({ id, label: listType(id)?.name ?? id }))
    .sort((x, y) => x.label.localeCompare(y.label));
  const reporterOptions = result.reporters
    .map((r) => ({ id: r.id, label: r.name }))
    .sort((x, y) => x.label.localeCompare(y.label));
  const brandOptions = result.brandCodes
    .map((id) => ({ id, label: brands.find((b) => b.code === id)?.name ?? id }))
    .sort((x, y) => x.label.localeCompare(y.label));

  return (
    <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <h1 className="text-[34px] leading-tight font-semibold">My requests</h1>
      <p className="mt-1 text-[17px] text-muted-foreground">
        Everything open with the creative team, most pressing first.
      </p>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <nav
          aria-label="Requests by status"
          className="inline-flex rounded-full bg-black/[0.05] p-1 dark:bg-white/10"
        >
          {TABS.map((t) => {
            const count = tabCounts[t.id];
            const active = t.id === tab;
            return (
              <Link
                key={t.id}
                href={`/requests${filtersQuery(t.id, filters)}`}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-sm transition-all duration-200',
                  active
                    ? 'bg-background font-medium text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t.label}
                <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
              </Link>
            );
          })}
        </nav>
        <RequestFilterMenu
          tab={tab}
          filters={filters}
          types={typeOptions}
          brands={brandOptions}
          reporters={reporterOptions}
        />
      </div>
      <ActiveFilters
        tab={tab}
        filters={filters}
        types={typeOptions}
        brands={brandOptions}
        reporters={reporterOptions}
      />

      {rows.length === 0 ? (
        <div className="mt-6 rounded-3xl bg-card px-6 py-16 text-center shadow-(--shadow-card)">
          <p className="text-[17px] font-semibold">
            {!hasAny
              ? 'No requests yet'
              : filtering
                ? 'No requests match these filters'
                : `Nothing ${current.label.toLowerCase().startsWith('in ') ? '' : 'in '}${current.label.toLowerCase()}`}
          </p>
          <p className="mt-1 text-[15px] text-muted-foreground">
            {!hasAny
              ? 'Start one with New request at the top.'
              : filtering
                ? 'Try removing a filter.'
                : 'Requests show up here as their status changes.'}
          </p>
        </div>
      ) : tab === 'active' ? (
        // Open requests as cards under their group. Groups follow the order the rows come in.
        <div className="mt-6 space-y-8">
          {groupOpen(sortCards(rows, today))
            .filter((g) => g.rows.length > 0)
            .map((g) => (
              <section key={g.id} aria-labelledby={`group-${g.id}`}>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                  <h2 id={`group-${g.id}`} className="text-[19px] font-semibold">
                    {g.label}
                    <span className="ml-2 text-[15px] font-normal text-muted-foreground tabular-nums">
                      {groupCounts[g.id]}
                    </span>
                  </h2>
                  <p className="text-sm text-muted-foreground">{g.hint}</p>
                </div>
                <ul className={cardGrid}>
                  {g.rows.map((r) => (
                    <li key={r.id}>
                      <RequestCard request={r} brandName={brandName(r.brandCode)} today={today} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
        </div>
      ) : (
        <ul className={cn(cardGrid, 'mt-6')}>
          {rows.map((r) => (
            <li key={r.id}>
              <RequestCard request={r} brandName={brandName(r.brandCode)} today={today} />
            </li>
          ))}
        </ul>
      )}

      {total > 0 && (
        <Pagination
          page={page}
          pages={pages}
          total={total}
          href={(p) => `/requests${filtersQuery(tab, filters, p)}`}
        />
      )}
    </main>
  );
}

/** "21–40 of 57" with previous and next, plus page numbers when there are a few. */
function Pagination({
  page,
  pages,
  total,
  href,
}: {
  page: number;
  pages: number;
  total: number;
  href: (page: number) => string;
}) {
  const from = (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);
  // First, last, and the pages around the current one; gaps become "…".
  const shown = [...new Set([1, page - 1, page, page + 1, pages])]
    .filter((p) => p >= 1 && p <= pages)
    .sort((a, b) => a - b);
  const btn =
    'inline-flex h-9 min-w-9 items-center justify-center rounded-full px-3 text-sm transition-colors';

  return (
    <nav
      aria-label="Pages"
      className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground"
    >
      <span className="tabular-nums">
        {from}–{to} of {total}
      </span>
      {pages > 1 && (
        <div className="flex items-center gap-1">
          {page > 1 ? (
            <Link
              href={href(page - 1)}
              className={cn(btn, 'hover:bg-black/5')}
              aria-label="Previous page"
            >
              <ChevronLeft className="size-4" />
            </Link>
          ) : (
            <span className={cn(btn, 'opacity-40')} aria-hidden>
              <ChevronLeft className="size-4" />
            </span>
          )}
          {shown.map((p, i) => (
            <span key={p} className="flex items-center gap-1">
              {i > 0 && p - shown[i - 1]! > 1 && <span className="px-1">…</span>}
              <Link
                href={href(p)}
                aria-current={p === page ? 'page' : undefined}
                className={cn(
                  btn,
                  'tabular-nums',
                  p === page
                    ? 'bg-foreground font-medium text-background'
                    : 'text-foreground hover:bg-black/5',
                )}
              >
                {p}
              </Link>
            </span>
          ))}
          {page < pages ? (
            <Link
              href={href(page + 1)}
              className={cn(btn, 'hover:bg-black/5')}
              aria-label="Next page"
            >
              <ChevronRight className="size-4" />
            </Link>
          ) : (
            <span className={cn(btn, 'opacity-40')} aria-hidden>
              <ChevronRight className="size-4" />
            </span>
          )}
        </div>
      )}
    </nav>
  );
}
