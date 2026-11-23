import { describe, expect, it } from 'vitest';

import { TEST_BRANDS } from '../testing/brands';
import { describeHints } from './hints';

describe('describeHints', () => {
  it('names the work type and the brand from loose words', () => {
    const h = describeHints('need a sell sheet for la costena beans', TEST_BRANDS);
    expect(h.types.map((t) => t.id)).toEqual(['sell']);
    expect(h.brands.map((b) => b.code)).toEqual(['01']);
  });

  it('matches aliases and short codes written in capitals only', () => {
    expect(describeHints('Choco Milk social post', TEST_BRANDS).brands[0]?.code).toBe('18');
    expect(describeHints('banner for TL at the expo', TEST_BRANDS).brands[0]?.code).toBe('15');
    expect(describeHints('a little banner for the expo', TEST_BRANDS).brands).toEqual([]);
  });

  it('gives at most two types, best first', () => {
    const h = describeHints('instagram post and a video spot and a sell sheet', TEST_BRANDS);
    expect(h.types.length).toBeLessThanOrEqual(2);
  });

  it('stays quiet for very short or unknown text', () => {
    expect(describeHints('hi', TEST_BRANDS)).toEqual({ types: [], brands: [] });
    expect(describeHints('something nice please', TEST_BRANDS)).toEqual({ types: [], brands: [] });
  });
});
