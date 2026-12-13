import { describe, expect, it } from 'vitest';

import { buildBrief } from './brief';
import {
  asksOutsideContacts,
  cleanContact,
  cleanContacts,
  contactFollowUps,
  contactsLabel,
  parseContact,
} from './contacts';
import { mergeAnswers } from './intake';
import { buildSections, missingRequired } from './sections';
import { getWorkType } from './work-types';

const field = (typeId: string, values = {}) =>
  buildSections(getWorkType(typeId)!, 'new', { values })
    .flatMap((s) => s.fields)
    .find((f) => f.id === 'outside_contacts');

describe('outside contacts', () => {
  it('accepts a partial contact written in plain words', () => {
    const entry = cleanContact('Mike, Walmart rep, email to follow')!;
    expect(parseContact(entry)).toEqual({
      role: 'Other',
      name: 'Mike',
      company: 'Walmart',
      email: '',
      phone: '',
      note: 'email to follow',
    });
  });

  it('reads email and phone out of plain words', () => {
    const c = parseContact(cleanContact('Dana Lee, PrintCo, dana@printco.com, (512) 555-0100')!);
    expect(c).toMatchObject({
      name: 'Dana Lee',
      company: 'PrintCo',
      email: 'dana@printco.com',
      phone: '(512) 555-0100',
    });
  });

  it('keeps what is not an email or a phone in the note', () => {
    const c = parseContact(cleanContact('Retailer|Mike|Walmart|to follow|ext 12|')!);
    expect(c.email).toBe('');
    expect(c.phone).toBe('');
    expect(c.note).toBe('to follow, ext 12');
  });

  it('drops a contact without a name and a company, and repeats', () => {
    expect(cleanContact('Vendor|||a@b.co||')).toBeNull();
    expect(cleanContacts(['', '|||||'])).toBeUndefined();
    expect(
      cleanContacts(['Retailer|Mike|Walmart|||', 'Retailer|mike|WALMART|||call him']),
    ).toHaveLength(1);
  });

  it('turns a contact nobody can reach into a follow-up, others not', () => {
    const values = {
      outside_contacts: [
        'Retailer|Mike|Walmart|||email to follow',
        'Vendor|Dana|PrintCo|dana@printco.com||',
        'Vendor||Studio Uno||512 555 0100|',
      ],
    };
    expect(contactFollowUps(values)).toEqual(['Get contact details for Mike (Walmart)']);
    expect(contactsLabel(values.outside_contacts)).toBe(
      [
        'Retailer: Mike (Walmart) · email to follow. contact details to follow',
        'Vendor: Dana (PrintCo), dana@printco.com',
        'Vendor: Studio Uno, 512 555 0100',
      ].join('\n'),
    );
    expect(contactFollowUps({})).toEqual([]);
  });

  it('is asked where an outside party is usual, never required', () => {
    expect(field('pos')).toMatchObject({ kind: 'contacts', required: false });
    expect(field('deck')).toBeUndefined();
    // Given in the chat for a type that does not ask: it still shows.
    expect(field('deck', { outside_contacts: ['Other|Mike||||'] })).toBeDefined();
    expect(asksOutsideContacts(getWorkType('deck')!, { outside_contacts: ['|||||'] })).toBe(false);
    const pos = getWorkType('pos')!;
    const missing = missingRequired(buildSections(pos, 'new', { values: {} }), { values: {} });
    expect(missing.some((m) => m.fieldId === 'outside_contacts')).toBe(false);
  });

  it('comes in by chat and shows in the brief with its follow-up', () => {
    const pos = getWorkType('pos')!;
    const target = { values: {}, meta: {} } as Parameters<typeof mergeAnswers>[0];
    const fields = buildSections(pos, 'new', { values: {} }).flatMap((s) => s.fields);
    const { rejected } = mergeAnswers(
      target,
      fields,
      [
        {
          fieldId: 'outside_contacts',
          values: ['Retailer|Mike|Walmart|||email to follow'],
          source: 'chat',
          note: null,
        },
      ],
      [],
    );
    expect(rejected).toEqual([]);
    const rows = buildBrief(pos, 'new', { values: target.values }, 'ana@vilore.com', [])
      .find((s) => s.code === 'E')!
      .rows.map((r) => `${r.label}: ${r.value}`);
    expect(rows).toContain(
      'Retailer or vendor contact: Retailer: Mike (Walmart) · email to follow. contact details to follow',
    );
    expect(rows).toContain('Follow-up: Get contact details for Mike (Walmart)');
  });

  it('leaves a brief without contacts as it was', () => {
    const pos = getWorkType('pos')!;
    const labels = buildBrief(pos, 'new', { values: {} }, 'ana@vilore.com', [])
      .flatMap((s) => s.rows)
      .map((r) => r.label);
    expect(labels).not.toContain('Retailer or vendor contact');
    expect(labels).not.toContain('Follow-up');
  });
});
