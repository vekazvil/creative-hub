import { describe, expect, it } from 'vitest';

import { formAssistChanges } from './form-assist';

describe('formAssistChanges', () => {
  const before = {
    values: { title: 'My title', audience: 'Buyers', event: 'BorderFest', budget: '' },
    meta: { event: { source: 'chat' as const } },
  };

  it('fills empty fields and updates what it filled before', () => {
    const changes = formAssistChanges(before, {
      values: { ...before.values, event: 'Pizza Expo', budget: '500 USD', language: 'English' },
      meta: {
        event: { source: 'chat' },
        budget: { source: 'chat' },
        language: { source: 'ai', note: 'Usual for this brand' },
      },
    });
    expect(Object.keys(changes).sort()).toEqual(['budget', 'event', 'language']);
    expect(changes.language!.meta.source).toBe('ai');
  });

  it('changes the requester’s own answer only when they said so, never for a suggestion', () => {
    const changes = formAssistChanges(before, {
      values: { ...before.values, title: 'New title', audience: 'Shoppers' },
      meta: { ...before.meta, title: { source: 'chat' }, audience: { source: 'ai' } },
    });
    expect(Object.keys(changes)).toEqual(['title']);
  });
});
