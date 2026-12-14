'use client';

import { Bell } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { startNavigationProgress } from '@/components/app/navigation-progress';
import { markAllNotificationsRead, markNotificationRead } from '@/app/(app)/notifications/actions';

import {
  groupByDay,
  NOTIFICATIONS_CHANGED,
  NotificationRowContent,
  type NotificationView,
} from './notification-row';

/** The Notifications page: the same rows as the bell, read on click, all at once on demand. */
export function NotificationList({
  items: initial,
  unreadOnly,
}: {
  items: NotificationView[];
  unreadOnly: boolean;
}) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  // A new page of results (filter, "Load more") replaces what is shown.
  const [from, setFrom] = useState(initial);
  if (from !== initial) {
    setFrom(initial);
    setItems(initial);
  }

  // Read in the bell's panel: show it read here too.
  useEffect(() => {
    const onChanged = () => router.refresh();
    window.addEventListener(NOTIFICATIONS_CHANGED, onChanged);
    return () => window.removeEventListener(NOTIFICATIONS_CHANGED, onChanged);
  }, [router]);

  const unread = items.some((i) => !i.read);

  function open(n: NotificationView) {
    if (!n.read) {
      setItems((all) => all.map((i) => (i.id === n.id ? { ...i, read: true } : i)));
      void markNotificationRead(n.id).then(() =>
        window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED)),
      );
    }
    startNavigationProgress();
    router.push(n.href);
  }

  function markAll() {
    setItems((all) => all.map((i) => ({ ...i, read: true })));
    void markAllNotificationsRead().then(() =>
      window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED)),
    );
  }

  if (!items.length)
    return (
      <div className="mt-8 flex flex-col items-center rounded-3xl bg-card px-6 py-16 text-center shadow-[0_1px_3px_rgb(0_0_0/0.04)] ring-1 ring-black/[0.04] dark:ring-white/10">
        <span className="flex size-12 items-center justify-center rounded-full bg-muted">
          <Bell className="size-5 text-muted-foreground" aria-hidden />
        </span>
        <p className="mt-4 text-[17px] font-semibold">You’re all caught up</p>
        <p className="mt-1 max-w-sm text-[15px] text-muted-foreground">
          {unreadOnly
            ? 'Nothing unread.'
            : 'Approvals, drafts and updates on your requests and tasks show up here.'}
        </p>
      </div>
    );

  return (
    <div className="mt-6">
      {unread && (
        <div className="mb-3 flex justify-end">
          <button
            type="button"
            onClick={markAll}
            className="rounded-full px-3 py-1.5 text-[14px] font-medium text-primary transition-colors hover:bg-primary/10 focus-visible:ring-4 focus-visible:ring-ring/25 focus-visible:outline-none"
          >
            Mark all as read
          </button>
        </div>
      )}
      {groupByDay(items).map((group) => (
        <section key={group.label} className="mb-6">
          <h2 className="mb-2 px-1 text-[13px] font-semibold tracking-wide text-muted-foreground uppercase">
            {group.label}
          </h2>
          <ul className="overflow-hidden rounded-3xl bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] ring-1 ring-black/[0.04] dark:ring-white/10">
            {group.items.map((n) => (
              <li key={n.id} className="border-b border-border/60 last:border-0">
                <Link
                  href={n.href}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                    e.preventDefault();
                    open(n);
                  }}
                  className="flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-black/[0.025] focus-visible:bg-black/[0.035] focus-visible:outline-none dark:hover:bg-white/[0.04]"
                >
                  <NotificationRowContent n={n} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
