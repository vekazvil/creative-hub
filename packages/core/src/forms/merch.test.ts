import { describe, expect, it } from 'vitest';

import {
  cleanMerchItem,
  MERCH_OTHER,
  merchItemsLabel,
  merchMethodsFor,
  merchSpecsFor,
  withOtherItem,
} from './merch';
import { buildSections, missingRequired } from './sections';
import { getWorkType } from './work-types';

const merch = getWorkType('merch')!;
const typeFields = (values: Record<string, string | string[]>) =>
  buildSections(merch, 'new', { values })
    .find((s) => s.id === 'type')!
    .fields.map((f) => f.id);

describe('merch catalog', () => {
  it('offers the print methods of the picked items only', () => {
    expect(merchMethodsFor(['Mug'])).toEqual([
      'Screen print',
      'Pad print',
      'Laser engraving',
      'Full wrap sublimation',
      'Other',
    ]);
    expect(merchMethodsFor(['Sticker'])).toEqual(['Digital print with die cut', 'Other']);
    expect(merchMethodsFor([])).toContain('Embroidery');
    expect(merchMethodsFor([MERCH_OTHER])).toContain('Embroidery');
  });

  it('asks the size questions the items need', () => {
    expect(merchSpecsFor(['T-shirt', 'Mug'])).toEqual(['sizes', 'capacity']);
    expect(merchSpecsFor(['Pen'])).toEqual([]);
  });

  it('keeps model answers on the list and their colours', () => {
    expect(cleanMerchItem('t-shirt|black, white')).toBe('T-shirt|black, white');
    expect(cleanMerchItem('Hoverboard')).toBeNull();
    expect(merchItemsLabel(['T-shirt|black', 'Mug'])).toBe('T-shirt (black), Mug');
  });
});

describe('merch form', () => {
  it('shows the ink colours only for ink methods, and size questions per item', () => {
    expect(typeFields({})).not.toContain('number_of_ink_colours');
    expect(typeFields({ print_method: ['Embroidery'] })).not.toContain('number_of_ink_colours');
    expect(typeFields({ print_method: ['Screen print'] })).toContain('number_of_ink_colours');
    const shirt = typeFields({ item_and_colours: ['T-shirt|black'] });
    expect(shirt).toContain('sizes_and_quantities');
    expect(shirt).not.toContain('capacity');
    expect(typeFields({ item_and_colours: ['Mug'] })).toContain('capacity');
  });

  it('shows the co-brand question only when the item carries a partner brand', () => {
    expect(typeFields({})).not.toContain('co_brand_rules');
    expect(typeFields({ partner_brand_on_the_item: 'Yes' })).toContain('co_brand_rules');
  });

  it('does not require hidden questions', () => {
    const sections = buildSections(merch, 'new', { values: { item_and_colours: ['Pen'] } });
    const missing = missingRequired(sections, { values: { item_and_colours: ['Pen'] } }).map(
      (m) => m.fieldId,
    );
    expect(missing).not.toContain('number_of_ink_colours');
    expect(missing).not.toContain('sizes_and_quantities');
    expect(missing).toContain('print_method');
  });

  it('narrows the print method options to the items', () => {
    const method = buildSections(merch, 'new', { values: { item_and_colours: ['Sticker'] } })
      .find((s) => s.id === 'type')!
      .fields.find((f) => f.id === 'print_method')!;
    expect(method.options).toEqual(['Digital print with die cut', 'Other']);
  });

  it('follows the team’s own list when the request carries one', () => {
    const list = withOtherItem([
      {
        label: 'Kitchen',
        items: [{ name: 'Oven mitt', methods: ['Embroidery'], spec: 'dimensions' as const }],
      },
    ]);
    const data = { values: { item_and_colours: ['Oven mitt|red'] }, merch: list };
    const fields = buildSections(merch, 'new', data).find((s) => s.id === 'type')!.fields;
    const items = fields.find((f) => f.id === 'item_and_colours')!;
    expect(items.options).toEqual(['Oven mitt', MERCH_OTHER]);
    expect(items.itemGroups!.map((g) => g.label)).toEqual(['Kitchen', 'Other']);
    expect(fields.find((f) => f.id === 'print_method')!.options).toEqual(['Embroidery', 'Other']);
    expect(fields.map((f) => f.id)).toContain('dimensions');
    expect(cleanMerchItem('oven mitt|red', items.options)).toBe('Oven mitt|red');
    expect(cleanMerchItem('T-shirt', items.options)).toBeNull();
  });
});
