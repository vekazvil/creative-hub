import { listBrandfolderSkuAssets } from '@creative-hub/connectors';
import { buildSkuCatalog } from '@creative-hub/core';
import { schema, type Database } from '@creative-hub/db';
import { lt, sql } from 'drizzle-orm';

const { skuProducts } = schema;

/** The copy is read again from Brandfolder when it is older than this. */
export const SKU_STALE_MS = 6 * 60 * 60_000;

/** When the copy was last read, or null if never. */
export async function skusSyncedAt(db: Database): Promise<Date | null> {
  const [row] = await db
    .select({ at: sql<Date | null>`max(${skuProducts.syncedAt})` })
    .from(skuProducts);
  return row?.at ? new Date(row.at) : null;
}

/**
 * Copies Brandfolder's products (brand + SKU, named from the asset files) into `sku_products`.
 * Reads Brandfolder only. Products gone from Brandfolder drop out of our copy.
 */
export async function syncSkus(db: Database) {
  const products = buildSkuCatalog(await listBrandfolderSkuAssets());
  if (!products.length) return { products: 0 }; // never empty the copy on a bad read
  const at = new Date();
  for (let i = 0; i < products.length; i += 200) {
    await db
      .insert(skuProducts)
      .values(products.slice(i, i + 200).map((p) => ({ ...p, syncedAt: at })))
      .onConflictDoUpdate({
        target: [skuProducts.brand, skuProducts.sku],
        set: {
          name: sql.raw('excluded.name'),
          thumbnailUrl: sql.raw('excluded.thumbnail_url'),
          syncedAt: sql.raw('excluded.synced_at'),
        },
      });
  }
  await db.delete(skuProducts).where(lt(skuProducts.syncedAt, at));
  return { products: products.length };
}
