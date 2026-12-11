import 'server-only';

import { schema } from '@creative-hub/db';
import {
  activeTeamRequestIds,
  commentSummarizer,
  createJobRunner,
  refreshSlackActivity,
  refreshTeamStatuses,
  summarizeSlackNotices,
  summarizeTeamComments,
  syncBoard,
  syncSlackDigests,
} from '@creative-hub/jobs';
import { max } from 'drizzle-orm';
import { after } from 'next/server';

import { getAiClient, logAiCall } from './ai';
import { getDb } from './db';
import { notifyFromTeamStatus } from './notify';

/** Runs due outbox jobs (Drive folder, Monday item…), at most `max`, within the time budget. */
export function processDueJobs(opts?: { max?: number; budgetMs?: number }) {
  return createJobRunner(getDb()).processDueJobs(opts);
}

/**
 * Starts the queued jobs once the response is sent, so the requester doesn't wait for Monday
 * and Drive. Whatever fails stays in the outbox for /api/jobs/run to retry.
 */
export function processJobsAfterResponse() {
  after(async () => {
    try {
      await processDueJobs({ max: 5, budgetMs: 45_000 });
    } catch (error) {
      console.error('jobs after response failed', error);
    }
  });
}

/**
 * The background run's Monday reads (read only), so notifications do not wait for someone to
 * open a page: the team status of requests in progress (and the emails it calls for), then who
 * is responsible for which task on the team's board. Each step on its own: one failing does
 * not stop the other. The board is skipped once `deadline` has passed.
 */
export async function syncForNotifications(opts: { boardId: string | null; deadline: number }) {
  const db = getDb();
  let teamRead = 0;
  let assigned = 0;
  if (process.env.MONDAY_API_TOKEN) {
    try {
      const ids = await activeTeamRequestIds(db);
      teamRead = (await refreshTeamStatuses(db, ids)).read;
      await notifyFromTeamStatus(ids);
    } catch (error) {
      console.error('[jobs] team status sync failed', error);
    }
  }
  let boardTasks = 0;
  if (opts.boardId && Date.now() < opts.deadline) {
    try {
      const board = await syncBoard(db, opts.boardId);
      assigned = board.notified;
      boardTasks = board.tasks;
    } catch (error) {
      console.error('[jobs] board sync failed', error);
    }
  }
  return { teamRead, assigned, boardTasks };
}

/** The board snapshot is read again from Monday once it is older than this. */
const BOARD_STALE_MS = 5 * 60_000;
/** One board read at a time per instance; a second caller waits for the same read. */
let boardRead: Promise<unknown> | null = null;

/**
 * Before listing projects: reads the team's board again when the stored snapshot is older than
 * 5 minutes or empty (read only). Waits at most 1.5 s, so the page shows the last snapshot
 * when Monday is slow; the read finishes after the response. Nothing without a board.
 */
export async function freshBoard(boardId: string | null) {
  if (!boardId || !process.env.MONDAY_API_TOKEN) return;
  const db = getDb();
  const [row] = await db.select({ at: max(schema.boardTasks.syncedAt) }).from(schema.boardTasks);
  if (row?.at && Date.now() - row.at.getTime() < BOARD_STALE_MS) return;
  boardRead ??= syncBoard(db, boardId)
    .catch((error) => console.error('board refresh failed', error))
    .finally(() => {
      boardRead = null;
    });
  const read = boardRead;
  const waited = await Promise.race([
    read.then(() => true),
    new Promise<false>((resolve) => setTimeout(() => resolve(false), MONDAY_WAIT_MS)),
  ]);
  if (!waited) after(() => read);
}

/** How long a page waits for Monday before showing the last stored state. */
const MONDAY_WAIT_MS = 1_500;

/**
 * Before showing these requests, reads what their Monday items say now, if the stored state is
 * older than 5 minutes (read only). Waits at most 1.5 s; a slow read finishes after the
 * response, and new team comments are summarized after the response too.
 */
export async function freshTeamStatus(requestIds: string[]) {
  if (!requestIds.length) return;
  const db = getDb();
  const read = refreshTeamStatuses(db, requestIds).catch((error) => {
    console.error('team status refresh failed', error);
    return { read: 0 };
  });
  const waited = await Promise.race([
    read.then(() => true),
    new Promise<false>((resolve) => setTimeout(() => resolve(false), MONDAY_WAIT_MS)),
  ]);
  after(async () => {
    if (!waited) await read;
    try {
      await notifyFromTeamStatus(requestIds);
    } catch (error) {
      console.error('status emails failed', error);
    }
    const ai = getAiClient();
    if (ai.isFake) return;
    try {
      await summarizeTeamComments(db, requestIds, commentSummarizer(ai));
    } catch (error) {
      console.error('team comment summaries failed', error);
    }
  });
}

/**
 * The same for the requests' Slack channels: who wrote there last, for the line on the card.
 * Waits at most 1.5 s; a slow read and the one-sentence summaries finish after the response.
 * Does nothing without a Slack token or without the right to read messages.
 */
export async function freshSlackActivity(requestIds: string[]) {
  if (!requestIds.length || !process.env.SLACK_BOT_TOKEN) return;
  const db = getDb();
  const read = refreshSlackActivity(db, requestIds).catch((error) => {
    console.error('slack activity refresh failed', error);
    return { read: 0 };
  });
  const waited = await Promise.race([
    read.then(() => true),
    new Promise<false>((resolve) => setTimeout(() => resolve(false), MONDAY_WAIT_MS)),
  ]);
  after(async () => {
    if (!waited) await read;
    try {
      await summarizeSlackNotices(db, requestIds, getAiClient());
    } catch (error) {
      console.error('slack notice summaries failed', error);
    }
  });
}

/** A channel read this recently is not read again for the next question. */
const SLACK_DIGEST_FRESH_MS = 60_000;
/** How long an answer waits for Slack and the new summary before using the stored one. */
const SLACK_DIGEST_WAIT_MS = 8_000;

/**
 * Right before an assistant answers about these projects: reads what people wrote in their
 * Slack channels since the last read and folds it into the stored summary (read only), so the
 * answer does not wait for the daily run. The first three given (pass the newest first); a
 * slow read finishes after the response and serves the next question.
 */
export async function freshSlackDigest(requestIds: string[]) {
  if (!requestIds.length || !process.env.SLACK_BOT_TOKEN) return;
  const read = syncSlackDigests(getDb(), getAiClient(), {
    requestIds: requestIds.slice(0, 3),
    staleMs: SLACK_DIGEST_FRESH_MS,
    budgetMs: SLACK_DIGEST_WAIT_MS,
    onUsage: (usage) => logAiCall(usage, 'system', 'slack_digest'),
  }).catch((error) => {
    console.error('slack digest refresh failed', error);
  });
  const waited = await Promise.race([
    read.then(() => true),
    new Promise<false>((resolve) => setTimeout(() => resolve(false), SLACK_DIGEST_WAIT_MS)),
  ]);
  if (!waited) after(() => read);
}
