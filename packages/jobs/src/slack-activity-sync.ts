import {
  findSlackUserIds,
  inviteToSlackChannel,
  readSlackChannel,
  SLACK_CANNOT_READ,
  SlackError,
  slackUserName,
  type AiClient,
} from '@creative-hub/connectors';
import {
  commentSummaryInstructions,
  commentSummarySchema,
  mergeSlackRead,
  plainSlackText,
  readSlackMessages,
} from '@creative-hub/core';
import { schema, type Database } from '@creative-hub/db';
import { and, eq, inArray, isNotNull, isNull, lt, notInArray, or } from 'drizzle-orm';

const { requests, operations, slackActivity } = schema;

/** A channel read younger than this is shown as is. */
const STALE_MS = 5 * 60_000;
/** Channels read in one go; the rest waits for the next look at the page. */
const MAX_CHANNELS = 30;

/**
 * Reads the Slack channels of the given requests when what we have is older than `staleMs`, and
 * keeps the newest message someone other than the requester wrote (read only, apart from adding
 * the requester to a channel that was opened without them). Called while someone looks at their
 * requests, so Slack is only asked then. Without the right to read messages it does nothing and
 * says so (`off`), and the cards simply have no Slack line.
 */
export async function refreshSlackActivity(
  db: Database,
  requestIds: string[],
  opts: { staleMs?: number } = {},
): Promise<{ read: number; off?: boolean }> {
  if (!process.env.SLACK_BOT_TOKEN || !requestIds.length) return { read: 0 };
  const staleBefore = new Date(Date.now() - (opts.staleMs ?? STALE_MS));
  const due = await db
    .select({
      requestId: requests.id,
      requesterEmail: requests.requesterEmail,
      channelId: operations.externalId,
      stored: slackActivity,
    })
    .from(requests)
    .innerJoin(
      operations,
      and(
        eq(operations.requestId, requests.id),
        eq(operations.operation, 'slack.channel'),
        eq(operations.status, 'succeeded'),
        isNotNull(operations.externalId),
      ),
    )
    .leftJoin(slackActivity, eq(slackActivity.requestId, requests.id))
    .where(
      and(
        inArray(requests.id, requestIds.slice(0, 100)),
        notInArray(requests.status, ['draft', 'cancelled']),
        or(isNull(slackActivity.syncedAt), lt(slackActivity.syncedAt, staleBefore)),
      ),
    )
    .limit(MAX_CHANNELS);

  const names = new Map<string, string | null>();
  const nameOf = async (id: string) => {
    if (!names.has(id)) names.set(id, await slackUserName(id).catch(() => null));
    return names.get(id) ?? null;
  };

  let read = 0;
  for (const row of due) {
    const channelId = row.channelId!;
    const stored = row.stored;
    try {
      // Who the requester is on Slack, once: their own messages never make a line.
      let requesterSlackId = stored?.requesterSlackId ?? null;
      if (requesterSlackId === null) {
        const found = await findSlackUserIds([row.requesterEmail]);
        requesterSlackId = found.get(row.requesterEmail.toLowerCase()) ?? '';
      }
      // Channels opened before the requester was invited: add them, or the link leads nowhere.
      let requesterInvited = stored?.requesterInvited ?? false;
      if (requesterSlackId && !requesterInvited) {
        await inviteToSlackChannel(channelId, [requesterSlackId]);
        requesterInvited = true;
      }

      const batch = readSlackMessages(
        await readSlackChannel(channelId, stored?.lastTs),
        requesterSlackId || null,
      );
      const merged = mergeSlackRead(
        {
          lastTs: stored?.lastTs ?? null,
          noticeTs: stored?.noticeTs ?? null,
          requesterLastTs: stored?.requesterLastTs ?? null,
        },
        batch,
      );
      const notice = merged.newNotice;
      const authorName = notice ? await nameOf(notice.authorId) : null;
      const mentioned = new Map<string, string>();
      if (notice) {
        for (const [, id] of notice.text.matchAll(/<@([A-Z0-9]+)/g)) {
          const name = await nameOf(id!);
          if (name) mentioned.set(id!, name);
        }
      }
      const values = {
        channelId,
        lastTs: merged.lastTs,
        requesterSlackId,
        requesterInvited,
        requesterLastTs: merged.requesterLastTs,
        syncedAt: new Date(),
        // A newer message replaces the old one and its summary; otherwise both stay.
        ...(notice && {
          noticeTs: notice.ts,
          noticeAuthorId: notice.authorId,
          noticeAuthorName: authorName,
          noticeText: plainSlackText(notice.text, mentioned).slice(0, 4000),
          summary: null,
          summaryOfTs: null,
        }),
      };
      await db
        .insert(slackActivity)
        .values({ requestId: row.requestId, ...values })
        .onConflictDoUpdate({ target: slackActivity.requestId, set: values });
      read++;
    } catch (error) {
      if (error instanceof SlackError && error.code === 'missing_scope') {
        // The app has no right to read messages (yet): nothing to show, and no point going on.
        return { read, off: true };
      }
      if (error instanceof SlackError && SLACK_CANNOT_READ.includes(error.code)) {
        // The bot is not in this channel any more: look again later, not on every page view.
        const values = { channelId, syncedAt: new Date() };
        await db
          .insert(slackActivity)
          .values({ requestId: row.requestId, ...values })
          .onConflictDoUpdate({ target: slackActivity.requestId, set: values });
        continue;
      }
      console.error('[slack-activity] read failed', row.requestId, error);
    }
  }
  return { read };
}

/** Summarizes new Slack messages of these requests in one sentence (one AI call per message). */
export async function summarizeSlackNotices(db: Database, requestIds: string[], ai: AiClient) {
  if (!requestIds.length || ai.isFake) return { summarized: 0 };
  const rows = await db
    .select()
    .from(slackActivity)
    .where(
      and(
        inArray(slackActivity.requestId, requestIds.slice(0, 100)),
        isNotNull(slackActivity.noticeTs),
      ),
    );
  let summarized = 0;
  for (const row of rows) {
    if (!row.noticeText || row.summaryOfTs === row.noticeTs) continue;
    const author = row.noticeAuthorName ?? 'Someone';
    try {
      const res = await ai.structured({
        name: 'comment_summary',
        instructions: commentSummaryInstructions(author, 'slack'),
        messages: [{ role: 'user', content: row.noticeText }],
        schema: commentSummarySchema,
      });
      // Only if that message is still the newest one when the summary is ready.
      await db
        .update(slackActivity)
        .set({ summary: res.data.summary.trim(), summaryOfTs: row.noticeTs })
        .where(
          and(
            eq(slackActivity.requestId, row.requestId),
            eq(slackActivity.noticeTs, row.noticeTs!),
          ),
        );
      summarized++;
    } catch (error) {
      console.error('[slack-activity] summary failed', error);
    }
  }
  return { summarized };
}
