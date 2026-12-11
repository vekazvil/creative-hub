import { describe, expect, it } from 'vitest';

import { addDays, filtersQuery, parseFilters, parsePage, parseTab } from './filters';

describe('request filters', () => {
  it('reads filters from the URL and ignores unknown values', () => {
    expect(parseFilters({ type: 'event,sell', brand: '01', due: 'week' })).toEqual({
      types: ['event', 'sell'],
      brands: ['01'],
      reporters: [],
      due: 'week',
    });
    const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
    expect(parseFilters({ reporter: `${id},nope` }).reporters).toEqual([id]);
    expect(parseFilters({ due: 'someday' }).due).toBeNull();
  });

  it('writes the query back without empty parts', () => {
    expect(filtersQuery('active', { types: [], brands: [], reporters: [], due: null })).toBe('');
    expect(
      filtersQuery('archived', { types: ['event'], brands: [], reporters: [], due: 'month' }),
    ).toBe('?tab=archived&type=event&due=month');
    expect(
      filtersQuery('drafts', { types: [], brands: ['01'], reporters: ['r1'], due: null }, 3),
    ).toBe('?tab=drafts&brand=01&reporter=r1&page=3');
  });
});

describe('tab and page', () => {
  it('falls back to safe values', () => {
    expect(parseTab('active')).toBe('active');
    expect(parseTab('nope')).toBe('active');
    expect(parseTab('all')).toBe('active');
    expect(parseTab('closed')).toBe('archived');
    expect(parsePage('3')).toBe(3);
    expect(parsePage('-2')).toBe(1);
    expect(parsePage('abc')).toBe(1);
    expect(parsePage(undefined)).toBe(1);
  });
});

describe('addDays', () => {
  it('moves a date across month ends', () => {
    expect(addDays('2026-11-28', 7)).toBe('2026-12-05');
    expect(addDays('2026-11-06', 30)).toBe('2026-12-06');
  });
});
