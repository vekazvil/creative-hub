import { Settings } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { NotificationList } from '@/components/notifications/notification-list';
import { listNotifications } from '@/lib/notifications';
import { requireSession } from '@/lib/session';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Notifications' };

const PAGE = 30;

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; before?: string }>;
}) {
  const { user } = await requireSession();
  const params = await searchParams;
  const unreadOnly = params.filter === 'unread';
  const before = Number(params.before);
  const { items, more } = await listNotifications(user.email, {
    limit: PAGE,
    before: Number.isSafeInteger(before) && before > 0 ? before : undefined,
    unreadOnly,
  });
  const tab = (active: boolean) =>
    cn(
      'rounded-full px-4 py-1.5 text-[14px] font-medium transition-colors focus-visible:ring-4 focus-visible:ring-ring/25 focus-visible:outline-none',
      active
        ? 'bg-foreground text-background'
        : 'text-muted-foreground hover:bg-black/[0.05] hover:text-foreground dark:hover:bg-white/10',
    );
  const last = items.at(-1)?.id;

  return (
    <main className="mx-auto max-w-2xl px-4 pt-10 pb-24 sm:px-6">
      <div className="flex items-end justify-between gap-4">
        <h1 className="text-[34px] leading-tight font-semibold sm:text-[40px]">Notifications</h1>
        <Link
          href="/notifications/settings"
          className="mb-1.5 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[14px] font-medium text-primary transition-colors hover:bg-primary/10 focus-visible:ring-4 focus-visible:ring-ring/25 focus-visible:outline-none"
        >
          <Settings className="size-4" aria-hidden /> Settings
        </Link>
      </div>
      <nav aria-label="Filter" className="mt-5 flex gap-1.5">
        <Link
          href="/notifications"
          className={tab(!unreadOnly)}
          aria-current={!unreadOnly ? 'page' : undefined}
        >
          All
        </Link>
        <Link
          href="/notifications?filter=unread"
          className={tab(unreadOnly)}
          aria-current={unreadOnly ? 'page' : undefined}
        >
          Unread
        </Link>
      </nav>
      <NotificationList items={items} unreadOnly={unreadOnly} />
      {(more || params.before) && (
        <div className="flex justify-center gap-2">
          {params.before && (
            <Link
              href={unreadOnly ? '/notifications?filter=unread' : '/notifications'}
              className="rounded-full px-4 py-2 text-[14px] font-medium text-muted-foreground transition-colors hover:bg-black/[0.05] hover:text-foreground dark:hover:bg-white/10"
            >
              Newest
            </Link>
          )}
          {more && last && (
            <Link
              href={`/notifications?${new URLSearchParams({
                ...(unreadOnly && { filter: 'unread' }),
                before: String(last),
              })}`}
              className="rounded-full bg-card px-4 py-2 text-[14px] font-medium text-primary ring-1 ring-black/[0.06] transition-colors hover:bg-primary/5 dark:ring-white/10"
            >
              Older
            </Link>
          )}
        </div>
      )}
    </main>
  );
}
