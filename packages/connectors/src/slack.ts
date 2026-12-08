/*
 * Slack Web API for the project channel: create it, invite people, post the brief.
 * HARD RULE: Creative Hub never deletes, archives, kicks or removes anything on Slack; such
 * methods are refused here, whatever calls them.
 */

const SLACK_API = 'https://slack.com/api';
const REFUSED = /(delete|archive|kick|remove|leave|rename|close)/i;

export class SlackError extends Error {
  constructor(
    readonly code: string,
    method: string,
  ) {
    super(`Slack ${method}: ${code}`);
  }
}

/** One Web API call, form-encoded (works for every method, including lookups). */
export async function slackCall<T extends Record<string, unknown>>(
  method: string,
  params: Record<string, string | boolean | undefined> = {},
  token = process.env.SLACK_BOT_TOKEN,
): Promise<T> {
  if (REFUSED.test(method)) throw new SlackError('refused_by_creative_hub', method);
  if (!token) throw new SlackError('no_token', method);
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined) body.set(k, String(v));
  const res = await fetch(`${SLACK_API}/${method}`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/x-www-form-urlencoded',
    },
    body,
  });
  const data = (await res.json().catch(() => ({ ok: false, error: `http_${res.status}` }))) as {
    ok: boolean;
    error?: string;
  } & T;
  if (!data.ok) throw new SlackError(data.error ?? 'unknown_error', method);
  return data;
}

/** The workspace address, e.g. https://vilore.slack.com/, for links to channels. */
export async function slackWorkspaceUrl(): Promise<string> {
  const d = await slackCall<{ url: string }>('auth.test');
  return d.url.endsWith('/') ? d.url : `${d.url}/`;
}

/**
 * Creates a channel named `name`; if the name is taken, tries name-2, name-3… (names are
 * unique in a workspace and taken names include archived channels).
 */
export async function createSlackChannel(name: string, isPrivate: boolean) {
  for (let n = 1; n <= 9; n++) {
    const tryName = n === 1 ? name : `${name.slice(0, 77)}-${n}`;
    try {
      const d = await slackCall<{ channel: { id: string; name: string } }>('conversations.create', {
        name: tryName,
        is_private: isPrivate,
      });
      return d.channel;
    } catch (error) {
      if (error instanceof SlackError && error.code === 'name_taken') continue;
      throw error;
    }
  }
  throw new SlackError('name_taken', 'conversations.create');
}

/** Slack user ids for these emails; people not in the workspace are left out. */
export async function findSlackUserIds(emails: string[]) {
  const found = new Map<string, string>();
  for (const email of emails) {
    try {
      const d = await slackCall<{ user: { id: string } }>('users.lookupByEmail', { email });
      found.set(email.toLowerCase(), d.user.id);
    } catch (error) {
      if (error instanceof SlackError && error.code === 'users_not_found') continue;
      throw error;
    }
  }
  return found;
}

export async function inviteToSlackChannel(channelId: string, userIds: string[]) {
  if (!userIds.length) return;
  try {
    await slackCall('conversations.invite', { channel: channelId, users: userIds.join(',') });
  } catch (error) {
    // Already there is fine; anything else is a real problem.
    if (!(error instanceof SlackError && error.code === 'already_in_channel')) throw error;
  }
}

/** Posts a message; with `blocks` the text is what notifications and old clients show. */
export async function postSlackMessage(
  channelId: string,
  text: string,
  blocks?: Record<string, unknown>[],
) {
  const d = await slackCall<{ ts: string }>('chat.postMessage', {
    channel: channelId,
    text,
    blocks: blocks ? JSON.stringify(blocks) : undefined,
    unfurl_links: false,
    unfurl_media: false,
  });
  return d.ts;
}

/**
 * Uploads a file into a channel (in the thread of `threadTs` when given), the way Slack wants
 * it since 2025: ask for an upload URL, send the bytes, then share. Needs `files:write`.
 */
export async function uploadSlackFile(input: {
  channelId: string;
  filename: string;
  title: string;
  bytes: Uint8Array;
  threadTs?: string;
  comment?: string;
}) {
  const { upload_url, file_id } = await slackCall<{ upload_url: string; file_id: string }>(
    'files.getUploadURLExternal',
    { filename: input.filename, length: String(input.bytes.byteLength) },
  );
  const body = new Uint8Array(input.bytes.byteLength);
  body.set(input.bytes);
  const res = await fetch(upload_url, { method: 'POST', body });
  if (!res.ok) throw new SlackError(`upload_http_${res.status}`, 'files.upload');
  await slackCall('files.completeUploadExternal', {
    files: JSON.stringify([{ id: file_id, title: input.title }]),
    channel_id: input.channelId,
    thread_ts: input.threadTs,
    initial_comment: input.comment,
  });
  return file_id;
}

/** Errors that mean "the bot may not read this", not that something broke. */
export const SLACK_CANNOT_READ = ['missing_scope', 'not_in_channel', 'channel_not_found'];

export interface SlackChannelMessage {
  ts: string;
  user?: string;
  bot_id?: string;
  subtype?: string;
  text?: string;
  /** On a message that started a thread: how many replies it has. */
  reply_count?: number;
  thread_ts?: string;
}

/**
 * Read only: the messages of a channel the bot is in, newest first, after `oldestTs` when given
 * (at most `limit`). Needs `channels:history` or `groups:history`; thread replies are not
 * included.
 */
export async function readSlackChannel(channelId: string, oldestTs?: string | null, limit = 30) {
  const d = await slackCall<{ messages?: SlackChannelMessage[] }>('conversations.history', {
    channel: channelId,
    limit: String(limit),
    ...(oldestTs ? { oldest: oldestTs, inclusive: false } : {}),
  });
  return d.messages ?? [];
}

/**
 * Read only: one message of a channel by its timestamp, e.g. the kickoff message the app posted
 * itself; null when it is gone. Same scopes as `readSlackChannel`.
 */
export async function readSlackMessage(channelId: string, ts: string) {
  const d = await slackCall<{ messages?: SlackChannelMessage[] }>('conversations.history', {
    channel: channelId,
    oldest: ts,
    latest: ts,
    inclusive: true,
    limit: '1',
  });
  return d.messages?.find((m) => m.ts === ts) ?? null;
}

/**
 * Read only: the replies in one thread (without the message that started it), oldest first.
 * Same scopes as `readSlackChannel`.
 */
export async function readSlackThread(channelId: string, threadTs: string, limit = 100) {
  const d = await slackCall<{ messages?: SlackChannelMessage[] }>('conversations.replies', {
    channel: channelId,
    ts: threadTs,
    limit: String(limit),
  });
  return (d.messages ?? []).filter((m) => m.ts !== threadTs);
}

/**
 * Read only: the names of the people in a channel right now, apps left out. Needs
 * `channels:read` (public) or `groups:read` (private); null when the bot lacks that right.
 */
export async function readSlackChannelPeople(channelId: string): Promise<string[] | null> {
  let ids: string[];
  try {
    const d = await slackCall<{ members?: string[] }>('conversations.members', {
      channel: channelId,
      limit: '200',
    });
    ids = d.members ?? [];
  } catch (error) {
    if (error instanceof SlackError && error.code === 'missing_scope') return null;
    throw error;
  }
  const people = await Promise.all(
    ids.slice(0, 60).map(async (user) => {
      const d = await slackCall<{
        user: {
          is_bot?: boolean;
          real_name?: string;
          name?: string;
          profile?: { display_name?: string };
        };
      }>('users.info', { user }).catch(() => null);
      if (!d || d.user.is_bot) return null;
      return d.user.real_name || d.user.profile?.display_name || d.user.name || null;
    }),
  );
  return people.filter((name): name is string => !!name);
}

/** A person's name as shown in Slack; null when Slack does not know the id. */
export async function slackUserName(userId: string): Promise<string | null> {
  try {
    const d = await slackCall<{
      user: { real_name?: string; name?: string; profile?: { display_name?: string } };
    }>('users.info', { user: userId });
    return d.user.real_name || d.user.profile?.display_name || d.user.name || null;
  } catch (error) {
    if (error instanceof SlackError && error.code === 'user_not_found') return null;
    throw error;
  }
}
