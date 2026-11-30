import 'server-only';

import type { SkuProduct } from '@creative-hub/core';
import { brandfolderConfigured } from '@creative-hub/connectors';
import { schema } from '@creative-hub/db';
import { SKU_STALE_MS, skusSyncedAt, syncSkus } from '@creative-hub/jobs';
import { asc } from 'drizzle-orm';
import { after } from 'next/server';
import { cache } from 'react';

import { getDb } from './db';

/**
 * Refreshes the Brandfolder product copy after the response when it is older than 6 hours, so
 * Brandfolder is only read while people use the form, and the page never waits for it.
 */
export async function freshSkus() {
  if (!brandfolderConfigured()) return;
  const syncedAt = await skusSyncedAt(getDb());
  if (syncedAt && Date.now() - syncedAt.getTime() < SKU_STALE_MS) return;
  after(async () => {
    try {
      await syncSkus(getDb());
    } catch (error) {
      console.error('Brandfolder SKU sync failed', error);
    }
  });
}

/** Every product (a few hundred), for the picker. Once per request. */
export const getSkuProducts = cache(async (): Promise<SkuProduct[]> => {
  const { skuProducts } = schema;
  return getDb()
    .select({
      brand: skuProducts.brand,
      sku: skuProducts.sku,
      name: skuProducts.name,
      thumbnailUrl: skuProducts.thumbnailUrl,
    })
    .from(skuProducts)
    .orderBy(asc(skuProducts.brand), asc(skuProducts.name));
});
