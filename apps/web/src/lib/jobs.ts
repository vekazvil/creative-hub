import 'server-only';

import {
  commentSummarizer,
  createJobRunner,
  refreshSlackActivity,
  refreshTeamStatuses,
  summarizeSlackNotices,
  summarizeTeamComments,
  syncSlackDigests,
} from '@creative-hub/jobs';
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
