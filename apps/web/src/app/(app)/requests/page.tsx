import { todayInTexas } from '@creative-hub/core';
import type { Metadata } from 'next';
import Link from 'next/link';

import { HubIcon, type HubIconName } from '@/components/app/hub-icon';
import { listType } from '@/components/request/request-card';
import { ActiveFilters, RequestFilterMenu } from '@/components/request/request-filters';
import { RequestsCalendar } from '@/components/requests/calendar-view';
import { RequestsGantt } from '@/components/requests/gantt-view';
import { RequestsList } from '@/components/requests/list-view';
import { getBrands } from '@/lib/brands';
import { freshSlackActivity, freshTeamStatus } from '@/lib/jobs';
import { listOwnSchedule, queryOwnRequests, sentRequestIds } from '@/lib/requests/data';
import {
  activeFilterCount,
  filtersQuery,
  PAGE_SIZE,
  parseFilters,
  parsePage,
  parseTab,
  parseView,
  TABS,
  type RequestsView,
  type TabId,
  type ViewParams,
} from '@/lib/requests/filters';
import { ganttStart, parseMonth } from '@/lib/requests/schedule';
import { requireSession } from '@/lib/session';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'My requests' };

const VIEW_LINKS: { id: RequestsView; label: string; icon: HubIconName }[] = [
  { id: 'list', label: 'List', icon: 'rows' },
  { id: 'calendar', label: 'Calendar', icon: 'calendar' },
  { id: 'gantt', label: 'Gantt', icon: 'gantt' },
];

/** The three parts of the status bar: what they are called, coloured and counted as. */
const SEGMENTS: {
  tab: TabId;
  label: string;
  legend: string;
  block: string;
  number: string;
  dot: string;
}[] = [
  {
    tab: 'active',
    label: 'In progress',
    legend: 'with the creative team',
    block: 'bg-periwinkle text-ink',
    number: 'text-[56px] tracking-[-0.04em] text-iris',
    dot: 'bg-periwinkle',
  },
  {
    tab: 'drafts',
    label: 'Drafts',
    legend: 'not sent yet',
    block: 'bg-plum text-white',
    number: 'text-[56px] tracking-[-0.04em] text-mauve',
    dot: 'bg-plum',
  },
  {
    tab: 'archived',
    label: 'Closed',
    legend: 'delivered, cancelled or not approved',
    block: 'bg-pine text-white',
    number: 'text-[32px] tracking-[-0.04em] text-mint',
    dot: 'bg-pine',
  },
];

export default async function RequestsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user } = await requireSession();
  const params = await searchParams;
  const tab = parseTab(params.tab);
  const view = parseView(params.view);
  const filters = parseFilters(params);
  const today = todayInTexas();
  const month = parseMonth(params.month, today);
  const from = ganttStart(params.from, today);
  // The period is part of the address only once someone moved away from the default.
  const viewParams: ViewParams = {
    view,
    month: typeof params.month === 'string' ? month : null,
    from: typeof params.from === 'string' ? from : null,
  };

  // Filtering, counting and paging all happen in the database.
  const sent = await sentRequestIds(user.email);
  const [brands] = await Promise.all([
    getBrands(),
    freshTeamStatus(sent),
    freshSlackActivity(sent),
  ]);
  // The search words also find a brand by its name.
  const qBrands = filters.q
    ? brands
        .filter((b) => b.name.toLowerCase().includes(filters.q.toLowerCase()))
        .map((b) => b.code)
    : [];
  const [result, schedule] = await Promise.all([
    queryOwnRequests(user.email, { tab, filters, page: parsePage(params.page), today, qBrands }),
    view === 'list' ? [] : listOwnSchedule(user.email, { tab, filters, today, qBrands }),
  ]);
  const { rows, total, page, pages, tabCounts } = result;
  const brandName = (code: string | null) => brands.find((b) => b.code === code)?.name;
  const filtering = activeFilterCount(filters) > 0;
  const hasAny = result.typeIds.length > 0;
  const all = TABS.reduce((n, t) => n + tabCounts[t.id], 0);
  const current = TABS.find((t) => t.id === tab);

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

  // What the search form keeps besides the words: tab, view, period and the other filters.
  const kept = [
    ...new URLSearchParams(filtersQuery(tab, { ...filters, q: '' }, 1, viewParams)).entries(),
  ];

  return (
    <main className="mx-auto flex w-full max-w-[1192px] flex-col gap-6 px-4 pt-3 pb-12 sm:px-6 lg:px-10">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <h1 className="text-[44px] leading-none font-light tracking-[-0.035em] text-ink sm:text-[64px]">
            My requests
          </h1>
          <p className="mt-2 text-lg text-subtle">
            Drafts and everything you’ve sent, newest first.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <form
            action="/requests"
            role="search"
            className="flex h-11 w-[280px] max-w-full items-center gap-2.5 rounded-full bg-white px-4 text-subtle transition-shadow focus-within:ring-4 focus-within:ring-ink/10"
          >
            {kept.map(([name, value]) => (
              <input key={name} type="hidden" name={name} value={value} />
            ))}
            <HubIcon name="search-lg" />
            <label htmlFor="requests-search" className="sr-only">
              Search by title or brand
            </label>
            <input
              id="requests-search"
              type="search"
              name="q"
              defaultValue={filters.q}
              maxLength={80}
              placeholder="Search by title or brand"
              className="h-full min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-subtle [&::-webkit-search-cancel-button]:appearance-none"
            />
          </form>
          <RequestFilterMenu
            tab={tab}
            filters={filters}
            types={typeOptions}
            brands={brandOptions}
            reporters={reporterOptions}
            view={viewParams}
          />
        </div>
      </div>
      <ActiveFilters
        tab={tab}
        filters={filters}
        types={typeOptions}
        brands={brandOptions}
        reporters={reporterOptions}
        view={viewParams}
      />

      <section
        aria-label="Requests by status"
        className="flex flex-col gap-6 rounded-[18px] bg-white p-7 md:flex-row md:gap-9"
      >
        <Link
          href={`/requests${filtersQuery('all', filters, 1, viewParams)}`}
          aria-current={tab === 'all' ? 'page' : undefined}
          className="flex shrink-0 flex-col justify-between gap-6 rounded-lg outline-none focus-visible:ring-4 focus-visible:ring-ink/15 md:h-[190px] md:w-[220px]"
        >
          <span className="text-sm font-medium text-subtle">All requests</span>
          <span>
            <span className="block text-[88px] leading-[0.85] font-light tracking-[-0.05em] text-ink tabular-nums">
              {all}
            </span>
            <span className="mt-1.5 block text-[13px] text-subtle">
              {filtering ? 'Matching your filters' : 'Everything you’ve started'}
            </span>
          </span>
        </Link>
        <div className="flex min-w-0 flex-1 flex-col gap-3.5">
          <div className="flex h-[150px] gap-0.5 overflow-hidden rounded-[10px]">
            {SEGMENTS.map((s) => {
              const count = tabCounts[s.tab];
              const selected = tab === s.tab;
              return (
                <Link
                  key={s.tab}
                  // The one that is picked leads back to everything.
                  href={`/requests${filtersQuery(selected ? 'all' : s.tab, filters, 1, viewParams)}`}
                  aria-current={selected ? 'page' : undefined}
                  aria-label={`${s.label}: ${count}`}
                  className={cn(
                    'flex h-full min-w-fit flex-col justify-between overflow-hidden p-4 font-medium whitespace-nowrap transition-[filter,opacity] duration-200 outline-none hover:brightness-[0.97] focus-visible:brightness-[0.93]',
                    s.block,
                    tab !== 'all' && !selected && 'opacity-45 hover:opacity-80',
                  )}
                  // Width by share, never narrower than its own label and number; an empty bar
                  // splits evenly.
                  style={{ flex: `${all > 0 ? count : 1} 0 0` }}
                >
                  <span className="text-[13px] leading-4">{s.label}</span>
                  <span className={cn('leading-none tabular-nums', s.number)}>
                    {all > 0 ? Math.round((count / all) * 100) : 0}%
                  </span>
                </Link>
              );
            })}
          </div>
          <ul className="flex flex-wrap gap-x-5 gap-y-1.5">
            {SEGMENTS.map((s) => (
              <li key={s.tab} className="flex items-center gap-2 text-[13px] text-subtle">
                <span aria-hidden className={cn('size-2.5 rounded-[3px]', s.dot)} />
                <span>
                  <span className="font-medium text-ink tabular-nums">{tabCounts[s.tab]}</span>{' '}
                  {s.legend}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        {current ? (
          <p className="flex items-center gap-2 text-sm text-subtle">
            Showing <span className="font-medium text-ink">{current.label}</span>
            <Link
              href={`/requests${filtersQuery('all', filters, 1, viewParams)}`}
              className="rounded-sm font-medium text-ink underline underline-offset-2 outline-none hover:text-ink/70 focus-visible:ring-4 focus-visible:ring-ink/15"
            >
              Show all
            </Link>
          </p>
        ) : (
          <span />
        )}
        <nav aria-label="View" className="flex gap-0.5 rounded-full bg-white p-1">
          {VIEW_LINKS.map((v) => {
            const active = v.id === view;
            return (
              <Link
                key={v.id}
                href={`/requests${filtersQuery(tab, filters, 1, { ...viewParams, view: v.id })}`}
                scroll={false}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-[7px] rounded-full px-4 py-[9px] text-sm leading-[17px] font-medium transition-colors outline-none focus-visible:ring-4 focus-visible:ring-ink/15',
                  active ? 'bg-ink text-white' : 'text-subtle hover:text-ink',
                )}
              >
                <HubIcon name={v.icon} box={16} />
                {v.label}
              </Link>
            );
          })}
        </nav>
      </div>

      {total === 0 ? (
        <div className="rounded-[18px] bg-white px-6 py-16 text-center">
          <p className="text-[17px] font-medium text-ink">
            {!hasAny
              ? 'No requests yet'
              : filtering
                ? 'No requests match'
                : `Nothing in ${(current?.label ?? 'this list').toLowerCase()}`}
          </p>
          <p className="mt-1 text-[15px] text-subtle">
            {!hasAny
              ? 'Start one with New request in the sidebar.'
              : filtering
                ? 'Try other words or remove a filter.'
                : 'Requests show up here as their status changes.'}
          </p>
        </div>
      ) : view === 'calendar' ? (
        <RequestsCalendar
          rows={schedule}
          month={month}
          today={today}
          href={(m) => `/requests${filtersQuery(tab, filters, 1, { view, month: m })}`}
        />
      ) : view === 'gantt' ? (
        <RequestsGantt
          rows={schedule}
          from={from}
          today={today}
          brandName={brandName}
          href={(f) => `/requests${filtersQuery(tab, filters, 1, { view, from: f })}`}
        />
      ) : (
        <>
          <RequestsList rows={rows} brandName={brandName} today={today} />
          <Pagination
            page={page}
            pages={pages}
            total={total}
            href={(p) => `/requests${filtersQuery(tab, filters, p, viewParams)}`}
          />
        </>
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
    'inline-flex size-10 items-center justify-center rounded-full text-sm font-medium tabular-nums transition-colors outline-none focus-visible:ring-4 focus-visible:ring-ink/15';
  const idle = 'bg-white text-ink hover:bg-field';

  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3">
      <span className="text-[13px] text-subtle tabular-nums">
        {from}–{to} of {total}
      </span>
      {pages > 1 && (
        <div className="flex items-center gap-1.5">
          {page > 1 ? (
            <Link href={href(page - 1)} className={cn(btn, idle)} aria-label="Previous page">
              ‹
            </Link>
          ) : (
            <span className={cn(btn, 'bg-white text-ink opacity-40')} aria-hidden>
              ‹
            </span>
          )}
          {shown.map((p, i) => (
            <span key={p} className="flex items-center gap-1.5">
              {i > 0 && p - shown[i - 1]! > 1 && <span className="px-1 text-subtle">…</span>}
              <Link
                href={href(p)}
                aria-current={p === page ? 'page' : undefined}
                className={cn(btn, p === page ? 'bg-ink text-white' : idle)}
              >
                {p}
              </Link>
            </span>
          ))}
          {page < pages ? (
            <Link href={href(page + 1)} className={cn(btn, idle)} aria-label="Next page">
              ›
            </Link>
          ) : (
            <span className={cn(btn, 'bg-white text-ink opacity-40')} aria-hidden>
              ›
            </span>
          )}
        </div>
      )}
    </nav>
  );
}
