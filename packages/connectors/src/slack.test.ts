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

describe('reading a project channel', () => {
  it('asks only for what came after the last message read', async () => {
    const calls = fakeSlack(() => ({ ok: true, messages: [{ ts: '2.000001', user: 'U1' }] }));
    const { readSlackChannel } = await import('./slack');
    expect(await readSlackChannel('C1', '1.000001')).toEqual([{ ts: '2.000001', user: 'U1' }]);
    expect(calls[0]!.method).toBe('conversations.history');
    expect(calls[0]!.body.get('channel')).toBe('C1');
    expect(calls[0]!.body.get('oldest')).toBe('1.000001');
    expect(calls[0]!.body.get('inclusive')).toBe('false');

    await readSlackChannel('C1');
    expect(calls[1]!.body.has('oldest')).toBe(false);
  });

  it('says so when the app may not read messages', async () => {
    fakeSlack(() => ({ ok: false, error: 'missing_scope' }));
    const { readSlackChannel, SLACK_CANNOT_READ } = await import('./slack');
    const error = await readSlackChannel('C1').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SlackError);
    expect(SLACK_CANNOT_READ).toContain((error as SlackError).code);
  });

  it('names a person, and gives null for an id Slack does not know', async () => {
    fakeSlack((_, body) =>
      body.get('user') === 'U1'
        ? { ok: true, user: { real_name: 'Florence Delitzsch', name: 'flo' } }
        : { ok: false, error: 'user_not_found' },
    );
    const { slackUserName } = await import('./slack');
    expect(await slackUserName('U1')).toBe('Florence Delitzsch');
    expect(await slackUserName('U404')).toBeNull();
  });
});
