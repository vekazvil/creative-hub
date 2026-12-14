import { describe, expect, it } from 'vitest';

import { buildSections, missingRequired } from './sections';
import {
  datesToDecide,
  missingFor,
  openItems,
  startInfoAtSend,
  shiftedDates,
  updateStartInfo,
  waitingOnInfo,
} from './start-later';
import { getWorkType } from './work-types';

const sell = getWorkType('sell')!;
const send = {
  title: 'Sheet',
  brand: '01',
  language: 'English',
  objective: 'Sell in',
  audience: 'Buyers',
  key_message: 'Fresh',
  first_draft: '2026-12-21',
  final_files: '2026-12-28',
};

describe('missingFor', () => {
  it('splits the required answers into send and start, with nothing left over', () => {
    const data = { values: {} };
    const sections = buildSections(sell, 'new', data);
    const toSend = missingFor(sections, data, 'send').map((m) => m.fieldId);
    const toStart = missingFor(sections, data, 'start').map((m) => m.fieldId);
    expect(toSend).toContain('title');
    expect(toSend).toContain('first_draft');
    expect(toSend).not.toContain('products');
    expect(toStart).toContain('products');
    expect([...toSend, ...toStart].sort()).toEqual(
      missingRequired(sections, data)
        .map((m) => m.fieldId)
        .sort(),
    );
  });
});

describe('start info', () => {
  const data = { values: { ...send } };
  const info = startInfoAtSend(sell, 'new', data, '2026-12-14')!;

  it('lists what is open when the request is sent', () => {
    expect(info.items.map((i) => i.id)).toContain('field:basics:products');
    expect(info.dates).toEqual({ firstDraft: '2026-12-21', finalFiles: '2026-12-28' });
    expect(waitingOnInfo(info)).toBe(true);
    expect(waitingOnInfo(null)).toBe(false);
  });

  it('is null when nothing is open', () => {
    const full = { values: { ...send } as Record<string, string | string[]> };
    for (const m of missingFor(buildSections(sell, 'new', full), full, 'start'))
      full.values[m.fieldId] = 'x';
    expect(startInfoAtSend(sell, 'new', full, '2026-12-14')).toBeNull();
  });

  it('marks items as they arrive and completes on the last one', () => {
    const now = new Date('2026-12-16T15:00:00Z');
    const some = updateStartInfo(
      info,
      sell,
      'new',
      { values: { ...send, products: ['SKU 1'] } },
      now,
      '2026-12-16',
    );
    expect(openItems(some).map((i) => i.id)).not.toContain('field:basics:products');
    expect(some.completeAt).toBeUndefined();

    const full = { values: { ...send, products: ['SKU 1'] } as Record<string, string | string[]> };
    for (const m of missingFor(buildSections(sell, 'new', full), full, 'start'))
      full.values[m.fieldId] = 'x';
    const done = updateStartInfo(some, sell, 'new', full, now, '2026-12-16');
    expect(done.completeAt).toBe(now.toISOString());
    expect(waitingOnInfo(done)).toBe(false);
    // Two working days late: both dates move by two working days, for the PM to confirm.
    expect(done.suggestion).toEqual({
      workingDays: 2,
      firstDraft: '2026-12-23',
      finalFiles: '2026-12-30',
    });
    expect(datesToDecide(done)).toBe(true);
    // Complete stays complete.
    expect(updateStartInfo(done, sell, 'new', data, now, '2026-12-20')).toBe(done);
  });

  it('suggests nothing when the info arrives the day it was sent', () => {
    expect(shiftedDates(info, '2026-12-14')).toBeUndefined();
  });

  it('counts a must-answer question of the project manager as an item', () => {
    const withPm = {
      values: { ...send },
      pm: {
        fingerprint: 'x',
        questions: [
          { id: 'q1', skill: 'budget', question: 'What is the budget?', why: '', blocking: true },
        ],
        answered: [],
      },
    };
    expect(startInfoAtSend(sell, 'new', withPm, '2026-12-14')!.items).toContainEqual({
      id: 'pm:q1',
      label: 'What is the budget?',
      kind: 'question',
    });
  });
});
