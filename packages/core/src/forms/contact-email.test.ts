import { describe, expect, it } from 'vitest';

import {
  contactEmailInstructions,
  emailApprovers,
  emailRecipients,
  normalizeContactEmail,
  plainContactEmail,
} from './contact-email';

const facts = {
  recipient: {
    name: 'Mike Lee',
    email: 'mike@x.test',
    role: 'Retailer',
    company: 'Walmart',
    note: '',
  },
  items: [
    { id: 'field:type:size', label: 'Shelf size' },
    { id: 'pm:q1', label: 'What is the budget?' },
  ],
  project: 'Shipper for Walmart',
  typeName: 'Retail or POS',
  brand: 'La Costeña',
  requesterName: 'Ana Ruiz',
  firstDraft: null,
  finalFiles: 'Tue, Dec 29, 2026',
};

describe('emailRecipients', () => {
  it('writes to outside contacts that have an email, each once', () => {
    const values = {
      outside_contacts: [
        'Retailer|Mike|Walmart|mike@x.test||',
        'Vendor|Dana|PrintCo|||email to follow',
        'Retailer|Mike L|Walmart|MIKE@x.test||',
      ],
      point_of_contact: 'Ana <ana@x.test>',
    };
    expect(emailRecipients({ values }).map((r) => r.email)).toEqual(['mike@x.test']);
  });

  it('falls back to the person involved when no outside contact can be reached', () => {
    const values = { point_of_contact: 'Ana Ruiz <ana@x.test>' };
    expect(emailRecipients({ values })).toEqual([
      { name: 'Ana Ruiz', email: 'ana@x.test', role: 'Person involved', company: '', note: '' },
    ]);
    expect(emailRecipients({ values: {} })).toEqual([]);
  });
});

describe('emailApprovers', () => {
  const people = { emailApprovers: ['ana@x.test', 'nabor@x.test'] };
  it('is the owner, and the fallback people only without one', () => {
    expect(emailApprovers({ values: { owner: ['Owner@x.test'] } }, people)).toEqual([
      'owner@x.test',
    ]);
    expect(emailApprovers({ values: {} }, people)).toEqual(['ana@x.test', 'nabor@x.test']);
  });
});

describe('the email', () => {
  it('tells the model who it writes to and what is missing', () => {
    const text = contactEmailInstructions(facts);
    expect(text).toContain('Mike Lee, Walmart (Retailer)');
    expect(text).toContain('field:type:size: Shelf size');
    expect(text).toContain('Nobody outside the company is asked about budget.');
  });

  it('has a plain version without AI', () => {
    const email = plainContactEmail(facts);
    expect(email.body).toContain('Hi Mike,');
    expect(email.body).toContain('- Shelf size');
    expect(email.asks).toEqual(['field:type:size', 'pm:q1']);
  });

  it('keeps only items that exist and drops an email that asks nothing', () => {
    const ok = normalizeContactEmail(
      {
        send: true,
        subject: ' Details ',
        body: 'Hi Mike, what is the shelf size?',
        asks: ['field:type:size', 'nope'],
      },
      facts.items,
    );
    expect(ok).toEqual({
      send: true,
      subject: 'Details',
      body: 'Hi Mike, what is the shelf size?',
      asks: ['field:type:size'],
    });
    expect(
      normalizeContactEmail({ send: false, subject: '', body: '', asks: [] }, facts.items),
    ).toBeNull();
    expect(
      normalizeContactEmail(
        { send: true, subject: 'x', body: 'Hi Mike, a question for you here', asks: ['nope'] },
        facts.items,
      ),
    ).toBeNull();
  });
});
