import type { ReactNode } from 'react';

import { AppFooter } from '@/components/app/app-footer';
import { AppHeader } from '@/components/app/app-header';
import { FeedbackMount } from '@/components/feedback/feedback-mount';
import { pendingApprovalCount } from '@/lib/approvals';
import { listNotifications, unreadCount } from '@/lib/notifications';
import { isAdmin } from '@/lib/roles';
import { requireSession } from '@/lib/session';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const { user } = await requireSession();
  const [toApprove, admin, unread, { items }] = await Promise.all([
    pendingApprovalCount(),
    isAdmin(user.email),
    unreadCount(user.email),
    listNotifications(user.email),
  ]);
  return (
    <div className="flex min-h-dvh flex-col bg-surface">
      <AppHeader
        user={user}
        toApprove={toApprove}
        admin={admin}
        notifications={{ unread, items }}
      />
      {/* Block wrapper so pages' `mx-auto max-w-*` keep their full width inside the flex column. */}
      <div className="flex-1">{children}</div>
      <AppFooter />
      <FeedbackMount user={user} />
    </div>
  );
}
