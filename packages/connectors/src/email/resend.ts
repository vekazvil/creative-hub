import type { EmailMessage, EmailSender, SentEmail } from './types';

/**
 * Sends through Resend's HTTP API (no SDK). One of the possible real senders: the interface is
 * the same for Microsoft Graph or Gmail, should the team choose one of those instead.
 */
export class ResendEmailSender implements EmailSender {
  constructor(
    private readonly opts: {
      apiKey: string;
      /** e.g. `Creative Hub <creativehub@vilore.com>`; the domain must be verified at Resend. */
      from: string;
      fetch?: typeof fetch;
    },
  ) {}

  async send(message: EmailMessage): Promise<SentEmail> {
    const res = await (this.opts.fetch ?? fetch)('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${this.opts.apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        from: this.opts.from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        ...(message.html && { html: message.html }),
        ...(message.replyTo && { reply_to: message.replyTo }),
      }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`Email was not sent (${res.status}): ${detail.slice(0, 300)}`);
    }
    const data = (await res.json()) as { id?: string };
    return { id: data.id ?? '' };
  }
}
