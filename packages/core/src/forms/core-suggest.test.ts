import { describe, expect, it } from 'vitest';

import { suggestCoreAnswers, withCoreSuggestions } from './core-suggest';
import { F } from './sections';
import { getWorkType } from './work-types';

const sell = getWorkType('sell')!;
const photo = getWorkType('photo')!;
// Monday 7 Dec 2026.
const today = '2026-12-07';

describe('suggested core answers', () => {
  it('suggests priority with the approval rule: the nearest date under 5 working days', () => {
    expect(
      suggestCoreAnswers(
        sell,
        'new',
        { [F.firstDraft]: '2026-12-10', [F.finalFiles]: '2026-12-31' },
        today,
      )[F.priority],
    ).toMatchObject({
      value: 'Urgent',
      reason: expect.stringMatching(/^First draft in 3 working days/),
    });
    expect(
      suggestCoreAnswers(sell, 'new', { [F.finalFiles]: '2026-12-10' }, today)[F.priority]?.value,
    ).toBe('Urgent');
    expect(
      suggestCoreAnswers(sell, 'new', { [F.finalFiles]: '2026-12-31' }, today)[F.priority]?.value,
    ).toBe('Normal');
  });

  it('suggests low creative freedom for an update, medium for new work', () => {
    expect(suggestCoreAnswers(sell, 'update', {}, today)[F.freedom]?.value).toBe('Low');
    expect(suggestCoreAnswers(sell, 'new', {}, today)[F.freedom]?.value).toBe('Medium');
  });

  it('reads the language from the key message, and skips it for pieces without text', () => {
    const es = { [F.message]: 'Los nuevos productos de La Costeña para la tienda' };
    expect(suggestCoreAnswers(sell, 'new', es, today)[F.language]?.value).toBe('Spanish');
    const en = { [F.message]: 'Show the new jar and the store price for our customers' };
    expect(suggestCoreAnswers(sell, 'new', en, today)[F.language]?.value).toBe('English');
    expect(suggestCoreAnswers(photo, 'new', es, today)[F.language]).toBeUndefined();
  });

  it('fills empty answers and follows its own, but keeps what the requester chose', () => {
    const filled = withCoreSuggestions(
      { values: { [F.finalFiles]: '2026-12-10' } },
      sell,
      'new',
      today,
    );
    expect(filled.values[F.priority]).toBe('Urgent');
    expect(filled.meta?.[F.priority]?.source).toBe('ai');

    // The date moves: our suggestion follows it.
    const later = withCoreSuggestions(
      { ...filled, values: { ...filled.values, [F.finalFiles]: '2026-12-31' } },
      sell,
      'new',
      today,
    );
    expect(later.values[F.priority]).toBe('Normal');

    // The requester picked one themselves (no mark): it stays.
    const { [F.priority]: _gone, ...meta } = later.meta ?? {};
    const own = withCoreSuggestions(
      { ...later, values: { ...later.values, [F.priority]: 'Bomberazo' }, meta },
      sell,
      'new',
      today,
    );
    expect(own.values[F.priority]).toBe('Bomberazo');
  });
});
