import type { ReactNode } from 'react';

import { AppSidebar } from '@/components/app/app-sidebar';
import { AppTopbar } from '@/components/app/app-topbar';
import { FeedbackMount } from '@/components/feedback/feedback-mount';
import { pendingApprovalCount } from '@/lib/approvals';
import { pendingEmailCount } from '@/lib/outbound-emails';
import { listNotifications, unreadCount } from '@/lib/notifications';
import { isAdmin } from '@/lib/roles';
import { requireSession } from '@/lib/session';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const { user } = await requireSession();
  const [toApprove, admin, unread, { items }] = await Promise.all([
    Promise.all([pendingApprovalCount(), pendingEmailCount(user.email)]).then(
      ([requests, emails]) => requests + emails,
    ),
    isAdmin(user.email),
    unreadCount(user.email),
    listNotifications(user.email),
  ]);
  return (
    // The shell has a top bar and no footer: pages that fill the screen (chat) read these heights.
    <div className="flex min-h-dvh bg-canvas [--footer-h:0px] [--header-h:57px] lg:[--header-h:83px]">
      <AppSidebar user={user} admin={admin} toApprove={toApprove} />
      <div className="flex min-w-0 flex-1 flex-col">
        <AppTopbar user={user} admin={admin} notifications={{ unread, items }} />
        {/* Block wrapper so pages' `mx-auto max-w-*` keep their full width inside the flex column. */}
        <div className="flex-1">{children}</div>
      </div>
      <FeedbackMount user={user} />
    </div>
  );
}
