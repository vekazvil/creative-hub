import 'server-only';

import { createHash, timingSafeEqual } from 'node:crypto';

import { createMondayWebhook, listMondayWebhooks } from '@creative-hub/connectors';
import { MONDAY_WEBHOOK_EVENTS } from '@creative-hub/core';
import { schema } from '@creative-hub/db';
import {
  commentSummarizer,
  refreshTeamStatuses,
  summarizeTeamComments,
  syncBoard,
} from '@creative-hub/jobs';
import { and, eq, isNotNull, sql } from 'drizzle-orm';

import { getAiClient } from './ai';
import { getDb } from './db';
import { workBoardId, workOn } from './my-work';
import { notifyFromTeamStatus } from './notify';

const { operations, settings } = schema;

/** The key in the webhook's address. Without it the address answers nobody. */
const secret = () => process.env.MONDAY_WEBHOOK_SECRET?.trim() ?? '';

export const webhooksOn = () => secret().length >= 24 && !!process.env.MONDAY_API_TOKEN;

const digest = (text: string) => createHash('sha256').update(text).digest();

/** Monday does not sign these requests, so the key in the address is what proves the sender. */
export function webhookKeyOk(key: string | null): boolean {
  return webhooksOn() && !!key && timingSafeEqual(digest(key), digest(secret()));
}

/** The boards the app reads: an event from any other board is not ours. */
export function knownBoard(boardId: string): boolean {
  return [
    workBoardId(),
    process.env.MONDAY_BOARD_ID,
    process.env.MONDAY_HISTORY_BOARD_ID,
    process.env.MONDAY_WORK_BOARD_ID,
  ].includes(boardId);
}

/**
 * One item changed on Monday: the request made from it is read again now (one item, one call)
 * and its people are told what changed, as after any other read.
 */
async function refreshItemRequests(itemId: string) {
  const db = getDb();
  const rows = await db
    .select({ id: operations.requestId })
    .from(operations)
    .where(
      and(
        eq(operations.operation, 'monday.item'),
        eq(operations.status, 'succeeded'),
        isNotNull(operations.requestId),
        eq(operations.externalId, itemId),
      ),
    )
    .limit(5);
  const ids = rows.flatMap((r) => r.id ?? []);
  if (!ids.length) return 0;
  await refreshTeamStatuses(db, ids, { staleMs: 0 });
  await notifyFromTeamStatus(ids);
  const ai = getAiClient();
  if (!ai.isFake) await summarizeTeamComments(db, ids, commentSummarizer(ai));
  return ids.length;
}

/** Where the board reads started by webhooks keep their state, in `settings`. */
const SYNC_KEY = 'monday_webhook_sync';
/** One change on Monday arrives as several events: they are let to land before the read. */
const SETTLE_MS = 3_000;
/** A read that has not finished by then is taken as lost, and another may start. */
const RUN_LOST_MS = 60_000;

interface SyncState {
  /** When the board last changed, as the webhooks told it. */
  dirtyAt?: number;
  /** When the last finished read started: it saw everything before that. */
  cleanAt?: number;
  /** When the read now running started; 0 when none is. */
  runningSince?: number;
}

async function mark(patch: SyncState) {
  const json = JSON.stringify(patch);
  await getDb()
    .insert(settings)
    .values({ key: SYNC_KEY, value: patch, updatedByEmail: 'system' })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value: sql`${settings.value} || ${json}::jsonb` },
    });
}

async function state(): Promise<SyncState> {
  const [row] = await getDb()
    .select({ value: settings.value })
    .from(settings)
    .where(eq(settings.key, SYNC_KEY));
  return (row?.value ?? {}) as SyncState;
}

/** True for one caller only while no read is running (or the running one is lost). */
async function claim(now: number) {
  const rows = await getDb()
    .update(settings)
    .set({ value: sql`${settings.value} || ${JSON.stringify({ runningSince: now })}::jsonb` })
    .where(
      and(
        eq(settings.key, SYNC_KEY),
        sql`coalesce((${settings.value}->>'runningSince')::bigint, 0) < ${now - RUN_LOST_MS}`,
      ),
    )
    .returning({ key: settings.key });
  return rows.length > 0;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The board changed: its open projects and who is responsible for what are read again. Many
 * events in a row become one read: each event marks the board as changed, one caller at a time
 * reads, and it reads once more when something changed while it was reading.
 */
async function syncBoardOnce(boardId: string) {
  await mark({ dirtyAt: Date.now() });
  await sleep(SETTLE_MS);
  for (let round = 0; round < 3; round++) {
    const s = await state();
    if ((s.cleanAt ?? 0) >= (s.dirtyAt ?? 0)) return;
    const started = Date.now();
    // Someone else is reading: they will see this change in their next round.
    if (!(await claim(started))) return;
    try {
      await syncBoard(getDb(), boardId);
      await mark({ cleanAt: started, runningSince: 0 });
    } catch (error) {
      await mark({ runningSince: 0 });
      throw error;
    }
  }
}

/**
 * What one webhook event sets off, after Monday got its answer. Each part on its own: one
 * failing does not stop the other. Read only on Monday.
 */
export async function handleMondayEvent(event: { boardId: string; itemId: string; type: string }) {
  if (!knownBoard(event.boardId)) return;
  const results = await Promise.allSettled([
    refreshItemRequests(event.itemId),
    workOn() && event.boardId === workBoardId() ? syncBoardOnce(event.boardId) : null,
  ]);
  for (const r of results)
    if (r.status === 'rejected')
      console.error('[monday webhook] read failed', event.type, r.reason);
}

const appUrl = () => (process.env.APP_URL || process.env.BETTER_AUTH_URL || '').replace(/\/$/, '');

/**
 * Adds the webhooks a board is missing, at this app's address. Events that already have a
 * webhook made by this token are left alone, so it can be run again. Nothing is removed.
 */
export async function ensureMondayWebhooks(boardId: string) {
  if (!webhooksOn()) throw new Error('MONDAY_WEBHOOK_SECRET (24+ characters) is not set');
  if (!knownBoard(boardId)) throw new Error('Not a board the app reads');
  const base = appUrl();
  if (!/^https:\/\//.test(base)) throw new Error('APP_URL must be the public https address');
  const url = `${base}/api/monday/webhook?key=${encodeURIComponent(secret())}`;
  if (url.length > 255) throw new Error('The webhook address is over Monday’s 255 characters');

  const before = await listMondayWebhooks(boardId);
  // Webhooks on the board that are someone else's stay; ours are known by the ids kept here.
  const [row] = await getDb()
    .select({ value: settings.value })
    .from(settings)
    .where(eq(settings.key, `monday_webhooks_${boardId}`));
  const kept = ((row?.value ?? {}) as { ids?: Record<string, string> }).ids ?? {};
  const live = new Set(before.map((w) => w.id));
  const ours: Record<string, string> = Object.fromEntries(
    Object.entries(kept).filter(([, id]) => live.has(id)),
  );

  const added: string[] = [];
  const failed: { event: string; error: string }[] = [];
  for (const event of MONDAY_WEBHOOK_EVENTS) {
    if (ours[event]) continue;
    try {
      ours[event] = (await createMondayWebhook(boardId, url, event)).id;
      added.push(event);
    } catch (error) {
      failed.push({ event, error: error instanceof Error ? error.message : String(error) });
    }
  }
  await getDb()
    .insert(settings)
    .values({ key: `monday_webhooks_${boardId}`, value: { ids: ours }, updatedByEmail: 'system' })
    .onConflictDoUpdate({ target: settings.key, set: { value: { ids: ours } } });
  return { boardId, added, failed, ours: Object.keys(ours).length, onBoard: before.length };
}
