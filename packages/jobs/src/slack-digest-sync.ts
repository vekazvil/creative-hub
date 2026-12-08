import {
  readSlackChannel,
  readSlackThread,
  SLACK_CANNOT_READ,
  SlackError,
  slackUserName,
  type AiClient,
  type AiUsage,
} from '@creative-hub/connectors';
import {
  compareSlackTs,
  digestTranscript,
  isHumanSlackMessage,
  plainSlackText,
  slackDigestInstructions,
  slackDigestSchema,
  type DigestMessage,
} from '@creative-hub/core';
import { schema, type Database } from '@creative-hub/db';
import { and, asc, eq, inArray, isNotNull, isNull, lt, notInArray, or, sql } from 'drizzle-orm';

const { requests, operations, projects, slackDigests } = schema;

/** Channels read in one run; the rest is picked up by the next run (least recently read first). */
const MAX_CHANNELS = 40;
/** Messages of one channel read per run; a busier channel catches up over the next runs. */
const MAX_MESSAGES = 200;
const KEEP_RECENT = 30;
const TEXT_MAX = 1500;

/**
 * The daily read of the project channels (read only): for each request with a Slack channel,
 * the messages people wrote since the last read, thread replies included, are folded into a
 * running summary with what is still open. The assistants use it as context, so nobody has to
 * retell the conversation. Sent requests only; a cancelled one is left alone.
 *
 * With `requestIds` only those requests are read: an assistant does that right before it answers
 * about one project, so it does not wait for the daily run. `staleMs` then skips a channel that
 * was read that recently.
 */
export async function syncSlackDigests(
  db: Database,
  ai: AiClient,
  opts: {
    limit?: number;
    budgetMs?: number;
    onUsage?: (usage: AiUsage) => unknown;
    requestIds?: readonly string[];
    staleMs?: number;
  } = {},
): Promise<{ read: number; summarized: number; off?: boolean }> {
  if (!process.env.SLACK_BOT_TOKEN || ai.isFake) return { read: 0, summarized: 0, off: true };
  if (opts.requestIds && !opts.requestIds.length) return { read: 0, summarized: 0 };
  const until = Date.now() + (opts.budgetMs ?? 45_000);
  const due = await db
    .select({
      requestId: requests.id,
      channelId: operations.externalId,
      title: requests.title,
      projectNumber: projects.number,
      stored: slackDigests,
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
    .leftJoin(projects, eq(projects.requestId, requests.id))
    .leftJoin(slackDigests, eq(slackDigests.requestId, requests.id))
    .where(
      and(
        notInArray(requests.status, ['draft', 'cancelled']),
        opts.requestIds ? inArray(requests.id, [...opts.requestIds]) : undefined,
        opts.staleMs
          ? or(
              isNull(slackDigests.checkedAt),
              lt(slackDigests.checkedAt, new Date(Date.now() - opts.staleMs)),
            )
          : undefined,
      ),
    )
    // Never read first, then the one read longest ago.
    .orderBy(sql`${slackDigests.checkedAt} asc nulls first`, asc(requests.createdAt))
    .limit(opts.limit ?? MAX_CHANNELS);

  const names = new Map<string, string>();
  const nameOf = async (userId: string) => {
    if (!names.has(userId)) names.set(userId, (await slackUserName(userId)) ?? 'Someone');
    return names.get(userId)!;
  };

  let read = 0;
  let summarized = 0;
  for (const row of due) {
    if (Date.now() > until) break;
    const channelId = row.channelId!;
    let history;
    try {
      history = await readSlackChannel(channelId, row.stored?.lastTs, MAX_MESSAGES);
    } catch (error) {
      // No right to read messages at all: nothing to do for any channel.
      if (error instanceof SlackError && error.code === 'missing_scope')
        return { read, summarized, off: true };
      if (error instanceof SlackError && SLACK_CANNOT_READ.includes(error.code)) continue;
      throw error;
    }
    read++;
    const fresh: DigestMessage[] = [];
    let lastTs = row.stored?.lastTs ?? null;
    for (const m of history) {
      if (!lastTs || compareSlackTs(m.ts, lastTs) > 0) lastTs = m.ts;
      const thread = m.reply_count ? await readSlackThread(channelId, m.ts).catch(() => []) : [];
      for (const msg of [m, ...thread]) {
        const text = plainSlackText(msg.text ?? '', names).trim();
        if (!isHumanSlackMessage(msg) || !text) continue;
        fresh.push({ ts: msg.ts, author: await nameOf(msg.user!), text: text.slice(0, TEXT_MAX) });
      }
    }
    fresh.sort((a, b) => compareSlackTs(a.ts, b.ts));

    const base = { requestId: row.requestId, channelId, lastTs, checkedAt: new Date() };
    if (!fresh.length) {
      await db
        .insert(slackDigests)
        .values(base)
        .onConflictDoUpdate({
          target: slackDigests.requestId,
          set: { channelId, lastTs, checkedAt: base.checkedAt },
        });
      continue;
    }
    const project = [row.projectNumber, row.title].filter(Boolean).join(' – ') || 'a request';
    const res = await ai.structured({
      name: 'slack_digest',
      instructions: slackDigestInstructions(project),
      messages: [
        {
          role: 'user',
          content: `Summary so far:\n${row.stored?.summary || '(none yet)'}\n\nStill open so far:\n${(row.stored?.open ?? []).map((o) => `- ${o}`).join('\n') || '(nothing)'}\n\nNew messages:\n${digestTranscript(fresh)}`,
        },
      ],
      schema: slackDigestSchema,
    });
    await opts.onUsage?.(res.usage);
    const values = {
      ...base,
      summary: res.data.summary.trim(),
      open: res.data.open
        .map((o) => o.trim())
        .filter(Boolean)
        .slice(0, 12),
      recent: [...(row.stored?.recent ?? []), ...fresh].slice(-KEEP_RECENT),
      summarizedAt: new Date(),
    };
    const { requestId: _id, ...set } = values;
    await db
      .insert(slackDigests)
      .values(values)
      .onConflictDoUpdate({ target: slackDigests.requestId, set });
    summarized++;
  }
  return { read, summarized };
}
