import { describe, expect, it } from 'vitest';

import {
  buildSkuCatalog,
  findSkuLine,
  matchSkuBrands,
  productLines,
  productNameFromAsset,
  searchSkus,
  skuBrands,
  skuLine,
} from './skus';

describe('productNameFromAsset', () => {
  it('reads brand_SKU_PRODUCT_PACK_VIEW names', () => {
    expect(productNameFromAsset('LC_210_SLICED_JALAPENO_6-92oz_FRONT_WHT.jpg', '210')).toBe(
      'Sliced Jalapeno 6-92oz',
    );
    expect(
      productNameFromAsset('JMX_6360_NECTAR_COCONUT-PINEAPPLE_12-32.4oz_GROUP_WHT.png', '6360'),
    ).toBe('Nectar Coconut Pineapple 12-32.4oz');
    expect(productNameFromAsset('PR_8744_ATOLE_VANILLA_4-12pk-1.66oz_BACK_WHT.jpg', '8744')).toBe(
      'Atole Vanilla 4-12pk-1.66oz',
    );
    expect(productNameFromAsset('LC_607_SALSA_GREEN_24-7.8oz_Packaging.pdf', '607')).toBe(
      'Salsa Green 24-7.8oz',
    );
    expect(productNameFromAsset('SOM_1245144_BODY_PUFF_144pc', '1245144')).toBe('Body Puff 144pc');
  });
  it('skips a second SKU in the name', () => {
    expect(productNameFromAsset('SOM_110172_110112_Scrubbing_Deluxe_Silver.png', '110172')).toBe(
      'Scrubbing Deluxe Silver',
    );
  });
  it('gives up on names without the SKU', () => {
    expect(productNameFromAsset('Tomatillo Green', '828')).toBeNull();
    expect(productNameFromAsset('Jumex — JM AGUA LIMON 24/11.3oz Sell Sheet', '80096')).toBeNull();
  });
  it('reads the name when the SKU field does not match the file', () => {
    expect(productNameFromAsset('OD_30114_ORANGE_JUICE_12-16oz_FRONT_WHT.tif', '30136')).toBe(
      'Orange Juice 12-16oz',
    );
  });
});

describe('buildSkuCatalog', () => {
  const catalog = buildSkuCatalog([
    { name: 'LC_210_SLICED_JALAPENO_6-92oz_FRONT_WHT', brand: 'La Costena', sku: '210' },
    { name: 'LC_210_SLICED_JALAPENO_6-92oz_Packaging.pdf', brand: 'La Costena', sku: '210' },
    {
      name: 'LCC_88145_RED_ENCHILADA_SAUCE_12-408ml_FRONT_WHT.png',
      brand: 'La Costena Canada',
      sku: '88145',
    },
    { name: 'TOT_54539_54555_DONITAS_12-2oz_FRONT_WHT.png', brand: 'Totis', sku: '54539, 54555' },
    { name: 'Tomatillo Green', brand: 'La Costena', sku: '828' },
    { name: 'No brand', brand: null, sku: '1' },
    { name: 'No sku', brand: 'Jumex', sku: null },
  ]);
  it('keeps one row per brand and SKU', () => {
    expect(catalog.map((p) => `${p.brand}:${p.sku}:${p.name}`)).toEqual([
      'La Costena:210:Sliced Jalapeno 6-92oz',
      'La Costena:828:Tomatillo Green',
      'La Costena Canada:88145:Red Enchilada Sauce 12-408ml',
      'Totis:54539:Donitas 12-2oz',
      'Totis:54555:Donitas 12-2oz',
    ]);
  });
  it('counts products per brand', () => {
    expect(skuBrands(catalog)[0]).toEqual({ brand: 'La Costena', count: 2 });
  });
  it('searches by number or name within brands', () => {
    expect(searchSkus(catalog, '210').map((p) => p.sku)).toEqual(['210']);
    expect(searchSkus(catalog, 'enchilada').map((p) => p.sku)).toEqual(['88145']);
    expect(searchSkus(catalog, 'enchilada', ['La Costena'])).toEqual([]);
    expect(searchSkus(catalog, '', ['Totis'])).toHaveLength(2);
  });
  it('writes and reads back a picked line', () => {
    const line = skuLine(catalog[0]!);
    expect(line).toBe('210 · Sliced Jalapeno 6-92oz (La Costena)');
    expect(findSkuLine(catalog, line)).toBe(catalog[0]);
    expect(findSkuLine(catalog, 'New salsa, not in Brandfolder yet')).toBeUndefined();
    expect(productLines(`${line}\n\n  New salsa  `)).toEqual([line, 'New salsa']);
  });
});

describe('matchSkuBrands', () => {
  it('maps our brand names to Brandfolder brands', () => {
    const bf = ['La Costena', 'La Costena Canada', 'Jumex', 'Jumex Canada', 'Totis'];
    expect(matchSkuBrands(['La Costeña'], bf)).toEqual(['La Costena', 'La Costena Canada']);
    expect(matchSkuBrands(['JUMEX'], bf)).toEqual(['Jumex', 'Jumex Canada']);
    expect(matchSkuBrands([], bf)).toEqual([]);
  });
});
