'use client';

import {
  NOTIFICATION_KINDS,
  NOTIFICATION_META,
  type NotificationGroup,
  type NotificationKind,
} from '@creative-hub/core';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';

import { NotificationIcon } from '@/components/notifications/notification-row';
import { Switch } from '@/components/ui/switch';

import { saveNotificationPrefs, saveTeamAssignmentNotifications } from '../actions';

const GROUPS: { id: NotificationGroup; title: string; adminOnly?: boolean }[] = [
  { id: 'requests', title: 'My requests' },
  { id: 'approvals', title: 'Approvals' },
  { id: 'work', title: 'Your tasks' },
  { id: 'admin', title: 'Admin', adminOnly: true },
];

const card =
  'overflow-hidden rounded-3xl bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] ring-1 ring-black/[0.04] dark:ring-white/10';
const heading = 'mb-2 px-1 text-[13px] font-semibold tracking-wide text-muted-foreground uppercase';

/** One switch per kind of notification, saved as soon as it is flipped. */
export function NotificationSettingsForm({
  off: initialOff,
  admin,
  teamAssignments,
}: {
  off: NotificationKind[];
  admin: boolean;
  /** For everyone, admins only: null for anyone else. */
  teamAssignments: boolean | null;
}) {
  const [off, setOff] = useState(() => new Set(initialOff));
  const [team, setTeam] = useState(teamAssignments);
  const [, startTransition] = useTransition();

  function toggle(kind: NotificationKind, on: boolean) {
    const before = off;
    const next = new Set(off);
    if (on) next.delete(kind);
    else next.add(kind);
    setOff(next);
    startTransition(async () => {
      try {
        await saveNotificationPrefs([...next]);
      } catch {
        setOff(before);
        toast.error('That didn’t save. Try again.');
      }
    });
  }

  function toggleTeam(on: boolean) {
    setTeam(on);
    startTransition(async () => {
      try {
        await saveTeamAssignmentNotifications(on);
      } catch {
        setTeam(!on);
        toast.error('That didn’t save. Try again.');
      }
    });
  }

  return (
    <div className="mt-8 space-y-8">
      {GROUPS.filter((g) => !g.adminOnly || admin).map((group) => {
        const kinds = NOTIFICATION_KINDS.filter((k) => NOTIFICATION_META[k].group === group.id);
        return (
          <section key={group.id}>
            <h2 className={heading}>{group.title}</h2>
            <ul className={card}>
              {kinds.map((kind) => {
                const meta = NOTIFICATION_META[kind];
                const id = `pref-${kind.replace('.', '-')}`;
                return (
                  <li
                    key={kind}
                    className="flex items-center gap-3.5 border-b border-border/60 px-4 py-3.5 last:border-0"
                  >
                    <NotificationIcon kind={kind} />
                    <div className="min-w-0 flex-1">
                      <label htmlFor={id} className="block text-[15px] font-medium">
                        {meta.label}
                      </label>
                      <p className="text-[13.5px] text-muted-foreground">{meta.description}</p>
                    </div>
                    <Switch
                      id={id}
                      checked={!off.has(kind)}
                      onCheckedChange={(on) => toggle(kind, on)}
                    />
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {admin && team !== null && (
        <section>
          <h2 className={heading}>For everyone</h2>
          <div className={`${card} flex items-center gap-3.5 px-4 py-4`}>
            <div className="min-w-0 flex-1">
              <label htmlFor="team-assignments" className="block text-[15px] font-medium">
                Notify team members when a task is assigned to them
              </label>
              <p className="text-[13.5px] text-muted-foreground">
                When someone is made responsible for a task on the team’s Monday board, they get a
                notification here. Each person can still turn it off for themselves.
              </p>
            </div>
            <Switch id="team-assignments" checked={team} onCheckedChange={toggleTeam} />
          </div>
        </section>
      )}
    </div>
  );
}
