import Link from 'next/link';
import { Suspense } from 'react';

import { NotificationBell } from '@/components/notifications/notification-bell';
import type { NotificationView } from '@/components/notifications/notification-row';

import { MondaySyncButton } from './monday-sync-button';
import { TopSearch } from './top-search';
import { UserMenu } from './user-menu';

/**
 * The bar above every page: search and notifications on the right, and for admins the
 * button that reads Monday now. Below the width where the
 * sidebar shows, it also carries the app name and the account menu with the main links.
 */
export function AppTopbar({
  user,
  admin = false,
  notifications,
}: {
  user: { name: string; email: string };
  admin?: boolean;
  /** The bell's starting state: unread count and the newest notifications. */
  notifications: { unread: number; items: NotificationView[] };
}) {
  return (
    <header className="flex h-(--header-h) shrink-0 items-center gap-2.5 px-4 sm:px-6 lg:items-start lg:px-10 lg:pt-6">
      <Link
        href="/"
        className="rounded-lg text-[17px] font-semibold tracking-tight outline-none focus-visible:ring-4 focus-visible:ring-ink/15 lg:hidden"
      >
        Creative Hub
      </Link>
      <div className="ml-auto flex items-center gap-2.5">
        <Suspense fallback={null}>
          <TopSearch className="hidden sm:flex" />
        </Suspense>
        {admin && <MondaySyncButton />}
        <NotificationBell initialUnread={notifications.unread} initialItems={notifications.items} />
        <div className="lg:hidden">
          <UserMenu user={user} admin={admin} />
        </div>
      </div>
    </header>
  );
}
