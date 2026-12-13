'use client';

import { usePathname, useSearchParams } from 'next/navigation';

import { cn } from '@/lib/utils';

import { HubIcon } from './hub-icon';

/**
 * The search field in the top bar. It opens My requests with the words looked for in the request
 * names; on that page it shows what is being searched.
 */
export function TopSearch({ className }: { className?: string }) {
  const path = usePathname();
  const params = useSearchParams();
  const current = path === '/requests' ? (params.get('q') ?? '') : '';
  return (
    <form
      // A new search starts a fresh field, so the page's own value shows after navigation.
      key={`${path}?${current}`}
      action="/requests"
      role="search"
      className={cn(
        'h-[41px] w-[280px] items-center gap-2.5 rounded-full border border-line bg-white pr-4 pl-3.5 text-subtle transition-shadow focus-within:ring-4 focus-within:ring-ink/10',
        className,
      )}
    >
      <HubIcon name="search" box={16} />
      <label htmlFor="top-search" className="sr-only">
        Search requests
      </label>
      <input
        id="top-search"
        type="search"
        name="q"
        defaultValue={current}
        maxLength={80}
        placeholder="Search requests"
        className="h-full min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-subtle [&::-webkit-search-cancel-button]:appearance-none"
      />
    </form>
  );
}
