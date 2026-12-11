import { describe, expect, it } from 'vitest';

import { reporterEmail } from './involved-email';

const input = {
  to: { name: 'Maria Lopez', email: 'maria@agency.com' },
  linkOwner: 'Vekaz Hadzic',
  title: 'Holiday banners',
  typeName: 'Digital ads',
  brand: 'La Costeña',
  firstDraft: 'Dec 15',
  finalFiles: 'Dec 22',
  link: 'https://hub.example.com/requests/r1',
};

describe('reporterEmail', () => {
  it('thanks the reporter on send, without a link they could not open', () => {
    const mail = reporterEmail('sent', input);
    expect(mail.to).toBe('maria@agency.com');
    expect(mail.subject).toBe('We got your request: Holiday banners');
    expect(mail.text).toContain('Hi Maria,');
    expect(mail.text).toContain('Final files: Dec 22');
    expect(mail.text).toContain('the link Vekaz Hadzic shared with you');
    expect(mail.text).not.toContain('https://');
  });

  it('says draft ready and delivered', () => {
    expect(reporterEmail('draft_ready', input).subject).toBe('Draft ready: Holiday banners');
    expect(reporterEmail('approved', input).subject).toBe('Delivered: Holiday banners');
  });
});
