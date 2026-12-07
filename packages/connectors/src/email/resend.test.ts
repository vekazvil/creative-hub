import { describe, expect, it } from 'vitest';

import { ResendEmailSender } from './resend';

describe('ResendEmailSender', () => {
  it('posts the message with the sender address and returns the id', async () => {
    let sent: { url: string; body: Record<string, unknown>; auth: string } | undefined;
    const sender = new ResendEmailSender({
      apiKey: 'key',
      from: 'Creative Hub <hub@example.com>',
      fetch: (async (url: string, init: RequestInit) => {
        sent = {
          url,
          body: JSON.parse(String(init.body)),
          auth: (init.headers as Record<string, string>).authorization!,
        };
        return new Response(JSON.stringify({ id: 'abc' }), { status: 200 });
      }) as unknown as typeof fetch,
    });
    const res = await sender.send({ to: 'ana@example.com', subject: 'Hi', text: 'Hello' });
    expect(res.id).toBe('abc');
    expect(sent!.url).toBe('https://api.resend.com/emails');
    expect(sent!.auth).toBe('Bearer key');
    expect(sent!.body).toMatchObject({
      from: 'Creative Hub <hub@example.com>',
      to: ['ana@example.com'],
      subject: 'Hi',
    });
  });

  it('fails loudly when the provider refuses', async () => {
    const sender = new ResendEmailSender({
      apiKey: 'key',
      from: 'x@example.com',
      fetch: (async () => new Response('nope', { status: 403 })) as unknown as typeof fetch,
    });
    await expect(sender.send({ to: 'a@b.c', subject: 's', text: 't' })).rejects.toThrow('403');
  });
});
