import { describe, expect, it } from 'vitest';

import { brandCodeFromItemName, classifyPastWork, pastWorkTitle } from './past-work';

describe('classifyPastWork', () => {
  it('reads their hand-typed categories', () => {
    expect(classifyPastWork('SalesSheet', 'x')).toBe('sell');
    expect(classifyPastWork('Sales Sheet (Graphic Design)', 'x')).toBe('sell');
    expect(classifyPastWork('Sell Sheet / Spec Sheet', 'x')).toBe('sell');
    expect(classifyPastWork('Social Media Content', 'x')).toBe('social');
    expect(classifyPastWork('Presentation/Deck', 'x')).toBe('deck');
  });
  it('falls back to the item name', () => {
    expect(classifyPastWork(null, '01-.250 – LC – New jar labels')).toBe('pack');
    expect(classifyPastWork('/', 'Something else')).toBeNull();
  });
});

describe('item names', () => {
  it('takes the brand code and the plain title', () => {
    expect(brandCodeFromItemName('01-.255 –  LC – La Costeña Corporate')).toBe('01');
    expect(brandCodeFromItemName('15-.11 – TL – Amazon A+')).toBe('15');
    expect(brandCodeFromItemName('REVIEW - Social')).toBeNull();
    expect(pastWorkTitle('01-.248 –  LC – New Holiday Peppers Campaign')).toBe(
      'New Holiday Peppers Campaign',
    );
    expect(pastWorkTitle('REVIEW - Social')).toBe('REVIEW - Social');
  });
});
