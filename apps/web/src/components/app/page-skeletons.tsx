import type { ReactNode } from 'react';

import { chatMainClass, chatPanelClass } from '@/app/(app)/chat/chat-classes';
import { hubPage } from '@/components/app/hub-field';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/*
 * What a page looks like while it loads (its `loading.tsx`): the same frame as the page, with
 * grey blocks where the content will be, so the screen doesn't jump when it arrives.
 */

/** The page's frame, announced once to screen readers. */
function Loading({ className, children }: { className: string; children: ReactNode }) {
  return (
    <main className={className} aria-busy>
      <span role="status" className="sr-only">
        Loading…
      </span>
      {children}
    </main>
  );
}

const card = 'rounded-[18px] bg-white';

/** Rows of a white list: a title line and a smaller one under it, with a pill on the right. */
function Rows({ count, className }: { count: number; className?: string }) {
  return (
    <ul className={className}>
      {Array.from({ length: count }, (_, i) => (
        <li
          key={i}
          className="flex min-h-[66px] items-center gap-4 border-t border-hairline py-3 first:border-t-0"
        >
          <Skeleton className="hidden h-3 w-16 sm:block" />
          <span className="flex min-w-0 flex-1 flex-col gap-2">
            {/* Varied widths, so it reads as text rather than bars. */}
            <Skeleton className={cn('h-4', ['w-2/3', 'w-1/2', 'w-3/5', 'w-2/5'][i % 4])} />
            <Skeleton className="h-3 w-1/3" />
          </span>
          <Skeleton className="hidden h-8 w-24 md:block" />
          <Skeleton className="h-[25px] w-20 rounded-full" />
        </li>
      ))}
    </ul>
  );
}

/** Home: the overview, the two start cards and the recent requests. */
export function HomeSkeleton() {
  return (
    <Loading className="mx-auto w-full max-w-[1192px] px-4 pb-12 sm:px-6 lg:px-10">
      <section className={cn(card, 'grid gap-9 border border-hairline p-7 lg:grid-cols-2')}>
        <div className="flex min-h-[260px] flex-col">
          <Skeleton className="h-3 w-40" />
          <Skeleton className="mt-8 h-10 w-4/5" />
          <Skeleton className="mt-3 h-10 w-3/5" />
          <Skeleton className="mt-auto h-4 w-28" />
        </div>
        <Skeleton className="h-[260px] rounded-xl" />
      </section>
      <div className="mt-7 grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
        <Skeleton className="min-h-[340px] rounded-[18px] bg-peach/60" />
        <Skeleton className="min-h-[340px] rounded-[18px] bg-white" />
      </div>
      <hr className="mt-[58px] border-line" />
      <section className={cn(card, 'mt-[58px] border border-hairline px-7 pt-2 pb-3')}>
        <div className="flex h-[54px] items-center justify-between">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-14" />
        </div>
        <Rows count={5} className="border-t border-hairline" />
      </section>
    </Loading>
  );
}

/** My requests: title and search, the status bar, then the list. */
export function RequestsSkeleton() {
  return (
    <Loading className="mx-auto flex w-full max-w-[1192px] flex-col gap-6 px-4 pt-3 pb-12 sm:px-6 lg:px-10">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <Skeleton className="h-12 w-72 sm:h-16" />
          <Skeleton className="mt-3 h-5 w-80 max-w-full" />
        </div>
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-11 w-[280px] max-w-full rounded-full bg-white" />
          <Skeleton className="h-11 w-24 rounded-full bg-white" />
        </div>
      </div>
      <section className={cn(card, 'flex flex-col gap-6 p-7 md:flex-row md:gap-9')}>
        <div className="flex shrink-0 flex-col justify-between gap-6 md:h-[190px] md:w-[220px]">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-20 w-28" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-3.5">
          <Skeleton className="h-[150px] rounded-[10px]" />
          <Skeleton className="h-3.5 w-2/3" />
        </div>
      </section>
      <section className={cn(card, 'px-7 py-2')}>
        <Rows count={8} />
      </section>
    </Loading>
  );
}

/** One request: back link, title, the brief on the left and the status on the right. */
export function RequestSkeleton() {
  return (
    <Loading className="mx-auto grid w-full max-w-6xl gap-6 px-4 pt-6 pb-16 sm:px-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
      <div className="min-w-0">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="mt-6 h-3.5 w-48" />
        <Skeleton className="mt-3 h-9 w-3/4" />
        <div className={cn(card, 'mt-6 flex flex-col gap-5 p-7')}>
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[200px_minmax(0,1fr)] sm:gap-6">
              <Skeleton className="h-4 w-28" />
              <Skeleton className={cn('h-4', i % 2 ? 'w-1/2' : 'w-4/5')} />
            </div>
          ))}
        </div>
      </div>
      <div className={cn(card, 'flex flex-col gap-4 p-6')}>
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-[25px] w-28 rounded-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="mt-4 h-40 rounded-xl" />
      </div>
    </Loading>
  );
}

/** Chat: the list of chats on the left and an open conversation. */
export function ChatSkeleton() {
  return (
    <Loading className={chatMainClass}>
      <aside className={cn(card, 'hidden w-[320px] shrink-0 flex-col gap-2 p-5 lg:flex')}>
        <Skeleton className="h-10 rounded-full" />
        <Skeleton className="mt-4 mb-1 h-3 w-20" />
        {Array.from({ length: 9 }, (_, i) => (
          <div key={i} className="flex items-center gap-3 px-2.5 py-2">
            <Skeleton className="size-2 shrink-0 rounded-full" />
            <Skeleton className={cn('h-4', ['w-3/4', 'w-1/2', 'w-2/3'][i % 3])} />
          </div>
        ))}
      </aside>
      <div className={chatPanelClass}>
        <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-8 sm:px-7">
          <Skeleton className="ml-auto h-12 w-2/5 rounded-2xl" />
          <div className="flex flex-col gap-2.5">
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-4 w-3/5" />
          </div>
          <Skeleton className="ml-auto h-10 w-1/3 rounded-2xl" />
          <div className="flex flex-col gap-2.5">
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        </div>
        <div className="mx-auto w-full max-w-3xl px-4 pb-6 sm:px-7">
          <Skeleton className="h-14 rounded-[18px]" />
        </div>
      </div>
    </Loading>
  );
}

/**
 * Any other page: a title, a line under it and a white list. `narrow` for the pages set in a
 * narrow column (notifications).
 */
export function PageSkeleton({ narrow = false, rows = 6 }: { narrow?: boolean; rows?: number }) {
  return (
    <Loading className={narrow ? 'mx-auto w-full max-w-2xl px-4 pt-10 pb-24 sm:px-6' : hubPage}>
      <div>
        <Skeleton className={cn('h-10', narrow ? 'w-56' : 'w-72 sm:h-14')} />
        <Skeleton className="mt-3 h-5 w-96 max-w-full" />
      </div>
      <section className={cn(card, 'px-7 py-2', narrow && 'mt-8')}>
        <Rows count={rows} />
      </section>
    </Loading>
  );
}

/** The pages opened from a shared link (no sign-in): a title and a card under it. */
export function PublicSkeleton() {
  return (
    <Loading className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <Skeleton className="h-9 w-2/3" />
      <Skeleton className="mt-3 h-5 w-1/2" />
      <div className="mt-8 flex flex-col gap-5 rounded-[18px] bg-background p-7">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-11 rounded-xl" />
          </div>
        ))}
      </div>
    </Loading>
  );
}
