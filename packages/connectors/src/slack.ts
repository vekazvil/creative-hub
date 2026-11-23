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

export async function postSlackMessage(channelId: string, text: string) {
  const d = await slackCall<{ ts: string }>('chat.postMessage', {
    channel: channelId,
    text,
    unfurl_links: false,
  });
  return d.ts;
}
