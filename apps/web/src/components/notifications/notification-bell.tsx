'use client';

import { Bell, RefreshCw, Settings } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';

import {
  checkForUpdatesNow,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/app/(app)/notifications/actions';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

import { startNavigationProgress } from '@/components/app/navigation-progress';
import { HubIcon } from '@/components/app/hub-icon';

import {
  groupByDay,
  NOTIFICATIONS_CHANGED,
  NotificationRowContent,
  type NotificationView,
} from './notification-row';

/** How often the bell asks for news while the tab is in view. */
const POLL_MS = 60_000;
/** At most this many toasts for one batch of news. */
const MAX_TOASTS = 3;

const maxId = (items: readonly NotificationView[]) => items.reduce((m, i) => Math.max(m, i.id), 0);

/**
 * The bell in the top bar: unread count, the newest notifications in a panel, a toast for news
 * while the app is open. Starts from what the layout read on the server, then asks every minute
 * and when the tab comes back into view.
 */
export function NotificationBell({
  initialUnread,
  initialItems,
}: {
  initialUnread: number;
  initialItems: NotificationView[];
}) {
  const router = useRouter();
  const [unread, setUnread] = useState(initialUnread);
  const [items, setItems] = useState(initialItems);
  /** The newest notification already shown or toasted: anything newer is news. */
  const seen = useRef(maxId(initialItems));

  const open = useCallback(
    (n: NotificationView) => {
      if (!n.read) {
        setItems((all) => all.map((i) => (i.id === n.id ? { ...i, read: true } : i)));
        setUnread((u) => Math.max(0, u - 1));
        void markNotificationRead(n.id).then(() =>
          window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED)),
        );
      }
      startNavigationProgress();
      router.push(n.href);
    },
    [router],
  );

  const refresh = useCallback(async (): Promise<number | undefined> => {
    try {
      const res = await fetch('/api/notifications', { cache: 'no-store' });
      if (!res.ok) return undefined;
      const data = (await res.json()) as { unread: number; items: NotificationView[] };
      const news = data.items.filter((i) => i.id > seen.current && !i.read);
      seen.current = Math.max(seen.current, maxId(data.items));
      setItems(data.items);
      setUnread(data.unread);
      for (const n of news.slice(0, MAX_TOASTS).reverse())
        toast(n.title, {
          description: n.body ?? undefined,
          action: { label: 'View', onClick: () => open(n) },
        });
      return news.length;
    } catch {
      // Offline or signed out: try again on the next tick.
      return undefined;
    }
  }, [open]);

  const [checking, startCheck] = useTransition();
  /** Reads Monday now instead of waiting for the background run, then shows what it found. */
  function checkNow() {
    startCheck(async () => {
      try {
        const res = await checkForUpdatesNow();
        const news = await refresh();
        if (news === 0)
          toast(res.checked ? 'You’re up to date' : 'Nothing new', {
            description: res.checked
              ? res.done
                ? 'Monday has nothing new for you.'
                : 'Monday is slow. Anything new will show up here in a moment.'
              : undefined,
          });
      } catch {
        toast.error('Couldn’t check Monday. Try again.');
      }
    });
  }

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      clearInterval(timer);
      timer = setInterval(() => void refresh(), POLL_MS);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refresh();
        start();
      } else clearInterval(timer);
    };
    if (document.visibilityState === 'visible') start();
    const onChanged = () => void refresh();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener(NOTIFICATIONS_CHANGED, onChanged);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener(NOTIFICATIONS_CHANGED, onChanged);
    };
  }, [refresh]);

  function markAll() {
    setItems((all) => all.map((i) => ({ ...i, read: true })));
    setUnread(0);
    void markAllNotificationsRead().then(() =>
      window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED)),
    );
  }

  const label = unread > 0 ? `Notifications, ${unread} unread` : 'Notifications';

  return (
    <div className="flex items-center">
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={label}
          className="relative flex size-[42px] items-center justify-center rounded-full border border-line bg-white text-ink transition-colors outline-none hover:bg-field focus-visible:ring-4 focus-visible:ring-ink/15 data-[state=open]:bg-field"
        >
          <HubIcon name="bell" />
          {unread > 0 && (
            <span className="absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-alert px-1 text-[10.5px] font-semibold text-white tabular-nums ring-2 ring-canvas">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          sideOffset={10}
          className="w-[min(380px,calc(100vw-1.5rem))] rounded-2xl border-0 p-0 shadow-(--shadow-float) ring-1 ring-black/5 dark:ring-white/10"
        >
          <div className="flex items-center gap-2 px-4 pt-3.5 pb-2.5">
            <h2 className="flex-1 text-[17px] font-semibold">Notifications</h2>
            {unread > 0 && (
              <button
                type="button"
                onClick={markAll}
                className="rounded-full px-2 py-1 text-[13px] font-medium text-primary transition-colors hover:bg-primary/10 focus-visible:ring-4 focus-visible:ring-ring/25 focus-visible:outline-none"
              >
                Mark all as read
              </button>
            )}
            {/* Reads Monday now; kept open so the spinner and the result are seen. */}
            <button
              type="button"
              onClick={checkNow}
              disabled={checking}
              aria-label={checking ? 'Checking Monday for updates' : 'Check Monday for updates'}
              title="Check Monday for updates"
              className="flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-4 focus-visible:ring-ring/25 disabled:cursor-default"
            >
              <RefreshCw
                className={`size-4 ${checking ? 'animate-spin motion-reduce:animate-none' : ''}`}
                strokeWidth={2}
                aria-hidden
              />
            </button>
            <DropdownMenuItem
              asChild
              className="size-8 justify-center rounded-full p-0 text-muted-foreground"
            >
              <Link href="/notifications/settings" aria-label="Notification settings">
                <Settings className="size-4" />
              </Link>
            </DropdownMenuItem>
          </div>
          <div className="max-h-[min(460px,70vh)] overflow-y-auto overscroll-contain px-1.5 pb-1.5">
            {items.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-10 text-center">
                <span className="flex size-11 items-center justify-center rounded-full bg-muted">
                  <Bell className="size-5 text-muted-foreground" aria-hidden />
                </span>
                <p className="mt-3 text-[15px] font-medium">You’re all caught up</p>
                <p className="mt-1 text-[13.5px] text-muted-foreground">
                  Approvals, drafts and updates on your requests show up here.
                </p>
              </div>
            ) : (
              groupByDay(items).map((group) => (
                <div key={group.label}>
                  <div className="px-2.5 pt-2 pb-1 text-[12px] font-semibold tracking-wide text-muted-foreground uppercase">
                    {group.label}
                  </div>
                  {group.items.map((n) => (
                    <DropdownMenuItem
                      key={n.id}
                      onSelect={() => open(n)}
                      className="cursor-pointer items-start gap-3 rounded-xl px-2.5 py-2.5"
                    >
                      <NotificationRowContent n={n} />
                    </DropdownMenuItem>
                  ))}
                </div>
              ))
            )}
          </div>
          <div className="border-t border-border/70 p-1.5">
            <DropdownMenuItem
              asChild
              className="justify-center rounded-xl py-2 text-[14px] font-medium text-primary"
            >
              <Link href="/notifications">See all</Link>
            </DropdownMenuItem>
          </div>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
