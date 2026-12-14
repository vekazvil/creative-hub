'use server';

import { NOTIFICATION_KINDS } from '@creative-hub/core';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import {
  markAllRead,
  markRead,
  setPrefs,
  setTeamAssignmentNotifications,
} from '@/lib/notifications';
import { checkMondayNow, syncMondayNow } from '@/lib/monday-sync';
import { requireAdmin } from '@/lib/roles';
import { requireSession } from '@/lib/session';

/** Reads Monday for this person now, so they need not wait for the 5-minute run. */
export async function checkForUpdatesNow() {
  const { user } = await requireSession();
  return checkMondayNow(user.email);
}

/** Admins only: reads everything the app takes from Monday now, for everyone. */
export async function syncMondayForEveryone() {
  await requireAdmin();
  const result = await syncMondayNow();
  // Every page shows Monday's state somewhere: all of them are drawn again.
  revalidatePath('/', 'layout');
  return result;
}

export async function markNotificationRead(id: number) {
  const { user } = await requireSession();
  // The bell and the list keep their own state: no page reload for a read mark.
  await markRead(user.email, z.number().int().positive().parse(id));
}

export async function markAllNotificationsRead() {
  const { user } = await requireSession();
  await markAllRead(user.email);
}

/** The kinds the person turned off; everything else stays on. */
export async function saveNotificationPrefs(off: string[]) {
  const { user } = await requireSession();
  await setPrefs(user.email, z.array(z.enum(NOTIFICATION_KINDS)).max(50).parse(off));
  revalidatePath('/notifications/settings');
  return { ok: true as const };
}

/** For everyone: team members hear when a task on the board is assigned to them. Admins only. */
export async function saveTeamAssignmentNotifications(on: boolean) {
  const { user } = await requireAdmin();
  await setTeamAssignmentNotifications(z.boolean().parse(on), user.email);
  revalidatePath('/notifications/settings');
  return { ok: true as const };
}
