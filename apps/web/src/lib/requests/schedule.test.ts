import { describe, expect, it } from 'vitest';

import {
  addMonths,
  daysBetween,
  ganttBar,
  ganttStart,
  isWeekend,
  mondayOf,
  monthTitle,
  monthWeeks,
  parseDay,
  parseMonth,
  shortDay,
} from './schedule';

describe('days', () => {
  it('finds the Monday of a week and the weekend', () => {
    expect(mondayOf('2026-11-20')).toBe('2026-11-16'); // a Friday
    expect(mondayOf('2026-11-16')).toBe('2026-11-16');
    expect(mondayOf('2026-11-01')).toBe('2026-10-26'); // a Sunday
    expect(isWeekend('2026-11-21')).toBe(true);
    expect(isWeekend('2026-11-23')).toBe(false);
    expect(daysBetween('2026-10-26', '2026-11-29')).toBe(34);
  });

  it('reads a day or a month from the address and refuses anything else', () => {
    expect(parseDay('2026-11-20')).toBe('2026-11-20');
    expect(parseDay('2026-02-31')).toBeNull();
    expect(parseDay('tomorrow')).toBeNull();
    expect(parseMonth('2026-11', '2026-12-13')).toBe('2026-11');
    expect(parseMonth('2026-13', '2026-12-13')).toBe('2026-12');
    expect(parseMonth(undefined, '2026-12-13')).toBe('2026-12');
  });

  it('names months and days', () => {
    expect(monthTitle('2026-11')).toBe('November 2026');
    expect(shortDay('2026-11-06')).toBe('Nov 6');
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
  });
});

describe('month grid', () => {
  it('is whole weeks from Monday to Sunday around the month', () => {
    const weeks = monthWeeks('2026-11');
    expect(weeks[0]![0]).toBe('2026-10-26');
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    // November 30, 2026 is a Monday: it needs a sixth week.
    expect(weeks).toHaveLength(6);
    expect(weeks.at(-1)!.at(-1)).toBe('2026-12-06');
    // February 2027 starts on a Monday and is four whole weeks.
    expect(monthWeeks('2027-02')).toHaveLength(4);
  });
});

describe('timeline', () => {
  it('starts on a Monday: the week before this one, or the one asked for', () => {
    expect(ganttStart(undefined, '2026-11-05')).toBe('2026-10-26');
    expect(ganttStart('2026-11-18', '2026-11-05')).toBe('2026-11-16');
    expect(ganttStart('nope', '2026-11-05')).toBe('2026-10-26');
  });

  it('places work inside the range and cuts what is outside', () => {
    const range = '2026-10-26';
    expect(ganttBar('2026-10-29', '2026-11-06', range)).toEqual({
      offset: 3,
      length: 9,
      clippedStart: false,
      clippedEnd: false,
    });
    expect(ganttBar('2026-10-01', '2026-10-27', range)).toEqual({
      offset: 0,
      length: 2,
      clippedStart: true,
      clippedEnd: false,
    });
    expect(ganttBar('2026-11-25', '2026-12-20', range)).toEqual({
      offset: 30,
      length: 5,
      clippedStart: false,
      clippedEnd: true,
    });
    expect(ganttBar('2026-09-01', '2026-10-25', range)).toBeNull();
    expect(ganttBar('2026-11-30', '2026-12-05', range)).toBeNull();
    // Sent after the date it is due: one day, on the due date.
    expect(ganttBar('2026-11-10', '2026-11-04', range)).toMatchObject({ offset: 9, length: 1 });
  });
});
