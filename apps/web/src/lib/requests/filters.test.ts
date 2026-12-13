import { describe, expect, it } from 'vitest';

import { addDays, filtersQuery, parseFilters, parsePage, parseTab, parseView } from './filters';

describe('request filters', () => {
  it('reads filters from the URL and ignores unknown values', () => {
    expect(parseFilters({ type: 'event,sell', brand: '01', due: 'week' })).toEqual({
      types: ['event', 'sell'],
      brands: ['01'],
      reporters: [],
      due: 'week',
      q: '',
    });
    expect(parseFilters({ q: '  pizza expo  ' }).q).toBe('pizza expo');
    expect(parseFilters({ q: ['a', 'b'] }).q).toBe('');
    const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
    expect(parseFilters({ reporter: `${id},nope` }).reporters).toEqual([id]);
    expect(parseFilters({ due: 'someday' }).due).toBeNull();
  });

  it('writes the query back without empty parts', () => {
    expect(filtersQuery('all', { types: [], brands: [], reporters: [], due: null, q: '' })).toBe(
      '',
    );
    expect(
      filtersQuery('archived', {
        types: ['event'],
        brands: [],
        reporters: [],
        due: 'month',
        q: '',
      }),
    ).toBe('?tab=archived&type=event&due=month');
    expect(
      filtersQuery(
        'drafts',
        { types: [], brands: ['01'], reporters: ['r1'], due: null, q: 'expo' },
        3,
      ),
    ).toBe('?tab=drafts&brand=01&reporter=r1&q=expo&page=3');
  });
});

describe('view', () => {
  it('keeps the view and its period in the query, and leaves the list out', () => {
    const none = { types: [], brands: [], reporters: [], due: null, q: '' };
    expect(parseView('gantt')).toBe('gantt');
    expect(parseView('table')).toBe('list');
    expect(filtersQuery('active', none)).toBe('?tab=active');
    expect(filtersQuery('all', none, 1, { view: 'list', month: '2026-11' })).toBe('');
    expect(filtersQuery('all', none, 1, { view: 'calendar', month: '2026-11' })).toBe(
      '?view=calendar&month=2026-11',
    );
    expect(filtersQuery('drafts', none, 1, { view: 'gantt', from: '2026-10-26' })).toBe(
      '?tab=drafts&view=gantt&from=2026-10-26',
    );
  });
});

describe('tab and page', () => {
  it('falls back to safe values', () => {
    expect(parseTab('active')).toBe('active');
    expect(parseTab('nope')).toBe('all');
    expect(parseTab('all')).toBe('all');
    expect(parseTab(undefined)).toBe('all');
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
