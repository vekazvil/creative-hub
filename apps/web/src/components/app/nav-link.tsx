'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { HubIcon, type HubIconName } from './hub-icon';

/** Whether `path` is the page of `href`, or under it. Home is only itself. */
function isActive(href: string, path: string) {
  if (href === '/') return path === '/';
  // "New request" has its own button; the form is not one of "My requests".
  if (href === '/requests') return path === '/requests' || /^\/requests\/(?!new)/.test(path);
  return path === href || path.startsWith(`${href}/`);
}

/** A link in the sidebar: icon, label and an optional count. Dark when it is the current page. */
export function NavLink({
  href,
  icon,
  badge,
  children,
}: {
  href: string;
  icon: HubIconName;
  /** A count shown at the end, e.g. requests waiting for approval. */
  badge?: number;
  children: ReactNode;
}) {
  const active = isActive(href, usePathname());
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex h-10 items-center gap-3 rounded-[14px] pr-3 pl-3.5 text-[15px] leading-none font-medium whitespace-nowrap transition-colors duration-200 outline-none focus-visible:ring-4 focus-visible:ring-ink/15',
        active ? 'bg-ink text-white' : 'text-subtle hover:bg-field hover:text-ink',
      )}
    >
      <HubIcon name={icon} />
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {!!badge && badge > 0 && (
        <span
          className={cn(
            'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums',
            active ? 'bg-white text-ink' : 'bg-tangerine text-white',
          )}
        >
          {badge}
        </span>
      )}
    </Link>
  );
}
