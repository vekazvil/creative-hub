import { index, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';

/**
 * Products from Brandfolder (read only there), for the "Products and SKUs" picker. A copy,
 * refreshed while people use the form; Brandfolder stays the source.
 */
export const skuProducts = pgTable(
  'sku_products',
  {
    /** Brandfolder's Brand field, e.g. "La Costena Canada". */
    brand: text().notNull(),
    sku: text().notNull(),
    name: text().notNull(),
    thumbnailUrl: text(),
    syncedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.brand, t.sku] }), index('sku_products_sku_idx').on(t.sku)],
);
