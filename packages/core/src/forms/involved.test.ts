import { describe, expect, it } from 'vitest';

import { displayValue } from './brief';
import { approvalNeededEmail, involvedEmail, involvedEmailsDue } from './involved-email';
import { cleanPersonAnswer, involvedPerson, personValue } from './involved';
import type { FieldDef } from './types';

const people = [{ email: 'ana@vilore.com', name: 'Ana Sanchez', active: true }];

describe('involved person', () => {
  it('stores someone not on the list with name and email', () => {
    expect(personValue(' Pedro Ruiz ', 'Pedro@X.com')).toBe('Pedro Ruiz <pedro@x.com>');
    expect(involvedPerson('Pedro Ruiz <pedro@x.com>')).toEqual({
      name: 'Pedro Ruiz',
      email: 'pedro@x.com',
    });
    expect(involvedPerson('ana@vilore.com', people)).toEqual({
      name: 'Ana Sanchez',
      email: 'ana@vilore.com',
    });
    expect(involvedPerson('just a name')).toBeNull();
  });

  it('takes from the chat a listed person, or a new one only with an email', () => {
    expect(cleanPersonAnswer(['Ana Sanchez'], people)).toBe('ana@vilore.com');
    expect(cleanPersonAnswer(['Pedro Ruiz <pedro@x.com>'], people)).toBe(
      'Pedro Ruiz <pedro@x.com>',
    );
    expect(cleanPersonAnswer(['Pedro Ruiz, pedro@x.com'], people)).toBe('Pedro Ruiz <pedro@x.com>');
    expect(cleanPersonAnswer(['Pedro Ruiz'], people)).toBeNull();
  });

  it('shows the typed name in the brief', () => {
    const f: FieldDef = {
      id: 'point_of_contact',
      label: 'Person involved',
      kind: 'person',
      required: true,
    };
    expect(displayValue(f, 'Pedro Ruiz <pedro@x.com>', [], people)).toBe(
      'Pedro Ruiz (pedro@x.com)',
    );
  });
});

describe('involved emails', () => {
  it('follows the Monday status', () => {
    expect(involvedEmailsDue({ statusLabel: 'In Progress', phase: 'production' })).toEqual([]);
    expect(involvedEmailsDue({ statusLabel: 'For Feedback', phase: 'waiting_on_you' })).toEqual([
      'draft_ready',
    ]);
    expect(involvedEmailsDue({ statusLabel: 'Done', phase: 'delivered' })).toEqual(['approved']);
  });

  it('says who sent it and why they get it', () => {
    const m = involvedEmail('sent', {
      to: { name: 'Pedro Ruiz', email: 'pedro@x.com' },
      requester: 'Ana Sanchez',
      title: 'BorderFest T-shirt',
      typeName: 'Merch or promo item',
      brand: 'La Costeña',
      firstDraft: 'Mon, Dec 8, 2026',
      finalFiles: null,
      link: 'https://hub/requests/1',
    });
    expect(m.to).toBe('pedro@x.com');
    expect(m.subject).toBe('New creative request: BorderFest T-shirt');
    expect(m.text).toContain('Hi Pedro,');
    expect(m.text).toContain('Ana Sanchez named you as the person involved');
  });

  it('asks approvers to decide on urgent requests', () => {
    const m = approvalNeededEmail({
      to: 'boss@x.com',
      requester: 'Ana',
      title: 'Shelf strip',
      typeName: 'POS',
      finalFiles: 'Fri, Dec 11',
      workingDays: 2,
      link: 'https://hub/approvals',
    });
    expect(m.text).toContain('Shelf strip (POS), due in 2 working days, final files Fri, Dec 11.');
  });
});
