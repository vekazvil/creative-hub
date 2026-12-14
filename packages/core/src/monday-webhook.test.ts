import { describe, expect, it } from 'vitest';

import { MONDAY_WEBHOOK_EVENTS, missingWebhookEvents, readMondayWebhook } from './monday-webhook';

describe('readMondayWebhook', () => {
  it('reads the challenge Monday sends when a webhook is added', () => {
    expect(readMondayWebhook({ challenge: 'abc123' })).toEqual({
      kind: 'challenge',
      challenge: 'abc123',
    });
  });

  it('reads an item event', () => {
    expect(
      readMondayWebhook({
        event: { boardId: 8048849611, pulseId: 42, type: 'update_column_value' },
      }),
    ).toEqual({ kind: 'event', boardId: '8048849611', itemId: '42', type: 'update_column_value' });
  });

  it('reads a subitem event as its parent item on the parent board', () => {
    expect(
      readMondayWebhook({
        event: {
          boardId: 999,
          pulseId: 7,
          parentItemId: '42',
          parentItemBoardId: 8048849611,
          type: 'update_column_value',
        },
      }),
    ).toMatchObject({ kind: 'event', boardId: '8048849611', itemId: '42' });
  });

  it('takes nothing else', () => {
    for (const body of [null, 'x', {}, { event: {} }, { event: { boardId: 'DROP', pulseId: 1 } }])
      expect(readMondayWebhook(body)).toEqual({ kind: 'unknown' });
  });
});

describe('missingWebhookEvents', () => {
  it('lists only the events without a webhook yet', () => {
    const existing = MONDAY_WEBHOOK_EVENTS.slice(2).map((event) => ({ event }));
    expect(missingWebhookEvents(existing)).toEqual(['change_column_value', 'change_name']);
    expect(missingWebhookEvents([])).toHaveLength(MONDAY_WEBHOOK_EVENTS.length);
  });
});
