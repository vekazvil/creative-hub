import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  createSlackChannel,
  findSlackUserIds,
  inviteToSlackChannel,
  slackCall,
  SlackError,
} from './slack';

/** Answers Slack calls by method name; records what was asked. */
function fakeSlack(answer: (method: string, body: URLSearchParams) => Record<string, unknown>) {
  const calls: { method: string; body: URLSearchParams }[] = [];
  vi.stubGlobal('fetch', async (url: string, init: { body: URLSearchParams }) => {
    const method = url.split('/').pop()!;
    calls.push({ method, body: init.body });
    return new Response(JSON.stringify(answer(method, init.body)));
  });
  vi.stubEnv('SLACK_BOT_TOKEN', 'xoxb-test');
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('Slack connector', () => {
  it('refuses anything that deletes, archives or removes', async () => {
    fakeSlack(() => ({ ok: true }));
    await expect(slackCall('conversations.archive')).rejects.toThrow('refused_by_creative_hub');
    await expect(slackCall('conversations.kick')).rejects.toThrow('refused_by_creative_hub');
    await expect(slackCall('chat.delete')).rejects.toThrow('refused_by_creative_hub');
  });

  it('tries the next name when a channel name is taken', async () => {
    const calls = fakeSlack((_, body) =>
      body.get('name') === 'lc-01-07-banner'
        ? { ok: false, error: 'name_taken' }
        : { ok: true, channel: { id: 'C1', name: body.get('name') } },
    );
    const ch = await createSlackChannel('lc-01-07-banner', true);
    expect(ch).toEqual({ id: 'C1', name: 'lc-01-07-banner-2' });
    expect(calls.map((c) => c.body.get('is_private'))).toEqual(['true', 'true']);
  });

  it('finds people by email and skips those not in the workspace', async () => {
    fakeSlack((_, body) =>
      body.get('email') === 'ana@vilore.com'
        ? { ok: true, user: { id: 'U1' } }
        : { ok: false, error: 'users_not_found' },
    );
    const ids = await findSlackUserIds(['ana@vilore.com', 'nobody@vilore.com']);
    expect([...ids.entries()]).toEqual([['ana@vilore.com', 'U1']]);
  });

  it('is fine when people are already in the channel, and fails on real errors', async () => {
    fakeSlack(() => ({ ok: false, error: 'already_in_channel' }));
    await expect(inviteToSlackChannel('C1', ['U1'])).resolves.toBeUndefined();
    fakeSlack(() => ({ ok: false, error: 'not_in_channel' }));
    await expect(inviteToSlackChannel('C1', ['U1'])).rejects.toBeInstanceOf(SlackError);
  });
});
