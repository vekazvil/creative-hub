import { describe, expect, it } from 'vitest';

import { suggestDates, timingFromPast } from './timing';
import { addWorkingDays, subtractWorkingDays, workingDaysBetween } from './working-days';

const rows = (finals: number[], drafts: number[] = []) =>
  finals.map((f, i) => ({
    createdOn: '2026-03-02',
    finalDeadline: addWorkingDays('2026-03-02', f),
    draftDue: drafts[i] !== undefined ? addWorkingDays('2026-03-02', drafts[i]!) : null,
  }));

describe('working days', () => {
  it('adds and subtracts working days around weekends', () => {
    expect(addWorkingDays('2026-11-20', 1)).toBe('2026-11-23'); // Fri → Mon
    expect(subtractWorkingDays('2026-11-23', 1)).toBe('2026-11-20');
    expect(workingDaysBetween('2026-11-20', addWorkingDays('2026-11-20', 7))).toBe(7);
  });
});

describe('timingFromPast', () => {
  it('takes medians and ignores odd values', () => {
    const t = timingFromPast(rows([8, 10, 12, 9, 11, 400, 0], [5, 6, 6, 5, 7]), 'sell sheet')!;
    expect(t).toMatchObject({ samples: 5, finalDays: 10, draftDays: 6, label: 'sell sheet' });
  });
  it('says nothing with too few projects', () => {
    expect(timingFromPast(rows([8, 9]), 'x')).toBeNull();
  });
});

describe('suggestDates', () => {
  const timing = { samples: 40, finalDays: 10, draftDays: 6, label: 'sell sheet' };
  const today = '2026-11-23';

  it('counts both dates from today without a date from the requester', () => {
    const s = suggestDates(timing, today);
    expect(s.finalFiles).toBe(addWorkingDays(today, 10));
    expect(s.firstDraft).toBe(addWorkingDays(today, 6));
    expect(s.reason).toContain('Based on 40 sell sheet projects');
    expect(s.tight).toBeUndefined();
  });

  it('keeps the requester’s date, places the draft before it and flags a short deadline', () => {
    const final = addWorkingDays(today, 5);
    const s = suggestDates(timing, today, { finalFiles: final });
    expect(s.finalFiles).toBe(final);
    expect(s.firstDraft < final).toBe(true);
    expect(s.tight).toEqual({ givenDays: 5, usualDays: 10 });
    expect(s.reason).toContain('shorter than usual');
  });

  it('is fine with a generous deadline', () => {
    const final = addWorkingDays(today, 20);
    const s = suggestDates(timing, today, { finalFiles: final });
    expect(s.firstDraft).toBe(subtractWorkingDays(final, 4));
    expect(s.tight).toBeUndefined();
  });
});
