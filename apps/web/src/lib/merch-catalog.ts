import 'server-only';

import {
  MERCH_GROUPS,
  merchCatalogSchema,
  withOtherItem,
  type MerchGroup,
  type RequestFormData,
} from '@creative-hub/core';
import { schema } from '@creative-hub/db';
import { eq } from 'drizzle-orm';
import { cache } from 'react';

import { getDb } from './db';
import { writeDraftKey } from './requests/mutations';

const { settings } = schema;
const KEY = 'merch_catalog';

/** The team's merch list (the "Merch items" page); the built-in list until they change it. */
export const getMerchCatalog = cache(async (): Promise<MerchGroup[]> => {
  const [row] = await getDb().select().from(settings).where(eq(settings.key, KEY)).limit(1);
  const parsed = row ? merchCatalogSchema.safeParse(row.value) : undefined;
  return parsed?.success ? withOtherItem(parsed.data) : MERCH_GROUPS;
});

export async function saveMerchCatalog(groups: MerchGroup[], by: string) {
  const value = withOtherItem(groups);
  await getDb()
    .insert(settings)
    .values({ key: KEY, value, updatedByEmail: by })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value, updatedByEmail: by, updatedAt: new Date() },
    });
}

/**
 * A merch draft carries the list it is filled in with: opened again after the list changed, it
 * gets the new one. Sent requests keep the list they were sent with.
 */
export async function withMerchCatalog(
  requestId: string,
  typeId: string,
  data: RequestFormData,
): Promise<RequestFormData> {
  if (typeId !== 'merch') return data;
  const merch = await getMerchCatalog();
  if (JSON.stringify(data.merch) !== JSON.stringify(merch))
    await writeDraftKey(requestId, 'merch', merch);
  return { ...data, merch };
}
