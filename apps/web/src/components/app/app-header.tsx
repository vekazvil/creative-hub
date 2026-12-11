import { Plus } from 'lucide-react';
import Link from 'next/link';

import { Logo } from '@/components/brand/logo';
import { NotificationBell } from '@/components/notifications/notification-bell';
import type { NotificationView } from '@/components/notifications/notification-row';

import { NavLink } from './nav-link';
import { UserMenu } from './user-menu';

export function AppHeader({
  user,
  toApprove = 0,
  admin = false,
  notifications,
}: {
  user: { name: string; email: string };
  /** Admins also get the lists they manage (People, Merch items, Feedback) in the account menu. */
  admin?: boolean;
  /** Urgent requests waiting for a decision, shown on the To approve link. */
  toApprove?: number;
  /** The bell's starting state: unread count and the newest notifications. */
  notifications: { unread: number; items: NotificationView[] };
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-black/[0.06] bg-background/90 backdrop-blur-xl backdrop-saturate-150 dark:border-white/10">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4 sm:px-6 lg:gap-8">
        <Link
          href="/"
          className="flex shrink-0 items-center rounded-lg focus-visible:ring-4 focus-visible:ring-ring/25 focus-visible:outline-none"
        >
          {/* The wordmark gives its room to the links on narrower screens. One mark only: two
              copies would share the gradient id, and a hidden first copy leaves the other blank. */}
          <Logo textClassName="md:max-lg:sr-only" />
        </Link>
        <nav aria-label="Main" className="hidden h-full items-center gap-1 md:flex">
          <NavLink href="/chat">Chat</NavLink>
          <NavLink href="/requests">My requests</NavLink>
          <NavLink href="/work">My work</NavLink>
          <NavLink href="/links">Public links</NavLink>
          <NavLink href="/approvals">
            To approve
            {toApprove > 0 && (
              <span className="ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-[#ff9500] px-1.5 text-[11px] font-semibold text-white tabular-nums">
                {toApprove}
              </span>
            )}
          </NavLink>
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
          <Link
            href="/links?new=1"
            className="group hidden h-9 items-center gap-2 rounded-full bg-primary py-1 pr-1 pl-1 text-[13.5px] font-medium whitespace-nowrap text-primary-foreground shadow-[0_1px_2px_rgb(0_113_227/0.25)] transition-all duration-200 ease-(--ease-apple) hover:bg-primary/90 hover:shadow-[0_4px_14px_-4px_rgb(0_113_227/0.5)] focus-visible:ring-4 focus-visible:ring-ring/25 focus-visible:outline-none active:scale-[0.97] md:inline-flex lg:pr-4"
          >
            <span className="flex size-7 items-center justify-center rounded-full bg-white/20 transition-transform duration-300 ease-(--ease-apple) group-hover:rotate-90">
              <Plus className="size-4" strokeWidth={2.25} aria-hidden />
            </span>
            <span className="sr-only lg:not-sr-only">New public link</span>
          </Link>
          <NotificationBell
            initialUnread={notifications.unread}
            initialItems={notifications.items}
          />
          <UserMenu user={user} admin={admin} />
        </div>
      </div>
    </header>
  );
}
