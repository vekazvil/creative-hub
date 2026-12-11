import { ChevronLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { getPrefs, teamAssignmentNotificationsOn } from '@/lib/notifications';
import { isAdmin } from '@/lib/roles';
import { requireSession } from '@/lib/session';

import { NotificationSettingsForm } from './settings-form';

export const metadata: Metadata = { title: 'Notification settings' };

export default async function NotificationSettingsPage() {
  const { user } = await requireSession();
  const [prefs, admin] = await Promise.all([getPrefs(user.email), isAdmin(user.email)]);

  return (
    <main className="mx-auto max-w-2xl px-4 pt-8 pb-24 sm:px-6">
      <Link
        href="/notifications"
        className="-ml-2 inline-flex items-center gap-0.5 rounded-full px-2 py-1 text-[15px] text-primary transition-colors hover:bg-primary/10 focus-visible:ring-4 focus-visible:ring-ring/25 focus-visible:outline-none"
      >
        <ChevronLeft className="size-4" aria-hidden /> Notifications
      </Link>
      <h1 className="mt-3 text-[34px] leading-tight font-semibold sm:text-[40px]">
        Notification settings
      </h1>
      <p className="mt-2 text-[17px] text-muted-foreground">
        Choose what shows up in the bell. Emails stay as they are.
      </p>
      <NotificationSettingsForm
        off={prefs.off}
        admin={admin}
        teamAssignments={admin ? await teamAssignmentNotificationsOn() : null}
      />
    </main>
  );
}
