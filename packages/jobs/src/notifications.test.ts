import { schema } from '@creative-hub/db';
import { createTempDb } from '@creative-hub/db/testing';
import { workAssignedNotification, type NotificationDraft } from '@creative-hub/core';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  NOTIFICATION_SETTINGS_KEY,
  notifyRequestEvent,
  requestAudience,
  writeNotifications,
} from './notifications';

const { notifications, notificationPrefs, settings, requests, briefVersions } = schema;

const hasDb = !!process.env.DATABASE_URL;

const draft = (over: Partial<NotificationDraft> = {}): NotificationDraft => ({
  recipientEmail: 'lucia@example.com',
  requestId: null,
  kind: 'request.approved',
  title: 'Your request was approved',
  body: null,
  href: '/requests/x',
  actorEmail: null,
  data: {},
  dedupeKey: 'request.approved:1',
  ...over,
});

describe.skipIf(!hasDb)('writeNotifications', () => {
  let t: Awaited<ReturnType<typeof createTempDb>>;

  beforeAll(async () => {
    t = await createTempDb();
  });
  afterAll(async () => {
    await t?.drop();
  });

  const rowsFor = (email: string) =>
    t.db.select().from(notifications).where(eq(notifications.recipientEmail, email));

  it('writes the same event once', async () => {
    const d = draft({ recipientEmail: 'Once@Example.com' });
    expect(await writeNotifications(t.db, [d])).toBe(1);
    expect(await writeNotifications(t.db, [d])).toBe(0);
    expect(await rowsFor('once@example.com')).toHaveLength(1);
  });

  it('skips a kind the person turned off', async () => {
    await t.db
      .insert(notificationPrefs)
      .values({ email: 'off@example.com', off: ['team.comment'] });
    const n = await writeNotifications(t.db, [
      draft({ recipientEmail: 'off@example.com', kind: 'team.comment', dedupeKey: 'c1' }),
      draft({ recipientEmail: 'off@example.com', dedupeKey: 'a1' }),
    ]);
    expect(n).toBe(1);
    expect((await rowsFor('off@example.com')).map((r) => r.kind)).toEqual(['request.approved']);
  });

  it('writes no task assignments while they are off for everyone', async () => {
    const d = workAssignedNotification({
      email: 'mia@example.com',
      itemId: 'i1',
      itemName: 'Banner',
      since: 's1',
    });
    await t.db.insert(settings).values({
      key: NOTIFICATION_SETTINGS_KEY,
      value: { workAssigned: false },
      updatedByEmail: 'a',
    });
    expect(await writeNotifications(t.db, [d])).toBe(0);
    await t.db
      .update(settings)
      .set({ value: { workAssigned: true } })
      .where(eq(settings.key, NOTIFICATION_SETTINGS_KEY));
    expect(await writeNotifications(t.db, [d])).toBe(1);
  });

  it('finds the people around a request and tells them', async () => {
    const [r] = await t.db
      .insert(requests)
      .values({
        requesterEmail: 'Lucia@Example.com',
        submittedByEmail: 'lucia@example.com',
        workType: 'SELL',
        title: 'Holiday banners',
        status: 'submitted',
      })
      .returning();
    await t.db.insert(briefVersions).values({
      requestId: r!.id,
      version: 1,
      formVersion: 1,
      data: {
        values: { point_of_contact: 'Pedro Diaz <pedro@example.com>' },
        contact: { name: 'Lucia Gomez' },
      },
      createdByEmail: 'lucia@example.com',
    });
    const a = await requestAudience(t.db, r!.id);
    expect(a).toMatchObject({
      title: 'Holiday banners',
      requesterEmail: 'lucia@example.com',
      requesterName: 'Lucia Gomez',
      involvedEmail: 'pedro@example.com',
    });
    await t.db.transaction(async (tx) => {
      await notifyRequestEvent(tx, r!.id, { kind: 'request.sent' }, 'lucia@example.com');
    });
    const rows = await t.db.select().from(notifications).where(eq(notifications.requestId, r!.id));
    expect(rows.map((n) => [n.recipientEmail, n.title])).toEqual([
      ['pedro@example.com', 'Lucia Gomez sent a request'],
    ]);
  });
});
