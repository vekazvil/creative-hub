import {
  NOTIFICATION_META,
  type NotificationKind,
  type NotificationTone,
} from '@creative-hub/core';
import {
  Ban,
  CalendarClock,
  CircleCheck,
  CirclePause,
  CircleX,
  ClipboardCheck,
  Eye,
  FolderCheck,
  Hand,
  Handshake,
  Hourglass,
  MailQuestion,
  MessageSquare,
  PackageCheck,
  PencilLine,
  RefreshCw,
  Send,
  Star,
  TriangleAlert,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';

import { cn } from '@/lib/utils';

/** A notification as the bell and the list show it (what `/api/notifications` returns). */
export interface NotificationView {
  id: number;
  kind: NotificationKind;
  title: string;
  body: string | null;
  href: string;
  read: boolean;
  createdAt: string;
}

const ICONS: Record<NotificationKind, LucideIcon> = {
  'request.sent': Send,
  'approval.needed': Hourglass,
  'request.approved': CircleCheck,
  'request.rejected': CircleX,
  'project.created': FolderCheck,
  'project.failed': TriangleAlert,
  'team.draft_ready': Eye,
  'team.waiting_on_you': Hand,
  'team.delivered': PackageCheck,
  'team.on_hold': CirclePause,
  'team.cancelled': Ban,
  'team.status_changed': RefreshCw,
  'team.updated': PencilLine,
  'team.comment': MessageSquare,
  'work.assigned': UserPlus,
  'survey.requested': Star,
  'survey.answered': Star,
  'info.complete': ClipboardCheck,
  'info.dates': CalendarClock,
  'email.approval': MailQuestion,
  'workflow.needed': Handshake,
};

const TONES: Record<NotificationTone, string> = {
  neutral: 'bg-primary/10 text-primary',
  success: 'bg-success/12 text-success',
  danger: 'bg-destructive/10 text-destructive',
  attention: 'bg-[#ff9500]/14 text-[#c93400] dark:text-[#ff9f0a]',
};

const TZ = 'America/Chicago';
const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: TZ });
const shortDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: TZ });
const clock = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: TZ,
});

/** Same day in Texas, where the team works. */
export function isToday(iso: string, now = new Date()) {
  return dayKey.format(new Date(iso)) === dayKey.format(now);
}

/** "Just now", "5m ago", "3h ago", "Yesterday", "Dec 3". */
export function timeAgo(iso: string, now = new Date()) {
  const date = new Date(iso);
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (isToday(iso, now)) return `${Math.floor(minutes / 60)}h ago`;
  if (dayKey.format(date) === dayKey.format(new Date(now.getTime() - 86_400_000)))
    return 'Yesterday';
  return shortDay.format(date);
}

/** Today first, then everything earlier, keeping the order given. */
export function groupByDay<T extends { createdAt: string }>(items: readonly T[]) {
  const today = items.filter((i) => isToday(i.createdAt));
  const earlier = items.filter((i) => !isToday(i.createdAt));
  return [
    { label: 'Today', items: today },
    { label: 'Earlier', items: earlier },
  ].filter((g) => g.items.length > 0);
}

export function NotificationIcon({
  kind,
  className,
}: {
  kind: NotificationKind;
  className?: string;
}) {
  const Icon = ICONS[kind];
  return (
    <span
      className={cn(
        'flex size-9 shrink-0 items-center justify-center rounded-full',
        TONES[NOTIFICATION_META[kind].tone],
        className,
      )}
    >
      <Icon className="size-[18px]" strokeWidth={2} aria-hidden />
    </span>
  );
}

/** One line in the bell's panel or on the Notifications page. */
export function NotificationRowContent({ n }: { n: NotificationView }) {
  return (
    <>
      <NotificationIcon kind={n.kind} />
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            'block text-[14.5px] leading-snug',
            n.read ? 'text-foreground/80' : 'font-semibold text-foreground',
          )}
        >
          {n.title}
        </span>
        {n.body && (
          <span className="mt-0.5 block truncate text-[13.5px] text-muted-foreground">
            {n.body}
          </span>
        )}
        <time
          dateTime={n.createdAt}
          title={`${shortDay.format(new Date(n.createdAt))}, ${clock.format(new Date(n.createdAt))}`}
          className="mt-1 block text-[12.5px] text-muted-foreground/80"
          suppressHydrationWarning
        >
          {timeAgo(n.createdAt)}
        </time>
      </span>
      <span
        className={cn(
          'mt-1.5 size-2.5 shrink-0 rounded-full bg-primary transition-opacity duration-300',
          n.read && 'opacity-0',
        )}
        aria-hidden
      />
      {!n.read && <span className="sr-only">Unread</span>}
    </>
  );
}

/** Tells the bell and the list that notifications were read elsewhere on the page. */
export const NOTIFICATIONS_CHANGED = 'creative-hub:notifications-changed';
